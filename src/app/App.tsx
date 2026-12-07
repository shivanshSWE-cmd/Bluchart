import 'react-native-get-random-values';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { RootNavigator } from '@/navigation/RootNavigator';
import { DatabaseService } from '@/services/storage/DatabaseService';
import { useChatStore } from '@/stores/useChatStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

const BootstrapGate: React.FC = () => {
  const { colors, mode, typography } = useTheme();
  const hydrateIdentity = useSettingsStore((s) => s.hydrateIdentity);
  const hydratePeersFromDb = usePeerStore((s) => s.hydratePeersFromDb);
  const hydrateChatsFromDb = useChatStore((s) => s.hydrateChatsFromDb);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      await DatabaseService.initialize();
      await Promise.all([hydrateIdentity(), hydratePeersFromDb(), hydrateChatsFromDb()]);
      if (mounted) {
        setReady(true);
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, [hydrateIdentity, hydratePeersFromDb, hydrateChatsFromDb]);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {ready ? (
        <RootNavigator />
      ) : (
        <View style={styles.splash}>
          <ActivityIndicator size="large" color={colors.accent.primary} />
          <Text style={[typography.monoBold, { color: colors.accent.primary, marginTop: 14 }]}>
            INITIALIZING WAL SQLITE &amp; X25519 KEYCHAIN...
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
};

export const App: React.FC = () => {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <BootstrapGate />
      </ThemeProvider>
    </SafeAreaProvider>
  );
};

export default App;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
