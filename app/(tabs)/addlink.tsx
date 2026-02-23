import * as FileSystem from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { decode } from 'he';
import { decode as htmlEntitiesDecode } from 'html-entities';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useColorScheme, View, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import validator from 'validator';
import { 
    Surface,
    Text,
    TextInput,
    Button,
    Card,
    Chip,
    ActivityIndicator,
    useTheme,
    IconButton,
    Snackbar,
    ProgressBar,
} from 'react-native-paper';
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { categorizeLinkWithAI } from '../../utils/linkCategorization';
import { lightTheme, darkTheme } from '../../constants/theme';
import { LinkCard } from '../../components/LinkCard';

// LinkPreview API fetcher
const fetchLinkPreview = async (url: string) => {
    const apiKey = process.env.EXPO_PUBLIC_LINKPREVIEW_API_KEY;

    if (!apiKey) {
        throw new Error('LinkPreview API key is not configured');
    }

    const apiUrl = `https://api.linkpreview.net/?key=${apiKey}&q=${encodeURIComponent(url)}`;
    
    console.log('🌐 DEBUG: Making LinkPreview API request:', {
        url: url,
        api_url: apiUrl,
        encoded_url: encodeURIComponent(url)
    });
    
    const response = await fetch(apiUrl);
    
    console.log('📡 DEBUG: LinkPreview API response status:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
    });
    
    if (!response.ok) {
        console.error('❌ DEBUG: LinkPreview API failed with status:', response.status);
        throw new Error('LinkPreview API failed');
    }
    
    const data = await response.json();
    
    console.log('📥 DEBUG: Raw LinkPreview API data received:', data);
    
    return data;
};

