import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets, SafeAreaProvider } from 'react-native-safe-area-context';
import { useMemo, useState, useEffect } from 'react';

const DESIGN_WIDTH = 375;

type Breakpoint = 'small' | 'medium' | 'large';

const DEFAULT_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

export function useSafeInsets() {
  const insets = useSafeAreaInsets();
  return {
    top: insets.top || 0,
    bottom: insets.bottom || 0,
    left: insets.left || 0,
    right: insets.right || 0,
  };
}

export { SafeAreaProvider };

export function useScale() {
  const { width } = useWindowDimensions();
  return useMemo(() => {
    const factor = Math.min(width / DESIGN_WIDTH, 1.2);
    return (size: number) => Math.round(size * factor);
  }, [width]);
}

export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  if (width < 375) return 'small';
  if (width <= 414) return 'medium';
  return 'large';
}

export function useResponsiveSize() {
  const insets = useSafeInsets();
  const scale = useScale();
  const breakpoint = useBreakpoint();
  const isSmall = breakpoint === 'small';
  const isMedium = breakpoint === 'medium';
  const isLarge = breakpoint === 'large';

  return { insets, scale, breakpoint, isSmall, isMedium, isLarge };
}