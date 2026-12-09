import { DatabaseService } from '@/services/storage/DatabaseService';
import type { FileTransferRow, FileTransferState } from '@/types/db.types';

export interface TransferProgressSnapshot {
  transferId: string;
  receivedCount: number;
  totalChunks: number;
  percent: number;
  missingChunkIndices: number[];
  isComplete: boolean;
  state: FileTransferState;
}

export const ResumeBitmapTracker = {
  createInitialMask(totalChunks: number): string {
    return '0'.repeat(Math.max(0, totalChunks));
  },

  markChunkInMask(mask: string, chunkIndex: number): string {
    if (chunkIndex < 0 || chunkIndex >= mask.length) {
      throw new Error(`Chunk index ${chunkIndex} out of bounds [0..${mask.length - 1}]`);
    }
    if (mask[chunkIndex] === '1') {
      return mask;
    }
    return `${mask.slice(0, chunkIndex)}1${mask.slice(chunkIndex + 1)}`;
  },

  getMissingChunkIndices(mask: string): number[] {
    const missing: number[] = [];
    for (let i = 0; i < mask.length; i += 1) {
      if (mask[i] !== '1') {
        missing.push(i);
      }
    }
    return missing;
  },

  countReceived(mask: string): number {
    let count = 0;
    for (let i = 0; i < mask.length; i += 1) {
      if (mask[i] === '1') {
        count += 1;
      }
    }
    return count;
  },

  isMaskComplete(mask: string): boolean {
    return mask.length > 0 && !mask.includes('0');
  },

  async initTransfer(row: Omit<FileTransferRow, 'received_mask' | 'state'>): Promise<FileTransferRow> {
    const existing = await DatabaseService.getFileTransfer(row.transfer_id);
    if (existing) {
      return existing;
    }
    const created: FileTransferRow = {
      ...row,
      received_mask: this.createInitialMask(row.total_chunks),
      state: 'IN_PROGRESS',
    };
    await DatabaseService.upsertFileTransfer(created);
    return created;
  },

  async recordReceivedChunk(
    transferId: string,
    chunkIndex: number
  ): Promise<TransferProgressSnapshot> {
    const row = await DatabaseService.getFileTransfer(transferId);
    if (!row) {
      throw new Error(`Unknown file transfer: ${transferId}`);
    }

    const updatedMask = this.markChunkInMask(row.received_mask, chunkIndex);
    const isComplete = this.isMaskComplete(updatedMask);
    const nextState: FileTransferState = isComplete ? 'COMPLETED' : 'IN_PROGRESS';

    await DatabaseService.updateFileTransferProgress(transferId, updatedMask, nextState);

    const receivedCount = this.countReceived(updatedMask);
    const missingChunkIndices = this.getMissingChunkIndices(updatedMask);
    const percent =
      row.total_chunks > 0 ? Math.round((receivedCount / row.total_chunks) * 100) : 100;

    return {
      transferId,
      receivedCount,
      totalChunks: row.total_chunks,
      percent,
      missingChunkIndices,
      isComplete,
      state: nextState,
    };
  },

  async pauseTransfer(transferId: string): Promise<number[]> {
    const row = await DatabaseService.getFileTransfer(transferId);
    if (!row) {
      return [];
    }
    if (row.state !== 'COMPLETED') {
      await DatabaseService.updateFileTransferProgress(transferId, row.received_mask, 'PAUSED');
    }
    return this.getMissingChunkIndices(row.received_mask);
  },

  async getResumePlan(transferId: string): Promise<TransferProgressSnapshot | null> {
    const row = await DatabaseService.getFileTransfer(transferId);
    if (!row) {
      return null;
    }
    const receivedCount = this.countReceived(row.received_mask);
    const missingChunkIndices = this.getMissingChunkIndices(row.received_mask);
    const isComplete = this.isMaskComplete(row.received_mask);
    return {
      transferId,
      receivedCount,
      totalChunks: row.total_chunks,
      percent: row.total_chunks > 0 ? Math.round((receivedCount / row.total_chunks) * 100) : 100,
      missingChunkIndices,
      isComplete,
      state: row.state,
    };
  },
};
