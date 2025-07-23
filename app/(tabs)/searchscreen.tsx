import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Image, ImageStyle, Modal, StyleSheet, Text, TextInput, TextStyle, TouchableOpacity, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { icons } from '../../constants/icons';
import { Link } from '../../interfaces/interfaces';

// Helper function to get favicon URL
const getFaviconUrl = (domain: string): string => {
    if (!domain) return '';
    
    // Remove www. and get clean domain
    const cleanDomain = domain.replace(/^www\./, '');
    
    // Use Google's favicon service as fallback
    return `https://www.google.com/s2/favicons?sz=64&domain=${cleanDomain}`;
};

const LinkCard = ({ item }: { item: Link }) => {
    const handlePress = async () => {
        try {
            if (item.url) {
                await Linking.openURL(item.url);
            }
        } catch {
            Alert.alert('Error', 'Unable to open the link');
        }
    };

    const handleLongPress = () => {
        router.push(`/links/${item.id}`);
    };

    // Get thumbnail image (either the extracted image or favicon)
    const getThumbnail = () => {
        if (item.image) {
            return item.image;
        }
        return getFaviconUrl(item.domain || '');
    };

    const [imageError, setImageError] = useState(false);

    return (
        <TouchableOpacity 
            style={[
                styles.linkCard,
                item.isFavorite && styles.favoriteCard
            ]}
            onPress={handlePress}
            onLongPress={handleLongPress}
            activeOpacity={0.7}
            delayLongPress={500}
        >
            <View style={styles.cardContent}>
                {/* Thumbnail */}
                <View style={styles.thumbnailContainer}>
                    {!imageError ? (
                        <Image 
                            source={{ uri: getThumbnail() }}
                            style={styles.thumbnail}
                            resizeMode="cover"
                            onError={() => setImageError(true)}
                        />
                    ) : (
                        <View style={[styles.thumbnail, styles.thumbnailFallback]}>
                            <Image source={icons.link} style={styles.thumbnailIcon} />
                        </View>
                    )}
                </View>

                {/* Content */}
                <View style={styles.contentContainer}>
                    {/* Title */}
                    <Text style={styles.linkTitle} numberOfLines={3}>
                        {item.title}
                    </Text>
                    
                    {/* Domain */}
                    <Text style={styles.linkDomain} numberOfLines={1}>
                        {item.domain}
                    </Text>
                    
                    {/* Description */}
                    {item.description && (
                        <Text style={styles.linkDescription} numberOfLines={3}>
                            {item.description}
                        </Text>
                    )}
                    
                    {/* Badges */}
                    <View style={styles.badgeContainer}>
                        {/* Category Badge */}
                        <View style={styles.categoryBadge}>
                            <Text style={styles.categoryText}>
                                {item.aiClassification?.category || item.category?.name || 'General'}
                                {item.isAnalyzing && ' 🔄'}
                                {item.aiClassification && !item.isAnalyzing && ' ✓'}
                            </Text>
                        </View>
                        
                        {/* Subcategory Badge */}
                        {item.aiClassification?.subcategory && item.aiClassification.subcategory !== 'Unknown' && (
                            <View style={styles.subcategoryBadge}>
                                <Text style={styles.subcategoryText}>
                                    {item.aiClassification.subcategory}
                                </Text>
                            </View>
                        )}
                        
                        {/* Platform Badge */}
                        {item.aiClassification?.platform && item.aiClassification.platform !== 'Unknown' && (
                            <View style={styles.platformBadge}>
                                <Text style={styles.platformText}>
                                    🌐 {item.aiClassification.platform}
                                </Text>
                            </View>
                        )}
                        
                        {/* Domain Badge */}
                        {/* {item.domain && (
                            <View style={styles.domainBadge}>
                                <Text style={styles.domainText}>
                                    {item.domain.replace(/^www\./, '')}
                                </Text>
                            </View>
                        )} */}
                    </View>
                </View>
            </View>
        </TouchableOpacity>
    );
};

