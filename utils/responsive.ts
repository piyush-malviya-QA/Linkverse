import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMemo } from 'react';

const DESIGN_WIDTH = 375;

type Breakpoint = 'small' | 'medium' | 'large';

export function useSafeInsets() {
  const insets = useSafeAreaInsets();
  return {
    top: insets.top,
    bottom: insets.bottom || 0,
    left: insets.left,
    right: insets.right,
  };
}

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