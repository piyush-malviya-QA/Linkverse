import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
    Alert,
    FlatList,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import {
    acceptFriendRequest,
    declineFriendRequest,
    FriendRequest,
    getPendingFriendRequests
} from '../utils/qrFriendSystem';

interface SimpleFriendRequestsProps {
  onRefresh?: () => void;
}

export default function SimpleFriendRequests({ onRefresh }: SimpleFriendRequestsProps) {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [processingIds, setProcessingIds] = useState<Set<string>>(new Set());

  const loadRequests = async () => {
    try {
      setLoading(true);
      const requestsData = await getPendingFriendRequests();
      setRequests(requestsData || []);
    } catch (error) {
      console.error('Error loading friend requests:', error);
      Alert.alert('Error', 'Failed to load friend requests');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    if (onRefresh) onRefresh();
    setRefreshing(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const handleAccept = async (requestId: string) => {
    if (processingIds.has(requestId)) return;

    setProcessingIds(prev => new Set(prev).add(requestId));
    
    try {
      const success = await acceptFriendRequest(requestId);
      if (success) {
        setRequests(prev => prev.filter(req => req.id !== requestId));
        if (onRefresh) onRefresh();
      } else {
        Alert.alert('Error', 'Failed to accept friend request');
      }
    } catch (error) {
      console.error('Error accepting friend request:', error);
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

    setProcessingIds(prev => new Set(prev).add(requestId));
    
    try {
      const success = await declineFriendRequest(requestId);
      if (success) {
        setRequests(prev => prev.filter(req => req.id !== requestId));
        if (onRefresh) onRefresh();
      } else {
        Alert.alert('Error', 'Failed to decline friend request');
      }
    } catch (error) {
      console.error('Error declining friend request:', error);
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
    
    return (
      <View style={styles.requestItem}>
        <View style={styles.requestInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(item.sender_profile?.display_name || item.sender_profile?.name || 'U')[0].toUpperCase()}
            </Text>
          </View>
          <View style={styles.requestDetails}>
            <Text style={styles.requesterName}>
              {item.sender_profile?.display_name || item.sender_profile?.name || 'Unknown User'}
            </Text>
            <Text style={styles.requestTime}>
              {item.message || 'Wants to be your friend'}
            </Text>
          </View>
        </View>
        
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={[styles.acceptButton, isProcessing && styles.disabledButton]}
            onPress={() => handleAccept(item.id)}
            disabled={isProcessing}
          >
            <Ionicons name="checkmark" size={20} color="white" />
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.declineButton, isProcessing && styles.disabledButton]}
            onPress={() => handleDecline(item.id)}
            disabled={isProcessing}
          >
            <Ionicons name="close" size={20} color="white" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="mail-outline" size={64} color="#D1D5DB" />
      <Text style={styles.emptyTitle}>No Friend Requests</Text>
      <Text style={styles.emptyText}>
        You don't have any pending friend requests at the moment.
      </Text>
    </View>
  );

  return (
    <FlatList
      data={requests}
      renderItem={renderRequest}
      keyExtractor={(item) => item.id}
      contentContainerStyle={[
        styles.container,
        requests.length === 0 && styles.emptyContainerStyle
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          colors={['#4F46E5']}
          tintColor="#4F46E5"
        />
      }
      ListEmptyComponent={renderEmptyState}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  emptyContainerStyle: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  requestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  requestInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F59E0B',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  requestDetails: {
    flex: 1,
  },
  requesterName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 2,
  },
  requestTime: {
    fontSize: 14,
    color: '#6B7280',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
  },
  declineButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
  },
});