const SearchScreen = () => {
    const [allLinks, setAllLinks] = useState<Link[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<string | null>('All');
    const [domainFilter, setDomainFilter] = useState('All');
    const [monthFilter, setMonthFilter] = useState('All');
    const [isMonthModalVisible, setMonthModalVisible] = useState(false);

    const [isCategoryModalVisible, setCategoryModalVisible] = useState(false);
    const [isDomainModalVisible, setDomainModalVisible] = useState(false);
    const isFocused = useIsFocused();

    // Helper function to extract clean domain name
    const getCleanDomainName = (domain: string): string => {
        if (!domain) return domain;
        
        // Remove www. prefix
        let cleanDomain = domain.replace(/^www\./, '');
        
        // Extract main domain name (remove subdomain and TLD for common cases)
        const parts = cleanDomain.split('.');
        if (parts.length >= 2) {
            // For common TLDs, just take the main name
            const commonTLDs = ['com', 'org', 'net', 'edu', 'gov', 'co', 'io', 'app'];
            const lastPart = parts[parts.length - 1];
            const secondLastPart = parts[parts.length - 2];
            
            if (commonTLDs.includes(lastPart)) {
                return secondLastPart.charAt(0).toUpperCase() + secondLastPart.slice(1);
            }
        }
        
        // Fallback: capitalize first letter
        return cleanDomain.charAt(0).toUpperCase() + cleanDomain.slice(1);
    };

    // Helper function to format month-year from link ID
    const getMonthYearFromLink = useCallback((link: Link): string => {
        try {
            // Use createdAt field if available, otherwise fall back to ID extraction
            let date: Date;
            if (link.createdAt) {
                date = new Date(link.createdAt);
            } else {
                // Fallback: extract timestamp from ID (for backward compatibility)
                date = new Date(parseInt(link.id));
            }
            const month = date.toLocaleDateString('en-US', { month: 'long' });
            const year = date.getFullYear();
            return `${month} ${year}`;
        } catch {
            return 'Unknown';
        }
    }, []);

    // Helper function to check if month-year matches filter
    const doesMonthYearMatch = useCallback((link: Link, filterValue: string): boolean => {
        if (filterValue === 'All') return true;
        return getMonthYearFromLink(link) === filterValue;
    }, [getMonthYearFromLink]);

    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                // Links are already stored in newest-first order due to unshift() in addlink
                setAllLinks(JSON.parse(fileContent));
            }
        } catch (e) {
            console.error("Failed to fetch links:", e);
        }
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
        }
    }, [isFocused]);

    const { categories, domains, months, subcategories } = useMemo(() => {
        const allCategories = new Set<string>();
        const allSubcategories = new Set<string>();
        const allPlatforms = new Set<string>();
        const allDomains = new Set<string>();
        const allMonths = new Set<string>();
        const allCreators = new Set<string>();

        allLinks.forEach(link => {
            // Add rule-based categories
            if (link.category?.name) allCategories.add(link.category.name);
            
            // Add AI-enhanced categories, subcategories, and platforms
            if (link.aiClassification) {
                if (link.aiClassification.category && link.aiClassification.category !== 'Other') {
                    allCategories.add(link.aiClassification.category);
                }
                if (link.aiClassification.subcategory && link.aiClassification.subcategory !== 'Unknown') {
                    allSubcategories.add(link.aiClassification.subcategory);
                }
                if (link.aiClassification.platform && link.aiClassification.platform !== 'Unknown') {
                    allPlatforms.add(link.aiClassification.platform);
                }
            }
            
            if (link.domain) {
                const cleanDomain = getCleanDomainName(link.domain);
                allDomains.add(cleanDomain);
            }
            if (link.creator) allCreators.add(link.creator);
            if (link.id) {
                const monthYear = getMonthYearFromLink(link);
                if (monthYear !== 'Unknown') allMonths.add(monthYear);
            }
        });

        // Combine categories with subcategories for the filter (exclude platforms)
        const combinedCategories = new Set<string>();
        combinedCategories.add('All');
        
        // Add main categories
        Array.from(allCategories).forEach(cat => combinedCategories.add(cat));
        
        // Add subcategories without prefix
        Array.from(allSubcategories).forEach(sub => combinedCategories.add(sub));
        
        // Platforms are shown in individual link cards, not in category filter

        // Sort months by date (most recent first)
        const sortedMonths = Array.from(allMonths).sort((a, b) => {
            if (a === 'Unknown' || b === 'Unknown') return 0;
            
            // Parse the month-year strings properly
            try {
                const dateA = new Date(Date.parse(a + " 1")); // Add day to make it parseable
                const dateB = new Date(Date.parse(b + " 1"));
                
                if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) return 0;
                
                return dateB.getTime() - dateA.getTime();
            } catch {
                return 0;
            }
        });

        return {
            categories: Array.from(combinedCategories).sort((a, b) => {
                // Keep 'All' first
                if (a === 'All') return -1;
                if (b === 'All') return 1;
                
                // Sort main categories first, then subcategories
                const aIsSubcategory = allSubcategories.has(a);
                const bIsSubcategory = allSubcategories.has(b);
                
                // Main categories before subcategories
                if (!aIsSubcategory && bIsSubcategory) return -1;
                if (aIsSubcategory && !bIsSubcategory) return 1;
                
                return a.localeCompare(b);
            }),
            domains: ['All', ...Array.from(allDomains).sort()],
            months: ['All', ...sortedMonths],
            subcategories: allSubcategories, // Add subcategories to the returned object
        };
    }, [allLinks, getMonthYearFromLink]);

    const filteredLinks = useMemo(() => {
        let links = allLinks;

        if (activeCategory && activeCategory !== 'All') {
            links = links.filter(link => {
                // Check if the selected category is a subcategory
                if (subcategories.has(activeCategory)) {
                    return link.aiClassification?.subcategory === activeCategory;
                }
                
                // Handle main category filtering
                return link.category?.name === activeCategory || 
                       link.aiClassification?.category === activeCategory;
            });
        }
        if (domainFilter && domainFilter !== 'All') {
            links = links.filter(link => {
                const cleanDomain = getCleanDomainName(link.domain || '');
                return cleanDomain === domainFilter;
            });
        }
        if (monthFilter && monthFilter !== 'All') {
            links = links.filter(link => doesMonthYearMatch(link, monthFilter));
        }
        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            links = links.filter(link =>
                link.title?.toLowerCase().includes(lowercasedQuery) ||
                link.description?.toLowerCase().includes(lowercasedQuery)
            );
        }

        // Sort by creation date (newest first) to maintain consistent ordering
        return links.sort((a, b) => {
            const dateA = new Date(a.createdAt || 0).getTime();
            const dateB = new Date(b.createdAt || 0).getTime();
            return dateB - dateA; // Newest first
        });
    }, [allLinks, searchQuery, activeCategory, domainFilter, monthFilter, doesMonthYearMatch, subcategories]);

    const clearAllFilters = () => {
        setSearchQuery('');
        setActiveCategory('All');
        setDomainFilter('All');
        setMonthFilter('All');
    };

    const areFiltersActive = useCallback(() => {
        return searchQuery !== '' || activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All';
    }, [searchQuery, activeCategory, domainFilter, monthFilter]);


    const renderFilterModal = (visible: boolean, setVisible: (visible: boolean) => void, data: string[], onSelect: (value: string) => void, title: string) => (
        <Modal
            animationType="none" // Disable animations for instant display
            transparent={true}
            visible={visible}
            onRequestClose={() => setVisible(false)}
            hardwareAccelerated={true} // Use hardware acceleration for better performance
        >
            <View style={styles.modalContainer}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>{title}</Text>
                    <FlatList
                        data={data}
                        keyExtractor={(item) => item}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={styles.modalItem}
                                onPress={() => {
                                    onSelect(item);
                                    setVisible(false);
                                }}
                                activeOpacity={0.6}
                            >
                                <Text style={styles.modalItemText}>{item}</Text>
                            </TouchableOpacity>
                        )}
                        initialNumToRender={data.length} // Pre-render all items
                        removeClippedSubviews={false} // Ensure all items are rendered
                        showsVerticalScrollIndicator={false}
                    />
                    <TouchableOpacity 
                        style={styles.modalCloseButton} 
                        onPress={() => setVisible(false)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.modalCloseButtonText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
    const header = useCallback(() => (
    <View style={styles.header}>
        <Text style={styles.title}>Search Links</Text>
        <View style={styles.searchBar}>
            <Image source={icons.search} style={styles.searchIcon} />
            <TextInput
                placeholder="Search by title or description..."
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                // ✅ Prevent keyboard from hiding by keeping focus intact
                blurOnSubmit={false}
                autoCorrect={false}
                autoCapitalize="none"
            />
        </View>

        <View style={styles.combinedFiltersSection}>
            <Text style={styles.sectionTitle}>Filters</Text>
            <View style={styles.filtersGrid}>
                <View style={styles.filterRow}>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setDomainModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{domainFilter === 'All' ? 'Domain/Platform' : domainFilter}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setMonthModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{monthFilter === 'All' ? 'Select Month' : monthFilter}</Text>
                    </TouchableOpacity>
                </View>
                <View style={styles.filterRow}>
                    <TouchableOpacity style={styles.fullWidthFilter} onPress={() => setCategoryModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{activeCategory === 'All' ? 'Select Category' : activeCategory}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>

        {areFiltersActive() && (
            <TouchableOpacity onPress={clearAllFilters} style={styles.clearButton}>
                <Text style={styles.clearButtonText}>Clear All Filters</Text>
            </TouchableOpacity>
        )}

        <Text style={styles.resultsCount}>
            {filteredLinks.length} {filteredLinks.length === 1 ? 'link' : 'links'} found
        </Text>
    </View>
), [
    domainFilter,
    monthFilter,
    activeCategory,
    filteredLinks.length,
    areFiltersActive,
    searchQuery,
]);


    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
            <FlatList
            data={filteredLinks}
            renderItem={({ item }) => <LinkCard item={item} />}
            keyExtractor={item => item.id}
            ListHeaderComponent={header}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={() => (
                <View style={styles.emptyState}>
                <Text style={styles.emptyText}>No links found.</Text>
                </View>
            )}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            />
            </LinearGradient>
            {renderFilterModal(isCategoryModalVisible, setCategoryModalVisible, categories, setActiveCategory, 'Select Category')}
            {renderFilterModal(isDomainModalVisible, setDomainModalVisible, domains, setDomainFilter, 'Select Domain')}
            {renderFilterModal(isMonthModalVisible, setMonthModalVisible, months, setMonthFilter, 'Select Month')}

        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { 
        flex: 1, 
        backgroundColor: '#F9FAFB' 
    } as ViewStyle,
    gradient: { 
        flex: 1 
    } as ViewStyle,
    header: { 
        paddingHorizontal: 16, 
        paddingTop: 12 
    } as ViewStyle,
    title: { 
        fontSize: 32, 
        fontWeight: 'bold', 
        color: '#1F2937' 
    } as TextStyle,
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        borderRadius: 999,
        paddingHorizontal: 16,
        marginTop: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 3
    } as ViewStyle,
    searchIcon: { 
        width: 24, 
        height: 24, 
        opacity: 0.4, 
        marginRight: 8 
    } as ImageStyle,
    searchInput: { 
        flex: 1, 
        fontSize: 16, 
        paddingVertical: 12 
    } as TextStyle,
    filtersContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 16,
        gap: 8
    } as ViewStyle,
    filterInput: {
        flex: 1,
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 12,
        fontSize: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
        minHeight: 44,
        justifyContent: 'center'
    } as ViewStyle,
    filterText: {
        fontSize: 14,
        color: '#374151',
        flexShrink: 1
    } as TextStyle,
    categoriesSection: { 
        marginTop: 24 
    } as ViewStyle,
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#374151',
        marginBottom: 12
    } as TextStyle,
    clearButton: {
        backgroundColor: '#EF4444',
        borderRadius: 12,
        padding: 12,
        alignItems: 'center',
        marginTop: 16
    } as ViewStyle,
    combinedFiltersSection: {
        marginTop: 24
    } as ViewStyle,
    filtersGrid: {
        flexDirection: 'column',
        gap: 12
    } as ViewStyle,
    filterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12
    } as ViewStyle,
    fullWidthFilter: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 12,
        fontSize: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
        minHeight: 44,
        justifyContent: 'center',
        width: '100%'
    } as ViewStyle,
    clearButtonText: { 
        color: 'white', 
        fontWeight: 'bold' 
    } as TextStyle,
    resultsCount: {
        marginTop: 24,
        marginBottom: 16,
        paddingHorizontal: 16,
        color: '#6B7280',
        fontWeight: '600'
    } as TextStyle,
    listContent: { 
        paddingHorizontal: 16, 
        paddingTop: 12 
    } as ViewStyle,
    linkCard: {
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 3
    } as ViewStyle,
    favoriteCard: {
        borderLeftWidth: 4,
        borderLeftColor: '#EF4444',
    } as ViewStyle,
    cardContent: {
        flexDirection: 'row',
        alignItems: 'flex-start'
    } as ViewStyle,
    thumbnailContainer: {
        marginRight: 16
    } as ViewStyle,
    thumbnail: {
        width: 80,
        height: 80,
        borderRadius: 12,
        backgroundColor: '#F3F4F6'
    } as ImageStyle,
    thumbnailFallback: {
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#E5E7EB'
    } as ViewStyle,
    thumbnailIcon: {
        width: 30,
        height: 30,
        opacity: 0.6
    } as ImageStyle,
    contentContainer: {
        flex: 1,
        justifyContent: 'flex-start'
    } as ViewStyle,
    linkTitle: { 
        fontSize: 16, 
        fontWeight: 'bold', 
        color: '#1F2937',
        marginBottom: 4
    } as TextStyle,
    linkDomain: { 
        fontSize: 14, 
        color: '#6B7280',
        marginBottom: 6
    } as TextStyle,
    linkDescription: {
        color: '#4B5563',
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 8
    } as TextStyle,
    badgeContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6
    } as ViewStyle,
    categoryBadge: {
        backgroundColor: '#E0E7FF',
        borderRadius: 16,
        paddingHorizontal: 10,
        paddingVertical: 4
    } as ViewStyle,
    categoryText: {
        color: '#4338CA',
        fontWeight: '600',
        fontSize: 11
    } as TextStyle,
    subcategoryBadge: {
        backgroundColor: '#DBEAFE',
        borderRadius: 12,
        paddingHorizontal: 8,
        paddingVertical: 3
    } as ViewStyle,
    subcategoryText: {
        color: '#1E40AF',
        fontWeight: '500',
        fontSize: 10
    } as TextStyle,
    platformBadge: {
        backgroundColor: '#FEF3C7',
        borderRadius: 12,
        paddingHorizontal: 8,
        paddingVertical: 3
    } as ViewStyle,
    platformText: {
        color: '#92400E',
        fontWeight: '500',
        fontSize: 10
    } as TextStyle,
    domainBadge: {
        backgroundColor: '#F3F4F6',
        borderRadius: 16,
        paddingHorizontal: 10,
        paddingVertical: 4
    } as ViewStyle,
    domainText: {
        color: '#6B7280',
        fontWeight: '500',
        fontSize: 11
    } as TextStyle,
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 80
    } as ViewStyle,
    emptyText: { 
        fontSize: 18, 
        color: '#6B7280' 
    } as TextStyle,
    modalContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.2)',
    } as ViewStyle,
    modalContent: {
        width: '80%',
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 20,
        maxHeight: '60%',
        elevation: 5,
    } as ViewStyle,
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    } as TextStyle,
    modalItem: {
        height: 52,
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        backgroundColor: 'white',
    } as ViewStyle,
    modalItemText: {
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '500',
    } as TextStyle,
    modalCloseButton: {
        marginTop: 20,
        backgroundColor: '#4F46E5',
        borderRadius: 10,
        padding: 15,
    } as ViewStyle,
    modalCloseButtonText: {
        color: 'white',
        textAlign: 'center',
        fontWeight: 'bold',
    } as TextStyle,
});


export default SearchScreen;


