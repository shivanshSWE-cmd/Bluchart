import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MeshSosScreen } from '@/screens/MeshSosScreen';
import { ProfileSettingsScreen } from '@/screens/ProfileSettingsScreen';
import { RadarHomeScreen } from '@/screens/RadarHomeScreen';
import { useTheme } from '@/theme/ThemeProvider';

export type MainTabsParamList = {
  RadarHome: undefined;
  MeshSOS: undefined;
  ProfileSettings: undefined;
};

const Tab = createBottomTabNavigator<MainTabsParamList>();

export const MainTabs: React.FC = () => {
  const { colors, typography } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.bg.elevated,
          borderTopColor: colors.border.subtle,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.accent.primary,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarLabelStyle: {
          ...typography.monoBold,
          fontSize: 11,
        },
      }}
    >
      <Tab.Screen
        name="RadarHome"
        component={RadarHomeScreen}
        options={{
          tabBarLabel: 'SONAR',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>◎</Text>,
        }}
      />
      <Tab.Screen
        name="MeshSOS"
        component={MeshSosScreen}
        options={{
          tabBarLabel: 'MESH / SOS',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⛨</Text>,
        }}
      />
      <Tab.Screen
        name="ProfileSettings"
        component={ProfileSettingsScreen}
        options={{
          tabBarLabel: 'NODE',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>⚙</Text>,
        }}
      />
    </Tab.Navigator>
  );
};
