import { Buffer } from 'buffer';
import { AesGcmCipher, type EncryptedEnvelopeFields } from '@/services/crypto/AesGcmCipher';
import type { FileChunkPayload, FileMetaPayload } from '@/types/packet.types';
import { computeCrc32Hex, verifyCrc32Hex } from '@/utils/crc32';
import { compressLZ4, decompressLZ4 } from '@/utils/lz4';
import { generateUuidV4 } from '@/utils/packetCodec';
import { ResumeBitmapTracker } from './ResumeBitmapTracker';

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DEFAULT_CHUNK_SIZE_BYTES = 4096; // 4 KB

export interface PreparedChunkedTransfer {
  meta: FileMetaPayload;
  encryptedEnvelope: EncryptedEnvelopeFields;
  chunks: FileChunkPayload[];
}

export interface IncomingTransferBuffer {
  meta: FileMetaPayload;
  envelopeHeader?: { iv: string; authTag: string };
  chunksByIndex: Map<number, Uint8Array>;
}

const activeBuffers = new Map<string, IncomingTransferBuffer>();

export const FileChunker = {
  /**
   * Compresses raw file bytes with LZ4, encrypts with AES-256-GCM, and splits into 4 KB CRC32 chunks.
   */
  prepareTransfer(params: {
    fileBytes: Uint8Array;
    fileName: string;
    mimeType: string;
    messageId: string;
    chatId: string;
    sessionKey: Uint8Array;
    transferId?: string;
    chunkSize?: number;
  }): PreparedChunkedTransfer {
    const {
      fileBytes,
      fileName,
      mimeType,
      messageId,
      chatId,
      sessionKey,
      chunkSize = DEFAULT_CHUNK_SIZE_BYTES,
    } = params;

    if (fileBytes.length > MAX_FILE_SIZE_BYTES) {
      throw new Error(
        `File exceeds 5 MB limit (${fileBytes.length} > ${MAX_FILE_SIZE_BYTES} bytes)`
      );
    }

    const transferId = params.transferId ?? generateUuidV4();
    const compressed = compressLZ4(fileBytes);
    const encryptedEnvelope = AesGcmCipher.encryptBytes(sessionKey, compressed, transferId);
    const encryptedBytes = Uint8Array.from(Buffer.from(encryptedEnvelope.ciphertext, 'base64'));
    const fullCrc32 = computeCrc32Hex(encryptedBytes);
    const totalChunks = Math.max(1, Math.ceil(encryptedBytes.length / chunkSize));

    const chunks: FileChunkPayload[] = [];
    for (let i = 0; i < totalChunks; i += 1) {
      const start = i * chunkSize;
      const end = Math.min(encryptedBytes.length, start + chunkSize);
      const slice = encryptedBytes.subarray(start, end);
      chunks.push({
        transferId,
        chunkIndex: i,
        totalChunks,
        crc32: computeCrc32Hex(slice),
        dataBase64: Buffer.from(slice).toString('base64'),
      });
    }

    const meta: FileMetaPayload = {
      transferId,
      messageId,
      chatId,
      fileName,
      mimeType,
      totalSize: fileBytes.length,
      compressedSize: compressed.length,
      chunkSize,
      totalChunks,
      crc32: fullCrc32,
    };

    return { meta, encryptedEnvelope, chunks };
  },

  /**
   * Registers an inbound transfer in SQLite bitmap tracker & memory staging buffer.
   */
  async beginIncomingTransfer(
    meta: FileMetaPayload,
    iv: string,
    authTag: string
  ): Promise<void> {
    await ResumeBitmapTracker.initTransfer({
      transfer_id: meta.transferId,
      message_id: meta.messageId,
      file_name: meta.fileName,
      mime_type: meta.mimeType,
      total_size: meta.totalSize,
      chunk_size: meta.chunkSize,
      total_chunks: meta.totalChunks,
      crc32: meta.crc32,
    });

    const existing = activeBuffers.get(meta.transferId);
    activeBuffers.set(meta.transferId, {
      meta,
      envelopeHeader: { iv, authTag },
      chunksByIndex: existing?.chunksByIndex ?? new Map<number, Uint8Array>(),
    });
  },

  /**
   * Validates per-chunk CRC32, persists SQLite resume bitmap bit, and returns updated progress.
   */
  async receiveChunk(chunk: FileChunkPayload): Promise<{
    accepted: boolean;
    percent: number;
    isComplete: boolean;
    missingChunkIndices: number[];
  }> {
    const bytes = Uint8Array.from(Buffer.from(chunk.dataBase64, 'base64'));
    if (!verifyCrc32Hex(bytes, chunk.crc32)) {
      throw new Error(
        `CRC32 mismatch on transfer=${chunk.transferId} chunk=${chunk.chunkIndex}`
      );
    }

    const buf = activeBuffers.get(chunk.transferId);
    if (!buf) {
      throw new Error(`Transfer buffer not initialized for ${chunk.transferId}`);
    }

    buf.chunksByIndex.set(chunk.chunkIndex, bytes);
    const snapshot = await ResumeBitmapTracker.recordReceivedChunk(
      chunk.transferId,
      chunk.chunkIndex
    );

    return {
      accepted: true,
      percent: snapshot.percent,
      isComplete: snapshot.isComplete,
      missingChunkIndices: snapshot.missingChunkIndices,
    };
  },

  /**
   * Reassembles all received chunks, verifies full encrypted CRC32, decrypts AES-256-GCM, and decompresses LZ4.
   */
  assembleAndDecrypt(
    transferId: string,
    sessionKey: Uint8Array,
    explicitEnvelope?: { iv: string; authTag: string }
  ): Uint8Array {
    const buf = activeBuffers.get(transferId);
    if (!buf) {
      throw new Error(`No active transfer buffer for ${transferId}`);
    }

    const orderedSlices: Buffer[] = [];
    for (let i = 0; i < buf.meta.totalChunks; i += 1) {
      const slice = buf.chunksByIndex.get(i);
      if (!slice) {
        throw new Error(`Cannot assemble ${transferId}: missing chunk ${i}`);
      }
      orderedSlices.push(Buffer.from(slice));
    }

    const combinedEncrypted = Uint8Array.from(Buffer.concat(orderedSlices));
    if (!verifyCrc32Hex(combinedEncrypted, buf.meta.crc32)) {
      throw new Error(`Full-file CRC32 mismatch for transfer ${transferId}`);
    }

    const header = explicitEnvelope ?? buf.envelopeHeader;
    if (!header) {
      throw new Error(`Missing AES-GCM header for transfer ${transferId}`);
    }

    const compressed = AesGcmCipher.decryptBytes(
      sessionKey,
      {
        iv: header.iv,
        ciphertext: Buffer.from(combinedEncrypted).toString('base64'),
        authTag: header.authTag,
      },
      transferId
    );

    const originalBytes = decompressLZ4(compressed);
    activeBuffers.delete(transferId);
    return originalBytes;
  },

  clearBuffer(transferId: string): void {
    activeBuffers.delete(transferId);
  },
};
