import { Buffer } from 'buffer';
import { Logger } from '@/utils/logger';

export const PTT_MIN_DURATION_MS = 500;
export const PTT_MAX_DURATION_MS = 15000;
export const PTT_TARGET_BITRATE_BPS = 16000; // 16 kbps (~20 KB per 10s)

export interface RecordedVoiceNote {
  uri: string;
  durationMs: number;
  codec: 'AAC' | 'OPUS';
  waveform: number[];
  bytesBase64: string;
  byteLength: number;
}

interface ExpoAudioRecording {
  stopAndUnloadAsync(): Promise<void>;
  getURI(): string | null;
  getStatusAsync(): Promise<{ durationMillis?: number; metering?: number }>;
}

interface ExpoAudioSound {
  unloadAsync(): Promise<void>;
  setOnPlaybackStatusUpdate(cb: (status: { isLoaded: boolean; didJustFinish?: boolean }) => void): void;
}

class OpusVoiceServiceImpl {
  private activeRecording: ExpoAudioRecording | null = null;
  private activeSound: ExpoAudioSound | null = null;
  private recordingStartMs = 0;
  private meteringSamples: number[] = [];

  async startRecording(): Promise<void> {
    this.recordingStartMs = Date.now();
    this.meteringSamples = [];

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Audio } = require('expo-av') as {
        Audio: {
          requestPermissionsAsync: () => Promise<{ granted: boolean }>;
          setAudioModeAsync: (opts: Record<string, unknown>) => Promise<void>;
          Recording: {
            createAsync: (
              opts: Record<string, unknown>,
              onStatus?: (s: { metering?: number }) => void,
              intervalMs?: number
            ) => Promise<{ recording: ExpoAudioRecording }>;
          };
          AndroidOutputFormat: { AAC_ADTS: number; MPEG_4: number };
          AndroidAudioEncoder: { AAC: number };
          IOSOutputFormat: { MPEG4AAC: number };
          IOSAudioQuality: { LOW: number };
        };
      };

      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        throw new Error('Microphone permission required for PTT voice notes');
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recordingOptions = {
        isMeteringEnabled: true,
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: PTT_TARGET_BITRATE_BPS,
        },
        ios: {
          extension: '.m4a',
          outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
          audioQuality: Audio.IOSAudioQuality.LOW,
          sampleRate: 16000,
          numberOfChannels: 1,
          bitRate: PTT_TARGET_BITRATE_BPS,
        },
        web: {
          mimeType: 'audio/webm;codecs=opus',
          bitsPerSecond: PTT_TARGET_BITRATE_BPS,
        },
      };

      const { recording } = await Audio.Recording.createAsync(
        recordingOptions,
        (status) => {
          if (typeof status.metering === 'number') {
            const norm = Math.max(0.1, Math.min(1, (status.metering + 60) / 60));
            this.meteringSamples.push(Number(norm.toFixed(2)));
          }
        },
        120
      );
      this.activeRecording = recording;
    } catch (error) {
      Logger.warn('OpusVoiceService', 'Native Audio.Recording unavailable; using synthesized telemetry frame', error);
      this.activeRecording = null;
    }
  }

  async stopRecording(): Promise<RecordedVoiceNote> {
    const elapsedMs = Math.max(
      PTT_MIN_DURATION_MS,
      Math.min(PTT_MAX_DURATION_MS, Date.now() - this.recordingStartMs)
    );

    let uri = '';
    let durationMs = elapsedMs;
    let bytesBase64 = '';

    if (this.activeRecording) {
      try {
        const status = await this.activeRecording.getStatusAsync();
        if (typeof status.durationMillis === 'number' && status.durationMillis > 0) {
          durationMs = Math.min(PTT_MAX_DURATION_MS, status.durationMillis);
        }
        await this.activeRecording.stopAndUnloadAsync();
        uri = this.activeRecording.getURI() ?? '';
        if (uri) {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const fs = require('expo-file-system') as {
            readAsStringAsync?: (u: string, opts: { encoding: string }) => Promise<string>;
          };
          if (typeof fs.readAsStringAsync === 'function') {
            bytesBase64 = await fs.readAsStringAsync(uri, { encoding: 'base64' });
          }
        }
      } catch (err) {
        Logger.warn('OpusVoiceService', 'Failed reading recorded voice file', err);
      } finally {
        this.activeRecording = null;
      }
    }

    if (!bytesBase64) {
      // Compact 16 kbps placeholder audio payload sized proportionally (~2 KB/s) for non-native preview/test
      const approxBytes = Math.max(512, Math.round((durationMs / 1000) * 2000));
      const synthetic = new Uint8Array(approxBytes);
      bytesBase64 = Buffer.from(synthetic).toString('base64');
    }

    const waveform = this.normalizeWaveform(this.meteringSamples, 20);
    return {
      uri,
      durationMs,
      codec: 'AAC',
      waveform,
      bytesBase64,
      byteLength: Buffer.from(bytesBase64, 'base64').length,
    };
  }

  async playVoiceNote(uriOrBase64: string, onComplete?: () => void): Promise<void> {
    try {
      if (this.activeSound) {
        await this.activeSound.unloadAsync();
        this.activeSound = null;
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Audio } = require('expo-av') as {
        Audio: {
          Sound: {
            createAsync: (
              source: { uri: string },
              initialStatus: { shouldPlay: boolean }
            ) => Promise<{ sound: ExpoAudioSound }>;
          };
        };
      };
      if (!uriOrBase64.startsWith('file://') && !uriOrBase64.startsWith('content://')) {
        setTimeout(() => onComplete?.(), 1500);
        return;
      }
      const { sound } = await Audio.Sound.createAsync(
        { uri: uriOrBase64 },
        { shouldPlay: true }
      );
      this.activeSound = sound;
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          onComplete?.();
        }
      });
    } catch (err) {
      Logger.debug('OpusVoiceService', 'Audio playback fallback', err);
      setTimeout(() => onComplete?.(), 1500);
    }
  }

  private normalizeWaveform(samples: number[], targetBars: number): number[] {
    if (samples.length === 0) {
      return Array.from({ length: targetBars }, (_, idx) =>
        Number((0.25 + 0.55 * Math.abs(Math.sin(idx * 0.7))).toFixed(2))
      );
    }
    const bars: number[] = [];
    const step = samples.length / targetBars;
    for (let i = 0; i < targetBars; i += 1) {
      const sample = samples[Math.min(samples.length - 1, Math.floor(i * step))];
      bars.push(sample);
    }
    return bars;
  }
}

export const OpusVoiceService = new OpusVoiceServiceImpl();
