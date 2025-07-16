import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from '../../interfaces/interfaces';
import { generateLinkId } from '../../utils/idGenerator';
import { useAuth } from '../auth/AuthContext';

const AddLink = () => {
    const [url, setUrl] = useState('');
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [linkData, setLinkData] = useState<Partial<Link> | null>(null);
    const { sharedUrl } = useLocalSearchParams();
    const { user } = useAuth();

    const analyzeLink = useCallback(async (linkUrl: string): Promise<Partial<Link> | null> => {
        try {
            setIsAnalyzing(true);
            
            // Simple URL validation
            if (!linkUrl || !linkUrl.trim()) {
                throw new Error('Please enter a valid URL');
            }

            let formattedUrl = linkUrl.trim();
            if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
                formattedUrl = 'https://' + formattedUrl;
            }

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
            
            // Create basic link data
            const linkData: Partial<Link> = {
                id: uniqueId,
                url: formattedUrl,
                title: domain, // Use domain as title initially
                description: `Link from ${domain}`,
                domain: domain,
                image: '', // No image for now
                category: { id: 'general', name: 'General', icon: 'category' },
                creator: '',
                createdAt: new Date().toISOString()
            };

            // Try to get better metadata using a simple HTML fetch
            try {
                const htmlResponse = await fetch(formattedUrl);
                const html = await htmlResponse.text();
                
                // Extract title from HTML
                const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
                if (titleMatch) {
                    linkData.title = titleMatch[1].trim();
                }

                // Extract meta description
                const descMatch = html.match(/<meta[^>]*name=["|']description["|'][^>]*content=["|']([^"|']+)["|']/i);
                if (descMatch) {
                    linkData.description = descMatch[1].trim();
                }

                // Extract og:image
                const imageMatch = html.match(/<meta[^>]*property=["|']og:image["|'][^>]*content=["|']([^"|']+)["|']/i);
                if (imageMatch) {
                    linkData.image = imageMatch[1].trim();
                }
            } catch (error) {
                console.log('Could not fetch HTML metadata:', error);
            }

            return linkData;
        } catch (error) {
            console.error('Error analyzing link:', error);
            throw error;
        } finally {
            setIsAnalyzing(false);
        }
    }, [user]);

    const handleUrlChange = useCallback(async (newUrl: string) => {
        setUrl(newUrl);
        
        // Reset auto-save status and link data
        setAutoSaveStatus('idle');
        setLinkData(null);
        
        // Only analyze if URL looks complete
        if (newUrl.includes('.') && newUrl.length > 5) {
            try {
                const analyzed = await analyzeLink(newUrl);
                setLinkData(analyzed);
                
                // Auto-save after analysis
                if (analyzed) {
                    await handleAutoSave(analyzed);
                }
            } catch (error) {
                console.error('Auto-analysis failed:', error);
                setAutoSaveStatus('error');
                // Clear link data on error
                setLinkData(null);
            }
        }
    }, [analyzeLink]);

    // Handle shared URL when component mounts
    useEffect(() => {
        if (sharedUrl && typeof sharedUrl === 'string') {
            setUrl(sharedUrl);
            handleUrlChange(sharedUrl);
        }
    }, [sharedUrl, handleUrlChange]);

    const handleAutoSave = async (linkToSave: Partial<Link>) => {
        try {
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
                // Update existing link
                existingLinks[existingLinkIndex] = linkToSave as Link;
            } else {
                // Add new link at the beginning (newest first)
                existingLinks.unshift(linkToSave as Link);
            }

            // Save to file
            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(existingLinks));
            
            setAutoSaveStatus('saved');
            
            // Show success message briefly then navigate and clear form
            setTimeout(() => {
                // Clear all states before navigating
                setUrl('');
                setIsAnalyzing(false);
                setAutoSaveStatus('idle');
                setLinkData(null);
                router.push('/');
            }, 1500);
            
        } catch (error) {
            console.error('Auto-save failed:', error);
            setAutoSaveStatus('error');
        }
    };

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
                                <Text style={styles.previewLinkTitle}>{linkData.title}</Text>
                                <Text style={styles.previewDomain}>{linkData.domain}</Text>
                                <Text style={styles.previewDescription} numberOfLines={2}>
                                    {linkData.description}
                                </Text>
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
        padding: 16,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 3.84,
        elevation: 5,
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
});

export default AddLink;
