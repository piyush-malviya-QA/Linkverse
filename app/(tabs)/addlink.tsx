import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { categorizeLinkWithAI } from '../../utils/linkCategorization';


// Dynamic HTML entity decoder for React Native
const createHtmlEntityDecoder = () => {
    // Comprehensive HTML entities map
    const namedEntities: { [key: string]: string } = {
        // Basic entities
        '&quot;': '"', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&apos;': "'",
        '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ',
        // Extended entities
        '&copy;': '©', '&reg;': '®', '&trade;': '™', '&euro;': '€', '&pound;': '£',
        '&yen;': '¥', '&cent;': '¢', '&sect;': '§', '&para;': '¶', '&dagger;': '†',
        '&Dagger;': '‡', '&bull;': '•', '&hellip;': '…', '&prime;': '′', '&Prime;': '″',
        // Quotes and dashes
        '&ldquo;': '"', '&rdquo;': '"', '&lsquo;': "'", '&rsquo;': "'",
        '&sbquo;': '‚', '&bdquo;': '„', '&mdash;': '—', '&ndash;': '–',
        // Math symbols
        '&times;': '×', '&divide;': '÷', '&minus;': '−', '&plusmn;': '±',
        '&sup1;': '¹', '&sup2;': '²', '&sup3;': '³', '&frac14;': '¼',
        '&frac12;': '½', '&frac34;': '¾', '&deg;': '°', '&micro;': 'µ',
        // Arrows
        '&larr;': '←', '&uarr;': '↑', '&rarr;': '→', '&darr;': '↓',
        '&harr;': '↔', '&crarr;': '↵', '&lArr;': '⇐', '&uArr;': '⇑',
        '&rArr;': '⇒', '&dArr;': '⇓', '&hArr;': '⇔'
    };

    return {
        decode: (text: string): string => {
            if (!text) return text;

            let decoded = text;

            // Decode numeric entities (&#123; format)
            decoded = decoded.replace(/&#(\d+);/g, (match, num) => {
                const code = parseInt(num, 10);
                return (code >= 0 && code <= 0x10FFFF) ? String.fromCharCode(code) : match;
            });

            // Decode hexadecimal entities (&#x1A; format)
            decoded = decoded.replace(/&#x([a-fA-F0-9]+);/g, (match, hex) => {
                const code = parseInt(hex, 16);
                return (code >= 0 && code <= 0x10FFFF) ? String.fromCharCode(code) : match;
            });

            // Decode named entities
            Object.entries(namedEntities).forEach(([entity, char]) => {
                decoded = decoded.replace(new RegExp(entity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), char);
            });

            return decoded;
        },
        
        addEntity: (entity: string, character: string) => {
            namedEntities[entity] = character;
        }
    };
};

// Create the decoder instance
const htmlDecoder = createHtmlEntityDecoder();

// Function to validate if input is a valid URL
const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
    if (!input || !input.trim()) {
        return { isValid: false, error: 'Please enter a URL' };
    }

    const trimmedInput = input.trim();
    
    // Check for basic URL patterns
    const urlPatterns = [
        // Standard URLs with protocol
        /^https?:\/\/.+\..+/i,
        // URLs without protocol but with domain
        /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,}(\/.*)?$/,
        // IP addresses
        /^https?:\/\/(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(:\d+)?(\/.*)?$/,
        // Localhost variations
        /^https?:\/\/localhost(:\d+)?(\/.*)?$/i,
        /^localhost(:\d+)?(\/.*)?$/i
    ];

    // Check if input matches any URL pattern
    const matchesPattern = urlPatterns.some(pattern => pattern.test(trimmedInput));
    
    if (!matchesPattern) {
        return { isValid: false, error: 'Please enter a valid URL (e.g., example.com or https://example.com)' };
    }

    // Try to construct a valid URL
    let formattedUrl = trimmedInput;
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
    }

    // Validate using URL constructor
    try {
        const urlObj = new URL(formattedUrl);
        
        // Additional validations
        if (!urlObj.hostname) {
            return { isValid: false, error: 'Invalid URL format' };
        }

        // Check for valid domain (must have at least one dot or be localhost)
        if (!urlObj.hostname.includes('.') && !urlObj.hostname.toLowerCase().includes('localhost')) {
            return { isValid: false, error: 'Please enter a valid domain name' };
        }

        return { isValid: true, url: formattedUrl };
    } catch {
        return { isValid: false, error: 'Invalid URL format' };
    }
};

