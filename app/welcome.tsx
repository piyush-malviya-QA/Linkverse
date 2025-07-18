import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const WelcomeScreen = () => {
    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient colors={['#6D28D9', '#4F46E5']} style={styles.gradient}>
                <View style={styles.content}>
                    <Text style={styles.title}>Welcome to Linkverse! 🚀</Text>
                    <Text style={styles.subtitle}>Your personal link management solution with power of AI</Text>
                    
                    <View style={styles.features}>
                        <View style={styles.feature}>
                            <Text style={styles.featureIcon}>📚</Text>
                            <Text style={styles.featureText}>Save and organize your links</Text>
                        </View>
                        <View style={styles.feature}>
                            <Text style={styles.featureIcon}>⭐</Text>
                            <Text style={styles.featureText}>Mark favorites for quick access</Text>
                        </View>
                        <View style={styles.feature}>
                            <Text style={styles.featureIcon}>📤</Text>
                            <Text style={styles.featureText}>Share links with others</Text>
                        </View>
                        <View style={styles.feature}>
                            <Text style={styles.featureIcon}>🔍</Text>
                            <Text style={styles.featureText}>Search and categorize</Text>
                        </View>
                    </View>

                    <Link href="/(tabs)" asChild>
                        <TouchableOpacity style={styles.button}>
                            <Text style={styles.buttonText}>Get Started</Text>
                        </TouchableOpacity>
                    </Link>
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
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        alignItems: 'center',
        paddingHorizontal: 32,
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: 'white',
        textAlign: 'center',
        marginBottom: 16,
    },
    subtitle: {
        fontSize: 16,
        color: 'rgba(255, 255, 255, 0.8)',
        textAlign: 'center',
        marginBottom: 40,
    },
    features: {
        marginBottom: 40,
    },
    feature: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
    },
    featureIcon: {
        fontSize: 20,
        marginRight: 12,
    },
    featureText: {
        fontSize: 16,
        color: 'white',
    },
    button: {
        backgroundColor: 'white',
        paddingHorizontal: 32,
        paddingVertical: 16,
        borderRadius: 25,
        minWidth: 200,
        alignItems: 'center',
    },
    buttonText: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#6D28D9',
    },
});

export default WelcomeScreen;
