import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { acceptFriendRequest, declineFriendRequest, FriendRequest, getPendingFriendRequests } from '../utils/qrFriendSystem';

interface FriendRequestsProps {
  onClose: () => void;
  onRequestHandled?: () => void;
}

export default function FriendRequests({ onClose, onRequestHandled }: FriendRequestsProps) {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadRequests();
  }, []);

  const loadRequests = async () => {
    try {
      const pendingRequests = await getPendingFriendRequests();
      setRequests(pendingRequests);
    } catch (error) {
      Alert.alert('Error', 'Failed to load friend requests');
    } finally {
      setLoading(false);
    }
  };

  const handleAccept = async (requestId: string) => {
    if (processingIds.has(requestId)) return;

    setProcessingIds(prev => new Set([...prev, requestId]));
    
    try {
      const success = await acceptFriendRequest(requestId);
      if (success) {
        // Remove from local state
        setRequests(prev => prev.filter(req => req.id !== requestId));
        onRequestHandled?.();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to accept friend request');
    } finally {
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(requestId);
        return newSet;
      });
    }
  };

  const handleDecline = async (requestId: string) => {
    if (processingIds.has(requestId)) return;

    setProcessingIds(prev => new Set([...prev, requestId]));
    
    try {
      const success = await declineFriendRequest(requestId);
      if (success) {
        // Remove from local state
        setRequests(prev => prev.filter(req => req.id !== requestId));
        onRequestHandled?.();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to decline friend request');
    } finally {
      setProcessingIds(prev => {
        const newSet = new Set(prev);
        newSet.delete(requestId);
        return newSet;
      });
    }
  };

  const renderRequest = ({ item }: { item: FriendRequest }) => {
    const isProcessing = processingIds.has(item.id);
    const senderProfile = item.sender_profile;

    return (
      <View style={styles.requestItem}>
        <View style={styles.requestHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(senderProfile?.display_name || senderProfile?.name || senderProfile?.username || 'U')[0].toUpperCase()}
            </Text>
          </View>
          <View style={styles.requestInfo}>
            <Text style={styles.senderName}>
              {senderProfile?.display_name || senderProfile?.name || senderProfile?.username}
            </Text>
            {senderProfile?.username && (
              <Text style={styles.senderUsername}>@{senderProfile.username}</Text>
            )}
            <Text style={styles.requestTime}>
              {new Date(item.created_at).toLocaleDateString()}
            </Text>
          </View>
        </View>

        {item.message && (
          <Text style={styles.messageText}>"{item.message}"</Text>
        )}

        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.declineButton, isProcessing && styles.disabledButton]}
            onPress={() => handleDecline(item.id)}
            disabled={isProcessing}
          >
            <Ionicons name="close" size={16} color="white" />
            <Text style={styles.declineText}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.acceptButton, isProcessing && styles.disabledButton]}
            onPress={() => handleAccept(item.id)}
            disabled={isProcessing}
          >
            <Ionicons name="checkmark" size={16} color="white" />
            <Text style={styles.acceptText}>Accept</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="mail-outline" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Friend Requests</Text>
      <Text style={styles.emptyText}>
        You don't have any pending friend requests at the moment.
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
          <Text style={styles.title}>Friend Requests</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Requests Count */}
        <View style={styles.countContainer}>
          <Text style={styles.countText}>
            {requests.length} Pending Request{requests.length !== 1 ? 's' : ''}
          </Text>
        </View>

        {/* Requests List */}
        <View style={styles.listContainer}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <Text style={styles.loadingText}>Loading requests...</Text>
            </View>
          ) : (
            <FlatList
              data={requests}
              keyExtractor={(item) => item.id}
              renderItem={renderRequest}
              ListEmptyComponent={renderEmptyState}
              contentContainerStyle={requests.length === 0 ? styles.emptyContainer : undefined}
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
  requestItem: {
    backgroundColor: 'white',
    marginHorizontal: 20,
    marginBottom: 15,
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  requestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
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
  requestInfo: {
    flex: 1,
  },
  senderName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 2,
  },
  senderUsername: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 2,
  },
  requestTime: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  messageText: {
    fontSize: 14,
    color: '#4B5563',
    fontStyle: 'italic',
    marginBottom: 15,
    paddingHorizontal: 10,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptButton: {
    flex: 1,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 5,
  },
  declineButton: {
    flex: 1,
    backgroundColor: '#EF4444',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    gap: 5,
  },
  disabledButton: {
    opacity: 0.6,
  },
  acceptText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  declineText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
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
