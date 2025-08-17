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
                            {/* AI Categorization Section */}
                            {(link.primary_category || link.secondary_category || link.domain || link.category) && (
                                <View style={styles.categorySection}>
                                    <Text style={styles.sectionLabel}>🤖 AI Analysis</Text>
                                    
                                    <View style={styles.aiCategoriesContainer}>
                                        {/* Primary Category */}
                                        {link.primary_category && link.primary_category !== 'Information Unavailable' && (
                                            <View style={styles.primaryCategoryBadge}>
                                                <Text style={styles.categoryLabel}>Primary:</Text>
                                                <Text style={styles.primaryCategoryText}>{link.primary_category}</Text>
                                            </View>
                                        )}
                                        
                                        {/* Secondary Category */}
                                        {link.secondary_category && 
                                         link.secondary_category !== 'Information Unavailable' && 
                                         link.secondary_category !== 'Unknown' && (
                                            <View style={styles.secondaryCategoryBadge}>
                                                <Text style={styles.categoryLabel}>Secondary:</Text>
                                                <Text style={styles.secondaryCategoryText}>{link.secondary_category}</Text>
                                            </View>
                                        )}
                                        
                                        {/* Domain */}
                                        {link.domain && link.domain !== 'Unknown' && (
                                            <View style={styles.domainBadge}>
                                                <Ionicons name="globe-outline" size={14} color="#6366F1" />
                                                <Text style={styles.domainText}>{link.domain}</Text>
                                            </View>
                                        )}
                                        
                                        {/* Fallback to old category structure if no AI categories */}
                                        {!link.primary_category && !link.secondary_category && link.category && (
                                            <View style={styles.fallbackCategoryBadge}>
                                                <Text style={styles.categoryLabel}>Category:</Text>
                                                <Text style={styles.fallbackCategoryText}>
                                                    {typeof link.category === 'object' ? link.category.name : link.category}
                                                </Text>
                                                {link.isAnalyzing && (
                                                    <Ionicons name="sync" size={12} color="#64748B" style={{ marginLeft: 4 }} />
                                                )}
                                            </View>
                                        )}
                                    </View>
                                    
                                    {/* Analysis Status */}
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
                                <View style={{ marginBottom: SPACING.md }}>
                                    <Text style={styles.creatorText}>By: {link.creator}</Text>
                                </View>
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
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.xs, marginTop: SPACING.xs }}>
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