// Microlink API fallback fetcher
const fetchMicrolinkPreview = async (url: string) => {
    const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(url)}&meta=true`;
    
    console.log('🌐 DEBUG: Making Microlink API request:', {
        url: url,
        api_url: apiUrl,
        encoded_url: encodeURIComponent(url)
    });
    
    const response = await fetch(apiUrl);
    
    console.log('📡 DEBUG: Microlink API response status:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
    });
    
    if (!response.ok) {
        console.error('❌ DEBUG: Microlink API failed with status:', response.status);
        throw new Error('Microlink API failed');
    }
    
    const result = await response.json();
    
    console.log('📥 DEBUG: Raw Microlink API data received:', result);
    
    if (result.status !== 'success' || !result.data) {
        throw new Error('Microlink API returned invalid data');
    }
    
    // Transform Microlink format to match LinkPreview format
    const transformedData = {
        title: result.data.title || 'Untitled',
        description: result.data.description || '',
        image: result.data.image?.url || null,
        url: url
    };
    
    console.log('🔄 DEBUG: Transformed Microlink data:', transformedData);
    
    return transformedData;
};

// HTML scraping fallback fetcher
const fetchHtmlPreview = async (url: string) => {
    console.log('🌐 DEBUG: Making HTML scraping request:', { url });
    
    try {
        // Try to get HTML content
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; LinkBot/1.0)',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            }
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const html = await response.text();
        console.log('📄 DEBUG: HTML content length:', html.length);
        
        // Extract title
        let title = 'Link';
        const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        if (titleMatch) {
            title = titleMatch[1].trim();
        }
        
        // Extract description from meta tags
        let description = '';
        const descMatches = [
            html.match(/<meta[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i),
            html.match(/<meta[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']description["'][^>]*>/i),
            html.match(/<meta[^>]*property\s*=\s*["']og:description["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i)
        ];
        
        for (const match of descMatches) {
            if (match && match[1]) {
                description = match[1].trim();
                break;
            }
        }
        
        // Extract image from meta tags
        let image = null;
        const imgMatches = [
            html.match(/<meta[^>]*property\s*=\s*["']og:image["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i),
            html.match(/<meta[^>]*name\s*=\s*["']twitter:image["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*>/i)
        ];
        
        for (const match of imgMatches) {
            if (match && match[1]) {
                image = match[1].trim();
                break;
            }
        }
        
        const extractedData = {
            title: sanitizeText(title),
            description: sanitizeText(description),
            image,
            url
        };
        
        console.log('🔄 DEBUG: HTML scraping extracted data:', extractedData);
        
        return extractedData;
        
    } catch (error) {
        console.log('❌ DEBUG: HTML scraping failed:', error);
        throw error;
    }
};

// Function to validate if input is a valid URL using validator package
const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
    console.log('🔍 DEBUG: Validating URL input:', input);
    
    if (!input || !input.trim()) {
        console.log('❌ DEBUG: URL validation failed - empty input');
        return { isValid: false, error: 'Please enter a URL' };
    }

    const trimmedInput = input.trim();
    console.log('🔍 DEBUG: Trimmed input:', trimmedInput);
    
    // Try to construct a valid URL
    let formattedUrl = trimmedInput;
    if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
    }
    
    console.log('🔍 DEBUG: Formatted URL:', formattedUrl);

    // Use validator.js to check if it's a valid URL
    const isValidUrl = validator.isURL(formattedUrl, { 
        protocols: ['http', 'https'], 
        require_protocol: true,
        require_host: true,
        require_valid_protocol: true 
    });
    
    console.log('🔍 DEBUG: validator.isURL result:', isValidUrl);
    
    if (!isValidUrl) {
        console.log('❌ DEBUG: URL validation failed - invalid format');
        return { isValid: false, error: 'Please enter a valid URL (e.g., example.com or https://example.com)' };
    }

    console.log('✅ DEBUG: URL validation successful:', formattedUrl);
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
        .replace(/\\s+/g, ' ')
        .trim();
};

const AddLink = () => {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    const paperTheme = useTheme();
    
    const [url, setUrl] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [urlError, setUrlError] = useState('');
    const [isPendingAutoAnalysis, setIsPendingAutoAnalysis] = useState(false);
    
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
        setUrlError('');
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

    const showSnackbar = (message: string) => {
        setSnackbarMessage(message);
        setSnackbarVisible(true);
    };

    const analyzeUrl = async (urlToAnalyze: string) => {
        const validation = validateUrl(urlToAnalyze);
        if (!validation.isValid) {
            setUrlError(validation.error || 'Invalid URL');
            setIsPendingAutoAnalysis(false);
            return;
        }

        setUrlError('');
        setIsPendingAutoAnalysis(false); // Clear pending state when analysis starts
        setIsAnalyzing(true);
        setAutoSaveStatus('idle');

        try {
            console.log('🔍 DEBUG: Starting URL analysis for:', validation.url!);
            
            // First get the link preview data with fallback mechanism
            let linkPreviewData = null;
            let previewSource = 'none';
            
            // Try LinkPreview API first
            try {
                linkPreviewData = await fetchLinkPreview(validation.url!);
                previewSource = 'linkpreview';
                console.log('✅ DEBUG: LinkPreview API successful');
            } catch (linkPreviewError) {
                console.log('❌ DEBUG: LinkPreview API failed, trying Microlink fallback...');
                
                // Fallback to Microlink API
                try {
                    linkPreviewData = await fetchMicrolinkPreview(validation.url!);
                    previewSource = 'microlink';
                    console.log('✅ DEBUG: Microlink API fallback successful');
                } catch (microlinkError) {
                    console.log('❌ DEBUG: Microlink API also failed, trying HTML scraping fallback...');
                    
                    // Final fallback with HTML scraping
                    try {
                        linkPreviewData = await fetchHtmlPreview(validation.url!);
                        previewSource = 'html-scraping';
                        console.log('✅ DEBUG: HTML scraping fallback successful');
                    } catch (htmlError) {
                        console.log('❌ DEBUG: HTML scraping also failed, using basic fallback...');
                        
                        // Ultimate fallback with basic URL info
                        linkPreviewData = {
                            title: 'Link',
                            description: 'Saved Link',
                            url: validation.url!,
                            image: null
                        };
                        previewSource = 'basic-fallback';
                    }
                }
            }
            
            console.log('📊 DEBUG: Link Preview Result:', {
                source: previewSource,
                data: linkPreviewData
            });
            
            if (!isMountedRef.current) return;

            const sanitizedTitle = sanitizeText(linkPreviewData.title || 'Untitled');
            const sanitizedDescription = sanitizeText(linkPreviewData.description || '');

            console.log('🧹 DEBUG: Sanitized data for AI analysis:', {
                original_title: linkPreviewData.title,
                sanitized_title: sanitizedTitle,
                original_description: linkPreviewData.description,
                sanitized_description: sanitizedDescription,
                url: validation.url!
            });

            // Now categorize with the actual content
            let category = null;
            try {
                console.log('🤖 DEBUG: Starting Gemini AI categorization with actual content...');
                category = await categorizeLinkWithAI(validation.url!, sanitizedTitle, sanitizedDescription);
                console.log('✅ DEBUG: AI categorization result:', category);
            } catch (categoryError) {
                console.log('❌ DEBUG: Category analysis failed, using fallback:', categoryError);
            }

            // Extract domain from URL
            const domain = new URL(validation.url!).hostname.replace('www.', '');

            const newLinkData: Partial<Link> = {
                id: await generateLinkId(),
                title: sanitizedTitle,
                description: sanitizedDescription,
                url: validation.url!,
                domain: domain,
                image: linkPreviewData.image || undefined,
                category: category?.category ? {
                    id: category.category.id,
                    name: category.category.name,
                    icon: category.category.icon
                } : undefined,
                aiClassification: category?.aiClassification || undefined,
                // New AI categorization fields
                primary_category: category?.aiClassification?.primary_category || undefined,
                secondary_category: category?.aiClassification?.secondary_category || undefined,
                createdAt: new Date().toISOString(),
                isFavorite: false,
            };

            console.log('💾 DEBUG: Final link data to be stored:', {
                ...newLinkData,
                categorization_summary: {
                    primary_category: newLinkData.primary_category,
                    secondary_category: newLinkData.secondary_category,
                    domain: newLinkData.domain,
                    ai_classification: newLinkData.aiClassification
                }
            });

            setLinkData(newLinkData);
            setAutoSaveStatus('saving');

            // Auto-save after 1 second
            timeoutRef.current = setTimeout(async () => {
                if (!isMountedRef.current) return;
                await handleSaveLink(newLinkData as Link, true);
            }, 1000);

        } catch (error) {
            if (!isMountedRef.current) return;
            console.error('❌ DEBUG: Link analysis failed:', error);
            setUrlError('Failed to analyze link. Please check the URL and try again.');
        } finally {
            if (isMountedRef.current) {
                setIsAnalyzing(false);
            }
        }
    };

    const handleSaveLink = async (link: Link, isAutoSave = false) => {
        try {
            console.log('💾 DEBUG: Starting save process:', {
                isAutoSave,
                link_data: {
                    id: link.id,
                    title: link.title,
                    url: link.url,
                    category: link.category,
                    createdAt: link.createdAt
                }
            });

            const fileUri = FileSystem.documentDirectory + 'links.json';
            let existingLinks: Link[] = [];

            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (fileInfo.exists) {
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                existingLinks = JSON.parse(fileContent);
                console.log('📂 DEBUG: Existing links count:', existingLinks.length);
            } else {
                console.log('📂 DEBUG: No existing links file found, creating new one');
            }

            // Check for duplicates
            const isDuplicate = existingLinks.some(existingLink => existingLink.url === link.url);
            if (isDuplicate) {
                console.log('⚠️ DEBUG: Duplicate link detected:', link.url);
                if (!isAutoSave) {
                    showSnackbar('This link already exists in your collection');
                }
                setAutoSaveStatus('error');
                return;
            }

            existingLinks.unshift(link);
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existingLinks));

            console.log('✅ DEBUG: Link saved successfully:', {
                total_links_count: existingLinks.length,
                saved_link_id: link.id,
                saved_to_file: fileUri
            });

            if (isAutoSave) {
                setAutoSaveStatus('saved');
                // Show preview for 3 seconds then navigate to home
                setTimeout(() => {
                    if (isMountedRef.current) {
                        clearAllStates(); // Clear all states including URL field
                        router.push('/(tabs)');
                    }
                }, 3000);
            } else {
                showSnackbar('Link saved successfully!');
                // Clear all states and navigate immediately for manual save
                clearAllStates();
                router.push('/(tabs)');
            }

        } catch (error) {
            console.error('❌ DEBUG: Error saving link:', error);
            setAutoSaveStatus('error');
            showSnackbar('Failed to save link. Please try again.');
        }
    };

    const handleUrlSubmit = () => {
        console.log('🎯 DEBUG: handleUrlSubmit called with URL:', url.trim());
        setIsPendingAutoAnalysis(false); // Clear pending state
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        Keyboard.dismiss();
        if (url.trim()) {
            console.log('🎯 DEBUG: URL is valid, calling analyzeUrl');
            analyzeUrl(url.trim());
        } else {
            console.log('⚠️ DEBUG: URL is empty or invalid, not calling analyzeUrl');
        }
    };

    const handleManualSave = () => {
        if (linkData) {
            handleSaveLink(linkData as Link, false);
        }
    };

    const handleUrlChange = (text: string) => {
        console.log('📝 DEBUG: URL input changed:', text);
        setUrl(text);
        setUrlError('');
        setIsPendingAutoAnalysis(false); // Reset pending state
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        setAutoSaveStatus('idle');
        setLinkData(null);

        // Auto-trigger analysis for valid URLs after a short delay
        const trimmedText = text.trim();
        if (trimmedText && validator.isURL(trimmedText, { 
            protocols: ['http', 'https'], 
            require_protocol: true,
            require_valid_protocol: true,
            allow_underscores: true
        })) {
            console.log('🚀 DEBUG: Valid URL detected, scheduling auto-analysis:', trimmedText);
            setIsPendingAutoAnalysis(true); // Show pending state
            
            // Debounce the auto-analysis to avoid excessive API calls
            timeoutRef.current = setTimeout(() => {
                console.log('⚡ DEBUG: Auto-triggering analysis for URL:', trimmedText);
                setIsPendingAutoAnalysis(false);
                Keyboard.dismiss();
                analyzeUrl(trimmedText);
            }, 800); // 800ms delay - good balance between responsiveness and avoiding excessive calls
        }
    };

    // Handle shared URL from other apps
    useEffect(() => {
        if (sharedUrl && typeof sharedUrl === 'string' && sharedUrl !== processedSharedUrlRef.current) {
            processedSharedUrlRef.current = sharedUrl;
            setUrl(sharedUrl);
            
            sharedUrlTimeoutRef.current = setTimeout(() => {
                analyzeUrl(sharedUrl);
            }, 500);
        }

        return () => {
            isMountedRef.current = false;
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
            if (sharedUrlTimeoutRef.current) {
                clearTimeout(sharedUrlTimeoutRef.current);
            }
        };
    }, [sharedUrl]);

    const renderPreviewCard = () => {
        if (!linkData) return null;

        // Use LinkCard component for consistent UI
        return (
            <View style={styles.previewContainer}>
                <Text variant="titleMedium" style={{ color: theme.colors.onSurface, marginBottom: 12 }}>
                    Preview
                </Text>
                <LinkCard
                    link={linkData as Link}
                    onFavorite={() => {}} // Disabled in preview
                    onDelete={() => {}} // Disabled in preview
                />
            </View>
        );
    };

    const renderStatusIndicator = () => {
        // Only show "Auto-saved" status, not both auto-saved and success message
        if (autoSaveStatus === 'saving') {
            return (
                <View style={styles.statusContainer}>
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginLeft: 8 }}>
                        Saving...
                    </Text>
                </View>
            );
        }
        
        if (autoSaveStatus === 'saved') {
            return (
                <View style={styles.statusContainer}>
                    <IconButton icon="check-circle" iconColor={theme.colors.primary} size={16} />
                    <Text variant="bodySmall" style={{ color: theme.colors.primary, marginLeft: 8 }}>
                        Auto-saved
                    </Text>
                </View>
            );
        }
        
        if (autoSaveStatus === 'error') {
            return (
                <View style={styles.statusContainer}>
                    <IconButton icon="alert-circle" iconColor={theme.colors.error} size={16} />
                    <Text variant="bodySmall" style={{ color: theme.colors.error, marginLeft: 8 }}>
                        Save failed
                    </Text>
                </View>
            );
        }
        
        return null;
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]} edges={['top', 'left', 'right']}>
            <Surface style={[styles.header, { backgroundColor: theme.colors.surface }]}>
                <Text variant="headlineMedium" style={{ color: theme.colors.onSurface }}>
                    Add New Link
                </Text>
                <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                    Paste or type a URL for instant auto-analysis
                </Text>
            </Surface>

                <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                    <Surface style={[styles.inputSection, { backgroundColor: theme.colors.surface }]}>
                        <TextInput
                            label="URL or Link"
                            value={url}
                            onChangeText={handleUrlChange}
                            onSubmitEditing={handleUrlSubmit}
                            placeholder="https://example.com"
                            mode="outlined"
                            style={styles.urlInput}
                            error={!!urlError}
                            disabled={isAnalyzing}
                            right={
                                <TextInput.Icon 
                                    icon={isAnalyzing ? "loading" : isPendingAutoAnalysis ? "clock-outline" : "arrow-right"}
                                    onPress={handleUrlSubmit}
                                    disabled={isAnalyzing || !url.trim()}
                                    color={isPendingAutoAnalysis ? theme.colors.primary : undefined}
                                />
                            }
                        />
                        
                        {urlError ? (
                            <Text variant="bodySmall" style={{ color: theme.colors.error, marginTop: 4 }}>
                                {urlError}
                            </Text>
                        ) : isPendingAutoAnalysis ? (
                            <Text variant="bodySmall" style={{ color: theme.colors.primary, marginTop: 4 }}>
                                ⏱️ Auto-analysis starting soon...
                            </Text>
                        ) : url.trim() && !validator.isURL(url.trim(), { 
                            protocols: ['http', 'https'], 
                            require_protocol: true,
                            require_valid_protocol: true,
                            allow_underscores: true
                        }) ? (
                            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginTop: 4 }}>
                                💡 Enter a complete URL (e.g., https://example.com) for auto-analysis
                            </Text>
                        ) : null}

                        {renderStatusIndicator()}
                    </Surface>

                    {isAnalyzing && (
                        <Surface style={[styles.loadingSection, { backgroundColor: theme.colors.surface }]}>
                            <ProgressBar indeterminate color={theme.colors.primary} style={styles.progressBar} />
                            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center', marginTop: 12 }}>
                                Analyzing link and extracting information...
                            </Text>
                        </Surface>
                    )}

                    {renderPreviewCard()}

                    {/* Remove the success section since we're navigating automatically */}
                    {linkData && autoSaveStatus !== 'saved' && (
                        <Surface style={[styles.actionSection, { backgroundColor: theme.colors.surface }]}>
                            <Button
                                mode="contained"
                                onPress={handleManualSave}
                                disabled={isAnalyzing}
                                style={styles.saveButton}
                            >
                                Save Link Manually
                            </Button>
                        </Surface>
                    )}
                </ScrollView>

                <Snackbar
                    visible={snackbarVisible}
                    onDismiss={() => setSnackbarVisible(false)}
                    duration={3000}
                    style={{ backgroundColor: theme.colors.inverseSurface }}
                >
                    <Text style={{ color: theme.colors.inverseOnSurface }}>{snackbarMessage}</Text>
                </Snackbar>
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
    content: {
        flex: 1,
        padding: 16,
    },
    inputSection: {
        padding: 16,
        borderRadius: 16,
        marginBottom: 16,
        elevation: 1,
    },
    urlInput: {
        marginBottom: 8,
    },
    statusContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
    },
    loadingSection: {
        padding: 16,
        borderRadius: 16,
        marginBottom: 16,
        elevation: 1,
    },
    progressBar: {
        height: 4,
        borderRadius: 2,
    },
    previewContainer: {
        marginBottom: 16,
    },
    previewCard: {
        marginBottom: 16,
        elevation: 2,
    },
    previewImage: {
        height: 200,
        borderRadius: 12,
    },
    categoryChip: {
        alignSelf: 'flex-start',
        marginTop: 8,
    },
    actionSection: {
        padding: 16,
        borderRadius: 16,
        marginBottom: 16,
        elevation: 1,
    },
    saveButton: {
        paddingVertical: 8,
    },
    successSection: {
        padding: 16,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    newLinkButton: {
        marginLeft: 16,
    },
});

export default AddLink;
