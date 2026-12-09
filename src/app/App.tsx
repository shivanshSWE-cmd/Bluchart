import 'react-native-get-random-values';
import React, { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BluchartLogo } from '@/components/BluchartLogo';
import { RootNavigator } from '@/navigation/RootNavigator';
import { DatabaseService } from '@/services/storage/DatabaseService';
import { useChatStore } from '@/stores/useChatStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { Logger } from '@/utils/logger';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Unexpected runtime error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    Logger.error('AppErrorBoundary', `Caught render error: ${info.componentStack}`, error);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Bluchart Recovery</Text>
          <Text style={styles.errorText}>{this.state.errorMessage}</Text>
          <Pressable
            onPress={() => this.setState({ hasError: false, errorMessage: '' })}
            style={styles.retryBtn}
          >
            <Text style={styles.retryLabel}>Reload App</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const BootstrapGate: React.FC = () => {
  const { colors, mode, typography } = useTheme();
  const hydrateIdentity = useSettingsStore((s) => s.hydrateIdentity);
  const hydratePeersFromDb = usePeerStore((s) => s.hydratePeersFromDb);
  const hydrateChatsFromDb = useChatStore((s) => s.hydrateChatsFromDb);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        await DatabaseService.initialize();
        await Promise.allSettled([
          hydrateIdentity(),
          hydratePeersFromDb(),
          hydrateChatsFromDb(),
        ]);
      } catch (error) {
        Logger.error('BootstrapGate', 'Startup initialization error', error);
      } finally {
        if (mounted) {
          setReady(true);
        }
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, [hydrateIdentity, hydratePeersFromDb, hydrateChatsFromDb]);

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      {ready ? (
        <RootNavigator />
      ) : (
        <View style={styles.splash}>
          <BluchartLogo size={68} showWordmark />
          <ActivityIndicator
            size="small"
            color={colors.accent.secondary}
            style={{ marginTop: 24 }}
          />
          <Text style={[typography.mono, { color: colors.text.secondary, marginTop: 10 }]}>
            INITIALIZING OFFLINE ENCRYPTED RADIO...
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
};

export const App: React.FC = () => {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppErrorBoundary>
            <BootstrapGate />
          </AppErrorBoundary>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default App;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#070B14',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  errorTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '700',
  },
  errorText: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: '#2979FF',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryLabel: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
