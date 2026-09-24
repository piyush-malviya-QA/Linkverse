import { useEffect, useRef } from 'react';
import { Animated, DimensionValue, View } from 'react-native';
import { useTheme } from '../hooks/useTheme';

function useShimmerOpacity() {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
}

/** A single pulsing placeholder bar, e.g. for a title still being fetched. */
export function ShimmerLine({ width, height }: { width: DimensionValue; height: number }) {
  const T = useTheme();
  const opacity = useShimmerOpacity();

  return (
    <Animated.View
      style={{ width, height, borderRadius: 4, backgroundColor: T.hairlineStrong, opacity }}
    />
  );
}

export function PreviewCardSkeleton() {
  const T = useTheme();
  const opacity = useShimmerOpacity();

  return (
    <View
      style={{
        marginBottom: 18,
        borderWidth: 1.5,
        borderColor: T.hairlineStrong,
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: T.surface,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 10,
      }}
    >
      <Animated.View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          backgroundColor: T.hairlineStrong,
          opacity,
        }}
      />
      <View style={{ flex: 1, gap: 6 }}>
        <ShimmerLine height={10} width="40%" />
        <ShimmerLine height={13} width="75%" />
      </View>
    </View>
  );
}