// Consistent spacing system
const SPACING = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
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
        paddingBottom: SPACING.xxxl,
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
        paddingHorizontal: SPACING.xxxl,
    },
    errorText: {
        fontSize: 18,
        color: '#EF4444',
        marginBottom: SPACING.xxl,
        textAlign: 'center',
    },
    header: {
        padding: SPACING.lg,
        paddingTop: SPACING.sm,
    },
    backButton: {
        alignSelf: 'flex-start',
        paddingVertical: SPACING.sm,
        paddingHorizontal: SPACING.lg,
        backgroundColor: 'white',
        borderRadius: SPACING.xl,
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
        marginBottom: SPACING.lg,
    },
    linkInfo: {
        paddingHorizontal: SPACING.lg,
    },
    linkTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: SPACING.sm,
        lineHeight: 32,
    },
    linkDomain: {
        fontSize: 16,
        color: '#6B7280',
        marginBottom: SPACING.lg,
    },
    urlContainer: {
        backgroundColor: '#F3F4F6',
        padding: SPACING.md,
        borderRadius: SPACING.sm,
        marginBottom: SPACING.lg,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    urlLabel: {
        fontSize: 12,
        color: '#6B7280',
        fontWeight: '600',
        marginBottom: SPACING.xs,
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
        marginBottom: SPACING.xxl,
    },
    metaContainer: {
        marginBottom: SPACING.lg,
    },
    categorySection: {
        marginBottom: SPACING.lg,
    },
    sectionLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1F2937',
        marginBottom: SPACING.md,
    },
    aiCategoriesContainer: {
        gap: SPACING.sm,
        marginBottom: SPACING.sm,
    },
    primaryCategoryBadge: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.sm,
        borderRadius: SPACING.md,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    secondaryCategoryBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.sm,
        borderRadius: SPACING.md,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    domainBadge: {
        backgroundColor: '#F3E8FF',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.sm,
        borderRadius: SPACING.md,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
        borderWidth: 1,
        borderColor: '#E9D5FF',
        gap: SPACING.xs,
    },
    fallbackCategoryBadge: {
        backgroundColor: '#F3F4F6',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.sm,
        borderRadius: SPACING.md,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
        borderWidth: 1,
        borderColor: '#D1D5DB',
    },
    categoryLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6B7280',
        marginRight: SPACING.xs,
    },
    primaryCategoryText: {
        fontSize: 14,
        color: '#15803D',
        fontWeight: '600',
    },
    secondaryCategoryText: {
        fontSize: 14,
        color: '#B45309',
        fontWeight: '600',
    },
    domainText: {
        fontSize: 14,
        color: '#7C3AED',
        fontWeight: '600',
    },
    fallbackCategoryText: {
        fontSize: 14,
        color: '#4B5563',
        fontWeight: '500',
    },
    categoryBadge: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: SPACING.md,
        paddingVertical: SPACING.xs,
        borderRadius: SPACING.lg,
        alignSelf: 'flex-start',
        marginBottom: SPACING.md,
    },
    categoryText: {
        fontSize: 14,
        color: '#4B5563',
        fontWeight: '500',
    },
    aiEnhancedSection: {
        backgroundColor: '#F0F9FF',
        padding: SPACING.md,
        borderRadius: SPACING.md,
        borderWidth: 1,
        borderColor: '#E0F2FE',
        marginBottom: SPACING.sm,
    },
    aiLabel: {
        fontSize: 13,
        color: '#0369A1',
        fontWeight: '600',
        marginBottom: SPACING.sm,
    },
    aiCategoryBadge: {
        backgroundColor: '#DBEAFE',
        paddingHorizontal: SPACING.sm,
        paddingVertical: SPACING.xs,
        borderRadius: SPACING.md,
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
    },
    aiCategoryText: {
        fontSize: 12,
        color: '#1E40AF',
        fontWeight: '500',
    },
    subcategoryBadge: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: SPACING.sm,
        paddingVertical: SPACING.xs,
        borderRadius: 10,
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
    },
    subcategoryText: {
        fontSize: 12,
        color: '#92400E',
        fontWeight: '500',
    },
    platformBadge: {
        backgroundColor: '#F3E8FF',
        paddingHorizontal: SPACING.sm,
        paddingVertical: SPACING.xs,
        borderRadius: 10,
        alignSelf: 'flex-start',
        marginBottom: SPACING.xs,
    },
    platformText: {
        fontSize: 12,
        color: '#7C3AED',
        fontWeight: '500',
    },
    analyzingContainer: {
        backgroundColor: '#EEF2FF',
        padding: SPACING.md,
        borderRadius: SPACING.md,
        borderWidth: 1,
        borderColor: '#C7D2FE',
        marginTop: SPACING.sm,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACING.sm,
    },
    analyzingText: {
        fontSize: 14,
        color: '#4338CA',
        fontWeight: '500',
    },
    creatorText: {
        fontSize: 14,
        color: '#6B7280',
        fontStyle: 'italic',
    },
    dateSection: {
        backgroundColor: '#F3F4F6',
        borderRadius: SPACING.sm,
        padding: SPACING.md,
        marginTop: SPACING.sm,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    dateText: {
        fontSize: 13,
        color: '#4B5563',
        marginBottom: SPACING.xs,
        fontWeight: '500',
    },
    actionsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        backgroundColor: '#F9FAFB',
        borderRadius: SPACING.md,
        padding: SPACING.lg,
        marginBottom: SPACING.md,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    actionButton: {
        alignItems: 'center',
        paddingVertical: SPACING.sm,
        paddingHorizontal: SPACING.md,
        borderRadius: SPACING.sm,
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
        marginBottom: SPACING.xs,
    },
    actionText: {
        fontSize: 12,
        color: '#4B5563',
        fontWeight: '500',
        textAlign: 'center',
    },
    openButton: {
        marginTop: SPACING.sm,
    },
    gradientButton: {
        paddingVertical: SPACING.lg,
        paddingHorizontal: SPACING.xxxl,
        borderRadius: SPACING.md,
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
