import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';
import { Platform } from 'react-native';

// Font family constants (files already bundled; new Google Fonts loaded separately)
export const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
export const DISP = 'System'; // will be replaced by Bricolage Grotesque once fonts load
export const UI   = 'System';

// ── Dark palette ("Midnight Atelier") ─────────────────────────────────────
export const DARK = {
  // Surfaces
  canvas:   '#08070D',
  screen:   '#0D0B14',
  surface:  '#15121F',
  surface2: '#1C1729',
  surface3: '#241D35',
  hairline: 'rgba(255,255,255,0.07)',
  hairlineStrong: 'rgba(255,255,255,0.12)',

  // Ink
  ink:  '#F0EDF8',
  ink2: '#9C95B5',
  ink3: '#615A7C',

  // Brand
  violet:       '#8B5CF6',
  violetBright: '#A78BFA',
  violetDeep:   '#7C3AED',

  // Status
  alive: '#34D399',
  dead:  '#F8717A',
  warn:  '#FBBF24',

  // Gradient stops (use with LinearGradient colors prop)
  gradStart: '#7C3AED',
  gradEnd:   '#A855F7',
};

// ── Light palette ("Daylight") ─────────────────────────────────────────────
export const LIGHT = {
  canvas:   '#EFEDF6',
  screen:   '#FBFAFE',
  surface:  '#FFFFFF',
  surface2: '#F2EFF9',
  surface3: '#E9E4F6',
  hairline: 'rgba(28,18,56,0.08)',
  hairlineStrong: 'rgba(28,18,56,0.15)',

  ink:  '#1C1532',
  ink2: '#5E5679',
  ink3: '#9089AA',

  violet:       '#7C3AED',
  violetBright: '#7C3AED',
  violetDeep:   '#6D28D9',

  alive: '#0E9F6E',
  dead:  '#E0344A',
  warn:  '#B45309',

  gradStart: '#7C3AED',
  gradEnd:   '#A855F7',
};

export type Theme = typeof DARK;

// ── N = DARK palette (all existing N.xxx imports stay dark by default) ────
export const N = DARK;

// ── Gradient arrays for LinearGradient colors prop ────────────────────────
export const GRAD      = ['#7C3AED', '#A855F7'] as const;
export const GRAD_SOFT = ['rgba(124,58,237,0.22)', 'rgba(168,85,247,0.10)'] as const;

// ── Letter-favicon gradients (v1–v6 matching mockup) ─────────────────────
export const LETTER_GRADIENTS: [string, string][] = [
  ['#7C3AED', '#A855F7'], // v1 violet
  ['#0EA5E9', '#6366F1'], // v2 blue-indigo
  ['#F59E0B', '#EF4444'], // v3 amber-red
  ['#10B981', '#0EA5E9'], // v4 green-blue
  ['#EC4899', '#8B5CF6'], // v5 pink-violet
  ['#64748B', '#334155'], // v6 slate
];

export function letterGradient(input: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = input.charCodeAt(i) + ((hash << 5) - hash);
  }
  return LETTER_GRADIENTS[Math.abs(hash) % LETTER_GRADIENTS.length];
}

// ── Tag colors ────────────────────────────────────────────────────────────
export const TAG_COLORS: Record<string, { bg: string; fg: string }> = {
  design:       { bg: 'rgba(14,165,233,0.15)',  fg: '#7DD3FC' },
  teardown:     { bg: 'rgba(139,92,246,0.15)',  fg: '#A78BFA' },
  figma:        { bg: 'rgba(245,158,11,0.15)',  fg: '#FCD34D' },
  tools:        { bg: 'rgba(139,92,246,0.15)',  fg: '#A78BFA' },
  api:          { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
  devops:       { bg: 'rgba(52,211,153,0.12)',  fg: '#34D399' },
  docs:         { bg: 'rgba(14,165,233,0.15)',  fg: '#7DD3FC' },
  snippet:      { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
  ai:           { bg: 'rgba(139,92,246,0.15)',  fg: '#A78BFA' },
  prompts:      { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
  craft:        { bg: 'rgba(245,158,11,0.15)',  fg: '#FCD34D' },
  longread:     { bg: 'rgba(14,165,233,0.15)',  fg: '#7DD3FC' },
  essay:        { bg: 'rgba(139,92,246,0.15)',  fg: '#A78BFA' },
  ml:           { bg: 'rgba(52,211,153,0.12)',  fg: '#34D399' },
  research:     { bg: 'rgba(14,165,233,0.15)',  fg: '#7DD3FC' },
  reference:    { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
  video:        { bg: 'rgba(251,191,36,0.12)',  fg: '#FBBF24' },
  'case-study': { bg: 'rgba(139,92,246,0.15)',  fg: '#A78BFA' },
  tokens:       { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' },
};

export function tagColor(t: string) {
  return TAG_COLORS[t] || { bg: 'rgba(255,255,255,0.07)', fg: '#9C95B5' };
}

// ── Legacy letterColor kept for any un-migrated call sites ────────────────
export function letterColor(input: string) {
  const [bg, fg] = letterGradient(input);
  return { bg, fg };
}

// ── React Native Paper themes ─────────────────────────────────────────────
export const darkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#A78BFA',
    primaryContainer: '#241D35',
    secondary: '#9C95B5',
    secondaryContainer: '#1C1729',
    surface: '#15121F',
    surfaceVariant: '#1C1729',
    onSurface: '#F0EDF8',
    onSurfaceVariant: '#9C95B5',
    outline: 'rgba(255,255,255,0.07)',
    background: '#08070D',
    error: '#F8717A',
    errorContainer: '#3B0A0D',
  },
};

export const lightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#7C3AED',
    primaryContainer: '#E9E4F6',
    secondary: '#5E5679',
    secondaryContainer: '#F2EFF9',
    surface: '#FFFFFF',
    surfaceVariant: '#F2EFF9',
    onSurface: '#1C1532',
    onSurfaceVariant: '#5E5679',
    outline: 'rgba(28,18,56,0.08)',
    background: '#EFEDF6',
    error: '#E0344A',
    errorContainer: '#FEE2E2',
  },
};

export const material3Colors = {
  light: lightTheme.colors,
  dark: darkTheme.colors,
};

export const bottomNavigationStyles = {
  dark: {
    backgroundColor: '#0D0B14',
    activeColor: '#A78BFA',
    inactiveColor: '#615A7C',
    activeIndicatorColor: 'rgba(124,58,237,0.15)',
    shadowColor: 'rgba(0,0,0,0.5)',
  },
  light: {
    backgroundColor: '#FBFAFE',
    activeColor: '#7C3AED',
    inactiveColor: '#9089AA',
    activeIndicatorColor: 'rgba(124,58,237,0.1)',
    shadowColor: 'rgba(28,18,56,0.08)',
  },
};

export const materialBottomBarStyles = {
  elevation: 2,
  shadowOffset: { width: 0, height: -1 },
  shadowOpacity: 0.08,
  shadowRadius: 4,
  height: 82,
  paddingBottom: 24,
  paddingTop: 8,
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
  borderTopWidth: 1,
  borderTopColor: 'rgba(255,255,255,0.07)',
};
