import { Buffer } from 'buffer';
import {
  generateX25519Keypair,
  getRandomBytes,
} from '@/services/crypto/cryptoPrimitives';
import { EcdhSessionManager } from '@/services/crypto/EcdhSessionManager';
import { DatabaseService } from '@/services/storage/DatabaseService';
import {
  DEFAULT_CHUNK_SIZE_BYTES,
  FileChunker,
  MAX_FILE_SIZE_BYTES,
} from '@/services/transfer/FileChunker';
import { ResumeBitmapTracker } from '@/services/transfer/ResumeBitmapTracker';
import { computeCrc32Hex, verifyCrc32Hex } from '@/utils/crc32';
import { compressLZ4, decompressLZ4 } from '@/utils/lz4';

describe('Bluchart LZ4 Compression, 4KB Chunking, CRC32 & Resume Bitmap', () => {
  beforeEach(async () => {
    await DatabaseService.wipeDatabase();
  });

  test('compresses and decompresses data losslessly with LZ4 and validates CRC32', () => {
    const repeatedText = 'BLUCHART-OFFLINE-MESH-SYNC-'.repeat(400);
    const rawBytes = Uint8Array.from(Buffer.from(repeatedText, 'utf8'));

    const compressed = compressLZ4(rawBytes);
    expect(compressed.length).toBeLessThan(rawBytes.length);

    const restored = decompressLZ4(compressed);
    expect(Buffer.from(restored).toString('utf8')).toBe(repeatedText);

    const crc = computeCrc32Hex(rawBytes);
    expect(verifyCrc32Hex(rawBytes, crc)).toBe(true);
    expect(verifyCrc32Hex(compressed, crc)).toBe(false);
  });

  test('chunks encrypted file into 4KB slices, resumes missing chunks after disconnect, and reassembles cleanly', async () => {
    const alice = generateX25519Keypair();
    const bob = generateX25519Keypair();
    const sessionKey = EcdhSessionManager.deriveSessionKeyFromKeys(
      alice.privateKey,
      bob.publicKey
    );

    // 18 KB high-entropy payload so LZ4+encrypted stream spans 5 x 4096-byte chunks
    const rawPayload = getRandomBytes(18 * 1024);

    const prepared = FileChunker.prepareTransfer({
      fileBytes: rawPayload,
      fileName: 'topo-map.bin',
      mimeType: 'application/octet-stream',
      messageId: 'msg-file-1',
      chatId: 'dm:peer-1',
      sessionKey,
    });

    expect(prepared.meta.chunkSize).toBe(DEFAULT_CHUNK_SIZE_BYTES);
    expect(prepared.chunks.length).toBeGreaterThanOrEqual(2);

    await FileChunker.beginIncomingTransfer(
      prepared.meta,
      prepared.encryptedEnvelope.iv,
      prepared.encryptedEnvelope.authTag
    );

    // Receive only chunk 0 before simulated Bluetooth disconnect
    const firstProgress = await FileChunker.receiveChunk(prepared.chunks[0]);
    expect(firstProgress.accepted).toBe(true);

    // Pause transfer on disconnect and inspect exact missing chunk indices
    const missingAfterDrop = await ResumeBitmapTracker.pauseTransfer(prepared.meta.transferId);
    expect(missingAfterDrop).toEqual(
      prepared.chunks.slice(1).map((c) => c.chunkIndex)
    );

    // Resume from missing chunks upon reconnection
    const resumePlan = await ResumeBitmapTracker.getResumePlan(prepared.meta.transferId);
    expect(resumePlan?.state).toBe('PAUSED');
    expect(resumePlan?.missingChunkIndices).toEqual(missingAfterDrop);

    for (const idx of resumePlan!.missingChunkIndices) {
      await FileChunker.receiveChunk(prepared.chunks[idx]);
    }

    const completedPlan = await ResumeBitmapTracker.getResumePlan(prepared.meta.transferId);
    expect(completedPlan?.isComplete).toBe(true);
    expect(completedPlan?.percent).toBe(100);
    expect(completedPlan?.state).toBe('COMPLETED');

    const reassembled = FileChunker.assembleAndDecrypt(
      prepared.meta.transferId,
      sessionKey
    );
    expect(Buffer.from(reassembled).equals(Buffer.from(rawPayload))).toBe(true);
  });

  test('rejects corrupted chunks with CRC32 mismatch and blocks files over 5MB', async () => {
    const alice = generateX25519Keypair();
    const bob = generateX25519Keypair();
    const sessionKey = EcdhSessionManager.deriveSessionKeyFromKeys(
      alice.privateKey,
      bob.publicKey
    );

    const oversized = new Uint8Array(MAX_FILE_SIZE_BYTES + 1);
    expect(() =>
      FileChunker.prepareTransfer({
        fileBytes: oversized,
        fileName: 'too-big.zip',
        mimeType: 'application/zip',
        messageId: 'msg-big',
        chatId: 'dm:peer-1',
        sessionKey,
      })
    ).toThrow(/exceeds 5 MB limit/);

    const sample = Uint8Array.from(Buffer.from('Hello CRC32 check', 'utf8'));
    const prepared = FileChunker.prepareTransfer({
      fileBytes: sample,
      fileName: 'hello.txt',
      mimeType: 'text/plain',
      messageId: 'msg-crc',
      chatId: 'dm:peer-1',
      sessionKey,
    });

    await FileChunker.beginIncomingTransfer(
      prepared.meta,
      prepared.encryptedEnvelope.iv,
      prepared.encryptedEnvelope.authTag
    );

    const corrupted = {
      ...prepared.chunks[0],
      crc32: 'DEADBEEF',
    };
    await expect(FileChunker.receiveChunk(corrupted)).rejects.toThrow(/CRC32 mismatch/);
  });
});
