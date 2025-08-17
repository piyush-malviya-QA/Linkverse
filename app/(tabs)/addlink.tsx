import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { decode } from 'he';
import { decode as htmlEntitiesDecode } from 'html-entities';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import validator from 'validator';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { categorizeLinkWithAI } from '../../utils/linkCategorization';

// LinkPreview API fetcher
const fetchLinkPreview = async (url: string) => {
    const apiKey = '044d8d9cc08923ddd7630cc7a1b6401e'; // Replace with your key
    const apiUrl = `https://api.linkpreview.net/?key=${apiKey}&q=${encodeURIComponent(url)}`;
    const response = await fetch(apiUrl);
    if (!response.ok) throw new Error('LinkPreview API failed');
    const data = await response.json();
    return data;
};

// Function to validate if input is a valid URL using validator package
const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
    if (!input || !input.trim()) {
        return { isValid: false, error: 'Please enter a URL' };
    }

    const trimmedInput = input.trim();
    
    // Try to construct a valid URL
    let formattedUrl = trimmedInput;
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
    }

    // Use validator.js to check if it's a valid URL
    if (!validator.isURL(formattedUrl, { 
        protocols: ['http', 'https'], 
        require_protocol: true,
        require_host: true,
        require_valid_protocol: true 
    })) {
        return { isValid: false, error: 'Please enter a valid URL (e.g., example.com or https://example.com)' };
    }

    return { isValid: true, url: formattedUrl };
};

// Function to sanitize HTML entities using the npm packages
const sanitizeText = (text: string): string => {
    if (!text) return text;
    
    // Use 'he' package as primary decoder, fallback to html-entities
    let decoded: string;
    try {
        decoded = decode(text);
    } catch {
        decoded = htmlEntitiesDecode(text);
    }
    
    return decoded
        // Only remove block characters used as separators
        .replace(/▀+/g, '')
        // Clean up extra whitespaces and normalize
        .replace(/\s+/g, ' ')
        .trim();
};

