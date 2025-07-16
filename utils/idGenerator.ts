import AsyncStorage from '@react-native-async-storage/async-storage';

const APP_ID_KEY = 'linkverse_app_id';
const USER_COUNTER_KEY = 'linkverse_user_counter';

// Generate a unique app ID (runs once per app installation)
export const generateAppId = (): string => {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `lv_${timestamp}_${random}`;
};

// Get or create the app ID
export const getAppId = async (): Promise<string> => {
    try {
        let appId = await AsyncStorage.getItem(APP_ID_KEY);
        if (!appId) {
            appId = generateAppId();
            await AsyncStorage.setItem(APP_ID_KEY, appId);
        }
        return appId;
    } catch (error) {
        console.error('Error getting app ID:', error);
        // Fallback to generating a new one
        return generateAppId();
    }
};

// Generate a unique link ID using app ID + user ID + timestamp + counter
export const generateLinkId = async (userId?: string): Promise<string> => {
    try {
        const appId = await getAppId();
        const timestamp = Date.now().toString(36);
        const userPart = userId ? userId.substring(0, 8) : 'guest';
        
        // Get and increment counter for this session
        const counterKey = `${USER_COUNTER_KEY}_${userPart}`;
        let counter = await AsyncStorage.getItem(counterKey);
        const counterNum = counter ? parseInt(counter) + 1 : 1;
        await AsyncStorage.setItem(counterKey, counterNum.toString());
        
        const random = Math.random().toString(36).substring(2, 4);
        
        return `${appId}_${userPart}_${timestamp}_${counterNum}_${random}`;
    } catch (error) {
        console.error('Error generating link ID:', error);
        // Fallback to simple unique ID
        return `lv_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    }
};

// Reset counter for a user (useful for testing or cleanup)
export const resetUserCounter = async (userId?: string): Promise<void> => {
    try {
        const userPart = userId ? userId.substring(0, 8) : 'guest';
        const counterKey = `${USER_COUNTER_KEY}_${userPart}`;
        await AsyncStorage.removeItem(counterKey);
    } catch (error) {
        console.error('Error resetting user counter:', error);
    }
};

// Get app info for debugging
export const getAppInfo = async (): Promise<{ appId: string; timestamp: string }> => {
    const appId = await getAppId();
    return {
        appId,
        timestamp: new Date().toISOString()
    };
};
