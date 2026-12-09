import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { KeychainIdentityService } from '@/services/crypto/KeychainIdentityService';
import { DatabaseService } from '@/services/storage/DatabaseService';
import type { ThemeMode } from '@/theme/tokens';
import type { LocalIdentity } from '@/types/peer.types';

interface SettingsState {
  identity: LocalIdentity | null;
  onboardingComplete: boolean;
  permissionsGranted: boolean;
  themeMode: ThemeMode;
  meshRelayTtl: number; // 1..5
  maxAutoAcceptFileMb: number;
  batterySaverMode: boolean;

  setIdentity: (identity: LocalIdentity) => void;
  setOnboardingComplete: (done: boolean) => void;
  setPermissionsGranted: (granted: boolean) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setMeshRelayTtl: (ttl: number) => void;
  setMaxAutoAcceptFileMb: (mb: number) => void;
  setBatterySaverMode: (enabled: boolean) => void;
  hydrateIdentity: () => Promise<void>;
  wipeAllLocalData: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>()(
  immer((set) => ({
    identity: null,
    onboardingComplete: false,
    permissionsGranted: false,
    themeMode: 'dark',
    meshRelayTtl: 3,
    maxAutoAcceptFileMb: 2,
    batterySaverMode: false,

    setIdentity: (identity) =>
      set((state) => {
        state.identity = identity;
      }),

    setOnboardingComplete: (done) =>
      set((state) => {
        state.onboardingComplete = done;
      }),

    setPermissionsGranted: (granted) =>
      set((state) => {
        state.permissionsGranted = granted;
      }),

    setThemeMode: (mode) =>
      set((state) => {
        state.themeMode = mode;
      }),

    setMeshRelayTtl: (ttl) => {
      const clamped = Math.max(1, Math.min(5, ttl));
      DualRadioRouter.setDefaultTtl(clamped);
      set((state) => {
        state.meshRelayTtl = clamped;
      });
    },

    setMaxAutoAcceptFileMb: (mb) =>
      set((state) => {
        state.maxAutoAcceptFileMb = Math.max(0, Math.min(5, mb));
      }),

    setBatterySaverMode: (enabled) =>
      set((state) => {
        state.batterySaverMode = enabled;
      }),

    hydrateIdentity: async () => {
      const profile = await KeychainIdentityService.getIdentityProfile();
      if (profile) {
        set((state) => {
          state.identity = profile;
          state.onboardingComplete = true;
        });
      }
    },

    wipeAllLocalData: async () => {
      await DatabaseService.wipeDatabase();
      await KeychainIdentityService.resetIdentity();
      set((state) => {
        state.identity = null;
        state.onboardingComplete = false;
      });
    },
  }))
);
