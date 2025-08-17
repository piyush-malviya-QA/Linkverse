import React from 'react';
import { Snackbar, useTheme } from 'react-native-paper';
import { StyleSheet } from 'react-native';

interface CustomSnackbarProps {
  visible: boolean;
  onDismiss: () => void;
  message: string;
  type?: 'info' | 'success' | 'error' | 'warning';
  action?: {
    label: string;
    onPress: () => void;
  };
  duration?: number;
}

export const CustomSnackbar: React.FC<CustomSnackbarProps> = ({
  visible,
  onDismiss,
  message,
  type = 'info',
  action,
  duration = 4000,
}) => {
  const theme = useTheme();

  const getBackgroundColor = () => {
    switch (type) {
      case 'success':
        return '#4CAF50';
      case 'error':
        return theme.colors.error;
      case 'warning':
        return '#FF9800';
      default:
        return theme.colors.inverseSurface;
    }
  };

  const getTextColor = () => {
    switch (type) {
      case 'success':
      case 'error':
      case 'warning':
        return '#FFFFFF';
      default:
        return theme.colors.inverseOnSurface;
    }
  };

  const getIconName = () => {
    switch (type) {
      case 'success':
        return 'check-circle';
      case 'error':
        return 'alert-circle';
      case 'warning':
        return 'alert';
      default:
        return 'information';
    }
  };

  return (
    <Snackbar
      visible={visible}
      onDismiss={onDismiss}
      duration={duration}
      style={[
        styles.snackbar,
        { backgroundColor: getBackgroundColor() }
      ]}
      action={action ? {
        label: action.label,
        onPress: action.onPress,
        textColor: getTextColor(),
      } : undefined}
    >
      {message}
    </Snackbar>
  );
};

const styles = StyleSheet.create({
  snackbar: {
    marginBottom: 80, // Account for bottom tab bar
    marginHorizontal: 16,
    borderRadius: 12,
    elevation: 6,
  },
});

export default CustomSnackbar;
