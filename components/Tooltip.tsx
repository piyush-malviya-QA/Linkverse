import React, { useState, useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableWithoutFeedback, View, ViewStyle } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  style?: ViewStyle;
}

export function Tooltip({ content, children, style }: TooltipProps) {
  const [visible, setVisible] = useState(false);
  const T = useTheme();

  const styles = useMemo(() => StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 40,
    },
    tooltip: {
      backgroundColor: T.surface3,
      borderRadius: 12,
      padding: 16,
      maxWidth: 280,
    },
    tooltipText: {
      color: T.ink,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
    },
  }), [T]);

  const handleLongPress = () => {
    setVisible(true);
    setTimeout(() => setVisible(false), 2000);
  };

  return (
    <>
      <Pressable
        onLongPress={handleLongPress}
        delayLongPress={500}
        android_ripple={null}
        style={style ?? { alignSelf: 'flex-start', width: '100%' }}
      >
        {children}
      </Pressable>
      <Modal visible={visible} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={() => setVisible(false)}>
          <View style={styles.overlay}>
            <View style={styles.tooltip}>
              <Text style={styles.tooltipText}>{content}</Text>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </>
  );
}
