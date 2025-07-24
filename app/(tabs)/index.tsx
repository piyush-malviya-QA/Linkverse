import { useIsFocused } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { Link, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SharedLinkBadge } from '../../components';
import { icons } from '../../constants/icons';
import { images } from '../../constants/images';
import { Link as LinkType } from '../../interfaces/interfaces'; // Import the Link interface as LinkType

const StatCard = ({ theme, value, icon, label }: { theme: 'blue' | 'amber', value: string, icon: any, label: string }) => {
    return (
        <View style={styles.statItem}>
            <View style={[styles.statIconContainer, theme === 'blue' ? styles.blueIconContainer : styles.amberIconContainer]}>
                {theme === 'amber' && label === 'Favorites' ? (
                    <Text style={styles.heartIcon}>❤️</Text>
                ) : (
                    <Image source={icon} style={styles.statIcon} resizeMode="contain" />
                )}
            </View>
            <View style={styles.statContent}>
                <Text style={[styles.statValue, theme === 'blue' ? styles.blueText : styles.amberText]}>{value}</Text>
                <Text style={[styles.statLabel, theme === 'blue' ? styles.blueLabelText : styles.amberLabelText]}>{label}</Text>
            </View>
        </View>
    );
};

const LinkCard = ({ item, isGridView, onDelete, onToggleFavorite, showActions, onToggleActions }: { item: LinkType, isGridView: boolean, onDelete: (id: string) => void, onToggleFavorite: (id: string) => void, showActions: boolean, onToggleActions: () => void }) => {

    const handleOpenLink = () => {
        if (item.url) {
            Linking.openURL(item.url);
        }
    };

    const handleLongPress = () => {
        // Navigate to link details page on long press
        if (item.id) {
            router.push(`/links/${item.id}`);
        }
    };

    const handleCopy = async () => {
        await Clipboard.setStringAsync(item.url);
        onToggleActions();
    };

    const handleShare = async () => {
        // Show options: regular share or share with friends
        Alert.alert(
            'Share Link',
            'Choose how you want to share this link:',
            [
                {
                    text: 'Share with Friends',
                    onPress: () => {
                        // This would open the FriendsList with the link to share
                        // For now, just show a message
                        Alert.alert('Share with Friends', 'This feature will open your friends list to share directly with them.');
                    }
                },
                {
                    text: 'Share via System',
                    onPress: async () => {
                        try {
                            await Share.share({
                                message: `${item.title}\n${item.url}`,
                                title: item.title,
                            });
                        } catch (error) {
                            // Error sharing handled silently
                        }
                    }
                },
                { text: 'Cancel', style: 'cancel' }
            ]
        );
        onToggleActions();
    };

    const handleToggleFavorite = () => {
        onToggleFavorite(item.id);
        onToggleActions();
    };

    const handleDelete = () => {
        Alert.alert(
            'Delete Link',
            'Are you sure you want to delete this link?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Delete', 
                    style: 'destructive',
                    onPress: () => {
                        onDelete(item.id);
                        onToggleActions();
                    }
                }
            ]
        );
    };

    // Prefer item.image, else nothing
    const imageSource =
        item.image && item.image.trim() !== ''
            ? { uri: item.image }
            : null;

    return (
        <TouchableOpacity
            activeOpacity={0.85}
            onPress={onToggleActions}
            onLongPress={handleLongPress}
            style={[
                styles.linkCard, 
                isGridView ? styles.gridCard : styles.listCard,
                item.isFavorite && styles.favoriteCard
            ]}
        >
            {imageSource && (
                <View style={styles.imageContainer}>
                    <Image source={imageSource} style={styles.linkImage} resizeMode="cover" />
                    <TouchableOpacity onPress={handleOpenLink} style={styles.openLinkFloatingButton}>
                        <View style={styles.openLinkIconContainer}>
                            <Text style={styles.openLinkIcon}>↗</Text>
                        </View>
                    </TouchableOpacity>
                </View>
            )}
            <View style={styles.linkCardHeader}>
                <View style={styles.linkInfo}>
                    <Text style={styles.linkTitle} numberOfLines={3}>{item.title}</Text>
                    <Text style={styles.linkDomain} numberOfLines={1}>{item.domain}</Text>
                </View>
            </View>
            <Text style={styles.linkDescription} numberOfLines={isGridView ? 2 : 3}>{item.description}</Text>
            
            {/* Show shared link badge if this link was shared by a friend */}
            <SharedLinkBadge link={item} />
            
            <View style={styles.linkMeta}>
                <View style={styles.categoryContainer}>
                    <View style={styles.categoryBadge}>
                        <Text style={styles.categoryText} numberOfLines={1}>
                            {item.aiClassification?.category || item.category?.name || 'N/A'}
                            {item.isAnalyzing && ' 🔄'}
                            {item.aiClassification && !item.isAnalyzing && ' ✓'}
                        </Text>
                    </View>
                    {item.aiClassification?.subcategory && item.aiClassification.subcategory !== 'Unknown' && (
                        <View style={styles.subcategoryBadge}>
                            <Text style={styles.subcategoryText} numberOfLines={1}>
                                {item.aiClassification.subcategory}
                            </Text>
                        </View>
                    )}
                    {item.aiClassification?.platform && item.aiClassification.platform !== 'Unknown' && (
                        <View style={styles.platformBadge}>
                            <Text style={styles.platformText} numberOfLines={1}>
                                🌐 {item.aiClassification.platform}
                            </Text>
                        </View>
                    )}
                </View>
                {item.creator && <Text style={styles.creatorText} numberOfLines={1}>{item.creator}</Text>}
            </View>
            
            {showActions && (
                <View style={styles.actionsOverlay}>
                    <LinearGradient
                        colors={['rgba(0,0,0,0.8)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.3)']}
                        style={styles.overlayGradient}
                    >
                        <View style={styles.actionsContainer}>
                            <TouchableOpacity onPress={handleCopy} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>📋</Text>
                                <Text style={styles.actionText}>Copy</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleShare} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>📤</Text>
                                <Text style={styles.actionText}>Share</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleToggleFavorite} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>{item.isFavorite ? '❤️' : '🤍'}</Text>
                                <Text style={styles.actionText}>{item.isFavorite ? 'Unfav' : 'Fav'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleDelete} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>🗑️</Text>
                                <Text style={styles.actionText}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </LinearGradient>
                </View>
            )}
        </TouchableOpacity>
    );
};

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
    const [isGridView, setIsGridView] = useState(true);
    const [activeTab, setActiveTab] = useState('All Links');
    const [links, setLinks] = useState<LinkType[]>([]);
    const [activeCardId, setActiveCardId] = useState<string | null>(null);
    const isFocused = useIsFocused();
    const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const lastFileModifiedRef = useRef<number>(0);
    
    // Default user data since auth is removed
    const user = { name: 'Guest' };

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

    const handleToggleActions = (linkId: string) => {
        setActiveCardId(activeCardId === linkId ? null : linkId);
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
        setActiveCardId(null);
    }, [activeTab, isGridView]);

    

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
                        {user?.name ? `${user.name}'s Linkverse` : 'Your Linkverse'} ✨
                    </Text>
                    <Text style={styles.subtitle}>Manage your links effortlessly</Text>
                </View>
                
            </View>

            <View style={styles.statsContainer}>
                <LinearGradient
                    colors={['#FFFFFF', '#F9FAFB']}
                    style={styles.statsCard}
                >
                    <StatCard theme="blue" value={String(links.length)} icon={icons.link} label="Total Links" />
                    <View style={styles.statsDivider} />
                    <StatCard theme="amber" value={String(links.filter(link => link.isFavorite).length)} icon={icons.star} label="Favorites" />
                </LinearGradient>
            </View>

            <View style={styles.tabsContainer}>
                <View style={styles.tabsAndToggleWrapper}>
                    <View style={styles.tabsWrapper}>
                        {['All Links', 'Today', 'Favorites'].map(tab => (
                            <TouchableOpacity
                                key={tab}
                                style={[styles.tab, activeTab === tab && styles.activeTab]}
                                onPress={() => setActiveTab(tab)}
                            >
                                <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                    
                    <View style={styles.viewToggle}>
                        <TouchableOpacity
                            style={[styles.toggleButton, isGridView && styles.activeToggle]}
                            onPress={() => setIsGridView(true)}
                        >
                            <Text style={[styles.toggleText, isGridView && styles.activeToggleText]}>⊞</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.toggleButton, !isGridView && styles.activeToggle]}
                            onPress={() => setIsGridView(false)}
                        >
                            <Text style={[styles.toggleText, !isGridView && styles.activeToggleText]}>☰</Text>
                        </TouchableOpacity>
                    </View>
                </View>
                {/* <Text style={styles.linkCounter}>{filteredLinks.length} links</Text> */}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <FlatList
                    data={filteredLinks}
                    renderItem={({ item }) => (
                        <LinkCard 
                            item={item} 
                            isGridView={isGridView} 
                            onDelete={handleDeleteLink} 
                            onToggleFavorite={handleToggleFavorite}
                            showActions={activeCardId === item.id}
                            onToggleActions={() => handleToggleActions(item.id)}
                        />
                    )}
                    key={`flatlist-${isGridView ? 'grid' : 'list'}`}
                    keyExtractor={item => item.id}
                    ListHeaderComponent={renderHeader}
                    ListEmptyComponent={<EmptyState />}
                    contentContainerStyle={styles.listContent}
                    numColumns={isGridView ? 2 : 1}
                    columnWrapperStyle={isGridView ? styles.row : null}
                    onScrollBeginDrag={() => setActiveCardId(null)}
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
        padding: 5,
        paddingTop: 10,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    title: {
        fontSize: 32,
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
        paddingHorizontal: 20,
        borderRadius: 25,
    },
    addButtonText: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
    },
    statsContainer: {
        marginBottom: 20,
        paddingHorizontal: 16,
    },
    statsCard: {
        borderRadius: 16,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
    },
    statItem: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    statIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    statIcon: {
        width: 20,
        height: 20,
    },
    heartIcon: {
        fontSize: 20,
        textAlign: 'center',
    },
    statContent: {
        flex: 1,
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    statLabel: {
        fontSize: 13,
        fontWeight: '600',
        opacity: 0.8,
    },
    statsDivider: {
        width: 1,
        height: 40,
        backgroundColor: '#E5E7EB',
        marginHorizontal: 12,
    },
    blueIconContainer: {
        backgroundColor: '#DBEAFE',
    },
    amberIconContainer: {
        backgroundColor: '#FEF3C7',
    },
    blueText: {
        color: '#1E40AF',
    },
    amberText: {
        color: '#92400E',
    },
    blueLabelText: {
        color: '#2563EB',
    },
    amberLabelText: {
        color: '#D97706',
    },
    tabsContainer: {
        marginBottom: 16,
    },
    tabsAndToggleWrapper: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    tabsWrapper: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: '#E5E7EB',
        borderRadius: 25,
        padding: 4,
    },
    linkCounter: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        borderRadius: 20,
    },
    activeTab: {
        backgroundColor: 'white',
    },
    tabText: {
        fontWeight: 'bold',
        color: '#6B7280',
        fontSize: 13,
    },
    activeTabText: {
        color: '#2563EB',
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
        paddingHorizontal: 16,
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
        paddingHorizontal: 12,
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
        paddingHorizontal: 24,
        borderRadius: 25,
    },
    buttonText: {
        color: 'white',
        fontWeight: 'bold',
    },
});

export default Index;