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
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from '../interfaces/interfaces';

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
      Alert.alert('Success', 'Link copied to clipboard');
    } catch (error) {
      Alert.alert('Error', 'Failed to copy link');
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
      Alert.alert('Error', 'Unable to open the link');
    }
  };

  const handleFavorite = (e?: any) => {
    onFavorite(link.id);
  };

  const handleDelete = (e?: any) => {
    Alert.alert(
      'Delete Link',
      'Are you sure you want to delete this link?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDelete(link.id),
        },
      ]
    );
  };

  const handleCardPress = () => {
    if (onSelect) {
      onSelect(link.id);
    } else {
      router.push(`/links/${link.id}`);
    }
  };

  // Dynamic category colors
  const getCategoryColors = (category: string) => {
    switch (category?.toLowerCase()) {
      case 'design':
        return {
          bg: ['#A855F7', '#EC4899'],
          badgeColors: ['#F3E8FF', '#7C3AED'],
          secondaryColors: ['#FDF2F8', '#BE185D'],
        };
      case 'database':
        return {
          bg: ['#3B82F6', '#06B6D4'],
          badgeColors: ['#DBEAFE', '#1D4ED8'],
          secondaryColors: ['#ECFEFF', '#0891B2'],
        };
      case 'ai/ml':
      case 'ai':
      case 'ml':
        return {
          bg: ['#10B981', '#14B8A6'],
          badgeColors: ['#D1FAE5', '#047857'],
          secondaryColors: ['#F0FDFA', '#0D9488'],
        };
      case 'development':
        return {
          bg: ['#F97316', '#EF4444'],
          badgeColors: ['#FED7AA', '#C2410C'],
          secondaryColors: ['#FEF2F2', '#DC2626'],
        };
      case 'education':
        return {
          bg: ['#6366F1', '#A855F7'],
          badgeColors: ['#E0E7FF', '#4338CA'],
          secondaryColors: ['#F5F3FF', '#7C3AED'],
        };
      case 'news':
        return {
          bg: ['#EAB308', '#F97316'],
          badgeColors: ['#FEF3C7', '#A16207'],
          secondaryColors: ['#FFF7ED', '#C2410C'],
        };
      default:
        return {
          bg: ['#64748B', '#6B7280'],
          badgeColors: ['#F1F5F9', '#475569'],
          secondaryColors: ['#F9FAFB', '#4B5563'],
        };
    }
  };

  const category = link.aiClassification?.category || link.category?.name || 'General';
  const subcategory = link.aiClassification?.subcategory || 'General';
  const colors = getCategoryColors(category);

  // Get thumbnail image
  const getThumbnail = () => {
    if (link.image) {
      return { uri: link.image };
    }
    // Fallback to a placeholder
    return { uri: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=300&h=200&fit=crop' };
  };

  return (
    <TouchableOpacity
      style={styles.cardContainer}
      onPress={handleCardPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      activeOpacity={1}
    >
      <LinearGradient
        colors={isPressed ? ['#F3E8FF', '#FFFFFF', '#F3E8FF'] : ['#F8FAFC', '#FFFFFF', '#F8FAFC']}
        style={[
          styles.card,
          isPressed && styles.cardPressed
        ]}
      >
        <View style={styles.cardContent}>
          <View style={styles.mainContent}>
            {/* Thumbnail */}
            <View style={styles.thumbnailContainer}>
              <Image
                source={getThumbnail()}
                style={styles.thumbnail}
                resizeMode="cover"
              />
            </View>

            {/* Content */}
            <View style={styles.contentContainer}>
              {/* Title */}
              <View style={styles.titleContainer}>
                <Text style={styles.title} numberOfLines={2}>
                  {link.title}
                </Text>
              </View>

              {/* Domain with linear gradient */}
              <View style={styles.domainContainer}>
                <LinearGradient
                  colors={['#A855F7', '#EC4899', '#F97316']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.domainBadge}
                >
                  <Ionicons name="globe-outline" size={12} color="#FFFFFF" />
                  <Text style={styles.domainText}>{link.domain}</Text>
                </LinearGradient>
              </View>

              {/* Categories */}
              <View style={styles.categoriesContainer}>
                <LinearGradient
                  colors={['#F3E8FF', '#E9D5FF']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryCategoryBadge}
                >
                  <Text style={styles.primaryCategoryText}>{category}</Text>
                </LinearGradient>
                {subcategory !== 'General' && subcategory !== category && (
                  <LinearGradient
                    colors={['#FEF3F2', '#FEE2E2']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.secondaryCategoryBadge}
                  >
                    <Text style={styles.secondaryCategoryText}>{subcategory}</Text>
                  </LinearGradient>
                )}
              </View>

            </View>
          </View>

          {/* Bottom container with date and actions (moved from inside content) */}
          <View style={styles.bottomContainer}>
            <View style={styles.dateBadge}>
              <Text style={styles.dateText}>{formatDate(link.createdAt)}</Text>
            </View>
            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={[styles.actionButton, link.isFavorite && styles.favoriteActive]}
                onPress={handleFavorite}
              >
                <Ionicons 
                  name={link.isFavorite ? 'heart' : 'heart-outline'} 
                  size={14} 
                  color={link.isFavorite ? '#EF4444' : '#64748B'} 
                />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleCopy}>
                <Ionicons name="copy-outline" size={14} color="#64748B" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
                <Ionicons name="share-outline" size={14} color="#64748B" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleOpenLink}>
                <Ionicons name="open-outline" size={14} color="#64748B" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleDelete}>
                <Ionicons name="trash-outline" size={14} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    marginBottom: 8,
    marginHorizontal: 8, // Reduced from 16 to make card wider
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    shadowColor: '#A855F7',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  cardPressed: {
    shadowColor: '#A855F7',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 16,
    borderColor: '#475569',
    transform: [{ scale: 0.98 }],
  },
  cardContent: {
    padding: 12,
  },
  mainContent: {
    flexDirection: 'row',
    gap: 12,
  },
  thumbnailContainer: {
    width: 120,
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#475569',
    backgroundColor: '#F9FAFB',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  contentContainer: {
    flex: 1,
    minWidth: 0,
  },
  titleContainer: {
    marginBottom: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    lineHeight: 20,
  },
  domainContainer: {
    marginBottom: 8,
  },
  domainBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#A855F7',
  },
  domainText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  categoriesContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  primaryCategoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#A855F7',
  },
  primaryCategoryText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#7C3AED',
  },
  secondaryCategoryBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F87171',
  },
  secondaryCategoryText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#DC2626',
  },
  bottomContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  dateBadge: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dateText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  favoriteActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#F87171',
  },
});

export default LinkCard;