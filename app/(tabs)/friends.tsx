import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    Dimensions,
    Modal,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import QRCodeDisplay from '../../components/QRDisplay';
import QRScanner from '../../components/QRScanner';
import SimpleFriendRequests from '../../components/SimpleFriendRequests';
import SimpleFriendsList from '../../components/SimpleFriendsList';
import { useAuth } from '../../contexts/AuthContext';
import { FriendRequest, generateUserQRData, getFriendsList, getPendingFriendRequests, UserProfile } from '../../utils/qrFriendSystem';

const { width } = Dimensions.get('window');

type TabType = 'friends' | 'requests';

export default function FriendsScreen() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('friends');
  const [friends, setFriends] = useState<UserProfile[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [showQRDisplay, setShowQRDisplay] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadFriendData = useCallback(async () => {
    if (!user) return;
    
    try {
      const [friendsData, requestsData] = await Promise.all([
        getFriendsList(),
        getPendingFriendRequests()
      ]);
      
      setFriends(friendsData || []);
      setFriendRequests(requestsData || []);
    } catch (error) {
      console.error('Error loading friend data:', error);
      Alert.alert('Error', 'Failed to load friend data');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadFriendData();
  }, [loadFriendData]);

  const handleShowMyQR = async () => {
    try {
      const data = await generateUserQRData();
      if (data) {
        setShowQRDisplay(true);
      } else {
        Alert.alert('Error', 'Failed to generate QR code');
      }
    } catch (error) {
      console.error('QR generation error:', error);
      Alert.alert('Error', 'Failed to generate QR code');
    }
  };

  const handleScanSuccess = () => {
    setShowQRScanner(false);
    loadFriendData(); // Refresh friend data
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <Text style={styles.title}>Friends</Text>
      <View style={styles.headerActions}>
        <TouchableOpacity 
          style={styles.actionButton} 
          onPress={handleShowMyQR}
        >
          <Ionicons name="qr-code" size={24} color="#4F46E5" />
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.actionButton} 
          onPress={() => setShowQRScanner(true)}
        >
          <Ionicons name="scan" size={24} color="#4F46E5" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderTabs = () => (
    <View style={styles.tabContainer}>
      <TouchableOpacity
        style={[styles.tab, activeTab === 'friends' && styles.activeTab]}
        onPress={() => setActiveTab('friends')}
      >
        <Text style={[styles.tabText, activeTab === 'friends' && styles.activeTabText]}>
          Friends ({friends.length})
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tab, activeTab === 'requests' && styles.activeTab]}
        onPress={() => setActiveTab('requests')}
      >
        <Text style={[styles.tabText, activeTab === 'requests' && styles.activeTabText]}>
          Requests ({friendRequests.length})
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'friends':
        return (
          <SimpleFriendsList onRefresh={loadFriendData} />
        );
      case 'requests':
        return (
          <SimpleFriendRequests onRefresh={loadFriendData} />
        );
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="white" barStyle="dark-content" />
      {renderHeader()}
      {renderTabs()}
      <View style={styles.content}>
        {renderContent()}
      </View>

      {/* QR Display Modal */}
      <Modal
        visible={showQRDisplay}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowQRDisplay(false)}
      >
        <QRCodeDisplay
          onClose={() => setShowQRDisplay(false)}
        />
      </Modal>

      {/* QR Scanner Modal */}
      <Modal
        visible={showQRScanner}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowQRScanner(false)}
      >
        <QRScanner
          onClose={() => setShowQRScanner(false)}
          onSuccess={handleScanSuccess}
        />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#4F46E5',
  },
  tabText: {
    fontSize: 16,
    color: '#6B7280',
    fontWeight: '500',
  },
  activeTabText: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 16,
  },
});
