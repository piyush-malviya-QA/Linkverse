import { userAgentManager, getHeadersWithUserAgent } from './userAgentManager';

/**
 * Test utility to verify user agent functionality
 * This can be used for debugging and testing the user agent rotation
 */
export const testUserAgents = () => {
    // console.log('=== User Agent Manager Test ===');
    
    // Test basic functionality
    // console.log('Total user agents available:', userAgentManager.getCount());
    
    // Test rotation
    // console.log('\n--- Testing Rotation ---');
    for (let i = 0; i < 5; i++) {
        const ua = userAgentManager.getNext();
        // console.log(`${i + 1}. ${ua.substring(0, 50)}...`);
    }
    
    // Test random selection
    // console.log('\n--- Testing Random Selection ---');
    for (let i = 0; i < 3; i++) {
        const ua = userAgentManager.getRandom();
        // console.log(`Random ${i + 1}. ${ua.substring(0, 50)}...`);
    }
    
    // Test headers
    // console.log('\n--- Testing Headers ---');
    const headers = getHeadersWithUserAgent({
        'Custom-Header': 'test-value'
    });
    
    // console.log('Generated headers:');
    Object.entries(headers).forEach(([key, value]) => {
        if (key === 'User-Agent') {
            // console.log(`${key}: ${value.substring(0, 50)}...`);
        } else {
            // console.log(`${key}: ${value}`);
        }
    });
    
    // Test reset functionality
    // console.log('\n--- Testing Reset ---');
    const beforeReset = userAgentManager.getCurrent();
    userAgentManager.reset();
    const afterReset = userAgentManager.getCurrent();
    // console.log('Before reset:', beforeReset.substring(0, 30) + '...');
    // console.log('After reset:', afterReset.substring(0, 30) + '...');
    // console.log('Reset successful:', beforeReset !== afterReset);
    
    // console.log('\n=== Test Complete ===');
};

/**
 * Test the actual API call with user agents
 * This simulates what happens in the real app
 */
export const testApiCall = async (testUrl: string = 'https://example.com') => {
    // console.log('=== API Call Test ===');
    // console.log('Testing URL:', testUrl);
    
    try {
        const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(testUrl)}`;
        const headers = getHeadersWithUserAgent({
            'Accept': 'application/json, text/plain, */*', 
            'Content-Type': 'application/json',
        });
        
        // console.log('Using User-Agent:', headers['User-Agent'].substring(0, 50) + '...');
        
        const response = await fetch(apiUrl, {
            method: 'GET',
            headers,
        });
        
        // console.log('Response status:', response.status);
        // console.log('Response ok:', response.ok);
        
        if (response.ok) {
            const data = await response.json();
            // console.log('API call successful!');
            // console.log('Title:', data.data?.title || 'No title');
            // console.log('Domain:', data.data?.publisher || 'No domain');
        } else {
            // console.log('API call failed with status:', response.status);
        }
        
    } catch (error) {
        // console.error('API call error:', error);
    }
    
    // console.log('=== API Test Complete ===');
};

/**
 * Performance test for user agent rotation
 */
export const testPerformance = () => {
    // console.log('=== Performance Test ===');
    
    const iterations = 1000;
    const startTime = Date.now();
    
    // Test rotation performance
    for (let i = 0; i < iterations; i++) {
        userAgentManager.getNext();
    }
    
    const rotationTime = Date.now() - startTime;
    
    // Test random selection performance
    const randomStart = Date.now();
    for (let i = 0; i < iterations; i++) {
        userAgentManager.getRandom();
    }
    const randomTime = Date.now() - randomStart;
    
    // Test header generation performance
    const headerStart = Date.Now();
    for (let i = 0; i < iterations; i++) {
        getHeadersWithUserAgent();
    }
    const headerTime = Date.now() - headerStart;
    
    // console.log(`Rotation: ${iterations} calls in ${rotationTime}ms (${(rotationTime/iterations).toFixed(3)}ms per call)`);
    // console.log(`Random: ${iterations} calls in ${randomTime}ms (${(randomTime/iterations).toFixed(3)}ms per call)`);
    // console.log(`Headers: ${iterations} calls in ${headerTime}ms (${(headerTime/iterations).toFixed(3)}ms per call)`);
    
    // console.log('=== Performance Test Complete ===');
};