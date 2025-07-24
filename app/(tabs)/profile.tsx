import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { Link } from '../../interfaces/interfaces';
import { getAppInfo } from '../../utils/idGenerator';
import { supabase } from '../../utils/supabase';

const StatCard = ({ value, label }: { value: string | number, label: string }) => (
    <View style={styles.statCard}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
    </View>
);

const ProfileContent = () => {
    const [activeTab, setActiveTab] = useState('profile');
    const [links, setLinks] = useState<Link[]>([]);
    const [appInfo, setAppInfo] = useState<{appId: string, timestamp: string} | null>(null);
    const [userProfile, setUserProfile] = useState({
        name: '',
        email: '',
        mobile: ''
    });
    const [showQRDisplay, setShowQRDisplay] = useState(false);
    const [showQRScanner, setShowQRScanner] = useState(false);
    const [friendsCount, setFriendsCount] = useState(0);
    const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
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
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Logout', 
                    style: 'destructive',
                    onPress: () => signOut()
                }
            ]
        );
    };

    const saveProfile = async () => {
        try {
            // Update profile in Supabase
            await updateProfile({ name: userProfile.name });
            
            // Also save locally for backward compatibility
            const profileUri = FileSystem.documentDirectory + 'profile.json';
            await FileSystem.writeAsStringAsync(profileUri, JSON.stringify(userProfile));
            
            Alert.alert('Success', 'Profile saved successfully!');
        } catch (error) {
            Alert.alert('Error', 'Failed to save profile');
        }
    };

    const loadProfile = async () => {
        try {
            if (!user) return;

            // Immediately set basic user info to reduce perceived delay
            const basicProfile = {
                name: user.user_metadata?.full_name || '',
                email: user.email || '',
                mobile: userProfile.mobile || ''
            };
            setUserProfile(basicProfile);

            // Then try to get enhanced profile from Supabase
            const { data, error } = await supabase
                .from('profiles')
                .select('name')
                .eq('id', user.id)
                .single();
            
            if (data && !error && data.name) {
                setUserProfile(prev => ({
                    ...prev,
                    name: data.name
                }));
            } else {
                // Fallback to local storage for additional data
                try {
                    const profileUri = FileSystem.documentDirectory + 'profile.json';
                    const fileInfo = await FileSystem.getInfoAsync(profileUri);
                    if (fileInfo.exists) {
                        const profileContent = await FileSystem.readAsStringAsync(profileUri);
                        const savedProfile = JSON.parse(profileContent);
                        setUserProfile(prev => ({
                            ...prev,
                            mobile: savedProfile.mobile || prev.mobile
                        }));
                    }
                } catch (localError) {
                    // Error loading local profile
                }
            }
        } catch (error) {
            // Ensure we still show basic user info even if there's an error
            if (user) {
                setUserProfile({
                    name: user.user_metadata?.full_name || '',
                    email: user.email || '',
                    mobile: ''
                });
            }
        }
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
            // Get app info for debugging
            getAppInfo().then(setAppInfo);
        }
    }, [isFocused]);

    // Separate effect for loading profile when user changes
    useEffect(() => {
        if (user && !loading) {
            loadProfile();
        }
    }, [user, loading]);

    const getTopCategories = () => {
        const categoryCount: { [key: string]: number } = {};
        const subcategorySet = new Set<string>();
        
        links.forEach(link => {
            // Count primary categories (both manual and AI)
            const primaryCategory = link.aiClassification?.category || link.category?.name;
            if (primaryCategory && primaryCategory !== 'Other' && primaryCategory !== 'N/A') {
                categoryCount[primaryCategory] = (categoryCount[primaryCategory] || 0) + 1;
            }
            
            // Count subcategories from AI classification
            if (link.aiClassification?.subcategory && 
                link.aiClassification.subcategory !== 'Unknown' && 
                link.aiClassification.subcategory !== 'Other') {
                const subcategoryKey = link.aiClassification.subcategory;
                categoryCount[subcategoryKey] = (categoryCount[subcategoryKey] || 0) + 1;
                subcategorySet.add(subcategoryKey);
            }
        });
        return {
            categories: Object.entries(categoryCount)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 8) // Show more categories to accommodate both primary and secondary
                .map(([name, count]) => ({ name, count, isSubcategory: subcategorySet.has(name) })),
            subcategorySet
        };
    };

    const getFavoritesCount = () => {
        return links.filter(link => link.isFavorite).length;
    };

    // const exportData = async () => {
    //     try {
    //         // Always fetch the latest links directly from the file
    //         const fileUri = FileSystem.documentDirectory + 'links.json';
    //         console.log('Export: Reading from file:', fileUri);
            
    //         const fileInfo = await FileSystem.getInfoAsync(fileUri);
    //         console.log('Export: File exists:', fileInfo.exists);
            
    //         let linksToExport = [];
    //         if (fileInfo.exists) {
    //             const fileContent = await FileSystem.readAsStringAsync(fileUri);
    //             console.log('Export: Raw file content length:', fileContent.length);
    //             console.log('Export: Raw file content preview:', fileContent.substring(0, 200));
                
    //             linksToExport = JSON.parse(fileContent);
    //             console.log('Export: Parsed links count:', linksToExport.length);
    //             console.log('Export: First link preview:', linksToExport.length > 0 ? JSON.stringify(linksToExport[0], null, 2) : 'No links');
    //         }
            
    //         if (linksToExport.length === 0) {
    //             Alert.alert('No Data', 'There are no links to export.');
    //             return;
    //         }

    //         const content = JSON.stringify(linksToExport, null, 2);
    //         const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    //         const fileName = `linkverse-export-${timestamp}.json`;
            
    //         // Create file in cache directory first (temporary location)
    //         const exportFileUri = FileSystem.cacheDirectory + fileName;
            
    //         await FileSystem.writeAsStringAsync(exportFileUri, content);
            
    //         // Always use Share to let user choose where to save (including Downloads)
    //         Alert.alert(
    //             'Export Ready',
    //             `Your ${linksToExport.length} links have been prepared for export.\n\nTap 'Save to Device' to choose where to save the file (Downloads, Cloud, etc.)`,
    //             [
    //                 {
    //                     text: 'Save to Device',
    //                     onPress: async () => {
    //                         try {
    //                             await Share.share({
    //                                 url: exportFileUri,
    //                                 title: 'Save Linkverse Export',
    //                                 message: `Export your ${linksToExport.length} Linkverse links`,
    //                             });
    //                         } catch (error) {
    //                             console.error('Share error:', error);
    //                             Alert.alert('Export Failed', 'Unable to export the file. Please try again.');
    //                         }
    //                     }
    //                 },
    //                 { text: 'Cancel', style: 'cancel' }
    //             ]
    //         );
    //     } catch (error) {
    //         console.error('Export error:', error);
    //         Alert.alert('Export Failed', 'There was an error exporting your data. Please try again.');
    //     }
    // };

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
                            value={userProfile.name} 
                            onChangeText={(text) => setUserProfile(prev => ({...prev, name: text}))}
                        />
                        <TextInput 
                            placeholder="Email" 
                            style={styles.input} 
                            value={userProfile.email} 
                            onChangeText={(text) => setUserProfile(prev => ({...prev, email: text}))}
                        />
                        <TextInput 
                            placeholder="Mobile Number" 
                            style={styles.input} 
                            value={userProfile.mobile} 
                            onChangeText={(text) => setUserProfile(prev => ({...prev, mobile: text}))}
                        />
                        <TouchableOpacity style={styles.button} onPress={saveProfile}>
                            <Text style={styles.buttonText}>Save Profile</Text>
                        </TouchableOpacity>
                    </View>
                );
            case 'settings':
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
                        {/* <View style={styles.contentCard}>
                            <Text style={styles.contentTitle}>Export Your Data</Text>
                            <TouchableOpacity onPress={exportData} style={[styles.button, { backgroundColor: '#10B981' }]}>
                                <Text style={styles.buttonText}>Export as JSON</Text>
                            </TouchableOpacity>
                        </View> */}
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
                            <Text style={styles.avatarText}>{(userProfile.name?.[0] || userProfile.email?.[0] || "U").toUpperCase()}</Text>
                        </View>
                        <Text style={styles.username}>{userProfile.name || "User"}</Text>
                        <Text style={styles.email}>{userProfile.email || "user@example.com"}</Text>
                    </View>

                    <View style={styles.statsContainer}>
                        <StatCard value={links.length} label="Total Links" />
                        <StatCard value={getTopCategories().categories.length} label="Categories" />
                        <StatCard value={getFavoritesCount()} label="Favorites" />
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Top Categories</Text>
                        <View style={styles.categoriesContainer}>
                            {getTopCategories().categories.map((category, index) => (
                                <View key={index} style={[
                                    styles.categoryBadge, 
                                    category.isSubcategory ? styles.subcategoryBadge : {}
                                ]}>
                                    <Text style={[
                                        styles.categoryText,
                                        category.isSubcategory ? styles.subcategoryText : {}
                                    ]}>{category.name}</Text>
                                    <Text style={[
                                        styles.categoryCount,
                                        category.isSubcategory ? styles.subcategoryCount : {}
                                    ]}>({category.count})</Text>
                                </View>
                            ))}
                        </View>
                    </View>

                    <View style={styles.tabsWrapper}>
                        {['profile', 'settings'].map(tab => (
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
    categoryBadge: { backgroundColor: '#E0E7FF', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center' },
    categoryText: { color: '#4338CA', fontWeight: '600' },
    categoryCount: { color: '#4338CA', fontWeight: '400', fontSize: 12, marginLeft: 4 },
    subcategoryBadge: { backgroundColor: '#DBEAFE' },
    subcategoryText: { color: '#1E40AF', fontSize: 12 },
    subcategoryCount: { color: '#1E40AF', fontSize: 11 },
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
