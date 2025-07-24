import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Link } from '../interfaces/interfaces';
import { shareLinkWithFriend } from '../utils/linkSharing';
import { getFriendsList, UserProfile } from '../utils/qrFriendSystem';

interface FriendsListProps {
  onClose: () => void;
  linkToShare?: Link; // Optional link to share
  onShareWithFriend?: (friend: UserProfile) => void;
}

export default function FriendsList({ onClose, linkToShare, onShareWithFriend }: FriendsListProps) {
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFriends();
  }, []);

  const loadFriends = async () => {
    try {
      const friendsList = await getFriendsList();
      setFriends(friendsList);
    } catch (error) {
      Alert.alert('Error', 'Failed to load friends list');
    } finally {
      setLoading(false);
    }
  };

  const handleFriendPress = async (friend: UserProfile) => {
    if (linkToShare) {
      // Share the specific link with this friend
      const success = await shareLinkWithFriend(linkToShare, friend);
      if (success) {
        onClose();
      }
    } else if (onShareWithFriend) {
      // Use custom callback
      onShareWithFriend(friend);
    }
  };

  const renderFriend = ({ item }: { item: UserProfile }) => (
    <TouchableOpacity 
      style={styles.friendItem}
      onPress={() => handleFriendPress(item)}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {(item.display_name || item.name || item.username || 'U')[0].toUpperCase()}
        </Text>
      </View>
      <View style={styles.friendInfo}>
        <Text style={styles.friendName}>
          {item.display_name || item.name || item.username}
        </Text>
        {item.username && (
          <Text style={styles.friendUsername}>@{item.username}</Text>
        )}
        {item.bio && (
          <Text style={styles.friendBio} numberOfLines={1}>{item.bio}</Text>
        )}
      </View>
      {(linkToShare || onShareWithFriend) && (
        <Ionicons name="share" size={20} color="#4F46E5" />
      )}
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="people-outline" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Friends Yet</Text>
      <Text style={styles.emptyText}>
        Start adding friends by sharing your QR code or scanning theirs!
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#667eea', '#764ba2']}
        style={styles.gradient}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="arrow-back" size={24} color="white" />
          </TouchableOpacity>
          <Text style={styles.title}>
            {linkToShare ? 'Share with Friend' : 'My Friends'}
          </Text>
          <View style={styles.placeholder} />
        </View>

        {/* Friends Count */}
        <View style={styles.countContainer}>
          <Text style={styles.countText}>
            {friends.length} Friend{friends.length !== 1 ? 's' : ''}
          </Text>
        </View>

        {/* Friends List */}
        <View style={styles.listContainer}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Loading friends...</Text>
            </View>
          ) : (
            <FlatList
              data={friends}
              keyExtractor={(item) => item.id}
              renderItem={renderFriend}
              ListEmptyComponent={renderEmptyState}
              contentContainerStyle={friends.length === 0 ? styles.emptyContainer : undefined}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  closeButton: {
    padding: 8,
  },
  title: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  placeholder: {
    width: 40,
  },
  countContainer: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  countText: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 16,
  },
  listContainer: {
    flex: 1,
    backgroundColor: 'white',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingTop: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#6B7280',
    fontSize: 16,
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  friendInfo: {
    flex: 1,
  },
  friendName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 2,
  },
  friendUsername: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 2,
  },
  friendBio: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  emptyContainer: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2937',
    marginTop: 20,
    marginBottom: 10,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
  },
});
