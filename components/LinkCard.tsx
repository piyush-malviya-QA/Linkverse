import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Share,
  Dimensions,
  useColorScheme,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { 
  Card, 
  Text as PaperText, 
  Chip, 
  IconButton, 
  Surface,
  useTheme,
} from 'react-native-paper';
import { Link } from '../interfaces/interfaces';
import { lightTheme, darkTheme } from '../constants/theme';
import { CustomDialog } from './CustomDialog';
import { CustomSnackbar } from './CustomSnackbar';

interface LinkCardProps {
  link: Link;
  onFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onSelect?: (id: string) => void;
}

const { width } = Dimensions.get('window');

export const LinkCard: React.FC<LinkCardProps> = ({
  link,
  onFavorite,
  onDelete,
  onSelect,
}) => {
  const [isPressed, setIsPressed] = useState(false);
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

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleCopy = async (e?: any) => {
    try {
      await Clipboard.setStringAsync(link.url);
      showSnackbar('Link copied to clipboard', 'success');
    } catch (error) {
      showSnackbar('Failed to copy link', 'error');
    }
  };

  const handleShare = async (e?: any) => {
    try {
      await Share.share({
        message: `${link.title}\n${link.url}`,
        title: link.title,
      });
    } catch (error) {
      // Handle error silently
    }
  };

  const handleOpenLink = async (e?: any) => {
    try {
      if (link.url) {
        await Linking.openURL(link.url);
      }
    } catch (error) {
      showSnackbar('Unable to open the link', 'error');
    }
  };

  const handleFavorite = (e?: any) => {
    onFavorite(link.id);
  };

  const handleDelete = (e?: any) => {
    setDeleteDialogVisible(true);
  };

  const confirmDelete = () => {
    onDelete(link.id);
    setDeleteDialogVisible(false);
    showSnackbar('Link deleted successfully', 'success');
  };

  const handleCardPress = () => {
    if (onSelect) {
      onSelect(link.id);
    } else {
      router.push(`/links/${link.id}`);
    }
  };

  // Use new AI categorization fields, with fallbacks to old format
  const primaryCategory = link.primary_category || link.aiClassification?.category || link.category?.name || 'General';
  const secondaryCategory = link.secondary_category || link.aiClassification?.subcategory || 'General';
  
  // Get dynamic category colors based on Material 3 principles
  const getCategoryChipColors = (categoryName: string) => {
    const lowerCategory = categoryName.toLowerCase();
    
    switch (lowerCategory) {
      case 'design':
      case 'art':
        return {
          backgroundColor: '#F3E5F5', // Purple container
          textColor: '#4A148C', // Deep purple
        };
      case 'development':
      case 'programming':
      case 'code':
        return {
          backgroundColor: '#E8F5E8', // Green container
          textColor: '#1B5E20', // Dark green
        };
      case 'ai':
      case 'ai/ml':
      case 'machine learning':
        return {
          backgroundColor: '#E3F2FD', // Blue container
          textColor: '#0D47A1', // Dark blue
        };
      case 'education':
      case 'learning':
        return {
          backgroundColor: '#FFF3E0', // Orange container
          textColor: '#E65100', // Dark orange
        };
      case 'entertainment':
      case 'comedy':
      case 'music':
        return {
          backgroundColor: '#FCE4EC', // Pink container
          textColor: '#880E4F', // Dark pink
        };
      case 'news':
      case 'politics':
        return {
          backgroundColor: '#F1F8E9', // Light green container
          textColor: '#33691E', // Dark lime
        };
      case 'business':
      case 'finance':
        return {
          backgroundColor: '#FFF8E1', // Yellow container
          textColor: '#F57F17', // Dark yellow
        };
      case 'technology':
      case 'tech':
        return {
          backgroundColor: '#E0F2F1', // Teal container
          textColor: '#004D40', // Dark teal
        };
      default:
        return {
          backgroundColor: theme.colors.secondaryContainer,
          textColor: theme.colors.onSecondaryContainer,
        };
    }
  };

  const categoryColors = getCategoryChipColors(primaryCategory);
  const subcategoryColors = getCategoryChipColors(secondaryCategory);

  // Get thumbnail image
  const getThumbnail = () => {
    if (link.image) {
      // Add parameters to ensure square image if the original service supports it
      const imageUrl = link.image;
      if (imageUrl.includes('unsplash.com') || imageUrl.includes('images.unsplash.com')) {
        return { uri: `${imageUrl}?w=120&h=120&fit=crop&crop=center` };
      }
      return { uri: imageUrl };
    }
    // Fallback to a square placeholder
    return { uri: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=120&h=120&fit=crop&crop=center' };
  };

  return (
    <>
      <Card 
        style={[
          styles.card, 
          { backgroundColor: theme.colors.surface },
          isPressed && styles.cardPressed
        ]}
        onPress={handleCardPress}
        elevation={2}
      >
      <Card.Content style={styles.cardContent}>
        <View style={styles.mainContent}>
          {/* Thumbnail */}
          <Surface 
            style={[styles.thumbnailContainer, { backgroundColor: theme.colors.surfaceVariant }]} 
            elevation={1}
          >
            <Image
              source={getThumbnail()}
              style={styles.thumbnail}
              resizeMode="cover"
              onError={() => {
                // Handle image loading error
                console.log('Image failed to load');
              }}
            />
          </Surface>

          {/* Content */}
          <View style={styles.contentContainer}>
            {/* Title */}
            <PaperText 
              variant="titleMedium" 
              style={[styles.title, { color: theme.colors.onSurface }]}
              numberOfLines={2}
            >
              {link.title}
            </PaperText>

            {/* Domain Chip */}
            <Chip 
              icon="web"
              mode="outlined"
              style={[styles.domainChip, { backgroundColor: theme.colors.primaryContainer }]}
              textStyle={[styles.domainText, { color: theme.colors.onPrimaryContainer }]}
              compact
            >
              {link.domain}
            </Chip>

            {/* Categories */}
            <View style={styles.categoriesContainer}>
              <Chip 
                mode="outlined"
                style={[styles.categoryChip, { backgroundColor: categoryColors.backgroundColor }]}
                textStyle={[styles.categoryText, { color: categoryColors.textColor }]}
                compact
              >
                {primaryCategory}
              </Chip>
              {secondaryCategory !== 'General' && secondaryCategory !== primaryCategory && (
                <Chip 
                  mode="outlined"
                  style={[styles.subcategoryChip, { backgroundColor: subcategoryColors.backgroundColor }]}
                  textStyle={[styles.subcategoryText, { color: subcategoryColors.textColor }]}
                  compact
                >
                  {secondaryCategory}
                </Chip>
              )}
            </View>
          </View>
        </View>

        {/* Bottom Actions */}
        <Surface 
          style={[styles.bottomContainer, { backgroundColor: theme.colors.surfaceVariant }]} 
          elevation={0}
        >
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
            <IconButton
              icon={link.isFavorite ? 'heart' : 'heart-outline'}
              iconColor={link.isFavorite ? theme.colors.error : theme.colors.onSurfaceVariant}
              size={20}
              onPress={handleFavorite}
              style={styles.actionButton}
            />
            <IconButton
              icon="content-copy"
              iconColor={theme.colors.onSurfaceVariant}
              size={20}
              onPress={handleCopy}
              style={styles.actionButton}
            />
            <IconButton
              icon="share"
              iconColor={theme.colors.onSurfaceVariant}
              size={20}
              onPress={handleShare}
              style={styles.actionButton}
            />
            <IconButton
              icon="open-in-new"
              iconColor={theme.colors.onSurfaceVariant}
              size={20}
              onPress={handleOpenLink}
              style={styles.actionButton}
            />
            <IconButton
              icon="delete-outline"
              iconColor={theme.colors.onSurfaceVariant}
              size={20}
              onPress={handleDelete}
              style={styles.actionButton}
            />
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
        onConfirm={confirmDelete}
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
  card: {
    marginBottom: 12,
    marginHorizontal: 8, // Same as tab container margins
    borderRadius: 16,
  },
  cardPressed: {
    transform: [{ scale: 0.98 }],
  },
  cardContent: {
    padding: 16,
  },
  mainContent: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
  },
  thumbnailContainer: {
    width: 120,
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F5F5F5', // Fallback background
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbnail: {
    width: 120,
    height: 120,
    backgroundColor: 'transparent',
  },
  contentContainer: {
    flex: 1,
    gap: 10,
    justifyContent: 'flex-start',
  },
  title: {
    lineHeight: 22,
    marginBottom: 2,
  },
  domainChip: {
    alignSelf: 'flex-start',
    height: 32,
  },
  domainText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  categoriesContainer: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  categoryChip: {
    height: 32,
    elevation: 1,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  subcategoryChip: {
    height: 32,
    elevation: 1,
  },
  subcategoryText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  bottomContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  dateChip: {
    height: 32,
    elevation: 1,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 4,
  },
  actionButton: {
    margin: 0,
  },
});

export default LinkCard;