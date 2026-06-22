import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { useTheme } from '../hooks/useTheme';

export function PreviewCardSkeleton() {
  const T = useTheme();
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

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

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
        <Animated.View
          style={{ height: 10, width: '40%', borderRadius: 4, backgroundColor: T.hairlineStrong, opacity }}
        />
        <Animated.View
          style={{ height: 13, width: '75%', borderRadius: 4, backgroundColor: T.hairlineStrong, opacity }}
        />
      </View>
    </View>
  );
}
