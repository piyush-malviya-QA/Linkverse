import { useIsFocused } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { Link, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { images } from '../../constants/images';
import { LinkCard } from '../../components/LinkCard';
import { Link as LinkType } from '../../interfaces/interfaces'; // Import the Link interface as LinkType
import { useAuth } from '../../contexts/AuthContext';

const EmptyState = () => (
    <View style={styles.emptyState}>
        <Image source={images.logo} style={styles.emptyLogo} resizeMode="contain" />
        <Text style={styles.emptyTitle}>No links yet</Text>
        <Text style={styles.emptySubtitle}>Add your first link to get started!</Text>
        <Link href="/addlink" asChild>
            <TouchableOpacity style={styles.emptyButton}>
                <LinearGradient
                    colors={['#6D28D9', '#4F46E5']}
                    style={styles.gradientButton}
                >
                    <Text style={styles.buttonText}>Add Link</Text>
                </LinearGradient>
            </TouchableOpacity>
        </Link>
    </View>
);

const Index = () => {
    const [activeTab, setActiveTab] = useState('All Links');
    const [links, setLinks] = useState<LinkType[]>([]);
    const isFocused = useIsFocused();
    const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const lastFileModifiedRef = useRef<number>(0);
    
    const { user } = useAuth();
    
    // console.log('Current user:', user); // For debugging auth state

    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            
            // Check if file exists first
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (!fileInfo.exists) {
                setLinks([]);
                return;
            }
            
            const fileContent = await FileSystem.readAsStringAsync(fileUri);
            
            const parsedLinks = JSON.parse(fileContent);
            
            // Don't reverse - links are already added in correct order (newest first)
            setLinks(parsedLinks);
        } catch (error) {
            setLinks([]);
        }
    };

    const handleDeleteLink = async (linkId: string) => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const updatedLinks = links.filter(link => link.id !== linkId);
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to delete link');
        }
    };

    const handleToggleFavorite = async (linkId: string) => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const updatedLinks = links.map(link => 
                link.id === linkId 
                    ? { ...link, isFavorite: !link.isFavorite }
                    : link
            );
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to update favorite status');
        }
    };

    const checkForUpdates = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            
            if (fileInfo.exists && fileInfo.modificationTime) {
                const modTime = fileInfo.modificationTime * 1000; // Convert to milliseconds
                if (modTime !== lastFileModifiedRef.current) {
                    lastFileModifiedRef.current = modTime;
                    await fetchLinks();
                }
            }
        } catch {
            // Ignore errors in background checking
        }
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
            
            // Set up periodic checking for file changes when app is focused
            refreshIntervalRef.current = setInterval(checkForUpdates, 2000); // Check every 2 seconds
            
            return () => {
                if (refreshIntervalRef.current) {
                    clearInterval(refreshIntervalRef.current);
                    refreshIntervalRef.current = null;
                }
            };
        } else {
            // Clear interval when not focused
            if (refreshIntervalRef.current) {
                clearInterval(refreshIntervalRef.current);
                refreshIntervalRef.current = null;
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isFocused]);

    // Close actions when tab changes
    useEffect(() => {
        // Actions are now handled internally by the LinkCard component
    }, [activeTab]);

    

    const getFilteredLinks = () => {
        switch (activeTab) {
            case 'Today':
                // Show links added today
                const today = new Date();
                const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
                
                return links.filter(link => {
                    // Use createdAt if available, otherwise fall back to extracting date from ID
                    let linkDate: Date;
                    if (link.createdAt) {
                        linkDate = new Date(link.createdAt);
                    } else {
                        // Fallback: extract timestamp from ID (for backward compatibility)
                        try {
                            linkDate = new Date(parseInt(link.id));
                        } catch {
                            return false; // Skip links with invalid dates
                        }
                    }
                    return linkDate >= todayStart && linkDate < todayEnd;
                });
            case 'Favorites':
                return links.filter(link => link.isFavorite); // Show only favorite links
            default:
                return links;
        }
    };

    const filteredLinks = getFilteredLinks();

    const getTabCount = (tab: string) => {
        switch (tab) {
            case 'Today':
                // Show links added today
                const today = new Date();
                const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
                
                return links.filter(link => {
                    let linkDate: Date;
                    if (link.createdAt) {
                        linkDate = new Date(link.createdAt);
                    } else {
                        try {
                            linkDate = new Date(parseInt(link.id));
                        } catch {
                            return false;
                        }
                    }
                    return linkDate >= todayStart && linkDate < todayEnd;
                }).length;
            case 'Favorites':
                return links.filter(link => link.isFavorite).length;
            default:
                return links.length;
        }
    };

    // const handleDebugApi = async () => {
    //     console.log('=== Starting API Debug Test ===');
    //     await debugMicrolinkApi('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    //     console.log('=== Debug Test Complete ===');
    // };

    const renderHeader = () => (
        <View style={styles.header}>
            <View style={styles.headerTop}>
                <View>
                    <Text style={styles.title}>
                        {user?.user_metadata?.full_name ? `${user.user_metadata.full_name.split(' ')[0]}'s Linkverse` : 'Your Linkverse'} 
                    </Text>
                    <Text style={styles.subtitle}>Manage your links effortlessly</Text>
                </View>
                
            </View>

            <View style={styles.tabsContainer}>
                <View style={styles.tabsAndToggleWrapper}>
                    <View style={styles.tabsWrapper}>
                        {['All Links', 'Today', 'Favorites'].map(tab => (
                            <TouchableOpacity
                                key={tab}
                                style={[styles.tab, activeTab === tab && styles.activeTab]}
                                onPress={() => setActiveTab(tab)}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>
                                    {tab} ({getTabCount(tab)})
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
                {/* <Text style={styles.linkCounter}>{filteredLinks.length} links</Text> */}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#ffffffff', '#ffffffff']} style={styles.gradient}>
                <FlatList
                    data={filteredLinks}
                    renderItem={({ item }) => (
                        <LinkCard 
                            link={item} 
                            onFavorite={handleToggleFavorite} 
                            onDelete={handleDeleteLink}
                            onSelect={(id) => router.push(`/links/${id}`)}
                        />
                    )}
                    keyExtractor={item => item.id}
                    ListHeaderComponent={renderHeader}
                    ListEmptyComponent={<EmptyState />}
                    contentContainerStyle={styles.listContent}
                    removeClippedSubviews={false}
                    maxToRenderPerBatch={20}
                    windowSize={21}
                    initialNumToRender={10}
                    updateCellsBatchingPeriod={50}
                />
            </LinearGradient>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F9FAFB',
    },
    gradient: {
        flex: 1,
    },
    header: {
        padding: 12,
        paddingTop: 16,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
    },
    subtitle: {
        fontSize: 16,
        color: '#6B7280',
        marginTop: 4,
    },
    addButton: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 25,
    },
    addButtonText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
    },
    tabsContainer: {
        marginBottom: 10,
        paddingHorizontal: 2,
    },
    tabsAndToggleWrapper: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    tabsWrapper: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: 'rgba(255, 255, 255, 0.9)',
        borderRadius: 16,
        padding: 6,
        elevation: 5,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
    },
    linkCounter: {
        fontSize: 16,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        borderRadius: 12,
        marginHorizontal: 2,
    },
    activeTab: {
        backgroundColor: '#6366F1',
        shadowColor: '#6366F1',
        shadowOffset: {
            width: 0,
            height: 6,
        },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 6,
    },
    tabText: {
        fontWeight: '600',
        color: '#64748B',
        fontSize: 14,
        letterSpacing: 0.5,
        textAlign: 'center',
    },
    activeTabText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 16,
        letterSpacing: 0.5,
    },
    viewToggle: {
        flexDirection: 'row',
        gap: 8,
    },
    toggleButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 1,
        },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    activeToggle: {
        backgroundColor: '#6366F1',
    },
    toggleIcon: {
        width: 24,
        height: 24,
    },
    toggleText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#6B7280',
    },
    activeToggleText: {
        color: '#FFFFFF',
    },
    listContent: {
        paddingHorizontal: 8,
        paddingBottom: 16,
    },
    row: {
        justifyContent: 'space-between',
    },
    linkCard: {
        backgroundColor: 'white',
        borderRadius: 8,
        padding: 5,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 3.84,
        elevation: 5,
    },
    gridCard: {
        width: '48%',
        flexDirection: 'column',
        justifyContent: 'space-between',
    },
    listCard: {
        width: '100%',
        minHeight: 120,
    },
    linkImage: {
        width: '100%',
        height: 100,
        borderRadius: 8,
        marginBottom: 8,
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
    },
    favoriteOverlay: {
        position: 'absolute',
        top: 8,
        right: 8,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        borderRadius: 16,
        padding: 4,
        paddingHorizontal: 8,
    },
    linkCardHeader: {
        marginLeft: 8,
        marginBottom: 8,
    },
    openLinkFloatingButton: {
        position: 'absolute',
        top: 8,
        right: 8,
        zIndex: 10,
    },
    openLinkButton: {
        padding: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    openLinkIconContainer: {
        width: 28,
        height: 28,
        backgroundColor: 'rgba(255, 255, 255, 0.9)',
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 4,
    },
    openLinkIcon: {
        fontSize: 12,
        color: '#374151',
        fontWeight: '600',
    },
    favicon: {
        width: 40,
        height: 40,
        borderRadius: 8,
    },
    faviconSmall: {
        width: 32,
        height: 32,
        borderRadius: 6,
    },
    fallbackFavicon: {
        backgroundColor: '#E5E7EB',
        justifyContent: 'center',
        alignItems: 'center',
    },
    fallbackFaviconText: {
        fontSize: 14,
        color: '#6B7280',
    },
    linkInfo: {
        flex: 1,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    linkTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1F2937',
        lineHeight: 22,
        marginBottom: 2,
    },
    favoriteCard: {
        borderLeftWidth: 4,
        borderLeftColor: '#EF4444',
    },
    favoriteIcon: {
        fontSize: 14,
        color: '#FFD700',
    },
    linkDomain: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 1,
        flexShrink: 1,
    },
    linkDescription: {
        marginLeft: 8,
        fontSize: 12,
        color: '#4B5563',
        marginBottom: 8,
        flex: 1,
    },
    linkMeta: {
        marginLeft: 8,
        flexDirection: 'column',
        alignItems: 'flex-start',
        marginBottom: 1,
    },
    categoryContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 4,
    },
    categoryBadge: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        flexShrink: 1,
    },
    categoryText: {
        fontSize: 12,
        color: '#4B5563',
    },
    subcategoryBadge: {
        backgroundColor: '#DBEAFE',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        flexShrink: 1,
    },
    subcategoryText: {
        fontSize: 10,
        color: '#1E40AF',
        fontWeight: '500',
    },
    platformBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        flexShrink: 1,
    },
    platformText: {
        fontSize: 10,
        color: '#92400E',
        fontWeight: '500',
    },
    creatorText: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 4,
        marginBottom: 5
    },
    actionsOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 8,
        overflow: 'hidden',
    },
    overlayGradient: {
        flex: 1,
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 8,
    },
    actionsContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 8,
        gap: 8,
        flexWrap: 'wrap',
    },
    actionText: {
        fontSize: 11,
        color: '#333',
        textAlign: 'center',
        fontWeight: '600',
        marginTop: 2,
    },
    linkActions: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        alignItems: 'center',
    },
    actionButton: {
        flexDirection: 'column',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 8,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.95)',
        minWidth: 60,
        maxWidth: 80,
        justifyContent: 'center',
        gap: 4,
        flex: 1,
    },
    actionIcon: {
        fontSize: 16,
    },
    
    moreText: {
        fontWeight: 'bold',
        fontSize: 16,
        color: '#6B7280',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyLogo: {
        width: 128,
        height: 128,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginTop: 16,
        color: '#1F2937',
    },
    emptySubtitle: {
        fontSize: 16,
        color: '#6B7280',
        marginTop: 8,
    },
    emptyButton: {
        marginTop: 24,
    },
    gradientButton: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 25,
    },
    buttonText: {
        color: 'white',
        fontWeight: 'bold',
    },
});

export default Index;