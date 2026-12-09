import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import {
  OpusVoiceService,
  PTT_MAX_DURATION_MS,
  type RecordedVoiceNote,
} from '@/services/transfer/OpusVoiceService';

export const useVoiceRecorder = (onRecorded: (note: RecordedVoiceNote) => void) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeRef = useRef(false);

  const stopRecording = useCallback(async () => {
    if (!activeRef.current) {
      return;
    }
    activeRef.current = false;
    setIsRecording(false);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const note = await OpusVoiceService.stopRecording();
    setElapsedMs(0);
    onRecorded(note);
  }, [onRecorded]);

  const startRecording = useCallback(async () => {
    if (activeRef.current) {
      return;
    }
    activeRef.current = true;
    setIsRecording(true);
    setElapsedMs(0);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    await OpusVoiceService.startRecording();

    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const next = Date.now() - startedAt;
      setElapsedMs(next);
      if (next >= PTT_MAX_DURATION_MS) {
        void stopRecording();
      }
    }, 100);
  }, [stopRecording]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  return {
    isRecording,
    elapsedMs,
    startRecording,
    stopRecording,
  };
};
