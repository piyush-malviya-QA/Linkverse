import React, { useState } from 'react';
import { View, Image, Share, StyleSheet, useColorScheme } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Card, Text as PaperText, Chip, IconButton, Surface } from 'react-native-paper';
import { Link } from '../interfaces/interfaces';
import { lightTheme, darkTheme } from '../constants/theme';
import { CustomDialog } from './CustomDialog';
import { CustomSnackbar } from './CustomSnackbar';
import { getPlatform } from '../utils/getPlatform';

interface LinkCardProps {
  link: Link;
  onDelete: (id: string) => void;
  onSelect?: (id: string) => void;
}

export const LinkCard: React.FC<LinkCardProps> = ({ link, onDelete, onSelect }) => {
  const [deleteDialogVisible, setDeleteDialogVisible] = useState(false);
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarType, setSnackbarType] = useState<'info' | 'success' | 'error' | 'warning'>('info');
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? darkTheme : lightTheme;

  const showSnackbar = (message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    setSnackbarMessage(message);
    setSnackbarType(type);
    setSnackbarVisible(true);
  };

  const platformInfo = link.platform ? getPlatform(link.url) : null;

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(link.url);
      showSnackbar('Link copied to clipboard', 'success');
    } catch {
      showSnackbar('Failed to copy link', 'error');
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({ message: `${link.title}\n${link.url}`, title: link.title });
    } catch { /* silent */ }
  };

  const handleOpenLink = async () => {
    try {
      if (link.url) await Linking.openURL(link.url);
    } catch {
      showSnackbar('Unable to open the link', 'error');
    }
  };

  const handleCardPress = () => {
    if (onSelect) onSelect(link.id);
    else router.push(`/links/${link.id}`);
  };

  const getThumbnail = () => {
    if (link.image) return { uri: link.image };
    return { uri: `https://icons.duckduckgo.com/ip3/${link.domain}.ico` };
  };

  return (
    <>
      <Card
        style={[styles.card, { backgroundColor: theme.colors.surface }]}
        onPress={handleCardPress}
        elevation={2}
      >
        <Card.Content style={styles.cardContent}>
          <View style={styles.mainContent}>
            <Surface style={[styles.thumbnailContainer, { backgroundColor: theme.colors.surfaceVariant }]} elevation={1}>
              <Image source={getThumbnail()} style={styles.thumbnail} resizeMode="cover" />
            </Surface>

            <View style={styles.contentContainer}>
              <PaperText variant="titleMedium" style={[styles.title, { color: theme.colors.onSurface }]} numberOfLines={2}>
                {link.title}
              </PaperText>
              <Chip
                icon={platformInfo?.icon ?? 'web'}
                mode="outlined"
                style={[styles.domainChip, { backgroundColor: theme.colors.primaryContainer }]}
                textStyle={[styles.domainText, { color: theme.colors.onPrimaryContainer }]}
                compact
              >
                {link.platform ?? link.domain}
              </Chip>
              {(link.status ?? 'unknown') === 'dead' && (
                <Chip
                  icon="link-off"
                  mode="flat"
                  style={[styles.deadChip, { backgroundColor: theme.colors.errorContainer }]}
                  textStyle={[styles.deadChipText, { color: theme.colors.onErrorContainer }]}
                  compact
                >
                  Dead link
                </Chip>
              )}
            </View>
          </View>

          <Surface style={[styles.bottomContainer, { backgroundColor: theme.colors.surfaceVariant }]} elevation={0}>
            <Chip
              icon="calendar"
              mode="outlined"
              style={[styles.dateChip, { backgroundColor: theme.colors.surface }]}
              textStyle={[styles.dateText, { color: theme.colors.onSurface }]}
              compact
            >
              {formatDate(link.createdAt)}
            </Chip>
            <View style={styles.actionsContainer}>
              <IconButton icon="content-copy" iconColor={theme.colors.onSurfaceVariant} size={20} onPress={handleCopy} style={styles.actionButton} />
              <IconButton icon="share" iconColor={theme.colors.onSurfaceVariant} size={20} onPress={handleShare} style={styles.actionButton} />
              <IconButton icon="open-in-new" iconColor={theme.colors.onSurfaceVariant} size={20} onPress={handleOpenLink} style={styles.actionButton} />
              <IconButton icon="delete-outline" iconColor={theme.colors.onSurfaceVariant} size={20} onPress={() => setDeleteDialogVisible(true)} style={styles.actionButton} />
            </View>
          </Surface>
        </Card.Content>
      </Card>

      <CustomDialog
        visible={deleteDialogVisible}
        title="Delete Link"
        content="Are you sure you want to delete this link?"
        type="confirm"
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={() => { onDelete(link.id); setDeleteDialogVisible(false); showSnackbar('Link deleted', 'success'); }}
        onCancel={() => setDeleteDialogVisible(false)}
        onDismiss={() => setDeleteDialogVisible(false)}
      />
      <CustomSnackbar
        visible={snackbarVisible}
        message={snackbarMessage}
        type={snackbarType}
        onDismiss={() => setSnackbarVisible(false)}
        duration={2000}
      />
    </>
  );
};

const styles = StyleSheet.create({
  card: { marginBottom: 12, marginHorizontal: 8, borderRadius: 16 },
  cardContent: { padding: 16 },
  mainContent: { flexDirection: 'row', gap: 16, marginBottom: 16 },
  thumbnailContainer: { width: 120, height: 120, borderRadius: 12, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  thumbnail: { width: 120, height: 120 },
  contentContainer: { flex: 1, gap: 10, justifyContent: 'flex-start' },
  title: { lineHeight: 22, marginBottom: 2 },
  domainChip: { alignSelf: 'flex-start', height: 32 },
  domainText: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  deadChip: { alignSelf: 'flex-start', height: 28 },
  deadChipText: { fontSize: 11, fontWeight: '600', lineHeight: 14 },
  bottomContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  dateChip: { height: 32, elevation: 1 },
  dateText: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  actionsContainer: { flexDirection: 'row', gap: 4 },
  actionButton: { margin: 0 },
});

export default LinkCard;
