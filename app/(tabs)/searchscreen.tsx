import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Image, ImageStyle, Modal, StyleSheet, Text, TextInput, TextStyle, TouchableOpacity, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinkCard } from '../../components/LinkCard';
import { Link } from '../../interfaces/interfaces';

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
            // Failed to fetch links
        }
    };

    const handleDeleteLink = async (linkId: string) => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const updatedLinks = allLinks.filter(link => link.id !== linkId);
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setAllLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to delete link');
        }
    };

    const handleToggleFavorite = async (linkId: string) => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const updatedLinks = allLinks.map(link => 
                link.id === linkId 
                    ? { ...link, isFavorite: !link.isFavorite }
                    : link
            );
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setAllLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to update favorite status');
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
            <View style={styles.titleSection}>
                <Text style={styles.title}>Search & Discover</Text>
                <Text style={styles.subtitle}>Find your perfect link</Text>
            </View>
            
            <View style={styles.searchContainer}>
                <View style={styles.searchBar}>
                    <Ionicons name="search" size={20} color="#6B7280" style={styles.searchIcon} />
                    <TextInput
                        placeholder="Search links, categories, domains..."
                        style={styles.searchInput}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        blurOnSubmit={false}
                        autoCorrect={false}
                        autoCapitalize="none"
                        placeholderTextColor="#9CA3AF"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity 
                            onPress={() => setSearchQuery('')} 
                            style={styles.clearSearchButton}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="close-circle" size={20} color="#9CA3AF" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            <View style={styles.filtersSection}>
                <View style={styles.filterHeader}>
                    <View style={styles.filterTitleContainer}>
                        <Ionicons name="options" size={18} color="#374151" />
                        <Text style={styles.filterTitle}>Filters</Text>
                    </View>
                    {areFiltersActive() && (
                        <TouchableOpacity 
                            onPress={clearAllFilters} 
                            style={styles.clearAllButton}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="refresh" size={16} color="#EF4444" />
                            <Text style={styles.clearAllText}>Reset</Text>
                        </TouchableOpacity>
                    )}
                </View>
                
                <View style={styles.filtersGrid}>
                    <View style={styles.filterRow}>
                        <TouchableOpacity 
                            style={[styles.filterCard, activeCategory !== 'All' && styles.activeFilterCard]} 
                            onPress={() => setCategoryModalVisible(true)} 
                            activeOpacity={0.8}
                        >
                            <View style={styles.filterCardContent}>
                                <Ionicons 
                                    name="library" 
                                    size={16} 
                                    color={activeCategory !== 'All' ? '#6366F1' : '#6B7280'} 
                                />
                                <Text style={[styles.filterCardText, activeCategory !== 'All' && styles.activeFilterCardText]}>
                                    {activeCategory === 'All' ? 'Categories' : activeCategory}
                                </Text>
                            </View>
                            <Ionicons 
                                name="chevron-down" 
                                size={16} 
                                color={activeCategory !== 'All' ? '#6366F1' : '#9CA3AF'} 
                            />
                        </TouchableOpacity>
                        
                        <TouchableOpacity 
                            style={[styles.filterCard, domainFilter !== 'All' && styles.activeFilterCard]} 
                            onPress={() => setDomainModalVisible(true)} 
                            activeOpacity={0.8}
                        >
                            <View style={styles.filterCardContent}>
                                <Ionicons 
                                    name="globe" 
                                    size={16} 
                                    color={domainFilter !== 'All' ? '#6366F1' : '#6B7280'} 
                                />
                                <Text style={[styles.filterCardText, domainFilter !== 'All' && styles.activeFilterCardText]}>
                                    {domainFilter === 'All' ? 'Domains' : domainFilter}
                                </Text>
                            </View>
                            <Ionicons 
                                name="chevron-down" 
                                size={16} 
                                color={domainFilter !== 'All' ? '#6366F1' : '#9CA3AF'} 
                            />
                        </TouchableOpacity>
                    </View>
                    
                    <TouchableOpacity 
                        style={[styles.filterCard, styles.fullWidthFilterCard, monthFilter !== 'All' && styles.activeFilterCard]} 
                        onPress={() => setMonthModalVisible(true)} 
                        activeOpacity={0.8}
                    >
                        <View style={styles.filterCardContent}>
                            <Ionicons 
                                name="calendar" 
                                size={16} 
                                color={monthFilter !== 'All' ? '#6366F1' : '#6B7280'} 
                            />
                            <Text style={[styles.filterCardText, monthFilter !== 'All' && styles.activeFilterCardText]}>
                                {monthFilter === 'All' ? 'All Time' : monthFilter}
                            </Text>
                        </View>
                        <Ionicons 
                            name="chevron-down" 
                            size={16} 
                            color={monthFilter !== 'All' ? '#6366F1' : '#9CA3AF'} 
                        />
                    </TouchableOpacity>
                </View>
            </View>

            <View style={styles.separator} />

            <View style={styles.resultsSection}>
                <View style={styles.resultsContainer}>
                    <Ionicons name="list" size={16} color="#6B7280" />
                    <Text style={styles.resultsCount}>
                        {filteredLinks.length} {filteredLinks.length === 1 ? 'result' : 'results'} found
                    </Text>
                </View>
            </View>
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
            ListHeaderComponent={header}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={() => (
                <View style={styles.emptyState}>
                    <Ionicons name="search-outline" size={64} color="#D1D5DB" />
                    <Text style={styles.emptyText}>
                        {searchQuery || activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All' 
                            ? 'No links match your search criteria.\nTry adjusting your filters.' 
                            : 'No links to search yet.\nStart adding some links to explore!'}
                    </Text>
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
        backgroundColor: '#F8FAFC' 
    } as ViewStyle,
    gradient: { 
        flex: 1 
    } as ViewStyle,
    header: { 
        paddingHorizontal: 12, 
        paddingTop: 16,
        paddingBottom: 4
    } as ViewStyle,
    titleSection: {
        marginBottom: 12
    } as ViewStyle,
    title: { 
        fontSize: 24, 
        fontWeight: '700', 
        color: '#1F2937',
        marginBottom: 1
    } as TextStyle,
    subtitle: {
        fontSize: 14,
        color: '#6B7280',
        fontWeight: '400'
    } as TextStyle,
    searchContainer: {
        marginBottom: 14
    } as ViewStyle,
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        borderRadius: 12,
        paddingHorizontal: 14,
        height: 44,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
        borderWidth: 1,
        borderColor: '#F1F5F9'
    } as ViewStyle,
    searchIcon: { 
        marginRight: 10 
    } as TextStyle,
    searchInput: { 
        flex: 1, 
        fontSize: 15, 
        color: '#1F2937',
        fontWeight: '400'
    } as TextStyle,
    clearSearchButton: {
        marginLeft: 6,
        padding: 3
    } as ViewStyle,
    filtersSection: {
        marginBottom: 12
    } as ViewStyle,
    filterHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10
    } as ViewStyle,
    filterTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center'
    } as ViewStyle,
    filterTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#374151',
        marginLeft: 8
    } as TextStyle,
    clearAllButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF2F2',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20
    } as ViewStyle,
    clearAllText: {
        fontSize: 14,
        color: '#EF4444',
        fontWeight: '600',
        marginLeft: 4
    } as TextStyle,
    filtersGrid: {
        gap: 8
    } as ViewStyle,
    filterRow: {
        flexDirection: 'row',
        gap: 8
    } as ViewStyle,
    filterCard: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: 'white',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 2,
        elevation: 1
    } as ViewStyle,
    activeFilterCard: {
        borderColor: '#6366F1',
        backgroundColor: '#F8FAFF',
        shadowColor: '#6366F1',
        shadowOpacity: 0.1
    } as ViewStyle,
    filterCardContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1
    } as ViewStyle,
    filterCardText: {
        fontSize: 14,
        color: '#374151',
        fontWeight: '500',
        marginLeft: 8,
        flex: 1
    } as TextStyle,
    activeFilterCardText: {
        color: '#6366F1',
        fontWeight: '600'
    } as TextStyle,
    fullWidthFilterCard: {
        width: '100%'
    } as ViewStyle,
    separator: {
        height: 1,
        backgroundColor: '#E2E8F0',
        marginVertical: 12,
        marginHorizontal: 4
    } as ViewStyle,
    resultsSection: {
        marginBottom: 4
    } as ViewStyle,
    resultsContainer: {
        flexDirection: 'row',
        alignItems: 'center'
    } as ViewStyle,
    resultsCount: {
        marginLeft: 6,
        fontSize: 13,
        color: '#6B7280',
        fontWeight: '500'
    } as TextStyle,
    listContent: { 
        paddingHorizontal: 8, 
        paddingTop: 4 
    } as ViewStyle,
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 40,
        paddingHorizontal: 16
    } as ViewStyle,
    emptyText: { 
        fontSize: 16, 
        color: '#9CA3AF',
        textAlign: 'center',
        lineHeight: 24,
        fontWeight: '400'
    } as TextStyle,
    modalContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
    } as ViewStyle,
    modalContent: {
        width: '85%',
        maxWidth: 400,
        backgroundColor: 'white',
        borderRadius: 20,
        paddingVertical: 20,
        paddingHorizontal: 16,
        maxHeight: '70%',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 10,
    } as ViewStyle,
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        marginBottom: 20,
        textAlign: 'center',
        color: '#1F2937'
    } as TextStyle,
    modalItem: {
        paddingVertical: 16,
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
        backgroundColor: 'white',
        borderRadius: 8,
        marginBottom: 4
    } as ViewStyle,
    modalItemText: {
        fontSize: 16,
        textAlign: 'center',
        fontWeight: '500',
        color: '#374151'
    } as TextStyle,
    modalCloseButton: {
        marginTop: 20,
        backgroundColor: '#6366F1',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 24,
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4
    } as ViewStyle,
    modalCloseButtonText: {
        color: 'white',
        textAlign: 'center',
        fontWeight: '600',
        fontSize: 16
    } as TextStyle,
});


export default SearchScreen;


