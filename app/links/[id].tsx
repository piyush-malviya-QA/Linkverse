import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link as LinkType } from '../../interfaces/interfaces';

// Component to render text with clickable URLs
const ClickableText = ({ text, style }: { text: string, style: any }) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    
    const parts = text.split(urlRegex);
    
    return (
        <Text style={style}>
            {parts.map((part, index) => {
                if (part.match(urlRegex)) {
                    return (
                        <Text
                            key={index}
                            style={[style, styles.clickableUrl]}
                            onPress={() => Linking.openURL(part)}
                        >
                            {part}
                        </Text>
                    );
                } else {
                    return part;
                }
            })}
        </Text>
    );
};

const LinkDetails = () => {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const [link, setLink] = useState<LinkType | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchLinkDetails = useCallback(async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            
            // Check if file exists first
            const fileInfo = await FileSystem.getInfoAsync(fileUri);
            if (!fileInfo.exists) {
                setLink(null);
                return;
            }
            
            const fileContent = await FileSystem.readAsStringAsync(fileUri);
            const links: LinkType[] = JSON.parse(fileContent);
            const foundLink = links.find(link => link.id === id);
            setLink(foundLink || null);
        } catch (error) {
            Alert.alert('Error', 'Could not load link details');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchLinkDetails();
    }, [fetchLinkDetails]);

    const handleOpenLink = () => {
        if (link?.url) {
            Linking.openURL(link.url);
        }
    };

    const handleGoBack = () => {
        router.back();
    };

    const handleCopy = async () => {
        if (link?.url) {
            await Clipboard.setStringAsync(link.url);
        }
    };

    const handleShare = async () => {
        if (link) {
            try {
                await Share.share({
                    message: `${link.title}\n${link.url}`,
                    title: link.title,
                });
            } catch (error) {
                // Error sharing handled silently
            }
        }
    };

    const handleDelete = async () => {
        Alert.alert(
            'Delete Link',
            'Are you sure you want to delete this link?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Delete', 
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const fileUri = FileSystem.documentDirectory + 'links.json';
                            
                            // Check if file exists first
                            const fileInfo = await FileSystem.getInfoAsync(fileUri);
                            if (!fileInfo.exists) {
                                Alert.alert('Error', 'No links file found');
                                return;
                            }
                            
                            const fileContent = await FileSystem.readAsStringAsync(fileUri);
                            const links: LinkType[] = JSON.parse(fileContent);
                            const updatedLinks = links.filter(l => l.id !== id);
                            await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
                            Alert.alert('Deleted!', 'Link has been deleted', [
                                { text: 'OK', onPress: () => router.back() }
                            ]);
                        } catch (error) {
                            Alert.alert('Error', 'Failed to delete link');
                        }
                    }
                }
            ]
        );
    };

    const handleToggleFavorite = async () => {
        if (link) {
            try {
                const fileUri = FileSystem.documentDirectory + 'links.json';
                
                // Check if file exists first
                const fileInfo = await FileSystem.getInfoAsync(fileUri);
                if (!fileInfo.exists) {
                    Alert.alert('Error', 'No links file found');
                    return;
                }
                
                const fileContent = await FileSystem.readAsStringAsync(fileUri);
                const links: LinkType[] = JSON.parse(fileContent);
                const updatedLinks = links.map(l => 
                    l.id === link.id 
                        ? { ...l, isFavorite: !l.isFavorite }
                        : l
                );
                await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(updatedLinks));
                setLink({ ...link, isFavorite: !link.isFavorite });
            } catch (error) {
                Alert.alert('Error', 'Failed to update favorite status');
            }
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.loadingContainer}>
                    <Text style={styles.loadingText}>Loading...</Text>
                </View>
            </SafeAreaView>
        );
    }

    if (!link) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>Link not found</Text>
                    <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
                        <Text style={styles.backButtonText}>Go Back</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#F3F4F6', '#E5E7EB']} style={styles.gradient}>
                <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
                    {/* Header */}
                    <View style={styles.header}>
                        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
                            <Text style={styles.backButtonText}>← Back</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Link Image */}
                    {link.image && (
                        <Image source={{ uri: link.image }} style={styles.linkImage} resizeMode="cover" />
                    )}

                    {/* Link Info */}
                    <View style={styles.linkInfo}>
                        <Text style={styles.linkTitle}>{link.title}</Text>
                        <Text style={styles.linkDomain}>{link.domain}</Text>
                        
                        {/* Complete URL */}
                        <View style={styles.urlContainer}>
                            <Text style={styles.urlLabel}>URL:</Text>
                            <Text style={styles.urlText} numberOfLines={3}>{link.url}</Text>
                        </View>
                        
                        {link.description && (
                            <ClickableText text={link.description} style={styles.linkDescription} />
                        )}

                        {/* Meta Information */}
                        <View style={styles.metaContainer}>
                            {link.category && (
                                <View style={styles.categorySection}>
                                    <View style={styles.categoryBadge}>
                                        <Text style={styles.categoryText}>
                                            {link.category.name}
                                            {link.isAnalyzing && ' '}
                                            {link.aiClassification && !link.isAnalyzing && ' '}
                                        </Text>
                                        {link.isAnalyzing && (
                                            <Ionicons name="sync" size={12} color="#64748B" />
                                        )}
                                        {link.aiClassification && !link.isAnalyzing && (
                                            <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                                        )}
                                    </View>
                                    
                                    {/* AI Enhanced Information */}
                                    {link.aiClassification && (
                                        <View style={styles.aiEnhancedSection}>
                                            <Text style={styles.aiLabel}>🤖 AI Analysis:</Text>
                                            
                                            {link.aiClassification.category !== link.category.name && 
                                             link.aiClassification.category !== 'Other' && (
                                                <View style={styles.aiCategoryBadge}>
                                                    <Text style={styles.aiCategoryText}>
                                                        AI: {link.aiClassification.category}
                                                    </Text>
                                                </View>
                                            )}
                                            
                                            {link.aiClassification.subcategory && 
                                             link.aiClassification.subcategory !== 'Unknown' && (
                                                <View style={styles.subcategoryBadge}>
                                                    <Text style={styles.subcategoryText}>
                                                        {link.aiClassification.subcategory}
                                                    </Text>
                                                </View>
                                            )}
                                            
                                            {link.aiClassification.platform && 
                                             link.aiClassification.platform !== 'Unknown' && (
                                                <View style={styles.platformBadge}>
                                                    <Ionicons name="globe-outline" size={12} color="#6366F1" />
                                                    <Text style={styles.platformText}>
                                                        {link.aiClassification.platform}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    )}
                                    
                                    {link.isAnalyzing && (
                                        <View style={styles.analyzingContainer}>
                                            <Ionicons name="sync" size={14} color="#6366F1" />
                                            <Text style={styles.analyzingText}>
                                                AI analysis in progress...
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            )}
                            
                            {link.creator && (
                                <Text style={styles.creatorText}>By: {link.creator}</Text>
                            )}
                            
                            {/* Date Information */}
                            <View style={styles.dateSection}>
                                {link.createdAt && (
                                    <Text style={styles.dateText}>
                                        📅 Added: {new Date(link.createdAt).toLocaleDateString('en-US', {
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </Text>
                                )}
                                {link.updatedAt && link.updatedAt !== link.createdAt && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                        <Ionicons name="refresh-outline" size={14} color="#64748B" />
                                        <Text style={styles.dateText}>
                                            Modified: {new Date(link.updatedAt).toLocaleDateString('en-US', {
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>

                        {/* Action Buttons */}
                        <View style={styles.actionsContainer}>
                            <TouchableOpacity onPress={handleCopy} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>📋</Text>
                                <Text style={styles.actionText}>Copy</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleShare} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>📤</Text>
                                <Text style={styles.actionText}>Share</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleToggleFavorite} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>{link.isFavorite ? '❤️' : '🤍'}</Text>
                                <Text style={styles.actionText}>{link.isFavorite ? 'Unfavorite' : 'Favorite'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleDelete} style={styles.actionButton}>
                                <Text style={styles.actionIcon}>🗑️</Text>
                                <Text style={styles.actionText}>Delete</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Open Link Button */}
                        <TouchableOpacity onPress={handleOpenLink} style={styles.openButton}>
                            <LinearGradient
                                colors={['#6D28D9', '#4F46E5']}
                                style={styles.gradientButton}
                            >
                                <Text style={styles.openButtonText}>Open Link</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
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
    },
    scrollContent: {
        paddingBottom: 32,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        fontSize: 16,
        color: '#6B7280',
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    errorText: {
        fontSize: 18,
        color: '#EF4444',
        marginBottom: 24,
        textAlign: 'center',
    },
    header: {
        padding: 16,
        paddingTop: 8,
    },
    backButton: {
        alignSelf: 'flex-start',
        paddingVertical: 8,
        paddingHorizontal: 16,
        backgroundColor: 'white',
        borderRadius: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
        alignItems: 'center',
        justifyContent: 'center',
    },
    backButtonText: {
        fontSize: 16,
        color: '#4F46E5',
        fontWeight: '600',
        textAlign: 'center',
        lineHeight: 16,
    },
    linkImage: {
        width: '100%',
        height: 200,
        marginBottom: 16,
    },
    linkInfo: {
        paddingHorizontal: 16,
    },
    linkTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 8,
        lineHeight: 32,
    },
    linkDomain: {
        fontSize: 16,
        color: '#6B7280',
        marginBottom: 16,
    },
    urlContainer: {
        backgroundColor: '#F3F4F6',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    urlLabel: {
        fontSize: 12,
        color: '#6B7280',
        fontWeight: '600',
        marginBottom: 4,
        textTransform: 'uppercase',
    },
    urlText: {
        fontSize: 14,
        color: '#374151',
        lineHeight: 20,
        fontFamily: 'monospace',
    },
    linkDescription: {
        fontSize: 16,
        color: '#4B5563',
        lineHeight: 24,
        marginBottom: 24,
    },
    metaContainer: {
        marginBottom: 32,
    },
    categorySection: {
        marginBottom: 16,
    },
    categoryBadge: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        alignSelf: 'flex-start',
        marginBottom: 12,
    },
    categoryText: {
        fontSize: 14,
        color: '#4B5563',
        fontWeight: '500',
    },
    aiEnhancedSection: {
        backgroundColor: '#F0F9FF',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E0F2FE',
        marginBottom: 8,
    },
    aiLabel: {
        fontSize: 13,
        color: '#0369A1',
        fontWeight: '600',
        marginBottom: 8,
    },
    aiCategoryBadge: {
        backgroundColor: '#DBEAFE',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        alignSelf: 'flex-start',
        marginBottom: 6,
    },
    aiCategoryText: {
        fontSize: 12,
        color: '#1E40AF',
        fontWeight: '500',
    },
    subcategoryBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 10,
        alignSelf: 'flex-start',
        marginBottom: 6,
    },
    subcategoryText: {
        fontSize: 12,
        color: '#92400E',
        fontWeight: '500',
    },
    platformBadge: {
        backgroundColor: '#F3E8FF',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 10,
        alignSelf: 'flex-start',
        marginBottom: 6,
    },
    platformText: {
        fontSize: 12,
        color: '#7C3AED',
        fontWeight: '500',
    },
    analyzingContainer: {
        backgroundColor: '#FEF7CD',
        padding: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FDE68A',
        marginBottom: 8,
    },
    analyzingText: {
        fontSize: 12,
        color: '#92400E',
        fontStyle: 'italic',
        textAlign: 'center',
    },
    creatorText: {
        fontSize: 14,
        color: '#6B7280',
        fontStyle: 'italic',
    },
    dateSection: {
        backgroundColor: '#F3F4F6',
        borderRadius: 8,
        padding: 12,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    dateText: {
        fontSize: 13,
        color: '#4B5563',
        marginBottom: 4,
        fontWeight: '500',
    },
    actionsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        backgroundColor: '#F9FAFB',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    actionButton: {
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: 'white',
        minWidth: 70,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 1,
    },
    actionIcon: {
        fontSize: 20,
        marginBottom: 4,
    },
    actionText: {
        fontSize: 12,
        color: '#4B5563',
        fontWeight: '500',
        textAlign: 'center',
    },
    openButton: {
        marginTop: 16,
    },
    gradientButton: {
        paddingVertical: 16,
        paddingHorizontal: 32,
        borderRadius: 12,
        alignItems: 'center',
    },
    openButtonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: '600',
    },
    clickableUrl: {
        color: '#3B82F6',
        textDecorationLine: 'underline',
        fontWeight: '500',
    },
});

export default LinkDetails;
