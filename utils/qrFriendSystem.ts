import { Alert } from 'react-native';
import { supabase } from './supabase';

export interface UserProfile {
  id: string;
  name: string;
  username?: string;
  masked_uid?: string;
  display_name?: string;
  avatar_url?: string;
  bio?: string;
}

export interface FriendRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  message?: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  sender_profile?: UserProfile;
  receiver_profile?: UserProfile;
}

// Generate QR code data for current user
export const generateUserQRData = async (): Promise<string | null> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from('profiles')
      .select('masked_uid, username, display_name')
      .eq('id', user.id)
      .single();

    if (!profile?.masked_uid) return null;

    // Create QR data with app identifier and user info
    const qrData = {
      app: 'linkverse',
      version: '1.0',
      user_id: profile.masked_uid,
      username: profile.username,
      display_name: profile.display_name,
      timestamp: Date.now()
    };

    return JSON.stringify(qrData);
  } catch (error) {
    return null;
  }
};

// Parse scanned QR code data
export const parseQRData = (qrString: string): any | null => {
  try {
    const data = JSON.parse(qrString);
    
    // Validate it's a LinkVerse QR code
    if (data.app !== 'linkverse' || !data.user_id) {
      return null;
    }

    return data;
  } catch (error) {
    return null;
  }
};

// Find user by masked UID
export const findUserByMaskedUID = async (maskedUID: string): Promise<UserProfile | null> => {
  try {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, name, username, masked_uid, display_name, avatar_url, bio')
      .eq('masked_uid', maskedUID)
      .single();

    return profile;
  } catch (error) {
    return null;
  }
};

// Send friend request
export const sendFriendRequest = async (receiverId: string, message?: string): Promise<boolean> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    // Check if already friends or request exists
    const { data: existingRequest } = await supabase
      .from('friend_requests')
      .select('id, status')
      .or(`and(sender_id.eq.${user.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${user.id})`)
      .single();

    if (existingRequest) {
      if (existingRequest.status === 'pending') {
        Alert.alert('Info', 'Friend request already sent or received');
        return false;
      } else if (existingRequest.status === 'accepted') {
        Alert.alert('Info', 'You are already friends with this user');
        return false;
      }
    }

    // Send friend request
    const { error } = await supabase
      .from('friend_requests')
      .insert({
        sender_id: user.id,
        receiver_id: receiverId,
        message: message || 'Hi! Let\'s be friends on LinkVerse!',
        status: 'pending'
      });

    if (error) throw error;

    Alert.alert('Success', 'Friend request sent successfully!');
    return true;
  } catch (error) {
    Alert.alert('Error', 'Failed to send friend request');
    return false;
  }
};

// Get pending friend requests (received)
export const getPendingFriendRequests = async (): Promise<FriendRequest[]> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: requests } = await supabase
      .from('friend_requests')
      .select(`
        id,
        sender_id,
        receiver_id,
        message,
        status,
        created_at,
        sender_profile:profiles!friend_requests_sender_id_fkey(
          id,
          name,
          username,
          display_name,
          avatar_url
        )
      `)
      .eq('receiver_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    return requests || [];
  } catch (error) {
    return [];
  }
};

// Accept friend request
export const acceptFriendRequest = async (requestId: string): Promise<boolean> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    // Get the friend request details
    const { data: request } = await supabase
      .from('friend_requests')
      .select('sender_id, receiver_id')
      .eq('id', requestId)
      .eq('receiver_id', user.id)
      .single();

    if (!request) return false;

    // Update request status
    const { error: updateError } = await supabase
      .from('friend_requests')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('id', requestId);

    if (updateError) throw updateError;

    // Add to friends table (both directions)
    const { error: friendError } = await supabase
      .from('friends')
      .insert([
        {
          user_id: request.sender_id,
          friend_id: request.receiver_id,
          status: 'accepted'
        },
        {
          user_id: request.receiver_id,
          friend_id: request.sender_id,
          status: 'accepted'
        }
      ]);

    if (friendError) throw friendError;

    Alert.alert('Success', 'Friend request accepted!');
    return true;
  } catch (error) {
    Alert.alert('Error', 'Failed to accept friend request');
    return false;
  }
};

// Decline friend request
export const declineFriendRequest = async (requestId: string): Promise<boolean> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { error } = await supabase
      .from('friend_requests')
      .update({ status: 'declined', updated_at: new Date().toISOString() })
      .eq('id', requestId)
      .eq('receiver_id', user.id);

    if (error) throw error;

    return true;
  } catch (error) {
    return false;
  }
};

// Get friends list
export const getFriendsList = async (): Promise<UserProfile[]> => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data: friends } = await supabase
      .from('friends')
      .select(`
        friend_profile:profiles!friends_friend_id_fkey(
          id,
          name,
          username,
          display_name,
          avatar_url,
          bio
        )
      `)
      .eq('user_id', user.id)
      .eq('status', 'accepted');

    return friends?.map(f => f.friend_profile).filter(Boolean) || [];
  } catch (error) {
    return [];
  }
};