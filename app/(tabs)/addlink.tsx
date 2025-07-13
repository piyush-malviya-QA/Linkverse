import { getHeadersWithUserAgent } from '@/utils/userAgentManager';
import { useFocusEffect } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Fixed interface - remove duplicate
interface PlatformPaths {
    [categoryKey: string]: {
        [platformKey: string]: {
            [pathKey: string]: string;
        };
    };
}

// Other interfaces remain the same
type PreviewData = {
    favicon: string;
    domain: string;
    title: string;
    description: string;
    category?: Category | null;
    creator?: string;
    tags?: string[];
    image?: {
        url: string;
    }
} | null;

interface MicrolinkData {
    title?: string;
    description?: string;
    publisher?: string;
    author?: string;
    url?: string;
    logo?: { url: string };
    image?: { url: string };
    domain?: string;
}

interface Category {
    id: string;
    name: string;
    icon: string;
}

const categories = [
    { id: '1', name: 'Social Media', icon: '📱' },
    { id: '2', name: 'Video Media', icon: '🎬' },
    { id: '3', name: 'News', icon: '📰' },
    { id: '4', name: 'Tech', icon: '💻' },
    { id: '5', name: 'Development', icon: '👨‍💻' },
    { id: '6', name: 'Testing', icon: '🧪' },
    { id: '7', name: 'Manufacturing', icon: '🏭' },
    { id: '8', name: 'Other', icon: '📌' },
];

const collections = [
    { id: '1', name: 'Work Projects' },
    { id: '2', name: 'Personal Learning' },
    { id: '3', name: 'Inspiration' },
    { id: '4', name: 'Resources' },
];