const AddLink = () => {
    const [url, setUrl] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
    const { sharedUrl, contentType } = useLocalSearchParams();
    const isMountedRef = useRef(true);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const sharedUrlTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const processedSharedUrlRef = useRef<string | null>(null);
    
    // Default user data since auth is removed
    const user = useMemo(() => ({ name: 'Guest', email: 'guest@linkverse.com', sub: 'guest-user' }), []);

    // Helper function to clear all states consistently
    const clearAllStates = useCallback(() => {
        setUrl('');
        setIsAnalyzing(false);
        setAutoSaveStatus('idle');
        setLinkData(null);
        processedSharedUrlRef.current = null;
        
        // Clear any pending timeouts
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        if (sharedUrlTimeoutRef.current) {
            clearTimeout(sharedUrlTimeoutRef.current);
            sharedUrlTimeoutRef.current = null;
        }
    }, []);

    const analyzeImage = useCallback(async (imageUri: string): Promise<Partial<Link> | null> => {
        try {
            if (!isMountedRef.current) return null;
            setIsAnalyzing(true);
            
            // Generate unique link ID using app ID + user ID
            const uniqueId = await generateLinkId(user?.sub || user?.email);
            
            // Create basic link data for image
            const linkData: Partial<Link> = {
                id: uniqueId,
                url: imageUri,
                title: 'Shared Image',
                description: 'Image shared from another app',
                domain: 'local',
                image: imageUri,
                aiClassification: {
                    category: 'Media',
                    subcategory: 'Image',
                    platform: 'Unknown'
                },
                creator: '',
                createdAt: new Date().toISOString()
            };

            // Try to categorize the image using AI if it's accessible
            try {
                const aiResult = await categorizeLinkWithAI(imageUri, 'Shared Image', 'Image shared from another app');
                linkData.aiClassification = aiResult.aiClassification;
            } catch (error) {
                console.log('Could not categorize image with AI:', error);
            }

            return linkData;
        } catch (error) {
            console.error('Error analyzing image:', error);
            throw error;
        } finally {
            if (isMountedRef.current) {
                setIsAnalyzing(false);
            }
        }
    }, [user]);

    const analyzeLink = useCallback(async (linkUrl: string): Promise<Partial<Link> | null> => {
        try {
            if (!isMountedRef.current) return null;
            setIsAnalyzing(true);
            
            // Validate URL before proceeding
            const validation = validateUrl(linkUrl);
            if (!validation.isValid) {
                throw new Error(validation.error || 'Invalid URL');
            }

            const formattedUrl = validation.url!;

            // Extract domain from URL
            const urlObj = new URL(formattedUrl);
            const domain = urlObj.hostname;
            
            // Generate unique link ID using app ID + user ID
            const uniqueId = await generateLinkId(user?.sub || user?.email);
            
            // Start AI classification immediately (runs in parallel)
            console.log('🤖 Starting AI classification...');
            const aiClassificationPromise = categorizeLinkWithAI(formattedUrl);
            
            // Create basic link data
            const linkData: Partial<Link> = {
                id: uniqueId,
                url: formattedUrl,
                title: domain, // Use domain as title initially
                description: `Link from ${domain}`,
                domain: domain,
                image: '', // No image for now
                creator: '',
                createdAt: new Date().toISOString()
            };

            // Try LinkPreview API first (priority method)
            console.log('🔍 Trying LinkPreview API first for:', formattedUrl);
            let metadataSuccess = false;
            
            // Use LinkPreview API to fetch metadata
            try {
                const linkPreviewData = await fetchLinkPreview(formattedUrl);
                if (linkPreviewData) {
                    console.log('✅ LinkPreview API successful');
                    metadataSuccess = true;
                    linkData.title = sanitizeText(linkPreviewData.title);
                    linkData.description = sanitizeText(linkPreviewData.description);
                    linkData.image = linkPreviewData.image;
                }
            } catch (error: any) {
                // Always try Microlink fallback if LinkPreview fails
                try {
                    const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(formattedUrl)}&meta=true`;
                    const response = await fetch(apiUrl);
                    const result = await response.json();
                    if (result.status === 'success' && result.data) {
                        linkData.title = sanitizeText(result.data.title);
                        linkData.description = sanitizeText(result.data.description);
                        linkData.image = result.data.image?.url || '';
                        metadataSuccess = true;
                        console.log('✅ Microlink HTTP fallback successful');
                    }
                } catch (microlinkError) {
                    console.log('Microlink HTTP fallback failed:', microlinkError);
                }
                // Log the original LinkPreview error for debugging
                console.log('⚠️ LinkPreview API failed:', error);
            }

            // Fallback to HTML scraping if LinkPreview failed
            if (!metadataSuccess) {
                console.log('🔄 Falling back to HTML scraping');
                
                try {
                    // Try to get URL info using fetch
                    const response = await fetch(formattedUrl, {
                        method: 'HEAD',
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)'
                        }
                    });

                    if (response.ok) {
                        const htmlResponse = await fetch(formattedUrl);
                        const html = await htmlResponse.text();
                        
                        // Extract title from HTML
                        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
                        if (titleMatch) {
                            linkData.title = sanitizeText(titleMatch[1]);
                        }

                        // Extract meta description
                        const descMatch = html.match(/<meta[^>]*name=["|']description["|'][^>]*content=["|']([^"|']+)["|']/i);
                        if (descMatch) {
                            linkData.description = sanitizeText(descMatch[1]);
                        }

                        // Extract og:image, twitter:image, or any other image meta tags
                        const imageMatch = html.match(/<meta[^>]*(?:property=["|']og:image["|']|name=["|']twitter:image["|']|property=["|']twitter:image["|'])[^>]*content=["|']([^"|']+)["|']/i);
                        if (imageMatch) {
                            let imageUrl = imageMatch[1].trim();
                            // Handle relative URLs
                            if (imageUrl.startsWith('/')) {
                                imageUrl = urlObj.origin + imageUrl;
                            } else if (!imageUrl.startsWith('http')) {
                                imageUrl = urlObj.origin + '/' + imageUrl;
                            }
                            linkData.image = imageUrl;
                        }
                        
                        console.log('✅ HTML scraping successful');
                    }
                } catch (error) {
                    console.log('❌ HTML scraping also failed:', error);
                }
            }

            // Wait for AI classification to complete (runs in parallel)
            try {
                console.log('⏳ Waiting for AI classification to complete...');
                const aiResult = await aiClassificationPromise;
                linkData.aiClassification = aiResult.aiClassification;
                console.log('✅ AI classification completed');
                
                // If we have better metadata now, re-classify with enhanced data
                if (metadataSuccess || linkData.title !== domain) {
                    console.log('🔄 Re-running AI classification with enhanced metadata...');
                    const enhancedAiResult = await categorizeLinkWithAI(formattedUrl, linkData.title, linkData.description);
                    linkData.aiClassification = enhancedAiResult.aiClassification;
                    console.log('✅ Enhanced AI classification completed');
                }
            } catch (error) {
                console.log('❌ AI classification failed:', error);
                // Set default classification
                linkData.aiClassification = {
                    category: 'Other',
                    subcategory: 'Unknown',
                    platform: 'Unknown'
                };
            }

            return linkData;
        } catch (error) {
            console.error('Error analyzing link:', error);
            throw error;
        } finally {
            if (isMountedRef.current) {
                setIsAnalyzing(false);
            }
        }
    }, [user]);

    const handleAutoSave = useCallback(async (linkToSave: Partial<Link>) => {
        try {
            if (!isMountedRef.current) return;
            setAutoSaveStatus('saving');
            
            // Ensure we have all required fields
            if (!linkToSave.url || !linkToSave.title) {
                throw new Error('Missing required link data');
            }

            const fileUri = FileSystem.documentDirectory + 'links.json';
            
            // Read existing links
            let existingLinks: Link[] = [];
            try {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                existingLinks = JSON.parse(fileContent);
            } catch (error) {
                console.log('No existing links file, creating new one:', error);
            }

            // Check if link already exists
            const existingLinkIndex = existingLinks.findIndex(link => link.url === linkToSave.url);
            
            if (existingLinkIndex !== -1) {
                // Link already exists - show duplicate alert
                const existingLink = existingLinks[existingLinkIndex];
                setAutoSaveStatus('idle');
                
                Alert.alert(
                    'Duplicate Link Found',
                    `This link already exists in your collection:\n\n"${existingLink.title}"\n\nWhat would you like to do?`,
                    [
                        {
                            text: 'Cancel',
                            style: 'cancel',
                            onPress: () => {
                                // Clear form and go back to home
                                clearAllStates();
                                router.push('/');
                            }
                        },
                        {
                            text: 'View Existing',
                            onPress: () => {
                                // Navigate to the existing link
                                clearAllStates();
                                router.push(`/links/${existingLink.id}`);
                            }
                        },
                        {
                            text: 'Update Link',
                            onPress: async () => {
                                try {
                                    // Update existing link with new metadata
                                    existingLinks[existingLinkIndex] = {
                                        ...existingLink,
                                        ...linkToSave,
                                        id: existingLink.id, // Keep original ID
                                        createdAt: existingLink.createdAt, // Keep original creation date
                                        updatedAt: new Date().toISOString() // Add update timestamp
                                    } as Link;

                                    // Save updated links
                                    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existingLinks));
                                    
                                    if (isMountedRef.current) {
                                        setAutoSaveStatus('saved');
                                        
                                        // Show success and navigate
                                        timeoutRef.current = setTimeout(() => {
                                            if (isMountedRef.current) {
                                                clearAllStates();
                                                router.push('/');
                                            }
                                        }, 1500);
                                    }
                                } catch (error) {
                                    console.error('Failed to update existing link:', error);
                                    if (isMountedRef.current) {
                                        setAutoSaveStatus('error');
                                    }
                                }
                            }
                        }
                    ],
                    { cancelable: false }
                );
                return;
            }

            // Add new link at the beginning (newest first)
            existingLinks.unshift(linkToSave as Link);

            // Save to file
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existingLinks));
            
            if (!isMountedRef.current) return;
            setAutoSaveStatus('saved');
            
            // Show success message briefly then navigate and clear form
            timeoutRef.current = setTimeout(() => {
                if (isMountedRef.current) {
                    // Clear all states before navigating
                    clearAllStates();
                    router.push('/');
                }
            }, 1500);
            
        } catch (error) {
            console.error('Auto-save failed:', error);
            if (isMountedRef.current) {
                setAutoSaveStatus('error');
            }
        }
    }, [clearAllStates]);

    const handleUrlChange = useCallback(async (newUrl: string, isImageContent: boolean = false) => {
        if (!isMountedRef.current) return;
        
        setUrl(newUrl);
        
        // Reset auto-save status and link data
        setAutoSaveStatus('idle');
        setLinkData(null);
        
        // Handle image content differently
        if (isImageContent) {
            try {
                const analyzed = await analyzeImage(newUrl);
                if (!isMountedRef.current || !analyzed) return;
                
                setLinkData(analyzed);
                
                // Auto-save after analysis
                await handleAutoSave(analyzed);
            } catch (error) {
                console.error('Auto-analysis of image failed:', error);
                if (isMountedRef.current) {
                    setAutoSaveStatus('error');
                    setLinkData(null);
                }
            }
            return;
        }
        
        // Only analyze if URL looks complete and is valid
        if (newUrl.trim().length > 3) {
            const validation = validateUrl(newUrl);
            
            if (validation.isValid) {
                try {
                    const analyzed = await analyzeLink(newUrl);
                    if (!isMountedRef.current || !analyzed) return;
                    
                    setLinkData(analyzed);
                    
                    // Auto-save after analysis
                    await handleAutoSave(analyzed);
                } catch (error) {
                    console.error('Auto-analysis failed:', error);
                    if (isMountedRef.current) {
                        setAutoSaveStatus('error');
                        // Clear link data on error
                        setLinkData(null);
                    }
                }
            } else if (newUrl.includes('.') && newUrl.length > 5) {
                // Show error for invalid URLs that look like they should be URLs
                if (isMountedRef.current) {
                    setAutoSaveStatus('error');
                }
            }
        }
    }, [analyzeLink, analyzeImage, handleAutoSave]);

    // Clear all states when component mounts (fresh navigation)
    useEffect(() => {
        // Clear states on component mount
        clearAllStates();
        isMountedRef.current = true;

        // Cleanup function
        return () => {
            isMountedRef.current = false;
            clearAllStates();
        };
    }, [clearAllStates]);

    // Handle shared URL - process it whenever it changes and hasn't been processed yet
    useEffect(() => {
        const currentSharedUrl = typeof sharedUrl === 'string' ? sharedUrl : null;
        
        if (currentSharedUrl && 
            currentSharedUrl !== processedSharedUrlRef.current && 
            isMountedRef.current) {
            
            console.log('Processing shared URL:', currentSharedUrl);
            processedSharedUrlRef.current = currentSharedUrl;
            
            // Clear existing states first
            setAutoSaveStatus('idle');
            setLinkData(null);
            
            // Set the URL and start analysis
            setUrl(currentSharedUrl);
            
            // Check if this is image content
            const isImageContent = contentType === 'image';
            
            // Use a small delay to ensure state updates are processed
            sharedUrlTimeoutRef.current = setTimeout(() => {
                if (isMountedRef.current) {
                    handleUrlChange(currentSharedUrl, isImageContent);
                }
                sharedUrlTimeoutRef.current = null;
            }, 100);
        }
    }, [sharedUrl, contentType, handleUrlChange]);

    // Debug: Log when component mounts and receives shared URL
    useEffect(() => {
        console.log('AddLink component mounted, sharedUrl:', sharedUrl, 'contentType:', contentType);
        
        // If we have a shared URL but it's not being processed, try again
        if (sharedUrl && !processedSharedUrlRef.current) {
            console.log('Retrying shared URL processing after mount');
            setTimeout(() => {
                if (isMountedRef.current && sharedUrl) {
                    const currentSharedUrl = typeof sharedUrl === 'string' ? sharedUrl : null;
                    if (currentSharedUrl) {
                        processedSharedUrlRef.current = currentSharedUrl;
                        setUrl(currentSharedUrl);
                        const isImageContent = contentType === 'image';
                        handleUrlChange(currentSharedUrl, isImageContent);
                    }
                }
            }, 200);
        }
    }, [sharedUrl, contentType, handleUrlChange]);

    useEffect(() => {
        console.log('sharedUrl changed to:', sharedUrl);
    }, [sharedUrl]);

    const getStatusMessage = () => {
        const isImageContent = contentType === 'image';
        
        switch (autoSaveStatus) {
            case 'saving':
                return isImageContent ? 'Saving image...' : 'Saving link...';
            case 'saved':
                return isImageContent ? 'Image saved successfully!' : 'Link saved successfully!';
            case 'error':
                return isImageContent ? 
                    'Failed to save image. Please try again.' : 
                    'Failed to analyze or save link. Please check URL and try again.';
            default:
                return '';
        }
    };

    const getStatusColor = () => {
        switch (autoSaveStatus) {
            case 'saving':
                return '#F59E0B';
            case 'saved':
                return '#10B981';
            case 'error':
                return '#EF4444';
            default:
                return '#6B7280';
        }
    };

    const isImageContent = contentType === 'image';
    
    return (
        <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
            <LinearGradient colors={['#ffffffff', '#ffffffff']} style={styles.gradient}>
                <View style={styles.content}>
                    <Text style={styles.title}>
                        {isImageContent ? 'Save Image 📸' : 'Add New Link ✨'}
                    </Text>
                    <Text style={styles.subtitle}>
                        {isImageContent ? 
                            'Your shared image will be saved automatically' : 
                            'Paste your link below and it will be saved automatically'
                        }
                    </Text>
                    
                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.input}
                            placeholder={isImageContent ? "Image path..." : "Paste your link here..."}
                            placeholderTextColor="#9CA3AF"
                            value={url}
                            onChangeText={(text) => handleUrlChange(text, false)}
                            autoCapitalize="none"
                            keyboardType="url"
                            autoCorrect={false}
                            editable={!isImageContent}
                        />
                        
                        {isAnalyzing && (
                            <View style={styles.analyzingContainer}>
                                <ActivityIndicator size="small" color="#6D28D9" />
                                <Text style={styles.analyzingText}>
                                    {isImageContent ? 'Processing image...' : 'Analyzing link...'}
                                </Text>
                            </View>
                        )}
                        
                        {autoSaveStatus !== 'idle' && (
                            <View style={styles.statusContainer}>
                                <Text style={[styles.statusText, { color: getStatusColor() }]}>
                                    {getStatusMessage()}
                                </Text>
                            </View>
                        )}
                    </View>

                    {linkData && (
                        <View style={styles.previewContainer}>
                            <Text style={styles.previewTitle}>
                                {isImageContent ? 'Image Preview:' : 'Link Preview:'}
                            </Text>
                            <View style={styles.previewCard}>
                                {linkData.image && (
                                    <Image 
                                        source={{ uri: linkData.image }} 
                                        style={styles.previewImage}
                                        resizeMode="cover"
                                    />
                                )}
                                <View style={styles.previewContent}>
                                    <Text style={styles.previewLinkTitle}>{linkData.title}</Text>
                                    <Text style={styles.previewDomain}>{linkData.domain}</Text>
                                    <Text style={styles.previewDescription} numberOfLines={5}>
                                        {linkData.description}
                                    </Text>
                                    
                                    {/* AI Classification Preview */}
                                    {linkData.aiClassification && (
                                        <View style={styles.previewCategoryContainer}>
                                            <View style={styles.previewCategoryBadge}>
                                                <Text style={styles.previewCategoryText}>
                                                    {linkData.aiClassification.category}
                                                </Text>
                                            </View>
                                            {linkData.aiClassification.subcategory && linkData.aiClassification.subcategory !== 'Unknown' && (
                                                <View style={styles.previewSubcategoryBadge}>
                                                    <Text style={styles.previewSubcategoryText}>
                                                        {linkData.aiClassification.subcategory}
                                                    </Text>
                                                </View>
                                            )}
                                            {linkData.aiClassification.platform && linkData.aiClassification.platform !== 'Unknown' && (
                                                <View style={styles.previewPlatformBadge}>
                                                    <Ionicons name="globe-outline" size={12} color="#6366F1" />
                                                    <Text style={styles.previewPlatformText}>
                                                        {linkData.aiClassification.platform}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    )}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </LinearGradient>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    gradient: {
        flex: 1,
    },
    content: {
        flex: 1,
        padding: 20,
        paddingTop: 16,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#6B7280',
        marginBottom: 32,
    },
    inputContainer: {
        marginBottom: 24,
    },
    input: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        color: '#1F2937', // Dark gray text color for visibility
        borderWidth: 1,
        borderColor: '#E5E7EB',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 3.84,
        elevation: 5,
    },
    analyzingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        paddingHorizontal: 4,
    },
    analyzingText: {
        marginLeft: 8,
        fontSize: 14,
        color: '#6D28D9',
        fontWeight: '500',
    },
    statusContainer: {
        marginTop: 8,
        paddingHorizontal: 4,
    },
    statusText: {
        fontSize: 14,
        fontWeight: '500',
    },
    previewContainer: {
        marginBottom: 24,
    },
    previewTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 12,
    },
    previewCard: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 0,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 3.84,
        elevation: 5,
        overflow: 'hidden',
    },
    previewImage: {
        width: '100%',
        height: 120,
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
    },
    previewContent: {
        padding: 16,
    },
    previewLinkTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 4,
    },
    previewDomain: {
        fontSize: 14,
        color: '#6B7280',
        marginBottom: 8,
    },
    previewDescription: {
        fontSize: 14,
        color: '#4B5563',
        lineHeight: 20,
    },
    previewCategoryContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 4,
        marginTop: 12,
    },
    previewCategoryBadge: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        flexShrink: 1,
    },
    previewCategoryText: {
        fontSize: 12,
        color: '#4B5563',
        fontWeight: '500',
    },
    previewSubcategoryBadge: {
        backgroundColor: '#DBEAFE',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        flexShrink: 1,
    },
    previewSubcategoryText: {
        fontSize: 10,
        color: '#1E40AF',
        fontWeight: '500',
    },
    previewPlatformBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        flexShrink: 1,
    },
    previewPlatformText: {
        fontSize: 10,
        color: '#92400E',
        fontWeight: '500',
    },
});

export default AddLink;

