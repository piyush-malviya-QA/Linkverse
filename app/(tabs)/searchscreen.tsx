import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, StyleSheet, useColorScheme, View, TouchableOpacity, ScrollView, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
    Surface,
    Searchbar,
    Text,
    Card,
    IconButton,
    useTheme,
    Button,
    Chip,
    Portal,
    Dialog,
    List,
    Divider,
} from 'react-native-paper';
import { LinkCard } from '../../components/LinkCard';
import { Link } from '../../interfaces/interfaces';
import { lightTheme, darkTheme } from '../../constants/theme';

const SearchScreen = () => {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    const paperTheme = useTheme();
    
    const [allLinks, setAllLinks] = useState<Link[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<string>('All');
    const [domainFilter, setDomainFilter] = useState('All');
    const [monthFilter, setMonthFilter] = useState('All');
    
    // Modal states
    const [filterModalVisible, setFilterModalVisible] = useState(false);
    const [activeFilterType, setActiveFilterType] = useState<'category' | 'domain' | 'month' | null>(null);
    const [filterSearchQuery, setFilterSearchQuery] = useState('');
    const [debouncedFilterQuery, setDebouncedFilterQuery] = useState('');
    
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

    // Helper function to check if month-year matches filter
    const doesMonthYearMatch = useCallback((link: Link, filterValue: string): boolean => {
        if (filterValue === 'All') return true;
        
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
            const monthYear = `${month} ${year}`;
            return monthYear === filterValue;
        } catch {
            return filterValue === 'Unknown';
        }
    }, []);

    const fetchLinks = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                const loadedLinks = JSON.parse(fileContent);
                setAllLinks(loadedLinks);
            } else {
                setAllLinks([]);
            }
        } catch (e) {
            setAllLinks([]);
        }
    };

    useEffect(() => {
        if (isFocused) {
            fetchLinks();
        }
    }, [isFocused]);

    // Debounce the filter search query for better performance
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedFilterQuery(filterSearchQuery);
        }, 300);

        return () => clearTimeout(timer);
    }, [filterSearchQuery]);

    // Get unique categories for filtering (using AI-generated categories)
    const uniqueCategories = useMemo(() => {
        const categories = new Set<string>();
        
        allLinks.forEach((link) => {
            // Add primary categories from AI classification
            if (link.primary_category && link.primary_category !== 'Information Unavailable') {
                categories.add(link.primary_category);
            }
            
            // Add secondary categories from AI classification
            if (link.secondary_category && 
                link.secondary_category !== 'Information Unavailable' && 
                link.secondary_category !== 'Unknown') {
                categories.add(link.secondary_category);
            }
            
            // Fallback to old category structure for backward compatibility
            if (link.category) {
                if (typeof link.category === 'object' && link.category.name) {
                    categories.add(link.category.name);
                } else if (typeof link.category === 'string') {
                    const categoryStr = link.category as string;
                    if (categoryStr.trim() !== '') {
                        categories.add(categoryStr);
                    }
                }
            }
        });
        
        return ['All', ...Array.from(categories).sort()];
    }, [allLinks]);

    // Get unique domains for filtering (using AI-extracted domains when available)
    const uniqueDomains = useMemo(() => {
        const domains = new Set<string>();
        allLinks.forEach(link => {
            // Use AI-extracted domain if available
            if (link.domain && link.domain !== 'Unknown') {
                domains.add(getCleanDomainName(link.domain));
            } else {
                // Fallback to URL parsing
                try {
                    const domain = new URL(link.url).hostname.replace(/^www\./, '');
                    if (domain) {
                        domains.add(getCleanDomainName(domain));
                    }
                } catch {
                    // Invalid URL
                }
            }
        });
        return ['All', ...Array.from(domains).sort()];
    }, [allLinks]);

    // Get unique months for filtering
    const uniqueMonths = useMemo(() => {
        const months = new Set<string>();
        allLinks.forEach(link => {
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
                const monthYear = `${month} ${year}`;
                months.add(monthYear);
            } catch {
                months.add('Unknown');
            }
        });
        return ['All', ...Array.from(months).sort()];
    }, [allLinks]);

    // Filter links based on search query and active filters
    const filteredLinks = useMemo(() => {
        return allLinks.filter(link => {
            // Search query filter - include AI categories in search
            const categoryName = typeof link.category === 'object' && link.category?.name 
                ? link.category.name 
                : typeof link.category === 'string' 
                ? link.category 
                : '';

            const primaryCategory = link.primary_category || '';
            const secondaryCategory = link.secondary_category || '';

            const matchesSearch = searchQuery === '' || 
                link.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                link.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                link.url.toLowerCase().includes(searchQuery.toLowerCase()) ||
                categoryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                primaryCategory.toLowerCase().includes(searchQuery.toLowerCase()) ||
                secondaryCategory.toLowerCase().includes(searchQuery.toLowerCase());

            // Category filter - check both AI categories and old category
            let matchesCategory = activeCategory === 'All';
            if (!matchesCategory) {
                matchesCategory = categoryName === activeCategory ||
                                primaryCategory === activeCategory ||
                                secondaryCategory === activeCategory;
            }

            // Domain filter (use AI-extracted domain when available)
            let matchesDomain = true;
            if (domainFilter !== 'All') {
                if (link.domain && link.domain !== 'Unknown') {
                    matchesDomain = getCleanDomainName(link.domain) === domainFilter;
                } else {
                    // Fallback to URL parsing
                    try {
                        const linkDomain = new URL(link.url).hostname.replace(/^www\./, '');
                        matchesDomain = getCleanDomainName(linkDomain) === domainFilter;
                    } catch {
                        matchesDomain = false;
                    }
                }
            }

            // Month filter
            const matchesMonth = doesMonthYearMatch(link, monthFilter);

            return matchesSearch && matchesCategory && matchesDomain && matchesMonth;
        });
    }, [allLinks, searchQuery, activeCategory, domainFilter, monthFilter, doesMonthYearMatch]);

    const handleDeleteLink = useCallback(async (linkId: string) => {
        try {
            const updatedLinks = allLinks.filter(link => link.id !== linkId);
            const fileUri = FileSystem.documentDirectory + 'links.json';
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setAllLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to delete link');
        }
    }, [allLinks]);

    const handleToggleFavorite = useCallback(async (linkId: string) => {
        try {
            const updatedLinks = allLinks.map(link => 
                link.id === linkId 
                    ? { ...link, isFavorite: !link.isFavorite }
                    : link
            );
            const fileUri = FileSystem.documentDirectory + 'links.json';
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
            setAllLinks(updatedLinks);
        } catch (error) {
            Alert.alert('Error', 'Failed to update favorite status');
        }
    }, [allLinks]);

    const clearAllFilters = useCallback(() => {
        setActiveCategory('All');
        setDomainFilter('All');
        setMonthFilter('All');
        setSearchQuery('');
    }, []);

    const openFilterModal = useCallback((filterType: 'category' | 'domain' | 'month') => {
        setActiveFilterType(filterType);
        setFilterModalVisible(true);
        setFilterSearchQuery('');
    }, []);

    const closeFilterModal = useCallback(() => {
        setFilterModalVisible(false);
        setActiveFilterType(null);
        setFilterSearchQuery('');
    }, []);

    // Get filtered options for modal (memoized for performance)
    const getFilteredModalOptions = useMemo(() => {
        let options: string[] = [];
        if (activeFilterType === 'category') {
            options = uniqueCategories;
        } else if (activeFilterType === 'domain') {
            options = uniqueDomains;
        } else if (activeFilterType === 'month') {
            options = uniqueMonths;
        }
        
        if (debouncedFilterQuery) {
            options = options.filter(option => 
                option.toLowerCase().includes(debouncedFilterQuery.toLowerCase())
            );
        }
        
        return options;
    }, [activeFilterType, uniqueCategories, uniqueDomains, uniqueMonths, debouncedFilterQuery]);

    const selectFilter = useCallback((value: string) => {
        if (activeFilterType === 'category') {
            setActiveCategory(value);
        } else if (activeFilterType === 'domain') {
            setDomainFilter(value);
        } else if (activeFilterType === 'month') {
            setMonthFilter(value);
        }
        closeFilterModal();
    }, [activeFilterType, closeFilterModal]);

    // Optimized render function for modal list items
    const renderModalItem = useCallback(({ item }: { item: string }) => {
        const isSelected = (
            (activeFilterType === 'category' && activeCategory === item) ||
            (activeFilterType === 'domain' && domainFilter === item) ||
            (activeFilterType === 'month' && monthFilter === item)
        );

        return (
            <List.Item
                title={item}
                onPress={() => selectFilter(item)}
                style={[
                    styles.modalListItem,
                    { backgroundColor: isSelected ? theme.colors.primaryContainer : 'transparent' }
                ]}
                titleStyle={{ 
                    color: isSelected ? theme.colors.primary : theme.colors.onSurface 
                }}
                right={() => isSelected ? (
                    <List.Icon icon="check" color={theme.colors.primary} />
                ) : null}
            />
        );
    }, [activeFilterType, activeCategory, domainFilter, monthFilter, theme.colors, selectFilter]);

    const renderEmptyState = () => (
        <Surface style={[styles.emptyContainer, { backgroundColor: theme.colors.surface }]}>
            <Text variant="headlineSmall" style={{ color: theme.colors.onSurface, textAlign: 'center', marginBottom: 8 }}>
                {searchQuery || activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All' 
                    ? 'No matching links found' 
                    : 'No links saved yet'}
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center', marginBottom: 24 }}>
                {searchQuery || activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All'
                    ? 'Try adjusting your search or filters'
                    : 'Start by adding some links to search through them'}
            </Text>
            {(searchQuery || activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All') && (
                <Button mode="outlined" onPress={clearAllFilters}>
                    Clear all filters
                </Button>
            )}
        </Surface>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top', 'left', 'right']}>
            <Surface style={[styles.header, { backgroundColor: theme.colors.surface }]}>
                {/* <Text variant="headlineMedium" style={{ color: theme.colors.onSurface, marginBottom: 16 }}>
                    Search Links
                </Text> */}
                
                <Searchbar
                    placeholder="Search by title, description, URL..."
                    onChangeText={setSearchQuery}
                    value={searchQuery}
                    style={[styles.searchbar, { backgroundColor: theme.colors.surfaceVariant }]}
                    inputStyle={{ color: theme.colors.onSurface }}
                    iconColor={theme.colors.onSurfaceVariant}
                    placeholderTextColor={theme.colors.onSurfaceVariant}
                />
            </Surface>

            {/* Filters Section */}
            <Surface style={[styles.filtersContainer, { backgroundColor: theme.colors.surface }]}>
                {/* Filter Buttons */}
                <View style={styles.filterTogglesRow}>
                    <TouchableOpacity
                        style={[styles.filterToggle, { backgroundColor: activeCategory !== 'All' ? theme.colors.primaryContainer : theme.colors.surfaceVariant }]}
                        onPress={() => openFilterModal('category')}
                    >
                        <Text variant="labelMedium" style={{ color: theme.colors.onSurface }}>
                            Category
                        </Text>
                        {activeCategory !== 'All' && (
                            <Text variant="labelSmall" style={{ color: theme.colors.primary, marginTop: 2 }}>
                                {activeCategory}
                            </Text>
                        )}
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                        style={[styles.filterToggle, { backgroundColor: domainFilter !== 'All' ? theme.colors.primaryContainer : theme.colors.surfaceVariant }]}
                        onPress={() => openFilterModal('domain')}
                    >
                        <Text variant="labelMedium" style={{ color: theme.colors.onSurface }}>
                            Domain
                        </Text>
                        {domainFilter !== 'All' && (
                            <Text variant="labelSmall" style={{ color: theme.colors.primary, marginTop: 2 }}>
                                {domainFilter}
                            </Text>
                        )}
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                        style={[styles.filterToggle, { backgroundColor: monthFilter !== 'All' ? theme.colors.primaryContainer : theme.colors.surfaceVariant }]}
                        onPress={() => openFilterModal('month')}
                    >
                        <Text variant="labelMedium" style={{ color: theme.colors.onSurface }}>
                            Month
                        </Text>
                        {monthFilter !== 'All' && (
                            <Text variant="labelSmall" style={{ color: theme.colors.primary, marginTop: 2 }}>
                                {monthFilter}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* Clear Filters */}
                {(activeCategory !== 'All' || domainFilter !== 'All' || monthFilter !== 'All' || searchQuery !== '') && (
                    <View style={styles.clearFiltersContainer}>
                        <Button
                            mode="outlined"
                            onPress={clearAllFilters}
                            style={styles.clearFiltersButton}
                            contentStyle={{ paddingHorizontal: 8 }}
                            compact
                        >
                            Clear filters
                        </Button>
                    </View>
                )}
            </Surface>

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
                ListEmptyComponent={renderEmptyState}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
            />

            {/* Filter Modal */}
            <Portal>
                <Dialog
                    visible={filterModalVisible}
                    onDismiss={closeFilterModal}
                    style={styles.modalContainer}
                >
                    <Dialog.Title style={{ color: theme.colors.onSurface }}>
                        Select {activeFilterType === 'category' ? 'Category' : activeFilterType === 'domain' ? 'Domain' : 'Month'}
                    </Dialog.Title>
                    
                    <Dialog.Content>
                        <Searchbar
                            placeholder={`Search ${activeFilterType}...`}
                            onChangeText={setFilterSearchQuery}
                            value={filterSearchQuery}
                            style={[styles.modalSearchbar, { backgroundColor: theme.colors.surfaceVariant }]}
                            inputStyle={{ color: theme.colors.onSurface }}
                            iconColor={theme.colors.onSurfaceVariant}
                            placeholderTextColor={theme.colors.onSurfaceVariant}
                        />

                        <FlatList
                            data={getFilteredModalOptions}
                            keyExtractor={(item) => item}
                            renderItem={renderModalItem}
                            ItemSeparatorComponent={() => <Divider />}
                            style={styles.modalList}
                            showsVerticalScrollIndicator={false}
                            getItemLayout={(data, index) => (
                                { length: 56, offset: 56 * index, index }
                            )}
                            maxToRenderPerBatch={20}
                            windowSize={10}
                            removeClippedSubviews={true}
                            initialNumToRender={15}
                        />
                    </Dialog.Content>
                    
                    <Dialog.Actions>
                        <Button onPress={closeFilterModal}>Close</Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>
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
    searchbar: {
        marginBottom: 8,
        elevation: 0,
    },
    filtersContainer: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        elevation: 1,
        marginBottom: 8,
    },
    filterTogglesRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 8,
    },
    filterToggle: {
        flex: 1,
        paddingVertical: 16,
        paddingHorizontal: 12,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 60,
    },
    clearFiltersContainer: {
        alignItems: 'center',
        marginTop: 12,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.1)',
    },
    clearFiltersButton: {
        paddingHorizontal: 16,
    },
    modalContainer: {
        margin: 20,
        maxHeight: '80%',
    },
    modalSearchbar: {
        marginBottom: 16,
        elevation: 0,
    },
    modalList: {
        maxHeight: 400,
    },
    modalListItem: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 8,
        marginVertical: 2,
    },
    listContent: {
        padding: 8,
    },
    emptyContainer: {
        padding: 32,
        margin: 16,
        borderRadius: 16,
        alignItems: 'center',
    },
});

export default SearchScreen;
