import { Tabs } from 'expo-router';
import React from 'react';
import { Image, useColorScheme } from 'react-native';
import { Provider as PaperProvider } from 'react-native-paper';
import { icons } from '../../constants/icons';
import { lightTheme, darkTheme } from '../../constants/theme';

const Layout = () => {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    
    return (
        <PaperProvider theme={theme}>
            <Tabs
                screenOptions={{
                    tabBarShowLabel: true,
                    headerShown: true,
                    tabBarActiveTintColor: theme.colors.primary,
                    tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
                    tabBarStyle: {
                        backgroundColor: theme.colors.surface,
                        borderTopWidth: 1,
                        borderTopColor: theme.colors.outline,
                        elevation: 8,
                        shadowColor: theme.colors.shadow,
                        shadowOffset: { width: 0, height: -2 },
                        shadowOpacity: 0.1,
                        shadowRadius: 8,
                        height: 65,
                        paddingBottom: 8,
                        paddingTop: 8,
                    },
                    tabBarLabelStyle: {
                        fontSize: 12,
                        fontWeight: '500',
                        marginTop: 4,
                    },
                }}
                >
                <Tabs.Screen
                    name="index"
                    options={{
                        title: 'Home',
                        headerShown: false,
                        tabBarIcon: ({ color, size }) => (
                            <Image
                                source={icons.home}
                                style={{ width: size, height: size, tintColor: color }}
                            />
                        )
                    }}
                />
                <Tabs.Screen
                    name="searchscreen"
                    options={{
                        title: 'Search',
                        headerShown: false,
                        tabBarIcon: ({ color, size }) => (
                            <Image
                                source={icons.search}
                                style={{ width: size, height: size, tintColor: color }}
                            />
                        )
                    }}
                />
                <Tabs.Screen
                    name="addlink"
                    options={{
                        title: 'Add Link',
                        headerShown: false,
                        tabBarIcon: ({ color, size }) => (
                            <Image
                                source={icons.save}
                                style={{ width: size, height: size, tintColor: color }}
                            />
                        )
                    }}
                />
                <Tabs.Screen
                    name="profile"
                    options={{
                        title: 'Profile',
                        headerShown: false,
                        tabBarIcon: ({ color, size }) => (
                            <Image
                                source={icons.person}
                                style={{ width: size, height: size, tintColor: color }}
                            />
                        )
                    }}
                />
            </Tabs>
        </PaperProvider>
    );
};
export default Layout;