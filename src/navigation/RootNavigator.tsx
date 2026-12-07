import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ChatRoomScreen } from '@/screens/ChatRoomScreen';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { MainTabs } from './MainTabs';
import { OnboardingStack } from './OnboardingStack';

export type RootStackParamList = {
  OnboardingFlow: undefined;
  MainTabs: undefined;
  ChatRoom: {
    chatId: string;
    peerNodeId?: string;
    title: string;
    isGroup: boolean;
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const onboardingComplete = useSettingsStore((s) => s.onboardingComplete);

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!onboardingComplete ? (
          <Stack.Screen name="OnboardingFlow" component={OnboardingStack} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
