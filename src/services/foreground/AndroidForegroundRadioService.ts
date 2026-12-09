import { NativeModules, Platform } from 'react-native';
import { Logger } from '@/utils/logger';

interface BluchartRadioNativeModule {
  startRadioService(peerCount: number, sosActive: boolean): Promise<boolean>;
  updatePeerCount(peerCount: number, sosActive: boolean): Promise<boolean>;
  stopRadioService(): Promise<boolean>;
}

const getNativeRadioModule = (): BluchartRadioNativeModule | null => {
  if (Platform.OS !== 'android') {
    return null;
  }
  const mod = NativeModules.BluchartRadioModule as BluchartRadioNativeModule | undefined;
  return mod ?? null;
};

class AndroidForegroundRadioServiceImpl {
  private running = false;

  async start(peerCount = 0, sosActive = false): Promise<boolean> {
    const mod = getNativeRadioModule();
    if (!mod) {
      Logger.debug('AndroidForegroundRadioService', 'Native radio foreground service skipped on non-Android/dev host');
      this.running = true;
      return false;
    }
    try {
      const ok = await mod.startRadioService(peerCount, sosActive);
      this.running = ok;
      return ok;
    } catch (error) {
      Logger.error('AndroidForegroundRadioService', 'Failed to start foreground radio service', error);
      return false;
    }
  }

  async updateStatus(peerCount: number, sosActive: boolean): Promise<void> {
    if (!this.running) {
      return;
    }
    const mod = getNativeRadioModule();
    if (!mod) {
      return;
    }
    try {
      await mod.updatePeerCount(peerCount, sosActive);
    } catch (error) {
      Logger.warn('AndroidForegroundRadioService', 'Failed updating foreground notification', error);
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    const mod = getNativeRadioModule();
    if (!mod) {
      return;
    }
    try {
      await mod.stopRadioService();
    } catch (error) {
      Logger.warn('AndroidForegroundRadioService', 'Failed stopping foreground radio service', error);
    }
  }

  isRunning(): boolean {
    return this.running;
  }
}

export const AndroidForegroundRadioService = new AndroidForegroundRadioServiceImpl();