const determineCategory = (data: MicrolinkData, categories: Category[], platformPaths: PlatformPaths | null): Category | null => {
    const lowerUrl = data.url?.toLowerCase() || '';
    let parsedUrl: URL | undefined;
    try {
        parsedUrl = new URL(lowerUrl);
    } catch (e) {
        parsedUrl = undefined;
    }
    const hostname = parsedUrl?.hostname || '';
    const pathname = parsedUrl?.pathname || '';

    // --- Step 1: Structured Path Matching (Highest Priority) ---
    if (parsedUrl && platformPaths) {
        for (const categoryKey in platformPaths) {
            const platforms = platformPaths[categoryKey];
            if (platforms) {
                for (const platformKey in platforms) {
                    if (hostname.includes(platformKey.toLowerCase())) {
                        const paths = platforms[platformKey];
                        if (paths) {
                            for (const pathKey in paths) {
                                if (pathname.startsWith(pathKey.toLowerCase())) {
                                    const categoryName = categoryKey.replace(/_/g, ' ').split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
                                    console.log(`Category determined from platform_paths: ${categoryName}`);
                                    return categories.find(cat => cat.name === categoryName) || null;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // --- Step 2: Metadata Analysis (Medium Priority) ---
    // @ts-ignore - The 'type' property may exist on the data object even if not in the interface
    const metadataType = data.type?.toLowerCase();
    if (metadataType) {
        if (metadataType.includes('video')) {
            console.log(`Category determined from metadata type: Video Media`);
            return categories.find(cat => cat.name === 'Video Media') || null;
        }
        if (metadataType.includes('article')) {
            console.log(`Category determined from metadata type: News`);
            return categories.find(cat => cat.name === 'News') || null;
        }
    }

    // --- Step 3: Prioritized Keyword Matching (Lowest Priority) ---
    const lowerTitle = data.title?.toLowerCase() || '';
    const lowerDescription = data.description?.toLowerCase() || '';
    const lowerDomain = data.domain?.toLowerCase() || '';
    const lowerPublisher = data.publisher?.toLowerCase() || '';

    const keywordMap: { [key: string]: string[] } = {
        'Video Media': ['youtube', 'vimeo', 'dailymotion', 'twitch', 'rumble', 'bilibili'],
        'Development': ['code', 'develop', 'programming', 'tutorial', 'github', 'stack', 'gitlab', 'hashnode', 'devto', 'stackoverflow', 'dev.to'],
        'Tech': ['tech', 'technology', 'software', 'hardware', 'techcrunch', 'theverge', 'wired', 'thenextweb'],
        'News': ['news', 'article', 'breaking', 'bbc', 'cnn', 'reuters', 'ndtv', 'press'],
        'Social Media': ['facebook', 'instagram', 'twitter', 'linkedin', 'reddit', 'snapchat', 'threads', 'tiktok', 'pinterest', 'quora', 'tumblr', 'mastodon'],
        'Testing': ['test', 'testing', 'qa', 'automation', 'testim', 'cypress', 'selenium', 'sofyai', 'cypress.io', 'selenium.dev', 'sofy.ai'],
        'Manufacturing': ['manufacture', 'industrial', 'factory', 'siemens', 'ge', 'honeywell', 'abb', 'siemens.com', 'ge.com', 'honeywell.com', 'abb.com'],
    };

    const categoryPriority = ['Video Media', 'Development', 'Tech', 'News', 'Social Media', 'Testing', 'Manufacturing'];

    for (const categoryName of categoryPriority) {
        const keywords = keywordMap[categoryName];
        const textToSearch = [lowerTitle, lowerDescription, lowerDomain, lowerPublisher].join(' ');
        if (keywords.some(keyword => textToSearch.includes(keyword))) {
            console.log(`Category determined from prioritized keywords: ${categoryName}`);
            return categories.find(cat => cat.name === categoryName) || null;
        }
    }

    // --- Fallback ---
    console.log('Category determined: Other (fallback)');
    return categories.find(cat => cat.name === 'Other') || null;
};

const getCleanDomain = (hostname: string) => {
    if (!hostname) return '';
    // Remove 'www.' and split by '.'
    const parts = hostname.replace(/^www\./, '').split('.');
    // Return the most significant part (e.g., 'youtube' from 'youtube.com')
    return parts[0];
};

const AddLink = () => {
    // Add state for platform paths
    const [platformPaths, setPlatformPaths] = useState<PlatformPaths | null>(null);
    
    // ... existing state variables
    const [url, setUrl] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [creator, setCreator] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<typeof categories[0] | null>(null);
    const [selectedCollection, setSelectedCollection] = useState<typeof collections[0] | null>(null);
    const [tags, setTags] = useState<string[]>([]);
    const [tagInput, setTagInput] = useState('');
    const [personalNotes, setPersonalNotes] = useState('');
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [previewData, setPreviewData] = useState<PreviewData>(null);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showCollectionModal, setShowCollectionModal] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [showAccessDenied, setShowAccessDenied] = useState(false);
    const accessDeniedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

    // You can change this value to alter the dialog duration (in milliseconds)
    const ACCESS_DENIED_DIALOG_DURATION = 10000; // 10 seconds

    // Load platform paths on component mount
    useEffect(() => {
        const loadPlatformPaths = async () => {
            try {
                const data = await import('@/platform_paths.json');
                setPlatformPaths(data.default || data);
                console.log('Loaded platformPaths:', data.default || data);
            } catch (error) {
                console.error('Failed to load platform paths:', error);
                setPlatformPaths(null);
            }
        };
        loadPlatformPaths();
    }, []);

    // Reset all fields when the page is focused
    useFocusEffect(
        React.useCallback(() => {
            setUrl('');
            setTitle('');
            setDescription('');
            setCreator('');
            setSelectedCategory(null);
            setSelectedCollection(null);
            setTags([]);
            setTagInput('');
            setPersonalNotes('');
            setPreviewData(null);
        }, [])
    );

    const handleLinkPreview = async (text: string) => {
        // 1. Try Microlink
        try {
            const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(text)}`;
            const headers = getHeadersWithUserAgent({
                'Accept': 'application/json, text/plain, */*',
                'Content-Type': 'application/json',
            });
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers,
            });
    
            if (!response.ok) {
                // This will catch 4xx and 5xx errors, including 408
                throw new Error(`Microlink HTTP error! status: ${response.status}`);
            }
    
            const { data } = await response.json();
    
            if (data.title && data.title.trim().toLowerCase() === 'access denied') {
                // This is a specific failure case from Microlink
                throw new Error('Microlink access denied');
            }
    
            // Microlink Success
            const extractedDomain = new URL(text).hostname || '';
            const faviconUrl = data.logo?.url || (extractedDomain ? `https://www.google.com/s2/favicons?domain=${extractedDomain}` : '');
            let determinedCreator = '';
            const microlinkAuthor = data.author;
            const microlinkPublisher = data.publisher;
    
            if (microlinkAuthor && microlinkPublisher) {
                const normalizedPublisher = microlinkPublisher.toLowerCase().replace(/\s/g, '');
                const normalizedDomain = extractedDomain.toLowerCase().replace(/\s/g, '').split('.')[0];
                if (normalizedPublisher.includes(normalizedDomain) || normalizedDomain.includes(normalizedPublisher)) {
                    determinedCreator = microlinkAuthor;
                } else {
                    determinedCreator = microlinkPublisher;
                }
            } else if (microlinkAuthor) {
                determinedCreator = microlinkAuthor;
            } else if (microlinkPublisher) {
                determinedCreator = microlinkPublisher;
            }

            if (!determinedCreator) {
                determinedCreator = getCleanDomain(extractedDomain);
            }
            
            const determinedCategory = determineCategory(data, categories, platformPaths);
    
            return {
                favicon: faviconUrl && faviconUrl.trim() !== '' ? faviconUrl : '',
                domain: extractedDomain,
                title: data.title || 'Link Title',
                description: data.description || 'No description available',
                image: data.image,
                creator: determinedCreator,
                category: determinedCategory,
            };
    
        } catch (microlinkError) {
            console.warn('Microlink failed, trying LinkPreview...', microlinkError);
    
            // 2. Try LinkPreview as fallback
            try {
                const linkPreviewUrl = `https://api.linkpreview.net/?key=044d8d9cc08923ddd7630cc7a1b6401e&q=${encodeURIComponent(text)}`;
                const linkPreviewResponse = await fetch(linkPreviewUrl);
                const linkPreviewData = await linkPreviewResponse.json();
    
                if (linkPreviewData.error) {
                    throw new Error(linkPreviewData.description);
                }
    
                // LinkPreview Success
                const extractedDomain = new URL(text).hostname || '';
                const cleanDomain = getCleanDomain(extractedDomain);
                const faviconUrl = linkPreviewData.favicon || (extractedDomain ? `https://www.google.com/s2/favicons?domain=${extractedDomain}` : '');
    
                return {
                    favicon: faviconUrl,
                    domain: extractedDomain,
                    title: linkPreviewData.title || 'Link Title',
                    description: linkPreviewData.description || 'No description available',
                    image: { url: linkPreviewData.image },
                    creator: cleanDomain, // Use clean domain as creator for linkpreview
                    category: determineCategory({ ...linkPreviewData }, categories, platformPaths),
                };
            } catch (linkPreviewError) {
                console.error('LinkPreview fallback also failed:', linkPreviewError);
                // Both services failed, throw a final error
                throw new Error('Both preview services failed.');
            }
        }
    };

    const handleUrlChange = async (text: string) => {
        setUrl(text);
        if (text.startsWith('http')) {
            setLoadingPreview(true);
            setPreviewData(null); // Clear previous preview
            try {
                const data = await handleLinkPreview(text);
                setPreviewData(data);
                setTitle(data.title || '');
                setDescription(data.description || '');
                setCreator(data.creator || '');
                setSelectedCategory(data.category || null);
            } catch (error) {
                console.error('Failed to fetch preview data:', error);
                setShowAccessDenied(true);
                if (accessDeniedTimeout.current) clearTimeout(accessDeniedTimeout.current);
                accessDeniedTimeout.current = setTimeout(() => setShowAccessDenied(false), ACCESS_DENIED_DIALOG_DURATION);
    
                let extractedDomain = '';
                try {
                    extractedDomain = new URL(text).hostname || '';
                } catch {}
                const logoUrl = extractedDomain
                    ? `https://www.google.com/s2/favicons?domain=${extractedDomain}`
                    : '';
    
                setPreviewData({
                    favicon: logoUrl,
                    domain: extractedDomain,
                    title: 'Access Denied',
                    description: 'This link does not allow preview/analysis, but it will still be saved.',
                    image: undefined,
                });
                setTitle('Access Denied');
                setDescription('This link does not allow preview/analysis, but it will still be saved.');
                setCreator('');
                setSelectedCategory(null);
            } finally {
                setLoadingPreview(false);
            }
        } else {
            setPreviewData(null);
            setLoadingPreview(false);
        }
    };

    // ... rest of your component methods remain the same

    const addTag = () => {
        if (tagInput.trim() && !tags.includes(tagInput.trim())) {
            setTags([...tags, tagInput.trim()]);
            setTagInput('');
        }
    };

    const removeTag = (tagToRemove: string) => {
        setTags(tags.filter(tag => tag !== tagToRemove));
    };

    const handleSave = async () => {
        setIsSaving(true);
        const newLink = {
            id: Date.now().toString(),
            url,
            title,
            description,
            creator,
            category: selectedCategory,
            collection: selectedCollection,
            tags,
            notes: personalNotes,
            image: previewData?.image?.url,
            favicon: previewData?.favicon,
            domain: previewData?.domain,
        };

        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            let links = [];
            try {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                links = JSON.parse(fileContent);
            } catch (e) {
                // File doesn't exist yet
            }
            links.push(newLink);
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(links, null, 2));
            router.back();
        } catch (error) {
            console.error('Failed to save link', error);
        } finally {
            setIsSaving(false);
        }
    };

    const CategoryModal = () => (
        <Modal visible={showCategoryModal} transparent animationType="fade">
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>Select Category</Text>
                    <FlatList
                        data={categories}
                        keyExtractor={(item) => item.id}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={styles.modalItem}
                                onPress={() => {
                                    setSelectedCategory(item);
                                    setShowCategoryModal(false);
                                }}
                            >
                                <Text style={styles.modalItemIcon}>{item.icon}</Text>
                                <Text style={styles.modalItemText}>{item.name}</Text>
                            </TouchableOpacity>
                        )}
                    />
                    <TouchableOpacity
                        style={styles.modalCloseButton}
                        onPress={() => setShowCategoryModal(false)}
                    >
                        <Text style={styles.modalCloseText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );

    const CollectionModal = () => (
        <Modal visible={showCollectionModal} transparent animationType="fade">
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>Select Collection</Text>
                    <FlatList
                        data={collections}
                        keyExtractor={(item) => item.id}
                        renderItem={({ item }) => (
                            <TouchableOpacity
                                style={styles.modalItem}
                                onPress={() => {
                                    setSelectedCollection(item);
                                    setShowCollectionModal(false);
                                }}
                            >
                                <Text style={styles.modalItemText}>{item.name}</Text>
                            </TouchableOpacity>
                        )}
                    />
                    <TouchableOpacity
                        style={styles.modalCloseButton}
                        onPress={() => setShowCollectionModal(false)}
                    >
                        <Text style={styles.modalCloseText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );

    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                {/* Access Denied Dialog */}
                {showAccessDenied && (
                    <View style={styles.accessDeniedDialog}>
                        <Text style={styles.accessDeniedTitle}>Link Cannot Be Analyzed</Text>
                        <Text style={styles.accessDeniedMessage}>
                            This link does not allow preview/analysis, but it will still be saved.
                        </Text>
                    </View>
                )}
                <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerText}>
                            <Text style={styles.title}>Add New Link</Text>
                            <Text style={styles.subtitle}>Save and organize your web discoveries</Text>
                        </View>
                    </View>

                    {/* Link Details Card */}
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <Text style={styles.cardHeaderIcon}>🌐</Text>
                            <Text style={styles.cardTitle}>Link Details</Text>
                        </View>

                        {/* URL Input */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>URL <Text style={styles.required}>*</Text></Text>
                            <TextInput
                                style={styles.input}
                                placeholder="https://example.com"
                                value={url}
                                onChangeText={handleUrlChange}
                                keyboardType="url"
                                autoCapitalize="none"
                            />
                            {loadingPreview && (
                                <View style={{ marginTop: 16, alignItems: 'center' }}>
                                    <ActivityIndicator size="large" color="#6D28D9" />
                                    <Text style={styles.previewLoadingText}>Analyzing URL...</Text>
                                </View>
                            )}
                        </View>

                        {/* Show rest of the fields only after preview is loaded */}
                        {!loadingPreview && previewData && (
                            <>
                                {/* Title Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Title <Text style={styles.required}>*</Text></Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Enter a descriptive title"
                                        value={title}
                                        onChangeText={setTitle}
                                    />
                                </View>

                                {/* Description Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Description</Text>
                                    <TextInput
                                        style={[styles.input, styles.textArea]}
                                        placeholder="Brief description or notes about this link"
                                        value={description}
                                        onChangeText={setDescription}
                                        multiline
                                        numberOfLines={4}
                                    />
                                </View>

                                {/* Author/Creator Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Author/Creator</Text>
                                    <TextInput
                                        style={[styles.input]}
                                        placeholder="Enter author or creator information"
                                        value={creator}
                                        onChangeText={setCreator}
                                    />
                                </View>

                                {/* Category Selector */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Category</Text>
                                    <TouchableOpacity
                                        style={styles.selector}
                                        onPress={() => setShowCategoryModal(true)}
                                    >
                                        <View style={styles.selectorContent}>
                                            <Text style={styles.selectorIcon}>🏷️</Text>
                                            <View>
                                                <Text style={styles.selectorTitle}>
                                                    {selectedCategory ? selectedCategory.name : 'Select Category'}
                                                </Text>
                                                <Text style={styles.selectorSubtitle}>Choose a category for this link</Text>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                </View>

                                {/* Action Buttons */}
                                <View style={styles.actionButtons}>
                                    <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()}>
                                        <Text style={styles.cancelButtonText}>Cancel</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={isSaving}>
                                        <LinearGradient
                                            colors={['#6D28D9', '#4F46E5']}
                                            style={styles.saveButtonGradient}
                                        >
                                            {isSaving ? (
                                                <ActivityIndicator color="white" size="small" />
                                            ) : (
                                                <>
                                                    <Text style={styles.saveButtonIcon}>✓</Text>
                                                    <Text style={styles.saveButtonText}>Save Link</Text>
                                                </>
                                            )}
                                        </LinearGradient>
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}
                    </View>

                    {/* Preview Card */}
                    <View style={styles.card}>
                        <View style={styles.cardHeader}>
                            <Text style={styles.cardHeaderIcon}>🌐</Text>
                            <Text style={styles.cardTitle}>Preview</Text>
                        </View>
                        {loadingPreview ? (
                            <View style={styles.previewLoading}>
                                <ActivityIndicator size="large" color="#6D28D9" />
                                {/* Skeleton loader */}
                                <View style={{ width: '100%', marginTop: 24 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                                        <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: '#E5E7EB', marginRight: 12 }} />
                                        <View style={{ flex: 1 }}>
                                            <View style={{ width: '60%', height: 16, backgroundColor: '#E5E7EB', borderRadius: 4, marginBottom: 8 }} />
                                            <View style={{ width: '40%', height: 12, backgroundColor: '#E5E7EB', borderRadius: 4 }} />
                                        </View>
                                    </View>
                                    <View style={{ width: '100%', height: 14, backgroundColor: '#E5E7EB', borderRadius: 4, marginBottom: 8 }} />
                                    <View style={{ width: '80%', height: 14, backgroundColor: '#E5E7EB', borderRadius: 4, marginBottom: 8 }} />
                                    <View style={{ width: 80, height: 20, backgroundColor: '#E5E7EB', borderRadius: 10, marginBottom: 8 }} />
                                </View>
                                <Text style={styles.previewLoadingText}>Analyzing URL...</Text>
                            </View>
                        ) : previewData ? (
                            <View style={styles.previewContent}>
                                <View style={styles.previewHeader}>
                                    {previewData.favicon && previewData.favicon.trim() !== '' ? (
                                        <Image source={{ uri: previewData.favicon }} style={styles.previewFavicon} />
                                    ) : (
                                        <View style={[styles.previewFavicon, styles.fallbackFavicon]}>
                                            <Text style={styles.fallbackFaviconText}>🌐</Text>
                                        </View>
                                    )}
                                    <View style={styles.previewInfo}>
                                        <Text style={styles.previewTitle}>{previewData.title}</Text>
                                        <Text style={styles.previewDomain}>{previewData.domain}</Text>
                                    </View>
                                </View>
                                <Text style={styles.previewDescription}>{previewData.description}</Text>
                                {previewData.category && (
                                    <View style={styles.previewBadge}>
                                        <Text style={styles.previewBadgeText}>{previewData.category.name}</Text>
                                    </View>
                                )}
                                {previewData.creator && (
                                    <Text style={styles.previewCreator}>By {previewData.creator}</Text>
                                )}
                                {previewData.tags && previewData.tags.length > 0 && (
                                    <View style={styles.previewTags}>
                                        {previewData.tags.map((tag, index) => (
                                            <View key={index} style={styles.previewTag}>
                                                <Text style={styles.previewTagText}>{tag}</Text>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        ) : (
                            <View style={styles.previewEmpty}>
                                <Text style={styles.previewEmptyIcon}>🌐</Text>
                                <Text style={styles.previewEmptyText}>Enter a URL to see the preview</Text>
                            </View>
                        )}
                    </View>

                    {/* Bottom Spacing */}
                    <View style={styles.bottomSpacing} />
                </ScrollView>

                <CategoryModal />
                <CollectionModal />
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
    scrollView: {
        flex: 1,
        padding: 16,
    },
    header: {
        alignItems: 'center',
        marginBottom: 24,
    },
    headerText: {
        alignItems: 'center',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#1F2937',
    },
    subtitle: {
        fontSize: 16,
        color: '#6B7280',
        marginTop: 4,
    },
    card: {
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 20,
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
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
    },
    cardHeaderIcon: {
        fontSize: 20,
        marginRight: 8,
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1F2937',
    },
    inputGroup: {
        marginBottom: 20,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
        marginBottom: 8,
    },
    required: {
        color: '#EF4444',
    },
    input: {
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        color: '#1F2937',
    },
    textArea: {
        height: 100,
        textAlignVertical: 'top',
    },
    selector: {
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    selectorContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    selectorIcon: {
        fontSize: 20,
        marginRight: 12,
    },
    selectorTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
    },
    selectorSubtitle: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 2,
    },
    tagsContainer: {
        gap: 12,
    },
    tagsInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    tagInput: {
        flex: 1,
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    addTagButton: {
        backgroundColor: '#6D28D9',
        borderRadius: 12,
        width: 48,
        height: 48,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addTagText: {
        color: 'white',
        fontSize: 20,
        fontWeight: 'bold',
    },
    tagsDisplay: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    tag: {
        backgroundColor: '#E5E7EB',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    tagText: {
        fontSize: 14,
        color: '#374151',
    },
    tagRemove: {
        fontSize: 16,
        color: '#6B7280',
        fontWeight: 'bold',
    },
    dropdown: {
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownText: {
        fontSize: 16,
        color: '#6B7280',
    },
    dropdownArrow: {
        fontSize: 12,
        color: '#6B7280',
    },
    actionButtons: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    cancelButton: {
        flex: 1,
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        alignItems: 'center',
    },
    cancelButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
    },
    saveButton: {
        flex: 1,
    },
    saveButtonGradient: {
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
    },
    saveButtonIcon: {
        color: 'white',
        fontSize: 16,
    },
    saveButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    previewLoading: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    previewLoadingText: {
        marginTop: 12,
        fontSize: 16,
        color: '#6B7280',
    },
    previewContent: {
        gap: 12,
    },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    previewFavicon: {
        width: 40,
        height: 40,
        borderRadius: 8,
    },
    fallbackFavicon: {
        backgroundColor: '#E5E7EB',
        justifyContent: 'center',
        alignItems: 'center',
    },
    fallbackFaviconText: {
        fontSize: 16,
        color: '#6B7280',
    },
    previewInfo: {
        flex: 1,
    },
    previewTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#1F2937',
    },
    previewDomain: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 2,
    },
    previewDescription: {
        fontSize: 14,
        color: '#4B5563',
        lineHeight: 20,
    },
    previewBadge: {
        backgroundColor: '#E5E7EB',
        borderRadius: 12,
        paddingHorizontal: 8,
        paddingVertical: 4,
        alignSelf: 'flex-start',
    },
    previewBadgeText: {
        fontSize: 12,
        color: '#4B5563',
        fontWeight: '600',
    },
    previewCreator: {
        fontSize: 14,
        color: '#6B7280',
    },
    previewTags: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    previewTag: {
        backgroundColor: '#F3F4F6',
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    previewTagText: {
        fontSize: 12,
        color: '#6B7280',
    },
    previewEmpty: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    previewEmptyIcon: {
        fontSize: 48,
        marginBottom: 12,
    },
    previewEmptyText: {
        fontSize: 16,
        color: '#6B7280',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 20,
        width: '90%',
        maxHeight: '70%',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 16,
        textAlign: 'center',
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    modalItemIcon: {
        fontSize: 20,
        marginRight: 12,
    },
    modalItemText: {
        fontSize: 16,
        color: '#374151',
    },
    modalCloseButton: {
        backgroundColor: '#F3F4F6',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        marginTop: 16,
    },
    modalCloseText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
    },
    bottomSpacing: {
        height: 20,
    },
    accessDeniedDialog: {
        position: 'absolute',
        top: 40,
        left: 20,
        right: 20,
        backgroundColor: '#F87171',
        borderRadius: 12,
        padding: 20,
        zIndex: 1000,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 8,
    },
    accessDeniedTitle: {
        color: 'white',
        fontWeight: 'bold',
        fontSize: 16,
        marginBottom: 6,
    },
    accessDeniedMessage: {
        color: 'white',
        fontSize: 14,
        textAlign: 'center',
    },
});

export default AddLink;
