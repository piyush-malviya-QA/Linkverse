import { useIsFocused } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useColorScheme, View, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
    Surface,
    Text,
    Card,
    Button,
    IconButton,
    useTheme,
    Avatar,
    Chip,
    ProgressBar,
    Dialog,
    Portal,
    TextInput,
} from 'react-native-paper';
import { useAuth } from '../../contexts/AuthContext';
import { Link } from '../../interfaces/interfaces';
import { getAppInfo } from '../../utils/idGenerator';
import { lightTheme, darkTheme } from '../../constants/theme';

const ProfileScreen = () => {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    const paperTheme = useTheme();
    
    const [activeTab, setActiveTab] = useState('profile');
    const [links, setLinks] = useState<Link[]>([]);
    const [appInfo, setAppInfo] = useState<{appId: string, timestamp: string} | null>(null);
    const [userProfile, setUserProfile] = useState({
        name: '',
        email: '',
        mobile: ''
    });
    const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
    const [editProfileVisible, setEditProfileVisible] = useState(false);
    
    const isFocused = useIsFocused();
    const { user, signOut, updateProfile, loading } = useAuth();
    
    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                setLinks(JSON.parse(fileContent));
            } else {
                setLinks([]);
            }
        } catch (e) {
            setLinks([]);
        }
    };

    const handleLogout = async () => {
        try {
            await signOut();
            setLogoutDialogVisible(false);
        } catch (error) {
            Alert.alert('Error', 'Failed to logout. Please try again.');
        }
    };

    const handleUpdateProfile = async () => {
        try {
            await updateProfile(userProfile);
            setEditProfileVisible(false);
            Alert.alert('Success', 'Profile updated successfully!');
        } catch (error) {
            Alert.alert('Error', 'Failed to update profile. Please try again.');
        }
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
            getAppInfo().then(setAppInfo);
            
            // Initialize profile data
            if (user) {
                setUserProfile({
                    name: user.user_metadata?.full_name || '',
                    email: user.email || '',
                    mobile: user.user_metadata?.phone || ''
                });
            }
        }
    }, [isFocused, user]);

    // Calculate statistics
    const totalLinks = links.length;
    const favoriteLinks = links.filter(link => link.isFavorite).length;
    const categorizedLinks = links.filter(link => link.category).length;
    const todayLinks = links.filter(link => {
        if (!link.createdAt) return false;
        const linkDate = new Date(link.createdAt);
        const today = new Date();
        return linkDate.toDateString() === today.toDateString();
    }).length;

    // Get top categories
    const categoryStats = links.reduce((acc, link) => {
        if (link.category) {
            const categoryName = typeof link.category === 'object' 
                ? link.category.name 
                : link.category;
            acc[categoryName] = (acc[categoryName] || 0) + 1;
        }
        return acc;
    }, {} as Record<string, number>);

    const topCategories = Object.entries(categoryStats)
        .sort(([,a], [,b]) => b - a)
        .slice(0, 5);

    const StatCard = ({ icon, value, label, color }: { 
        icon: string; 
        value: string | number; 
        label: string; 
        color?: string; 
    }) => (
        <Card style={[styles.statCard, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Card.Content style={styles.statContent}>
                <Avatar.Icon 
                    size={48} 
                    icon={icon} 
                    style={{ backgroundColor: color || theme.colors.primary }}
                />
                <Text variant="headlineMedium" style={{ color: theme.colors.onSurface, marginTop: 8 }}>
                    {value}
                </Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                    {label}
                </Text>
            </Card.Content>
        </Card>
    );

    const renderProfileSection = () => (
        <View>
            {/* User Info Card */}
            <Card style={[styles.profileCard, { backgroundColor: theme.colors.primaryContainer }]}>
                <Card.Content>
                    <View style={styles.userHeader}>
                        <Avatar.Text 
                            size={80} 
                            label={user?.user_metadata?.full_name?.charAt(0) || 'U'}
                            style={{ backgroundColor: theme.colors.primary }}
                        />
                        <View style={styles.userInfo}>
                            <Text variant="headlineSmall" style={{ color: theme.colors.onPrimaryContainer }}>
                                {user?.user_metadata?.full_name || 'Guest User'}
                            </Text>
                            <Text variant="bodyMedium" style={{ color: theme.colors.onPrimaryContainer, opacity: 0.8 }}>
                                {user?.email || 'guest@linkverse.com'}
                            </Text>
                            <Chip 
                                icon="account-check" 
                                style={[styles.statusChip, { backgroundColor: theme.colors.primary }]}
                                textStyle={{ color: theme.colors.onPrimary }}
                            >
                                {user ? 'Authenticated' : 'Guest'}
                            </Chip>
                        </View>
                    </View>
                </Card.Content>
            </Card>

            {/* Statistics Grid */}
            <Text variant="titleLarge" style={{ color: theme.colors.onSurface, margin: 16, marginBottom: 8 }}>
                Your Statistics
            </Text>
            
            <View style={styles.statsGrid}>
                <StatCard 
                    icon="link" 
                    value={totalLinks} 
                    label="Total Links" 
                    color={theme.colors.primary}
                />
                <StatCard 
                    icon="heart" 
                    value={favoriteLinks} 
                    label="Favorites" 
                    color={theme.colors.error}
                />
                <StatCard 
                    icon="tag" 
                    value={categorizedLinks} 
                    label="Categorized" 
                    color={theme.colors.tertiary}
                />
                <StatCard 
                    icon="calendar-today" 
                    value={todayLinks} 
                    label="Added Today" 
                    color={theme.colors.secondary}
                />
            </View>

            {/* Top Categories */}
            {topCategories.length > 0 && (
                <Card style={[styles.categoriesCard, { backgroundColor: theme.colors.surface }]}>
                    <Card.Content>
                        <Text variant="titleMedium" style={{ color: theme.colors.onSurface, marginBottom: 12 }}>
                            Top Categories
                        </Text>
                        {topCategories.map(([category, count], index) => (
                            <View key={category} style={styles.categoryRow}>
                                <Text variant="bodyMedium" style={{ color: theme.colors.onSurface, flex: 1 }}>
                                    {category}
                                </Text>
                                <Chip mode="outlined" compact>
                                    {count}
                                </Chip>
                            </View>
                        ))}
                    </Card.Content>
                </Card>
            )}
        </View>
    );

    const renderSettingsSection = () => (
        <View style={{ gap: 16 }}>
            {/* <Text variant="titleMedium" style={{ color: theme.colors.onSurfaceVariant, marginLeft: 16, marginBottom: 8 }}>
                Account Settings
            </Text> */}
            
            <Card style={{ backgroundColor: theme.colors.surface }} mode="outlined">
                <Card.Content>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                        <IconButton 
                            icon="account-edit" 
                            size={24} 
                            iconColor={theme.colors.primary}
                            style={{ margin: 0, marginRight: 16 }}
                        />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
                                Edit Profile
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Update your personal information
                            </Text>
                        </View>
                        <IconButton 
                            icon="chevron-right" 
                            size={20} 
                            iconColor={theme.colors.onSurfaceVariant}
                            onPress={() => setEditProfileVisible(true)}
                            style={{ margin: 0 }}
                        />
                    </View>
                </Card.Content>
            </Card>

            <Card style={{ backgroundColor: theme.colors.surface }} mode="outlined">
                <Card.Content>
                    <TouchableOpacity 
                        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
                        onPress={async () => {
                            if (appInfo?.appId) {
                                await Clipboard.setStringAsync(appInfo.appId);
                                Alert.alert('Copied!', 'App ID copied to clipboard');
                            }
                        }}
                        activeOpacity={0.7}
                    >
                        <IconButton 
                            icon="information" 
                            size={24} 
                            iconColor={theme.colors.primary}
                            style={{ margin: 0, marginRight: 16 }}
                        />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
                                App Information
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Version 1.0.0
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.primary, marginTop: 4 }}>
                                ID: {appInfo?.appId || 'Loading...'}
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, fontSize: 10, marginTop: 2 }}>
                                Tap to copy ID
                            </Text>
                        </View>
                        <IconButton 
                            icon="content-copy" 
                            size={20} 
                            iconColor={theme.colors.onSurfaceVariant}
                            style={{ margin: 0 }}
                        />
                    </TouchableOpacity>
                </Card.Content>
            </Card>

            <Card style={{ backgroundColor: theme.colors.surface }} mode="outlined">
                <Card.Content>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                        <IconButton 
                            icon="download" 
                            size={24} 
                            iconColor={theme.colors.primary}
                            style={{ margin: 0, marginRight: 16 }}
                        />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
                                Export Data
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Download your links data
                            </Text>
                        </View>
                        <IconButton 
                            icon="chevron-right" 
                            size={20} 
                            iconColor={theme.colors.onSurfaceVariant}
                            onPress={() => Alert.alert('Export', 'Export feature coming soon!')}
                            style={{ margin: 0 }}
                        />
                    </View>
                </Card.Content>
            </Card>

            <Card style={{ backgroundColor: theme.colors.surface }} mode="outlined">
                <Card.Content>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                        <IconButton 
                            icon="delete" 
                            size={24} 
                            iconColor={theme.colors.error}
                            style={{ margin: 0, marginRight: 16 }}
                        />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyLarge" style={{ color: theme.colors.error }}>
                                Clear All Data
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Remove all saved links
                            </Text>
                        </View>
                        <IconButton 
                            icon="chevron-right" 
                            size={20} 
                            iconColor={theme.colors.onSurfaceVariant}
                            onPress={() => Alert.alert('Clear Data', 'This feature is not implemented yet.')}
                            style={{ margin: 0 }}
                        />
                    </View>
                </Card.Content>
            </Card>

            <Card style={{ backgroundColor: theme.colors.surface }} mode="outlined">
                <Card.Content>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                        <IconButton 
                            icon="logout" 
                            size={24} 
                            iconColor={theme.colors.error}
                            style={{ margin: 0, marginRight: 16 }}
                        />
                        <View style={{ flex: 1 }}>
                            <Text variant="bodyLarge" style={{ color: theme.colors.error }}>
                                Logout
                            </Text>
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                                Sign out of your account
                            </Text>
                        </View>
                        <IconButton 
                            icon="chevron-right" 
                            size={20} 
                            iconColor={theme.colors.onSurfaceVariant}
                            onPress={() => setLogoutDialogVisible(true)}
                            style={{ margin: 0 }}
                        />
                    </View>
                </Card.Content>
            </Card>
        </View>
    );

    const renderEditProfileDialog = () => (
        <Portal>
            <Dialog visible={editProfileVisible} onDismiss={() => setEditProfileVisible(false)}>
                <Dialog.Title>Edit Profile</Dialog.Title>
                <Dialog.Content>
                    <TextInput
                        label="Full Name"
                        value={userProfile.name}
                        onChangeText={(text) => setUserProfile(prev => ({ ...prev, name: text }))}
                        mode="outlined"
                        style={styles.inputField}
                    />
                    <TextInput
                        label="Email"
                        value={userProfile.email}
                        onChangeText={(text) => setUserProfile(prev => ({ ...prev, email: text }))}
                        mode="outlined"
                        style={styles.inputField}
                        keyboardType="email-address"
                    />
                    <TextInput
                        label="Mobile"
                        value={userProfile.mobile}
                        onChangeText={(text) => setUserProfile(prev => ({ ...prev, mobile: text }))}
                        mode="outlined"
                        style={styles.inputField}
                        keyboardType="phone-pad"
                    />
                </Dialog.Content>
                <Dialog.Actions>
                    <Button onPress={() => setEditProfileVisible(false)}>Cancel</Button>
                    <Button onPress={handleUpdateProfile} loading={loading}>Save</Button>
                </Dialog.Actions>
            </Dialog>
        </Portal>
    );

    const renderLogoutDialog = () => (
        <Portal>
            <Dialog visible={logoutDialogVisible} onDismiss={() => setLogoutDialogVisible(false)}>
                <Dialog.Title>Logout</Dialog.Title>
                <Dialog.Content>
                    <Text variant="bodyMedium">Are you sure you want to logout?</Text>
                </Dialog.Content>
                <Dialog.Actions>
                    <Button onPress={() => setLogoutDialogVisible(false)}>Cancel</Button>
                    <Button onPress={handleLogout} loading={loading}>Logout</Button>
                </Dialog.Actions>
            </Dialog>
        </Portal>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top', 'left', 'right']}>
            <Surface style={[styles.header, { backgroundColor: theme.colors.surface }]}>
                <Text variant="headlineMedium" style={{ color: theme.colors.onSurface }}>
                    Profile
                </Text>
                    <View style={styles.tabSelector}>
                        <Button
                            mode={activeTab === 'profile' ? 'contained' : 'outlined'}
                            onPress={() => setActiveTab('profile')}
                            style={styles.tabButton}
                            compact
                        >
                            Overview
                        </Button>
                        <Button
                            mode={activeTab === 'settings' ? 'contained' : 'outlined'}
                            onPress={() => setActiveTab('settings')}
                            style={styles.tabButton}
                            compact
                        >
                            Settings
                        </Button>
                    </View>
                </Surface>

                <ScrollView 
                    style={styles.content} 
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                >
                    {activeTab === 'profile' ? renderProfileSection() : renderSettingsSection()}
                </ScrollView>

                {renderEditProfileDialog()}
                {renderLogoutDialog()}
            </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        padding: 16,
        elevation: 2,
    },
    tabSelector: {
        flexDirection: 'row',
        marginTop: 12,
        gap: 8,
    },
    tabButton: {
        flex: 1,
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    profileCard: {
        marginBottom: 16,
        elevation: 2,
    },
    userHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
    },
    userInfo: {
        flex: 1,
    },
    statusChip: {
        alignSelf: 'flex-start',
        marginTop: 8,
    },
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 16,
    },
    statCard: {
        flex: 1,
        minWidth: '45%',
        elevation: 1,
    },
    statContent: {
        alignItems: 'center',
        padding: 16,
    },
    categoriesCard: {
        elevation: 1,
        marginBottom: 16,
    },
    categoryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    inputField: {
        marginBottom: 12,
    },
});

export default ProfileScreen;
