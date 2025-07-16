import { Tabs } from 'expo-router';
import React from 'react';
import { Image } from 'react-native';
import { icons } from '../../constants/icons';
import ProtectedRoute from '../auth/ProtectedRoute';

const Layout = () => {
    return (
        <ProtectedRoute>
            <Tabs
                screenOptions={{
                    tabBarShowLabel: true,
                    headerShown: true,
                    tabBarActiveTintColor: '#FBD8A0',
                    tabBarInactiveTintColor: '#000',
                    tabBarStyle: {
                        backgroundColor: '#fff',
                        borderTopWidth: 0,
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
        </ProtectedRoute>
    );
};
export default Layout;