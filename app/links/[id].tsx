import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, ScrollView, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system';
import * as Linking from 'expo-linking';
import { Link as LinkType } from '../../interfaces/interfaces';

const LinkDetails = () => {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const [link, setLink] = useState<LinkType | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchLinkDetails();
    }, [id]);

    const fetchLinkDetails = async () => {
        try {
            const fileUri = FileSystem.documentDirectory + 'links.json';
            const fileContent = await FileSystem.readAsStringAsync(fileUri);
            const links: LinkType[] = JSON.parse(fileContent);
            const foundLink = links.find(link => link.id === id);
            setLink(foundLink || null);
        } catch (error) {
            console.error('Error fetching link details:', error);
            Alert.alert('Error', 'Could not load link details');
        } finally {
            setLoading(false);
        }
    };

    const handleOpenLink = () => {
        if (link?.url) {
            Linking.openURL(link.url);
        }
    };

    const handleGoBack = () => {
        router.back();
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
                        
                        {link.description && (
                            <Text style={styles.linkDescription}>{link.description}</Text>
                        )}

                        {/* Meta Information */}
                        <View style={styles.metaContainer}>
                            {link.category && (
                                <View style={styles.categoryBadge}>
                                    <Text style={styles.categoryText}>{link.category.name}</Text>
                                </View>
                            )}
                            
                            {link.creator && (
                                <Text style={styles.creatorText}>By: {link.creator}</Text>
                            )}
                        </View>

                        {/* Action Button */}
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
    },
    backButtonText: {
        fontSize: 16,
        color: '#4F46E5',
        fontWeight: '600',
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
    linkDescription: {
        fontSize: 16,
        color: '#4B5563',
        lineHeight: 24,
        marginBottom: 24,
    },
    metaContainer: {
        marginBottom: 32,
    },
    categoryBadge: {
        backgroundColor: '#E5E7EB',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        alignSelf: 'flex-start',
        marginBottom: 8,
    },
    categoryText: {
        fontSize: 14,
        color: '#4B5563',
        fontWeight: '500',
    },
    creatorText: {
        fontSize: 14,
        color: '#6B7280',
        fontStyle: 'italic',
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
});

export default LinkDetails;
