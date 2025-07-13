

import { useIsFocused } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { icons } from '../../constants/icons';
import { Link } from '../../interfaces/interfaces';

import { FlatList, Image, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const LinkCard = ({ item }: { item: Link }) => (
    <View style={styles.linkCard}>
        <View style={styles.linkCardHeader}>
            {item.favicon ? <Image source={{ uri: item.favicon }} style={styles.favicon} /> : <View style={styles.faviconFallback} />}
            <View style={styles.linkInfo}>
                <Text style={styles.linkTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.linkDomain} numberOfLines={1}>{item.domain}</Text>
            </View>
        </View>
        <Text style={styles.linkDescription} numberOfLines={2}>{item.description}</Text>
        {item.category && (
            <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{item.category.name}</Text>
            </View>
        )}
    </View>
);

const SearchScreen = () => {
    const [allLinks, setAllLinks] = useState<Link[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<string | null>('All');
    const [creatorFilter, setCreatorFilter] = useState('All');
    const [domainFilter, setDomainFilter] = useState('All');
    const [yearFilter, setYearFilter] = useState('All');
    const [isYearModalVisible, setYearModalVisible] = useState(false);

    const [isCategoryModalVisible, setCategoryModalVisible] = useState(false);
    const [isCreatorModalVisible, setCreatorModalVisible] = useState(false);
    const [isDomainModalVisible, setDomainModalVisible] = useState(false);
    const isFocused = useIsFocused();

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

    const { categories, domains, years, creators } = useMemo(() => {
        const allCategories = new Set<string>();
        const allDomains = new Set<string>();
        const allYears = new Set<string>();
        const allCreators = new Set<string>();

        allLinks.forEach(link => {
            if (link.category?.name) allCategories.add(link.category.name);
            if (link.domain) allDomains.add(link.domain);
            if (link.creator) allCreators.add(link.creator);
            if (link.id) {
                const year = new Date(parseInt(link.id)).getFullYear().toString();
                if (year) allYears.add(year);
            }
        });

        return {
            categories: ['All', ...Array.from(allCategories)],
            domains: ['All', ...Array.from(allDomains)],
            years: ['All', ...Array.from(allYears)],
            creators: ['All', ...Array.from(allCreators)],
        };
    }, [allLinks]);

    const filteredLinks = useMemo(() => {
        let links = allLinks;

        if (activeCategory && activeCategory !== 'All') {
            links = links.filter(link => link.category?.name === activeCategory);
        }
        if (creatorFilter && creatorFilter !== 'All') {
            links = links.filter(link => link.creator === creatorFilter);
        }
        if (domainFilter && domainFilter !== 'All') {
            links = links.filter(link => link.domain === domainFilter);
        }
        if (yearFilter && yearFilter !== 'All') {
            links = links.filter(link => new Date(parseInt(link.id)).getFullYear().toString() === yearFilter);
        }
        if (searchQuery) {
            const lowercasedQuery = searchQuery.toLowerCase();
            links = links.filter(link =>
                link.title?.toLowerCase().includes(lowercasedQuery) ||
                link.description?.toLowerCase().includes(lowercasedQuery)
            );
        }

        return links;
    }, [allLinks, searchQuery, activeCategory, creatorFilter, domainFilter, yearFilter]);

    const clearAllFilters = () => {
        setSearchQuery('');
        setActiveCategory('All');
        setCreatorFilter('All');
        setDomainFilter('All');
        setYearFilter('All');
    };

    const areFiltersActive = () => {
        return searchQuery !== '' || activeCategory !== 'All' || creatorFilter !== 'All' || domainFilter !== 'All' || yearFilter !== 'All';
    };

    const renderHeader = () => (
        <View style={styles.header}>
            <Text style={styles.title}>Search Links</Text>
            <View style={styles.searchBar}>
                <Image source={icons.search} style={styles.searchIcon} />
                <TextInput
                    placeholder="Search by title or description..."
                    style={styles.searchInput}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            <View style={styles.combinedFiltersSection}>
    <Text style={styles.sectionTitle}>Filters</Text>

    <View style={styles.filtersGrid}>
        <View style={styles.filterRow}>
            <TouchableOpacity style={styles.filterInput} onPress={() => setCreatorModalVisible(true)}>
                <Text style={styles.filterText}>{creatorFilter === 'All' ? 'Creator/Author' : creatorFilter}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.filterInput} onPress={() => setDomainModalVisible(true)}>
                <Text style={styles.filterText}>{domainFilter === 'All' ? 'Domain/Platform' : domainFilter}</Text>
            </TouchableOpacity>
        </View>

        <View style={styles.filterRow}>
            <TouchableOpacity style={styles.filterInput} onPress={() => setYearModalVisible(true)}>
            <Text style={styles.filterText}>{yearFilter === 'All' ? 'Select Year' : yearFilter}</Text>
            </TouchableOpacity>


            <TouchableOpacity style={styles.filterInput} onPress={() => setCategoryModalVisible(true)}>
                <Text style={styles.filterText}>{activeCategory === 'All' ? 'Select Category' : activeCategory}</Text>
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
    );

    const renderFilterModal = (visible: boolean, setVisible: (visible: boolean) => void, data: string[], onSelect: (value: string) => void, title: string) => (
        <Modal
            animationType="fade"
            transparent={true}
            visible={visible}
            onRequestClose={() => setVisible(false)}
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
                            >
                                <Text style={styles.modalItemText}>{item}</Text>
                            </TouchableOpacity>
                        )}
                    />
                    <TouchableOpacity style={styles.modalCloseButton} onPress={() => setVisible(false)}>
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
                    <TouchableOpacity style={styles.filterInput} onPress={() => setCreatorModalVisible(true)}>
                        <Text style={styles.filterText}>{creatorFilter === 'All' ? 'Creator/Author' : creatorFilter}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setDomainModalVisible(true)}>
                        <Text style={styles.filterText}>{domainFilter === 'All' ? 'Domain/Platform' : domainFilter}</Text>
                    </TouchableOpacity>
                </View>
                <View style={styles.filterRow}>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setYearModalVisible(true)}>
                        <Text style={styles.filterText}>{yearFilter === 'All' ? 'Select Year' : yearFilter}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.filterInput} onPress={() => setCategoryModalVisible(true)}>
                        <Text style={styles.filterText}>{activeCategory === 'All' ? 'Select Category' : activeCategory}</Text>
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
    yearFilter,
    activeCategory,
    isCategoryModalVisible,
    isCreatorModalVisible,
    isDomainModalVisible,
    isYearModalVisible,
    filteredLinks.length,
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
            {renderFilterModal(isYearModalVisible, setYearModalVisible, years, setYearFilter, 'Select Year')}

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
        elevation: 2
    },
    filterText: {
        fontSize: 14,
        color: '#374151'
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
    favicon: { width: 40, height: 40, borderRadius: 8 },
    faviconFallback: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: '#E5E7EB'
    },
    linkInfo: { marginLeft: 12, flex: 1 },
    linkTitle: { fontSize: 16, fontWeight: 'bold', color: '#1F2937' },
    linkDomain: { fontSize: 14, color: '#6B7280' },
    linkDescription: {
        marginTop: 12,
        color: '#4B5563',
        fontSize: 14
    },
    categoryBadge: {
        alignSelf: 'flex-start',
        marginTop: 12,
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
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    modalContent: {
        width: '80%',
        backgroundColor: 'white',
        borderRadius: 10,
        padding: 20,
        maxHeight: '60%',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
        textAlign: 'center',
    },
    modalItem: {
        padding: 15,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    modalItemText: {
        fontSize: 16,
        textAlign: 'center',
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


