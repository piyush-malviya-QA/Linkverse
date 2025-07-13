import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { extractUrlFromText, getSharedContent, isValidUrl } from '../utils/shareHandler';
import { getHeadersWithUserAgent } from '../utils/userAgentManager';

type PreviewData = {
    favicon: string;
    domain: string;
    title: string;
    description: string;
    image?: {
        url: string;
    }
} | null;

const categories = [
    { id: '1', name: 'Video', icon: '🎥' },
    { id: '2', name: 'Development', icon: '💻' },
    { id: '3', name: 'News', icon: '📰' },
    { id: '4', name: 'Design', icon: '🎨' },
    { id: '5', name: 'Business', icon: '💼' },
    { id: '6', name: 'Education', icon: '📚' },
    { id: '7', name: 'Entertainment', icon: '🎭' },
    { id: '8', name: 'Health', icon: '🏥' },
    { id: '9', name: 'Technology', icon: '⚡' },
    { id: '10', name: 'Other', icon: '📌' },
];

const ShareHandler = () => {
    const params = useLocalSearchParams();
    const [sharedUrl, setSharedUrl] = useState<string>('');
    const [previewData, setPreviewData] = useState<PreviewData>(null);
    const [isProcessing, setIsProcessing] = useState(true);
    const [isSaved, setIsSaved] = useState(false);
    const [error, setError] = useState<string>('');

    useEffect(() => {
        handleSharedContent();
    }, []);

    const handleSharedContent = async () => {
        try {
            let finalUrl = '';
            
            // First check URL params from navigation (from share intent)
            if (params.text) {
                const paramText = params.text as string;
                const urlFromParam = extractUrlFromText(paramText);
                finalUrl = urlFromParam || (isValidUrl(paramText) ? paramText : '');
            }
            
            // Also check for url param directly
            if (!finalUrl && params.url) {
                const paramUrl = params.url as string;
                finalUrl = isValidUrl(paramUrl) ? paramUrl : '';
            }
            
            // If no URL from params, try to get shared content (fallback)
            if (!finalUrl) {
                const sharedContent = await getSharedContent();
                if (sharedContent) {
                    if (sharedContent.url) {
                        finalUrl = sharedContent.url;
                    } else if (sharedContent.text) {
                        const urlFromText = extractUrlFromText(sharedContent.text);
                        finalUrl = urlFromText || (isValidUrl(sharedContent.text) ? sharedContent.text : '');
                    }
                }
            }

            // For testing purposes when no shared content is available
            if (!finalUrl) {
                // Uncomment this line for testing:
                // finalUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
                setError('No shared content found. Please share a link from another app to test this feature.');
                setIsProcessing(false);
                return;
            }

            if (!isValidUrl(finalUrl)) {
                setError('No valid URL found in shared content');
                setIsProcessing(false);
                return;
            }

            setSharedUrl(finalUrl);
            await fetchPreviewAndSave(finalUrl);
        } catch (err) {
            console.error('Error handling shared content:', err);
            setError('Failed to process shared content');
            setIsProcessing(false);
        }
    };

    const fetchPreviewAndSave = async (url: string) => {
        try {
            // Fetch preview data with rotating user agents
            const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(url)}`;
            
            // Use rotating user agents for better reliability
            const headers = getHeadersWithUserAgent({
                'Accept': 'application/json, text/plain, */*',
                'Content-Type': 'application/json',
            });
            
            const response = await fetch(apiUrl, {
                method: 'GET',
                headers,
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const { data } = await response.json();

            const extractedDomain = data.publisher || new URL(url).hostname || '';
            const faviconUrl = data.logo?.url || (extractedDomain ? `https://www.google.com/s2/favicons?domain=${extractedDomain}` : '');
            
            const preview = {
                favicon: faviconUrl && faviconUrl.trim() !== '' ? faviconUrl : '',
                domain: extractedDomain,
                title: data.title || 'Shared Link',
                description: data.description || 'Link shared from another app',
                image: data.image,
            };

            setPreviewData(preview);

            // Auto-categorize based on domain
            const autoCategory = getAutoCategory(extractedDomain, data.title);

            // Auto-save the link
            await saveLink(url, preview, autoCategory);
            
        } catch (err) {
            console.error('Error fetching preview:', err);
            // Still save the link even if preview fails
            try {
                const fallbackPreview = {
                    favicon: '',
                    domain: new URL(url).hostname,
                    title: 'Shared Link',
                    description: 'Link shared from another app',
                };
                setPreviewData(fallbackPreview);
                await saveLink(url, fallbackPreview, categories[9]); // Default to "Other"
            } catch (urlError) {
                console.error('Error creating fallback preview:', urlError);
                const basicPreview = {
                    favicon: '',
                    domain: 'Unknown',
                    title: 'Shared Link',
                    description: 'Unable to process link',
                };
                setPreviewData(basicPreview);
                await saveLink(url, basicPreview, categories[9]);
            }
        }
    };

    const getAutoCategory = (domain: string, title: string) => {
        const domainLower = domain.toLowerCase();
        const titleLower = title?.toLowerCase() || '';

        if (domainLower.includes('youtube') || domainLower.includes('vimeo') || domainLower.includes('twitch')) {
            return categories[0]; // Video
        }
        if (domainLower.includes('github') || domainLower.includes('stackoverflow') || titleLower.includes('code')) {
            return categories[1]; // Development
        }
        if (domainLower.includes('news') || domainLower.includes('bbc') || domainLower.includes('cnn')) {
            return categories[2]; // News
        }
        if (domainLower.includes('dribbble') || domainLower.includes('behance') || titleLower.includes('design')) {
            return categories[3]; // Design
        }
        if (domainLower.includes('linkedin') || titleLower.includes('business')) {
            return categories[4]; // Business
        }
        if (domainLower.includes('coursera') || domainLower.includes('udemy') || titleLower.includes('learn')) {
            return categories[5]; // Education
        }
        if (domainLower.includes('netflix') || domainLower.includes('spotify') || titleLower.includes('entertainment')) {
            return categories[6]; // Entertainment
        }
        if (titleLower.includes('health') || titleLower.includes('medical')) {
            return categories[7]; // Health
        }
        if (titleLower.includes('tech') || titleLower.includes('technology')) {
            return categories[8]; // Technology
        }
        
        return categories[9]; // Other (default)
    };

    const saveLink = async (url: string, preview: PreviewData, category: typeof categories[0]) => {
        try {
            const newLink = {
                id: Date.now().toString(),
                url,
                title: preview?.title || 'Shared Link',
                description: preview?.description || 'Link shared from another app',
                creator: '',
                category,
                collection: null,
                tags: ['shared'],
                notes: 'Auto-saved from share sheet',
                image: preview?.image?.url,
                favicon: preview?.favicon,
                domain: preview?.domain,
                dateAdded: new Date().toISOString(),
            };

            const fileUri = FileSystem.documentDirectory + 'links.json';
            let links = [];
            try {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                links = JSON.parse(fileContent);
            } catch (e) {
                // File doesn't exist yet, which is fine
            }
            
            links.unshift(newLink); // Add to beginning of array
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(links, null, 2));
            
            setIsSaved(true);
            setIsProcessing(false);
        } catch (error) {
            console.error('Failed to save link:', error);
            setError('Failed to save link');
            setIsProcessing(false);
        }
    };

    const handleViewSavedLinks = () => {
        // Clear the shared content and reset state
        setSharedUrl('');
        setPreviewData(null);
        setIsSaved(false);
        setError('');
        setIsProcessing(false);
        
        router.replace('/(tabs)');
    };

    const handleAddAnother = () => {
        // Clear the shared content and reset state for another link
        setSharedUrl('');
        setPreviewData(null);
        setIsSaved(false);
        setError('');
        setIsProcessing(false);
        
        router.replace('/(tabs)/addlink');
    };

    if (isProcessing) {
        return (
            <SafeAreaView style={styles.container}>
                <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                    <View style={styles.centerContent}>
                        <View style={styles.processingCard}>
                            <ActivityIndicator size="large" color="#6D28D9" />
                            <Text style={styles.processingTitle}>Processing Shared Link</Text>
                            <Text style={styles.processingSubtitle}>
                                Analyzing and saving your link automatically...
                            </Text>
                            {sharedUrl && (
                                <Text style={styles.urlText} numberOfLines={2}>
                                    {sharedUrl}
                                </Text>
                            )}
                        </View>
                    </View>
                </LinearGradient>
            </SafeAreaView>
        );
    }

    if (error) {
        return (
            <SafeAreaView style={styles.container}>
                <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                    <View style={styles.centerContent}>
                        <View style={styles.errorCard}>
                            <Text style={styles.errorIcon}>❌</Text>
                            <Text style={styles.errorTitle}>Error</Text>
                            <Text style={styles.errorMessage}>{error}</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={() => router.replace('/(tabs)')}>
                                <Text style={styles.retryButtonText}>Go to Home</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </LinearGradient>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <View style={styles.centerContent}>
                    <View style={styles.successCard}>
                        <Text style={styles.successIcon}>✅</Text>
                        <Text style={styles.successTitle}>Link Saved Successfully!</Text>
                        <Text style={styles.successSubtitle}>
                            Your shared link has been automatically analyzed and saved to LinkVerse.
                        </Text>

                        {previewData && (
                            <View style={styles.previewContainer}>
                                <View style={styles.previewHeader}>
                                    {previewData.favicon && previewData.favicon.trim() !== '' ? (
                                        <Image source={{ uri: previewData.favicon }} style={styles.previewFavicon} />
                                    ) : (
                                        <View style={[styles.previewFavicon, styles.fallbackFavicon]}>
                                            <Text style={styles.fallbackFaviconText}>🌐</Text>
                                        </View>
                                    )}
                                    <View style={styles.previewInfo}>
                                        <Text style={styles.previewTitle} numberOfLines={2}>
                                            {previewData.title}
                                        </Text>
                                        <Text style={styles.previewDomain}>{previewData.domain}</Text>
                                    </View>
                                </View>
                                {previewData.description && (
                                    <Text style={styles.previewDescription} numberOfLines={3}>
                                        {previewData.description}
                                    </Text>
                                )}
                            </View>
                        )}

                        <View style={styles.actionButtons}>
                            <TouchableOpacity style={styles.primaryButton} onPress={handleViewSavedLinks}>
                                <LinearGradient
                                    colors={['#6D28D9', '#4F46E5']}
                                    style={styles.primaryButtonGradient}
                                >
                                    <Text style={styles.primaryButtonText}>View Saved Links</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                            
                            <TouchableOpacity style={styles.secondaryButton} onPress={handleAddAnother}>
                                <Text style={styles.secondaryButtonText}>Add Another Link</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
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
    centerContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    processingCard: {
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 32,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
        width: '100%',
        maxWidth: 350,
    },
    processingTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#1F2937',
        marginTop: 16,
        textAlign: 'center',
    },
    processingSubtitle: {
        fontSize: 16,
        color: '#6B7280',
        marginTop: 8,
        textAlign: 'center',
        lineHeight: 22,
    },
    urlText: {
        fontSize: 14,
        color: '#4F46E5',
        marginTop: 12,
        textAlign: 'center',
        fontStyle: 'italic',
    },
    successCard: {
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 32,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
        width: '100%',
        maxWidth: 350,
    },
    successIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    successTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1F2937',
        textAlign: 'center',
        marginBottom: 8,
    },
    successSubtitle: {
        fontSize: 16,
        color: '#6B7280',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
    },
    previewContainer: {
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        width: '100%',
        marginBottom: 24,
    },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    previewFavicon: {
        width: 32,
        height: 32,
        borderRadius: 6,
        marginRight: 12,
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
    previewInfo: {
        flex: 1,
    },
    previewTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1F2937',
    },
    previewDomain: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 2,
    },
    previewDescription: {
        fontSize: 13,
        color: '#4B5563',
        lineHeight: 18,
    },
    actionButtons: {
        width: '100%',
        gap: 12,
    },
    primaryButton: {
        width: '100%',
    },
    primaryButtonGradient: {
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    primaryButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    secondaryButton: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        alignItems: 'center',
    },
    secondaryButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
    },
    errorCard: {
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 32,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
        width: '100%',
        maxWidth: 350,
    },
    errorIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    errorTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#DC2626',
        marginBottom: 8,
    },
    errorMessage: {
        fontSize: 16,
        color: '#6B7280',
        textAlign: 'center',
        marginBottom: 24,
    },
    retryButton: {
        backgroundColor: '#6D28D9',
        borderRadius: 12,
        padding: 16,
        width: '100%',
        alignItems: 'center',
    },
    retryButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
});

export default ShareHandler;