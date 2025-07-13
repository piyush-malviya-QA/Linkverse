/**
 * Simple API test to check if Microlink is working
 */
export const testBasicApi = async () => {
    // console.log('=== Basic API Test ===');
    
    const testUrl = 'https://www.youtube.com/watch?v=hFlbpyxeKnU';
    // console.log('Testing URL:', testUrl);
    
    try {
        // Test the most basic API call
        const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(testUrl)}`;
        // console.log('API URL:', apiUrl);
        
        const response = await fetch(apiUrl);
        // console.log('Response status:', response.status);
        // console.log('Response headers:', Object.fromEntries(response.headers.entries()));
        
        const responseText = await response.text();
        // console.log('Raw response:', responseText.substring(0, 500) + '...');
        
        try {
            const data = JSON.parse(responseText);
            // console.log('Parsed data status:', data.status);
            // console.log('Has data:', !!data.data);
            
            if (data.data) {
                // console.log('Title:', data.data.title);
                // console.log('Description:', data.data.description);
                // console.log('Publisher:', data.data.publisher);
                // console.log('Logo URL:', data.data.logo?.url);
                // console.log('Image URL:', data.data.image?.url);
            }
            
            if (data.error) {
                // console.log('API Error:', data.error);
            }
            
        } catch (parseError) {
            // console.error('JSON parse error:', parseError);
        }
        
    } catch (error) {
        // console.error('Fetch error:', error);
    }
    
    // console.log('=== Basic Test Complete ===');
};

/**
 * Test with different parameters
 */
export const testWithParams = async () => {
    // console.log('=== Testing with Parameters ===');
    
    const testUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const params = new URLSearchParams({
        url: testUrl,
        meta: 'false',
        embed: 'screenshot',
        screenshot: 'true',
        video: 'false'
    });
    
    const apiUrl = `https://api.microlink.io/?${params.toString()}`;
    // console.log('API URL with params:', apiUrl);
    
    try {
        const response = await fetch(apiUrl);
        // console.log('Response status:', response.status);
        
        if (response.ok) {
            const data = await response.json();
            // console.log('Success with params!');
            // console.log('Title:', data.data?.title);
            // console.log('Description:', data.data?.description);
        } else {
            const errorText = await response.text();
            // console.log('Error with params:', errorText);
        }
        
    } catch (error) {
        // console.error('Params test error:', error);
    }
    
    // console.log('=== Params Test Complete ===');
};

/**
 * Test multiple URLs to see which work
 */
export const testMultipleUrls = async () => {
    const urls = [
        'https://example.com',
        'https://www.google.com',
        'https://github.com',
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://stackoverflow.com'
    ];
    
    // console.log('=== Testing Multiple URLs ===');
    
    for (const url of urls) {
        // console.log(`\n--- Testing: ${url} ---`);
        
        try {
            const apiUrl = `https://api.microlink.io/?url=${encodeURIComponent(url)}`;
            const response = await fetch(apiUrl);
            
            // console.log(`Status: ${response.status}`);
            
            if (response.ok) {
                const data = await response.json();
                // console.log(`Title: ${data.data?.title || 'No title'}`);
                // console.log(`Publisher: ${data.data?.publisher || 'No publisher'}`);
                // console.log(`Success: ${data.status === 'success'}`);
            } else {
                // console.log('Failed');
            }
            
        } catch (error) {
            // console.log('Error:', error instanceof Error ? error.message : String(error));
        }
        
        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    // console.log('=== Multiple URLs Test Complete ===');
};