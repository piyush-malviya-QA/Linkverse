import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
  ReduceMotion,
} from 'react-native-reanimated';

interface Props {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  sheetStyle?: ViewStyle;
  /** @deprecated Backdrop dimming was removed; sheets no longer render a scrim. Kept so existing call sites don't break. */
  backdropOpacity?: number;
  animationType?: 'slide' | 'fade' | 'none';
}

const SPRING_CONFIG = {
  damping: 30,
  stiffness: 300,
  mass: 0.8,
  reduceMotion: ReduceMotion.System,
};

export function SwipeableSheet({
  visible,
  onClose,
  children,
  sheetStyle,
  animationType = 'slide',
}: Props) {
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      translateY.value = 0;
    }
  }, [visible, translateY]);

  const panGesture = Gesture.Pan()
    .activeOffsetY(10)
    .failOffsetX(40)
    .onUpdate((e) => {
      translateY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 100 || e.velocityY > 800) {
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, SPRING_CONFIG);
      }
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType={animationType}
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.overlay}
        onPress={onClose}
      >
        <GestureDetector gesture={panGesture}>
          <Animated.View style={[sheetStyle, animatedStyle]} onStartShouldSetResponder={() => true}>
            {children}
          </Animated.View>
        </GestureDetector>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    // No backdrop scrim by design — the sheet floats over the screen without dimming it.
    backgroundColor: 'transparent',
  },
});
