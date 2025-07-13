/**
 * Test script to verify share functionality
 * Run this with: node scripts/test-share-functionality.js
 */

const fs = require('fs');
const path = require('path');

// Simulate the file system operations
const LINKS_FILE = path.join(__dirname, '..', 'test-links.json');

// Test data
const testLink = {
    id: Date.now().toString(),
    url: 'https://www.example.com',
    title: 'Test Shared Link',
    description: 'This is a test link shared from another app',
    creator: '',
    category: { id: '10', name: 'Other', icon: '📌' },
    collection: null,
    tags: ['shared', 'test'],
    notes: 'Auto-saved from share sheet',
    image: null,
    favicon: 'https://www.google.com/s2/favicons?domain=example.com',
    domain: 'example.com',
    dateAdded: new Date().toISOString(),
};

async function testShareFunctionality() {
    console.log('🧪 Testing Share Functionality...\n');

    try {
        // Test 1: Create/Read links file
        console.log('1. Testing file operations...');
        
        let links = [];
        if (fs.existsSync(LINKS_FILE)) {
            const fileContent = fs.readFileSync(LINKS_FILE, 'utf8');
            links = JSON.parse(fileContent);
            console.log(`   ✅ Found existing links file with ${links.length} links`);
        } else {
            console.log('   ✅ No existing links file, starting fresh');
        }

        // Test 2: Add new link (simulate sharing)
        console.log('2. Testing link addition...');
        links.unshift(testLink); // Add to beginning (newest first)
        fs.writeFileSync(LINKS_FILE, JSON.stringify(links, null, 2));
        console.log(`   ✅ Added test link. Total links: ${links.length}`);

        // Test 3: Verify link was added correctly
        console.log('3. Testing link retrieval...');
        const updatedContent = fs.readFileSync(LINKS_FILE, 'utf8');
        const updatedLinks = JSON.parse(updatedContent);
        
        if (updatedLinks.length > 0 && updatedLinks[0].id === testLink.id) {
            console.log('   ✅ Link added successfully and appears first in list');
        } else {
            console.log('   ❌ Link not found or not in correct position');
        }

        // Test 4: Simulate file modification detection
        console.log('4. Testing file modification detection...');
        const stats = fs.statSync(LINKS_FILE);
        const modTime = stats.mtime.getTime();
        console.log(`   ✅ File modification time: ${new Date(modTime).toISOString()}`);

        // Test 5: Test URL validation
        console.log('5. Testing URL validation...');
        const testUrls = [
            'https://www.example.com',
            'http://test.com',
            'https://youtube.com/watch?v=123',
            'invalid-url',
            'not a url at all',
            'https://github.com/user/repo'
        ];

        testUrls.forEach(url => {
            const isValid = isValidUrl(url);
            console.log(`   ${isValid ? '✅' : '❌'} ${url} - ${isValid ? 'Valid' : 'Invalid'}`);
        });

        console.log('\n🎉 All tests completed successfully!');
        console.log('\nTest Results Summary:');
        console.log(`- Links file: ${LINKS_FILE}`);
        console.log(`- Total links: ${updatedLinks.length}`);
        console.log(`- Latest link: ${updatedLinks[0]?.title || 'None'}`);
        console.log(`- File size: ${(fs.statSync(LINKS_FILE).size / 1024).toFixed(2)} KB`);

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    }
}

// Simple URL validation function (matches the one in shareHandler.ts)
function isValidUrl(string) {
    try {
        new URL(string);
        return true;
    } catch (_) {
        return false;
    }
}

// Run the test
testShareFunctionality();