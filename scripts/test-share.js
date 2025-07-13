#!/usr/bin/env node

/**
 * Test script for LinkVerse Hybrid Share Functionality
 * 
 * This script helps test different share scenarios using ADB commands
 * Run with: node scripts/test-share.js [test-type]
 */

const { execSync } = require('child_process');

const PACKAGE_NAME = 'com.save.linkverse';

const testUrls = {
  youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  github: 'https://github.com/facebook/react',
  news: 'https://www.bbc.com/news',
  design: 'https://dribbble.com/shots/popular',
  business: 'https://www.linkedin.com/feed/',
  education: 'https://www.coursera.org/learn/machine-learning',
  tech: 'https://techcrunch.com/2024/01/01/ai-trends/',
  invalid: 'not-a-valid-url',
  long: 'https://example.com/very/long/path/with/many/segments/and/query?param1=value1&param2=value2&param3=value3'
};

function executeAdbCommand(url, description) {
  console.log(`\n🧪 Testing: ${description}`);
  console.log(`📎 URL: ${url}`);
  
  const command = `adb shell am start -W -a android.intent.action.SEND -t "text/plain" --es android.intent.extra.TEXT "${url}" ${PACKAGE_NAME}`;
  
  try {
    console.log('⏳ Executing ADB command...');
    const result = execSync(command, { encoding: 'utf8', timeout: 10000 });
    console.log('✅ Command executed successfully');
    console.log('📱 Check your device for share processing');
    return true;
  } catch (error) {
    console.error('❌ Error executing command:', error.message);
    return false;
  }
}

function testSingleShare(urlKey = 'youtube') {
  const url = testUrls[urlKey];
  if (!url) {
    console.error(`❌ Unknown URL key: ${urlKey}`);
    console.log('Available keys:', Object.keys(testUrls).join(', '));
    return;
  }
  
  executeAdbCommand(url, `Single ${urlKey} share`);
}

function testMultipleShares() {
  console.log('\n🔄 Testing Multiple Shares (Queue System)');
  console.log('This will send 3 shares quickly to test queue handling\n');
  
  const urls = [testUrls.youtube, testUrls.github, testUrls.news];
  
  urls.forEach((url, index) => {
    setTimeout(() => {
      executeAdbCommand(url, `Multiple share ${index + 1}/3`);
    }, index * 1000); // 1 second delay between shares
  });
}

function testErrorHandling() {
  console.log('\n🚨 Testing Error Handling');
  executeAdbCommand(testUrls.invalid, 'Invalid URL handling');
}

function testAllCategories() {
  console.log('\n📂 Testing All Categories');
  console.log('This will test auto-categorization for different domains\n');
  
  const categoryTests = [
    { key: 'youtube', category: 'Video' },
    { key: 'github', category: 'Development' },
    { key: 'news', category: 'News' },
    { key: 'design', category: 'Design' },
    { key: 'business', category: 'Business' },
    { key: 'education', category: 'Education' },
    { key: 'tech', category: 'Technology' }
  ];
  
  categoryTests.forEach((test, index) => {
    setTimeout(() => {
      executeAdbCommand(testUrls[test.key], `${test.category} category test`);
    }, index * 2000); // 2 second delay between tests
  });
}

function showHelp() {
  console.log(`
🔗 LinkVerse Share Testing Script

Usage: node scripts/test-share.js [command]

Commands:
  single [url-key]  - Test single share (default: youtube)
  multiple         - Test multiple shares (queue system)
  categories       - Test all category auto-detection
  error           - Test error handling
  help            - Show this help

URL Keys:
  ${Object.keys(testUrls).map(key => `${key.padEnd(12)} - ${testUrls[key]}`).join('\n  ')}

Examples:
  node scripts/test-share.js single youtube
  node scripts/test-share.js multiple
  node scripts/test-share.js categories

Prerequisites:
  - Android device/emulator connected
  - LinkVerse development build installed
  - ADB in PATH

Note: Make sure your device is unlocked and LinkVerse is installed before running tests.
  `);
}

function checkPrerequisites() {
  console.log('🔍 Checking prerequisites...\n');
  
  try {
    // Check if ADB is available
    execSync('adb version', { encoding: 'utf8' });
    console.log('✅ ADB is available');
  } catch (error) {
    console.error('❌ ADB not found. Please install Android SDK and add ADB to PATH');
    return false;
  }
  
  try {
    // Check if device is connected
    const devices = execSync('adb devices', { encoding: 'utf8' });
    const deviceLines = devices.split('\n').filter(line => line.includes('\tdevice'));
    
    if (deviceLines.length === 0) {
      console.error('❌ No Android devices connected. Please connect a device or start emulator');
      return false;
    }
    
    console.log(`✅ ${deviceLines.length} device(s) connected`);
  } catch (error) {
    console.error('❌ Error checking devices:', error.message);
    return false;
  }
  
  try {
    // Check if app is installed
    const packages = execSync(`adb shell pm list packages | grep ${PACKAGE_NAME}`, { encoding: 'utf8' });
    
    if (!packages.includes(PACKAGE_NAME)) {
      console.error(`❌ LinkVerse (${PACKAGE_NAME}) not installed on device`);
      console.log('Please install the development build first:');
      console.log('  eas build --profile development --platform android');
      return false;
    }
    
    console.log('✅ LinkVerse app is installed');
  } catch (error) {
    console.error(`❌ LinkVerse (${PACKAGE_NAME}) not found on device`);
    return false;
  }
  
  console.log('\n🎉 All prerequisites met! Ready to test.\n');
  return true;
}

// Main execution
const command = process.argv[2] || 'help';
const param = process.argv[3];

console.log('🔗 LinkVerse Hybrid Share Test Script\n');

if (command === 'help') {
  showHelp();
  process.exit(0);
}

if (!checkPrerequisites()) {
  process.exit(1);
}

switch (command) {
  case 'single':
    testSingleShare(param);
    break;
  
  case 'multiple':
    testMultipleShares();
    break;
  
  case 'categories':
    testAllCategories();
    break;
  
  case 'error':
    testErrorHandling();
    break;
  
  default:
    console.error(`❌ Unknown command: ${command}`);
    showHelp();
    process.exit(1);
}

console.log('\n📱 Check your device for notifications and processing results');
console.log('💡 Tip: Watch the console logs in your development server for detailed output');