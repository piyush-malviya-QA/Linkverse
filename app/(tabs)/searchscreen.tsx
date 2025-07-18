import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { icons } from '../../constants/icons';
import { Link } from '../../interfaces/interfaces';

import { FlatList, Image, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Helper function to get favicon URL
const getFaviconUrl = (domain: string): string => {
    if (!domain) return '';
    
    // Remove www. and get clean domain
    const cleanDomain = domain.replace(/^www\./, '');
    
    // Use Google's favicon service as fallback
    return `https://www.google.com/s2/favicons?sz=64&domain=${cleanDomain}`;
};

const FaviconImage = ({ domain, favicon }: { domain?: string, favicon?: string }) => {
    const [imageError, setImageError] = useState(false);
    const faviconUrl = favicon || getFaviconUrl(domain || '');
    
    if (!faviconUrl || imageError) {
        return (
            <View style={styles.faviconFallback}>
                <Image source={icons.link} style={styles.faviconIcon} />
            </View>
        );
    }
    
    return (
        <Image 
            source={{ uri: faviconUrl }} 
            style={styles.favicon}
            onError={() => setImageError(true)}
        />
    );
};

const LinkCard = ({ item }: { item: Link }) => {
    return (
        <View style={styles.linkCard}>
            <View style={styles.linkCardHeader}>
                <FaviconImage domain={item.domain} favicon={item.favicon} />
                <View style={styles.linkInfo}>
                    <Text style={styles.linkTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.linkDomain} numberOfLines={1}>{item.domain}</Text>
                </View>
            </View>
            <Text style={styles.linkDescription} numberOfLines={2}>{item.description}</Text>
            <View style={styles.categoryContainer}>
                <View style={styles.categoryBadge}>
                    <Text style={styles.categoryText}>
                        {item.aiClassification?.category || item.category?.name || 'N/A'}
                        {item.isAnalyzing && ' 🔄'}
                        {item.aiClassification && !item.isAnalyzing && ' ✓'}
                    </Text>
                </View>
                {item.aiClassification?.subcategory && item.aiClassification.subcategory !== 'Unknown' && (
                    <View style={styles.subcategoryBadge}>
                        <Text style={styles.subcategoryText}>
                            {item.aiClassification.subcategory}
                        </Text>
                    </View>
                )}
                {item.aiClassification?.platform && item.aiClassification.platform !== 'Unknown' && (
                    <View style={styles.platformBadge}>
                        <Text style={styles.platformText}>
                            🌐 {item.aiClassification.platform}
                        </Text>
                    </View>
                )}
            </View>
        </View>
    );
};

const SearchScreen = () => {
    const [allLinks, setAllLinks] = useState<Link[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<string | null>('All');
    const [creatorFilter, setCreatorFilter] = useState('All');
    const [domainFilter, setDomainFilter] = useState('All');
    const [monthFilter, setMonthFilter] = useState('All');
    const [isMonthModalVisible, setMonthModalVisible] = useState(false);

    const [isCategoryModalVisible, setCategoryModalVisible] = useState(false);
    const [isCreatorModalVisible, setCreatorModalVisible] = useState(false);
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
    const getMonthYearFromId = useCallback((linkId: string): string => {
        try {
            const date = new Date(parseInt(linkId));
            const month = date.toLocaleDateString('en-US', { month: 'long' });
            const year = date.getFullYear();
            return `${month} ${year}`;
        } catch {
            return 'Unknown';
        }
    }, []);

    // Helper function to check if month-year matches filter
    const doesMonthYearMatch = useCallback((linkId: string, filterValue: string): boolean => {
        if (filterValue === 'All') return true;
        return getMonthYearFromId(linkId) === filterValue;
    }, [getMonthYearFromId]);

    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                setAllLinks(JSON.parse(fileContent).reverse());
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

    const { categories, domains, months, creators } = useMemo(() => {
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
                const monthYear = getMonthYearFromId(link.id);
                if (monthYear !== 'Unknown') allMonths.add(monthYear);
            }
        });

        // Combine categories with subcategories and platforms for a richer filter
        const combinedCategories = new Set<string>();
        combinedCategories.add('All');
        
        // Add main categories
        Array.from(allCategories).forEach(cat => combinedCategories.add(cat));
        
        // Add subcategories with prefix
        Array.from(allSubcategories).forEach(sub => combinedCategories.add(`📂 ${sub}`));
        
        // Add platforms with prefix
        Array.from(allPlatforms).forEach(platform => combinedCategories.add(`🌐 ${platform}`));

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
                
                // Sort main categories, then subcategories, then platforms
                const aIsSubcategory = a.startsWith('📂');
                const bIsSubcategory = b.startsWith('📂');
                const aIsPlatform = a.startsWith('🌐');
                const bIsPlatform = b.startsWith('🌐');
                
                if (!aIsSubcategory && !aIsPlatform && (bIsSubcategory || bIsPlatform)) return -1;
                if ((aIsSubcategory || aIsPlatform) && !bIsSubcategory && !bIsPlatform) return 1;
                if (aIsSubcategory && bIsPlatform) return -1;
                if (aIsPlatform && bIsSubcategory) return 1;
                
                return a.localeCompare(b);
            }),
            domains: ['All', ...Array.from(allDomains).sort()],
            months: ['All', ...sortedMonths],
            creators: ['All', ...Array.from(allCreators).sort()],
        };
    }, [allLinks, getMonthYearFromId]);

    const filteredLinks = useMemo(() => {
        let links = allLinks;

        if (activeCategory && activeCategory !== 'All') {
            links = links.filter(link => {
                // Handle subcategory filtering (prefixed with 📂)
                if (activeCategory.startsWith('📂 ')) {
                    const subcategory = activeCategory.replace('📂 ', '');
                    return link.aiClassification?.subcategory === subcategory;
                }
                
                // Handle platform filtering (prefixed with 🌐)
                if (activeCategory.startsWith('🌐 ')) {
                    const platform = activeCategory.replace('🌐 ', '');
                    return link.aiClassification?.platform === platform;
                }
                
                // Handle main category filtering
                return link.category?.name === activeCategory || 
                       link.aiClassification?.category === activeCategory;
            });
        }
        if (creatorFilter && creatorFilter !== 'All') {
            links = links.filter(link => link.creator === creatorFilter);
        }
        if (domainFilter && domainFilter !== 'All') {
            links = links.filter(link => {
                const cleanDomain = getCleanDomainName(link.domain || '');
                return cleanDomain === domainFilter;
            });
        }
        if (monthFilter && monthFilter !== 'All') {
            links = links.filter(link => doesMonthYearMatch(link.id, monthFilter));
        }
        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            links = links.filter(link =>
                link.title?.toLowerCase().includes(lowercasedQuery) ||
                link.description?.toLowerCase().includes(lowercasedQuery)
            );
        }

        return links;
    }, [allLinks, searchQuery, activeCategory, creatorFilter, domainFilter, monthFilter, doesMonthYearMatch]);

    const clearAllFilters = () => {
        setSearchQuery('');
        setActiveCategory('All');
        setCreatorFilter('All');
        setDomainFilter('All');
        setMonthFilter('All');
    };

    const areFiltersActive = useCallback(() => {
        return searchQuery !== '' || activeCategory !== 'All' || creatorFilter !== 'All' || domainFilter !== 'All' || monthFilter !== 'All';
    }, [searchQuery, activeCategory, creatorFilter, domainFilter, monthFilter]);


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
                    <TouchableOpacity style={styles.filterInput} onPress={() => setCreatorModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{creatorFilter === 'All' ? 'Creator/Author' : creatorFilter}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setDomainModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{domainFilter === 'All' ? 'Domain/Platform' : domainFilter}</Text>
                    </TouchableOpacity>
                </View>
                <View style={styles.filterRow}>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setMonthModalVisible(true)} activeOpacity={1}>
                        <Text style={styles.filterText} numberOfLines={1}>{monthFilter === 'All' ? 'Select Month' : monthFilter}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setCategoryModalVisible(true)} activeOpacity={1}>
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
    creatorFilter,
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
            {renderFilterModal(isCreatorModalVisible, setCreatorModalVisible, creators, setCreatorFilter, 'Select Creator')}
            {renderFilterModal(isDomainModalVisible, setDomainModalVisible, domains, setDomainFilter, 'Select Domain')}
            {renderFilterModal(isMonthModalVisible, setMonthModalVisible, months, setMonthFilter, 'Select Month')}

        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    gradient: { flex: 1 },
    header: { paddingHorizontal: 16, paddingTop: 12 }, // Reduced horizontal padding to align left
    title: { fontSize: 32, fontWeight: 'bold', color: '#1F2937' },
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
    },
    searchIcon: { width: 24, height: 24, opacity: 0.4, marginRight: 8 },
    searchInput: { flex: 1, fontSize: 16, paddingVertical: 12 },
    filtersContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 16,
        gap: 8
    },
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
        minHeight: 44, // Fixed minimum height
        justifyContent: 'center'
    },
    filterText: {
        fontSize: 14,
        color: '#374151',
        flexShrink: 1
    },
    categoriesSection: { marginTop: 24 },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#374151',
        marginBottom: 12
    },
    clearButton: {
        backgroundColor: '#EF4444',
        borderRadius: 12,
        padding: 12,
        alignItems: 'center',
        marginTop: 16
    },
    combinedFiltersSection: {
    marginTop: 24
    },
    filtersGrid: {
    flexDirection: 'column',
    gap: 12
    },
    filterRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 12
    },


    clearButtonText: { color: 'white', fontWeight: 'bold' },
    resultsCount: {
        marginTop: 24,
        marginBottom: 16, // Added space below "43 links found"
        paddingHorizontal: 16, // Match left alignment with header
        color: '#6B7280',
        fontWeight: '600'
    },
    listContent: { paddingHorizontal: 16, paddingTop: 12 }, // Match with header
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
    },
    linkCardHeader: { flexDirection: 'row', alignItems: 'center' },
    favicon: { 
        width: 40, 
        height: 40, 
        borderRadius: 8,
        backgroundColor: '#F3F4F6' // Fallback background
    },
    faviconFallback: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: '#E5E7EB',
        justifyContent: 'center',
        alignItems: 'center'
    },
    faviconIcon: {
        width: 20,
        height: 20,
        opacity: 0.6
    },
    linkInfo: { marginLeft: 12, flex: 1 },
    linkTitle: { fontSize: 16, fontWeight: 'bold', color: '#1F2937' },
    linkDomain: { fontSize: 14, color: '#6B7280' },
    linkDescription: {
        marginTop: 12,
        color: '#4B5563',
        fontSize: 14
    },
    categoryContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        marginTop: 12,
        gap: 6,
    },
    categoryBadge: {
        alignSelf: 'flex-start',
        backgroundColor: '#E0E7FF',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 6
    },
    categoryText: {
        color: '#4338CA',
        fontWeight: '600',
        fontSize: 12
    },
    subcategoryBadge: {
        backgroundColor: '#FEF3C7',
        borderRadius: 16,
        paddingHorizontal: 8,
        paddingVertical: 4
    },
    subcategoryText: {
        color: '#92400E',
        fontSize: 10,
        fontWeight: '500'
    },
    platformBadge: {
        backgroundColor: '#F3E8FF',
        borderRadius: 16,
        paddingHorizontal: 8,
        paddingVertical: 4
    },
    platformText: {
        color: '#7C3AED',
        fontSize: 10,
        fontWeight: '500'
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 80
    },
    emptyText: { fontSize: 18, color: '#6B7280' },
    modalContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.2)',
    },
    modalContent: {
        width: '80%',
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 20,
        maxHeight: '60%',
        elevation: 5,
        // Use only elevation on Android and skip shadow props for iOS for better performance
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    },
    modalItem: {
        height: 52,
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        backgroundColor: 'white',
    },
    modalItemText: {
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '500',
    },
    modalCloseButton: {
        marginTop: 20,
        backgroundColor: '#4F46E5',
        borderRadius: 10,
        padding: 15,
    },
    modalCloseButtonText: {
        color: 'white',
        textAlign: 'center',
        fontWeight: 'bold',
    },
});


export default SearchScreen;


