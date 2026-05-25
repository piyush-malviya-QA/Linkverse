import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';
import { Platform } from 'react-native';
export const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

// ─── New Light UI Palette (from prototype) ────────────────────────────────
// Surfaces
const bg = '#FAFAFA';
const canvas = '#FFFFFF';
const panel = '#F7F7F8';
const panel2 = '#F1F1F2';
const hover = '#F4F4F5';
const selected = '#EEF2FF';

// Borders
const line = '#ECECEE';
const line2 = '#E4E4E7';
const lineStrong = '#D4D4D8';

// Text
const text = '#18181B';
const text2 = '#3F3F46';
const muted = '#71717A';
const faint = '#A1A1AA';

// Accent
const accent = '#5E6AD2';
const accent2 = '#4E5BC7';
const accentSoft = '#EEF0FB';
const accentText = '#3D49B0';

// Status
const green = '#16A34A';
const greenSoft = '#DCFCE7';
const red = '#DC2626';
const redSoft = '#FEE2E2';
const amber = '#D97706';
const amberSoft = '#FEF3C7';
const blue = '#2563EB';
const blueSoft = '#DBEAFE';
const purple = '#7C3AED';
const purpleSoft = '#EDE9FE';
const pink = '#DB2777';
const pinkSoft = '#FCE7F3';
const orange = '#EA580C';
const orangeSoft = '#FFEDD5';

// ─── Design Tokens ────────────────────────────────────────────────────────
export const N = {
  // Surfaces
  bg: canvas,
  canvas,
  panel,
  panel2,
  hover,
  selected,
  surface: bg,

  // Borders
  rule: line,
  line,
  line2,
  lineStrong,
  ruleStrong: lineStrong,

  // Text
  ink: text,
  text,
  text2,
  inkMuted: muted,
  muted,
  inkFaint: faint,
  faint,

  // Accent
  accent,
  accent2,
  accentSoft,
  accentText,

  // Status
  green,
  greenSoft,
  red,
  redSoft,
  amber,
  amberSoft,
  blue,
  blueSoft,
  purple,
  purpleSoft,
  pink,
  pinkSoft,
  orange,
  orangeSoft,

  // Legacy / convenience aliases (for gradual migration)
  tagBlue: blueSoft,
  tagBlueText: '#1E40AF',
  tagGreen: greenSoft,
  tagGreenText: '#166534',
  tagPurple: purpleSoft,
  tagPurpleText: '#5B21B6',
  tagOrange: orangeSoft,
  tagOrangeText: '#9A3412',
  tagPink: pinkSoft,
  tagPinkText: '#9D174D',
  tagAmber: amberSoft,
  tagAmberText: '#92400E',
  tagRed: redSoft,
  tagRedText: '#991B1B',
  tagGray: panel2,
  tagGrayText: text2,
  pinYellow: amberSoft,
  pinYellowText: amber,
  archive: muted,
  danger: red,
  success: green,
  warning: amber,

  // Buttons
  btnPrimary: accent,
  btnPrimaryDisabled: '#B0C4DE',
  btnSecondary: accent2,
  btnSecondaryDisabled: '#C8CEEC',
  btnTertiary: accent,
  btnTertiaryDisabled: '#C8CEEC',
  btnDisabledBg: panel2,
  btnDisabledText: faint,
};

// ─── Tag color helper ─────────────────────────────────────────────────────
export const TAG_COLORS: Record<string, { bg: string; fg: string }> = {
  design: { bg: N.blueSoft, fg: N.tagBlueText },
  teardown: { bg: N.purpleSoft, fg: N.tagPurpleText },
  figma: { bg: N.orangeSoft, fg: N.tagOrangeText },
  tools: { bg: N.purpleSoft, fg: N.tagPurpleText },
  api: { bg: N.tagGray, fg: N.tagGrayText },
  devops: { bg: N.greenSoft, fg: N.tagGreenText },
  docs: { bg: N.blueSoft, fg: N.tagBlueText },
  snippet: { bg: N.tagGray, fg: N.tagGrayText },
  ai: { bg: N.purpleSoft, fg: N.tagPurpleText },
  prompts: { bg: N.tagGray, fg: N.tagGrayText },
  craft: { bg: N.orangeSoft, fg: N.tagOrangeText },
  longread: { bg: N.blueSoft, fg: N.tagBlueText },
  essay: { bg: N.purpleSoft, fg: N.tagPurpleText },
  ml: { bg: N.greenSoft, fg: N.tagGreenText },
  research: { bg: N.blueSoft, fg: N.tagBlueText },
  reference: { bg: N.tagGray, fg: N.tagGrayText },
  video: { bg: N.amberSoft, fg: N.tagAmberText },
  'case-study': { bg: N.purpleSoft, fg: N.tagPurpleText },
  tokens: { bg: N.tagGray, fg: N.tagGrayText },
};

export function tagColor(t: string) {
  return TAG_COLORS[t] || { bg: N.panel2, fg: N.muted };
}

// ─── Favicon / letter color helper ────────────────────────────────────────
const LETTER_COLORS = [
  { bg: N.blueSoft, fg: N.blue },
  { bg: N.greenSoft, fg: N.green },
  { bg: N.purpleSoft, fg: N.purple },
  { bg: N.orangeSoft, fg: N.orange },
  { bg: N.pinkSoft, fg: N.pink },
  { bg: N.amberSoft, fg: N.amber },
  { bg: N.redSoft, fg: N.red },
];

export function letterColor(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = input.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % LETTER_COLORS.length;
  return LETTER_COLORS[idx];
}

// ─── React Native Paper themes ────────────────────────────────────────────
export const lightTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: accent,
    primaryContainer: accentSoft,
    secondary: muted,
    secondaryContainer: panel,
    surface: canvas,
    surfaceVariant: panel,
    onSurface: text,
    onSurfaceVariant: muted,
    outline: line,
    background: bg,
    error: red,
    errorContainer: redSoft,
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#7B8AF7',
    primaryContainer: '#1E2140',
    secondary: '#A1A1AA',
    secondaryContainer: '#232325',
    surface: '#1C1C1E',
    surfaceVariant: '#2C2C2E',
    onSurface: '#F4F4F5',
    onSurfaceVariant: '#A1A1AA',
    outline: '#3F3F46',
    background: '#0C0C0E',
    error: '#F87171',
    errorContainer: '#450A0A',
  },
};

export const material3Colors = {
  light: lightTheme.colors,
  dark: darkTheme.colors,
};

export const bottomNavigationStyles = {
  light: {
    backgroundColor: canvas,
    activeColor: accent,
    inactiveColor: faint,
    activeIndicatorColor: accentSoft,
    shadowColor: line,
  },
  dark: {
    backgroundColor: '#1C1C1E',
    activeColor: '#7B8AF7',
    inactiveColor: '#636366',
    activeIndicatorColor: '#1E2140',
    shadowColor: 'rgba(0,0,0,0.3)',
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
  borderTopColor: line,
};
