import { Platform, type TextStyle } from 'react-native';

export const FONT_FAMILIES = {
  uiMedium: Platform.select({
    android: 'PlusJakartaSans-Medium',
    ios: 'PlusJakartaSans-Medium',
    default: 'System',
  }),
  uiSemiBold: Platform.select({
    android: 'PlusJakartaSans-SemiBold',
    ios: 'PlusJakartaSans-SemiBold',
    default: 'System',
  }),
  uiBold: Platform.select({
    android: 'PlusJakartaSans-Bold',
    ios: 'PlusJakartaSans-Bold',
    default: 'System',
  }),
  monoRegular: Platform.select({
    android: 'JetBrainsMono-Regular',
    ios: 'JetBrainsMono-Regular',
    default: 'monospace',
  }),
  monoSemiBold: Platform.select({
    android: 'JetBrainsMono-SemiBold',
    ios: 'JetBrainsMono-SemiBold',
    default: 'monospace',
  }),
} as const;

export const TYPOGRAPHY: Record<string, TextStyle> = {
  h1: {
    fontFamily: FONT_FAMILIES.uiBold,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  h2: {
    fontFamily: FONT_FAMILIES.uiBold,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  title: {
    fontFamily: FONT_FAMILIES.uiSemiBold,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  body: {
    fontFamily: FONT_FAMILIES.uiMedium,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
  },
  caption: {
    fontFamily: FONT_FAMILIES.uiMedium,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  mono: {
    fontFamily: FONT_FAMILIES.monoRegular,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
  },
  monoBold: {
    fontFamily: FONT_FAMILIES.monoSemiBold,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
};
