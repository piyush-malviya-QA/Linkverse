import React from 'react';
import {
  Dialog,
  Text as PaperText,
  Button,
  Portal,
  useTheme
} from 'react-native-paper';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

interface CustomDialogProps {
  visible: boolean;
  onDismiss: () => void;
  title: string;
  content: string;
  type?: 'info' | 'success' | 'error' | 'warning' | 'confirm';
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

export const CustomDialog: React.FC<CustomDialogProps> = ({
  visible,
  onDismiss,
  title,
  content,
  type = 'info',
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
}) => {
  const { t } = useTranslation();
  const theme = useTheme();

  const getIconName = () => {
    switch (type) {
      case 'success':
        return 'check-circle';
      case 'error':
        return 'alert-circle';
      case 'warning':
        return 'alert';
      case 'confirm':
        return 'help-circle';
      default:
        return 'information';
    }
  };

  const getIconColor = () => {
    switch (type) {
      case 'success':
        return '#4CAF50';
      case 'error':
        return theme.colors.error;
      case 'warning':
        return '#FF9800';
      case 'confirm':
        return theme.colors.primary;
      default:
        return theme.colors.primary;
    }
  };

  const handleConfirm = () => {
    if (onConfirm) {
      onConfirm();
    }
    onDismiss();
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
    onDismiss();
  };

  return (
    <Portal>
      <Dialog 
        visible={visible} 
        onDismiss={onDismiss}
        style={[styles.dialog, { backgroundColor: theme.colors.surface }]}
      >
        <Dialog.Icon icon={getIconName()} color={getIconColor()} size={48} />
        
        <Dialog.Title style={[styles.title, { color: theme.colors.onSurface }]}>
          {title}
        </Dialog.Title>
        
        <Dialog.Content>
          <PaperText 
            variant="bodyMedium" 
            style={[styles.content, { color: theme.colors.onSurfaceVariant }]}
          >
            {content}
          </PaperText>
        </Dialog.Content>
        
        <Dialog.Actions style={styles.actions}>
          {type === 'confirm' && (
            <Button 
              mode="outlined" 
              onPress={handleCancel}
              style={styles.button}
            >
              {cancelText ?? t('common.cancel')}
            </Button>
          )}
          <Button 
            mode="contained" 
            onPress={handleConfirm}
            style={styles.button}
            buttonColor={type === 'error' ? theme.colors.error : theme.colors.primary}
          >
            {confirmText ?? t('common.ok')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 16,
    elevation: 8,
  },
  title: {
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 8,
  },
  content: {
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  actions: {
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 12,
  },
  button: {
    minWidth: 100,
  },
});

export default CustomDialog;
