import { useIsFocused } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { Link, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { icons } from '../../constants/icons';
import { images } from '../../constants/images';
import { Link as LinkType } from '../../interfaces/interfaces'; // Import the Link interface as LinkType

const StatCard = ({ theme, value, icon, label }: { theme: 'blue' | 'amber', value: string, icon: any, label: string }) => {
    return (
        <View style={[styles.statCard, theme === 'blue' ? styles.blueCard : styles.amberCard]}>
            <View style={styles.statCardTop}>
                <Text style={[styles.statValue, theme === 'blue' ? styles.blueText : styles.amberText]}>{value}</Text>
                <Image source={icon} style={styles.statIcon} resizeMode="contain" />
            </View>
            <Text style={[styles.statLabel, theme === 'blue' ? styles.blueLabelText : styles.amberLabelText]}>{label}</Text>
        </View>
    );
};

const LinkCard = ({ item, isGridView, onDelete, onToggleFavorite }: { item: LinkType, isGridView: boolean, onDelete: (id: string) => void, onToggleFavorite: (id: string) => void }) => {
    const [showActions, setShowActions] = useState(false);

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
        Alert.alert('Copied!', 'Link copied to clipboard');
        setShowActions(false);
    };

    const handleShare = async () => {
        try {
            await Share.share({
                message: `${item.title}\n${item.url}`,
                title: item.title,
            });
        } catch (error) {
            console.error('Error sharing:', error);
        }
        setShowActions(false);
    };

    const handleToggleFavorite = () => {
        onToggleFavorite(item.id);
        setShowActions(false);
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
                        setShowActions(false);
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
            onPress={() => setShowActions(!showActions)}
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
                                <Text style={styles.actionIcon}>{item.isFavorite ? '⭐' : '☆'}</Text>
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
    const isFocused = useIsFocused();
    const refreshIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const lastFileModifiedRef = useRef<number>(0);
    
    // Default user data since auth is removed
    const user = { name: 'Guest' };

    // console.log('Current user:', user); // For debugging auth state

    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            console.log('Index: Reading from file:', fileUri);
            
            // Check if file exists first
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (!fileInfo.exists) {
                console.log('Index: Links file does not exist yet, setting empty array');
                setLinks([]);
                return;
            }
            
            const fileContent = await FileSystem.readAsStringAsync(fileUri);
            console.log('Index: Raw file content length:', fileContent.length);
            console.log('Index: Raw file content preview:', fileContent.substring(0, 200));
            
            const parsedLinks = JSON.parse(fileContent);
            console.log('Index: Parsed links count:', parsedLinks.length);
            console.log('Index: First link preview:', parsedLinks.length > 0 ? JSON.stringify(parsedLinks[0], null, 2) : 'No links');
            
            // Don't reverse - links are already added in correct order (newest first)
            setLinks(parsedLinks);
        } catch (error) {
            console.log('Index: Error loading links:', error);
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
            console.error('Error deleting link:', error);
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
            console.error('Error toggling favorite:', error);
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
                <StatCard theme="blue" value={String(links.length)} icon={icons.link} label="Total Links" />
                <StatCard theme="amber" value={String(links.filter(link => link.isFavorite).length)} icon={icons.star} label="Favorites" />
            </View>

            <View style={styles.tabsContainer}>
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
                {/* <Text style={styles.linkCounter}>{filteredLinks.length} links</Text> */}
            </View>

            <View style={styles.viewToggle}>
                <TouchableOpacity
                    style={[styles.toggleButton, isGridView && styles.activeToggle]}
                    onPress={() => setIsGridView(true)}
                >
                    <Text style={styles.toggleText}>⊞</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.toggleButton, !isGridView && styles.activeToggle]}
                    onPress={() => setIsGridView(false)}
                >
                    <Text style={styles.toggleText}>☰</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <FlatList
                    data={filteredLinks}
                    renderItem={({ item }) => <LinkCard item={item} isGridView={isGridView} onDelete={handleDeleteLink} onToggleFavorite={handleToggleFavorite} />}
                    key={isGridView ? 'grid' : 'list'}
                    keyExtractor={item => item.id}
                    ListHeaderComponent={renderHeader}
                    ListEmptyComponent={<EmptyState />}
                    contentContainerStyle={styles.listContent}
                    numColumns={isGridView ? 2 : 1}
                    columnWrapperStyle={isGridView ? styles.row : null}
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
        marginBottom: 24,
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
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 16,
        marginBottom: 24,
        paddingHorizontal: 8,
    },
    statCard: {
        height: 112,
        width: 160,
        borderRadius: 16,
        padding: 26,
        justifyContent: 'space-between',
    },
    blueCard: {
        backgroundColor: '#DBEAFE',
    },
    amberCard: {
        backgroundColor: '#FEF3C7',
    },
    statCardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
    },
    blueText: {
        color: '#1E40AF',
    },
    amberText: {
        color: '#92400E',
    },
    statIcon: {
        width: 32,
        height: 32,
    },
    statLabel: {
        fontSize: 14,
        fontWeight: '600',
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
    tabsWrapper: {
        flexDirection: 'row',
        backgroundColor: '#E5E7EB',
        borderRadius: 25,
        padding: 4,
        marginBottom: 8,
    },
    linkCounter: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: 8,
        alignItems: 'center',
        borderRadius: 25,
    },
    activeTab: {
        backgroundColor: 'white',
    },
    tabText: {
        fontWeight: 'bold',
        color: '#6B7280',
    },
    activeTabText: {
        color: '#2563EB',
    },
    viewToggle: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginBottom: 16,
    },
    toggleButton: {
        padding: 10,
        borderRadius: 50,
        backgroundColor: '#E5E7EB',
        marginLeft: 8,
    },
    activeToggle: {
        backgroundColor: '#DBEAFE',
    },
    toggleIcon: {
        width: 24,
        height: 24,
    },
    toggleText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#4B5563',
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
        justifyContent: 'center',
        alignItems: 'center',
    },
    actionsContainer: {
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 20,
        gap: 12,
    },
    actionText: {
        fontSize: 14,
        color: '#333',
        textAlign: 'left',
        fontWeight: '600',
    },
    linkActions: {
        flexDirection: 'row',
        justifyContent: 'flex-start',
        alignItems: 'center',
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: 25,
        backgroundColor: 'rgba(255,255,255,0.9)',
        minWidth: 120,
        justifyContent: 'flex-start',
        gap: 12,
    },
    actionIcon: {
        fontSize: 20,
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