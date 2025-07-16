import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { icons } from '../../constants/icons';
import { Link } from '../../interfaces/interfaces';
import { getAppInfo } from '../../utils/idGenerator';
import { useAuth } from '../auth/AuthContext';

const StatCard = ({ value, label }: { value: string | number, label: string }) => (
    <View style={styles.statCard}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
    </View>
);

const ProfileContent = () => {
    const [activeTab, setActiveTab] = useState('profile');
    const [autoAnalyze, setAutoAnalyze] = useState(false);
    const [emailNotifications, setEmailNotifications] = useState(false);
    const [links, setLinks] = useState<Link[]>([]);
    const [appInfo, setAppInfo] = useState<{appId: string, timestamp: string} | null>(null);
    const isFocused = useIsFocused();
    const { user, logout } = useAuth();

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
            console.error("Failed to fetch links:", e);
            setLinks([]);
        }
    };

    const handleLogout = async () => {
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Logout', 
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await logout();
                        } catch (error) {
                            console.error('Logout error:', error);
                            Alert.alert('Error', 'Failed to logout. Please try again.');
                        }
                    }
                }
            ]
        );
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
            // Get app info for debugging
            getAppInfo().then(setAppInfo);
        }
    }, [isFocused]);

    const getTopCategories = () => {
        const categoryCount: { [key: string]: number } = {};
        links.forEach(link => {
            if (link.category) {
                categoryCount[link.category.name] = (categoryCount[link.category.name] || 0) + 1;
            }
        });
        return Object.entries(categoryCount)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([name]) => name);
    };

    const exportData = async (format: 'json' | 'csv') => {
        const content = format === 'json'
            ? JSON.stringify(links, null, 2)
            : 'URL,Title,Description\n' + links.map(l => `"${l.url}","${l.title}","${l.description}"`).join('\n');

        const fileUri = FileSystem.documentDirectory + `links.${format}`;
        await FileSystem.writeAsStringAsync(fileUri, content);
        Alert.alert('Export Successful', `Your data has been exported to ${fileUri}`);
    };

    const deleteAllData = async () => {
        Alert.alert(
            "Confirm Deletion",
            "Are you sure you want to delete all your links? This action cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete", style: "destructive", onPress: async () => {
                        try {
                            await FileSystem.deleteAsync(FileSystem.documentDirectory + 'links.json');
                            setLinks([]);
                            Alert.alert('Success', 'All your data has been deleted.');
                        } catch (error) {
                            console.error('Error deleting data:', error);
                            Alert.alert('Error', 'Could not delete data.');
                        }
                    }
                }
            ]
        );
    };

    const renderContent = () => {
        switch (activeTab) {
            case 'profile':
                return (
                    <View style={styles.contentCard}>
                        <Text style={styles.contentTitle}>Profile Information</Text>
                        <TextInput 
                            placeholder="Full Name" 
                            style={styles.input} 
                            value={user?.name || ''} 
                            editable={false}
                        />
                        <TextInput 
                            placeholder="Email" 
                            style={styles.input} 
                            value={user?.email || ''} 
                            editable={false}
                        />
                        <TextInput placeholder="Website" style={styles.input} />
                        <TextInput placeholder="Location" style={styles.input} />
                        <TextInput placeholder="Bio" multiline style={[styles.input, { height: 100 }]} />
                        <TouchableOpacity style={styles.button}>
                            <Text style={styles.buttonText}>Save Profile</Text>
                        </TouchableOpacity>
                    </View>
                );
            case 'settings':
                return (
                    <View style={styles.contentCard}>
                        <Text style={styles.contentTitle}>Account Settings</Text>
                        <TouchableOpacity style={styles.settingItem}>
                            <Text style={styles.settingText}>Theme</Text>
                            <Image source={icons.arrow} style={styles.arrowIcon} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.settingItem}>
                            <Text style={styles.settingText}>Default View</Text>
                            <Image source={icons.arrow} style={styles.arrowIcon} />
                        </TouchableOpacity>
                        <View style={styles.settingItem}>
                            <Text style={styles.settingText}>Auto-analyze Links</Text>
                            <Switch onValueChange={setAutoAnalyze} value={autoAnalyze} />
                        </View>
                        <View style={styles.settingItem}>
                            <Text style={styles.settingText}>Email Notifications</Text>
                            <Switch onValueChange={setEmailNotifications} value={emailNotifications} />
                        </View>
                        <TouchableOpacity style={styles.button}>
                            <Text style={styles.buttonText}>Save Settings</Text>
                        </TouchableOpacity>
                    </View>
                );
            case 'data':
                return (
                    <>
                        <View style={styles.contentCard}>
                            <Text style={styles.contentTitle}>App Information</Text>
                            {appInfo && (
                                <>
                                    <Text style={styles.input}>App ID: {appInfo.appId}</Text>
                                    <Text style={styles.input}>User: {user?.email || 'Guest'}</Text>
                                    <Text style={styles.input}>Session: {appInfo.timestamp}</Text>
                                </>
                            )}
                        </View>
                        <View style={styles.contentCard}>
                            <Text style={styles.contentTitle}>Export Your Data</Text>
                            <TouchableOpacity onPress={() => exportData('json')} style={[styles.button, { backgroundColor: '#10B981' }]}>
                                <Text style={styles.buttonText}>Export as JSON</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => exportData('csv')} style={[styles.button, { backgroundColor: '#3B82F6', marginTop: 12 }]}>
                                <Text style={styles.buttonText}>Export as CSV</Text>
                            </TouchableOpacity>
                        </View>
                        <View style={[styles.contentCard, { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5', borderWidth: 1 }]}>
                            <Text style={[styles.contentTitle, { color: '#DC2626' }]}>Danger Zone</Text>
                            <TouchableOpacity onPress={deleteAllData} style={[styles.button, { backgroundColor: '#DC2626' }]}>
                                <Text style={styles.buttonText}>Delete All Data</Text>
                            </TouchableOpacity>
                        </View>
                    </>
                );
            default:
                return null;
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <ScrollView>
                    <View style={styles.header}>
                        <Text style={styles.title}>Profile</Text>
                        <TouchableOpacity onPress={handleLogout}>
                            <Text style={styles.logoutText}>Logout</Text>
                        </TouchableOpacity>
                    </View>
                    <View style={styles.profileSection}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarText}>{(user?.name?.[0] || user?.email?.[0] || "U").toUpperCase()}</Text>
                        </View>
                        <Text style={styles.username}>{user?.name || "User"}</Text>
                        <Text style={styles.email}>{user?.email || "user@example.com"}</Text>
                    </View>

                    <View style={styles.statsContainer}>
                        <StatCard value={links.length} label="Total Links" />
                        <StatCard value={getTopCategories().length} label="Categories" />
                        <StatCard value="0" label="Favorites" />
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Top Categories</Text>
                        <View style={styles.categoriesContainer}>
                            {getTopCategories().map((category, index) => (
                                <View key={index} style={styles.categoryBadge}>
                                    <Text style={styles.categoryText}>{category}</Text>
                                </View>
                            ))}
                        </View>
                    </View>

                    <View style={styles.tabsWrapper}>
                        {['profile', 'settings', 'data'].map(tab => (
                            <TouchableOpacity
                                key={tab}
                                style={[styles.tab, activeTab === tab && styles.activeTab]}
                                onPress={() => setActiveTab(tab)}
                            >
                                <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View style={styles.contentArea}>
                        {renderContent()}
                    </View>
                </ScrollView>
            </LinearGradient>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    gradient: { flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 24, paddingBottom: 12 },
    title: { fontSize: 32, fontWeight: 'bold', color: '#1F2937' },
    logoutText: { color: '#4F46E5', fontWeight: '600' },
    profileSection: { alignItems: 'center', paddingVertical: 24 },
    avatar: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#4F46E5', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 10 },
    avatarText: { color: 'white', fontSize: 48, fontWeight: 'bold' },
    username: { fontSize: 24, fontWeight: 'bold', marginTop: 16, color: '#1F2937' },
    email: { fontSize: 16, color: '#6B7280', marginTop: 4 },
    statsContainer: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 24, gap: 12 },
    statCard: { backgroundColor: 'white', borderRadius: 16, padding: 16, flex: 1, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 3 },
    statValue: { fontSize: 28, fontWeight: 'bold', color: '#4F46E5' },
    statLabel: { fontSize: 14, color: '#6B7280', marginTop: 4 },
    card: { backgroundColor: 'white', borderRadius: 16, margin: 24, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 3 },
    cardTitle: { fontSize: 20, fontWeight: 'bold', color: '#1F2937', marginBottom: 16 },
    categoriesContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    categoryBadge: { backgroundColor: '#E0E7FF', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
    categoryText: { color: '#4338CA', fontWeight: '600' },
    tabsWrapper: { flexDirection: 'row', backgroundColor: '#E5E7EB', borderRadius: 25, marginHorizontal: 24, padding: 4 },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 25 },
    activeTab: { backgroundColor: 'white', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
    tabText: { fontWeight: 'bold', color: '#6B7280', textTransform: 'capitalize' },
    activeTabText: { color: '#4F46E5' },
    contentArea: { padding: 24 },
    contentCard: { backgroundColor: 'white', borderRadius: 16, padding: 24, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 3 },
    contentTitle: { fontSize: 20, fontWeight: 'bold', color: '#1F2937', marginBottom: 16 },
    input: { backgroundColor: '#F9FAFB', borderRadius: 12, padding: 16, fontSize: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
    button: { backgroundColor: '#4F46E5', borderRadius: 12, padding: 16, alignItems: 'center' },
    buttonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
    settingItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F9FAFB', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
    settingText: { fontSize: 16, color: '#374151' },
    arrowIcon: { width: 16, height: 16, opacity: 0.5 },
});

const Profile = () => {
    return <ProfileContent />;
};

export default Profile;
