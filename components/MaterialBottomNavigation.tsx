import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { BottomNavigation, useTheme } from 'react-native-paper';
import { useFocusEffect, useRouter, useSegments } from 'expo-router';

// Import screen components
import HomeScreen from '../app/(tabs)/index';
import SearchScreen from '../app/(tabs)/searchscreen';
import AddLinkScreen from '../app/(tabs)/addlink';
import ProfileScreen from '../app/(tabs)/profile';

interface MaterialBottomNavigationProps {
    children?: React.ReactNode;
}

const MaterialBottomNavigation: React.FC<MaterialBottomNavigationProps> = () => {
    const theme = useTheme();
    const router = useRouter();
    const segments = useSegments();
    
    // Get current route index based on segments
    const getCurrentIndex = () => {
        const currentSegment = segments[segments.length - 1];
        if (!currentSegment || currentSegment === '(tabs)') {
            return 0; // Default to home
        }
        
        switch (currentSegment) {
            case 'searchscreen':
                return 1;
            case 'addlink':
                return 2;
            case 'profile':
                return 3;
            default:
                return 0;
        }
    };

    const [index, setIndex] = useState(getCurrentIndex());

    // Update index when route changes
    useFocusEffect(
        React.useCallback(() => {
            const newIndex = getCurrentIndex();
            setIndex(newIndex);
        }, [segments])
    );

    const routes = [
        { 
            key: 'home', 
            title: 'Home', 
            focusedIcon: 'home', 
            unfocusedIcon: 'home-outline' 
        },
        { 
            key: 'search', 
            title: 'Search', 
            focusedIcon: 'magnify', 
            unfocusedIcon: 'magnify' 
        },
        { 
            key: 'addlink', 
            title: 'Add Link', 
            focusedIcon: 'plus-circle', 
            unfocusedIcon: 'plus-circle-outline' 
        },
        { 
            key: 'profile', 
            title: 'Profile', 
            focusedIcon: 'account', 
            unfocusedIcon: 'account-outline' 
        },
    ];

    const renderScene = BottomNavigation.SceneMap({
        home: () => <HomeScreen />,
        search: () => <SearchScreen />,
        addlink: () => <AddLinkScreen />,
        profile: () => <ProfileScreen />,
    });

    const handleIndexChange = (newIndex: number) => {
        const routePaths = [
            '/(tabs)/', 
            '/(tabs)/searchscreen', 
            '/(tabs)/addlink', 
            '/(tabs)/profile'
        ];
        
        setIndex(newIndex);
        
        // Navigate to the corresponding route
        try {
            router.push(routePaths[newIndex] as any);
        } catch (error) {
            console.warn('Navigation error:', error);
        }
    };

    return (
        <View style={styles.container}>
            <BottomNavigation
                navigationState={{ index, routes }}
                onIndexChange={handleIndexChange}
                renderScene={renderScene}
                theme={theme}
                barStyle={{
                    backgroundColor: theme.colors.surface,
                    elevation: 8,
                    shadowColor: theme.colors.shadow,
                    shadowOffset: { width: 0, height: -4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 8,
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                }}
                activeColor={theme.colors.primary}
                inactiveColor={theme.colors.onSurfaceVariant}
                activeIndicatorStyle={{
                    backgroundColor: theme.colors.primaryContainer,
                    borderRadius: 16,
                    height: 32,
                    width: 64,
                }}
                labelMaxFontSizeMultiplier={1.2}
                compact={false}
                shifting={false}
                safeAreaInsets={{ bottom: 0 }}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
});

export default MaterialBottomNavigation;
