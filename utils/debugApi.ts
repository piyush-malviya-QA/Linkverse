import { getHeadersWithUserAgent } from './userAgentManager';

/**
 * Debug utility to test Microlink API calls and identify issues
 */
export const debugMicrolinkApi = async (testUrl: string) => {
    // console.log('=== Microlink API Debug ===');
    // console.log('Testing URL:', testUrl);
    
    try {
        const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(testUrl)}`;
        // console.log('API URL:', apiUrl);
        
        // Test without user agent first
        // console.log('\n--- Testing without custom headers ---');
        const basicResponse = await fetch(apiUrl);
        // console.log('Basic response status:', basicResponse.status);
        // console.log('Basic response ok:', basicResponse.ok);
        
        if (basicResponse.ok) {
            const basicData = await basicResponse.json();
            // console.log('Basic API Success!');
            // console.log('Status:', basicData.status);
            // console.log('Data available:', !!basicData.data);
            if (basicData.data) {
                // console.log('Title:', basicData.data.title);
                // console.log('Description:', basicData.data.description);
                // console.log('Publisher:', basicData.data.publisher);
                // console.log('Logo:', basicData.data.logo?.url);
            }
            if (basicData.error) {
                // console.log('API Error:', basicData.error);
            }
        } else {
            const errorText = await basicResponse.text();
            // console.log('Basic API failed:', errorText);
        }
        
        // Test with user agent headers
        // console.log('\n--- Testing with user agent headers ---');
        const headers = getHeadersWithUserAgent({
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
        });
        
        // console.log('Using headers:', Object.keys(headers));
        // console.log('User-Agent:', headers['User-Agent'].substring(0, 50) + '...');
        
        const uaResponse = await fetch(apiUrl, {
            method: 'GET',
            headers,
        });
        
        // console.log('UA response status:', uaResponse.status);
        // console.log('UA response ok:', uaResponse.ok);
        
        if (uaResponse.ok) {
            const uaData = await uaResponse.json();
            // console.log('UA API Success!');
            // console.log('Status:', uaData.status);
            // console.log('Data available:', !!uaData.data);
            if (uaData.data) {
                // console.log('Title:', uaData.data.title);
                // console.log('Description:', uaData.data.description);
                // console.log('Publisher:', uaData.data.publisher);
                // console.log('Logo:', uaData.data.logo?.url);
            }
            if (uaData.error) {
                // console.log('API Error:', uaData.error);
            }
        } else {
            const errorText = await uaResponse.text();
            // console.log('UA API failed:', errorText);
        }
        
    } catch (error) {
        // console.error('Debug error:', error);
    }
    
    // console.log('=== Debug Complete ===');
};

/**
 * Test multiple URLs to see which ones work
 */
export const testMultipleUrls = async () => {
    const testUrls = [
        'https://www.youtube.com/watch?v=hFlbpyxeKnU'

    ];
    
    // console.log('=== Testing Multiple URLs ===');
    
    for (const url of testUrls) {
        // console.log(`\n--- Testing: ${url} ---`);
        await debugMicrolinkApi(url);
        // Add delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
};

/**
 * Simple test function that can be called from the app
 */
export const quickTest = async () => {
    // console.log('Quick API test starting...');
    await debugMicrolinkApi('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
}
};