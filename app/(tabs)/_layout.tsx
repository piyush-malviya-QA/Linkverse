import { Tabs } from 'expo-router';
import React from 'react';
import { useColorScheme } from 'react-native';
import { Provider as PaperProvider } from 'react-native-paper';
import { lightTheme, darkTheme } from '../../constants/theme';
import CustomTabBar from '../../components/CustomTabBar';

const Layout = () => {
    const colorScheme = useColorScheme();
    const theme = colorScheme === 'dark' ? darkTheme : lightTheme;
    
    return (
        <PaperProvider theme={theme}>
            <Tabs
                tabBar={(props) => <CustomTabBar {...props} />}
                screenOptions={{
                    headerShown: false,
                }}
                >
                <Tabs.Screen
                    name="index"
                    options={{
                        title: 'Home',
                    }}
                />
                <Tabs.Screen
                    name="searchscreen"
                    options={{
                        title: 'Search',
                    }}
                />
                <Tabs.Screen
                    name="addlink"
                    options={{
                        title: 'Add Link',
                    }}
                />
                <Tabs.Screen
                    name="profile"
                    options={{
                        title: 'Profile',
                    }}
                />
            </Tabs>
        </PaperProvider>
    );
};
export default Layout;