// Function to sanitize HTML entities and clean up text
const sanitizeText = (text: string): string => {
    if (!text) return text;
    
    const decoded = htmlDecoder.decode(text);
    
    return decoded
        // Remove extra whitespaces and normalize
        .replace(/\s+/g, ' ')
        .trim();
};

const AddLink = () => {
    const [url, setUrl] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
    const { sharedUrl } = useLocalSearchParams();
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

            // Try to get URL info using fetch
            const response = await fetch(formattedUrl, {
                method: 'HEAD',
                headers: {
                    'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)'
                }
            });

            if (!response.ok) {
                throw new Error('Unable to access the URL');
            }

            // Extract domain from URL
            const urlObj = new URL(formattedUrl);
            const domain = urlObj.hostname;
            
            // Generate unique link ID using app ID + user ID
            const uniqueId = await generateLinkId(user?.sub || user?.email);
            
            // Create basic link data with smart categorization
            const aiResult = await categorizeLinkWithAI(formattedUrl);
            const linkData: Partial<Link> = {
                id: uniqueId,
                url: formattedUrl,
                title: domain, // Use domain as title initially
                description: `Link from ${domain}`,
                domain: domain,
                image: '', // No image for now
                aiClassification: aiResult.aiClassification, // Store AI classification
                creator: '',
                createdAt: new Date().toISOString()
            };

            // Try to get better metadata using a simple HTML fetch
            try {
                if (!isMountedRef.current) return null;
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

                // Re-categorize with better metadata using AI
                const updatedAiResult = await categorizeLinkWithAI(formattedUrl, linkData.title, linkData.description);
                linkData.aiClassification = updatedAiResult.aiClassification;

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
            } catch (error) {
                console.log('Could not fetch HTML metadata:', error);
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

    const handleUrlChange = useCallback(async (newUrl: string) => {
        if (!isMountedRef.current) return;
        
        setUrl(newUrl);
        
        // Reset auto-save status and link data
        setAutoSaveStatus('idle');
        setLinkData(null);
        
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
    }, [analyzeLink, handleAutoSave]);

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
            
            // Use a small delay to ensure state updates are processed
            sharedUrlTimeoutRef.current = setTimeout(() => {
                if (isMountedRef.current) {
                    handleUrlChange(currentSharedUrl);
                }
                sharedUrlTimeoutRef.current = null;
            }, 100);
        }
    }, [sharedUrl, handleUrlChange]);

    const getStatusMessage = () => {
        switch (autoSaveStatus) {
            case 'saving':
                return 'Saving link...';
            case 'saved':
                return 'Link saved successfully!';
            case 'error':
                return 'Failed to analyze or save link. Please check URL and try again.';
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

    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <View style={styles.content}>
                    <Text style={styles.title}>Add New Link ✨</Text>
                    <Text style={styles.subtitle}>Paste your link below and it will be saved automatically</Text>
                    
                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.input}
                            placeholder="Paste your link here..."
                            value={url}
                            onChangeText={handleUrlChange}
                            autoCapitalize="none"
                            keyboardType="url"
                            autoCorrect={false}
                        />
                        
                        {isAnalyzing && (
                            <View style={styles.analyzingContainer}>
                                <ActivityIndicator size="small" color="#6D28D9" />
                                <Text style={styles.analyzingText}>Analyzing link...</Text>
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
                            <Text style={styles.previewTitle}>Link Preview:</Text>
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
                                    <Text style={styles.previewDescription} numberOfLines={2}>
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
                                                    <Text style={styles.previewPlatformText}>
                                                        🌐 {linkData.aiClassification.platform}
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
        backgroundColor: '#F9FAFB',
    },
    gradient: {
        flex: 1,
    },
    content: {
        flex: 1,
        padding: 20,
    },
    title: {
        fontSize: 32,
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

