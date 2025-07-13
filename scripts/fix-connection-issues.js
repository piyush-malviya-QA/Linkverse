#!/usr/bin/env node

/**
 * LinkVerse Connection Issue Troubleshooter
 * Fixes common connection closure issues (code 1006)
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🔧 LinkVerse Connection Issue Troubleshooter');
console.log('===============================================\n');

// Helper function to run commands safely
function runCommand(command, description) {
  console.log(`📋 ${description}...`);
  try {
    const output = execSync(command, { encoding: 'utf8', stdio: 'pipe' });
    console.log(`✅ ${description} completed`);
    return output;
  } catch (error) {
    console.log(`❌ ${description} failed: ${error.message}`);
    return null;
  }
}

// Helper function to check file existence
function checkFile(filePath, description) {
  console.log(`📁 Checking ${description}...`);
  if (fs.existsSync(filePath)) {
    console.log(`✅ ${description} exists`);
    return true;
  } else {
    console.log(`❌ ${description} missing`);
    return false;
  }
}

async function troubleshootConnection() {
  console.log('🔍 Step 1: Checking project structure...\n');
  
  // Check critical files
  const criticalFiles = [
    { path: 'package.json', desc: 'Package configuration' },
    { path: 'app.json', desc: 'Expo configuration' },
    { path: 'metro.config.js', desc: 'Metro bundler configuration' },
    { path: 'app/globals.css', desc: 'Global CSS file' },
    { path: 'app/_layout.tsx', desc: 'Root layout' }
  ];

  let allFilesExist = true;
  criticalFiles.forEach(file => {
    if (!checkFile(file.path, file.desc)) {
      allFilesExist = false;
    }
  });

  if (!allFilesExist) {
    console.log('\n❌ Missing critical files detected. Please restore missing files.\n');
    return;
  }

  console.log('\n🧹 Step 2: Cleaning development environment...\n');
  
  // Clear Metro cache
  runCommand('npx expo start --clear', 'Clearing Metro cache');
  
  // Kill any existing Metro processes
  console.log('🔄 Killing existing Metro processes...');
  try {
    if (process.platform === 'win32') {
      execSync('taskkill /f /im node.exe 2>nul || echo "No Metro processes found"', { stdio: 'inherit' });
    } else {
      execSync('pkill -f "expo start" || echo "No Metro processes found"', { stdio: 'inherit' });
    }
    console.log('✅ Metro processes cleared');
  } catch (error) {
    console.log('ℹ️ No Metro processes to kill');
  }

  console.log('\n📱 Step 3: Checking device connection...\n');
  
  // Check ADB connection
  const adbDevices = runCommand('adb devices', 'Checking ADB devices');
  if (adbDevices && adbDevices.includes('device')) {
    console.log('✅ Android device/emulator connected');
  } else {
    console.log('⚠️ No Android devices found. Please ensure:');
    console.log('   - USB debugging is enabled');
    console.log('   - Device is connected or emulator is running');
    console.log('   - ADB drivers are installed');
  }

  console.log('\n🔧 Step 4: Fixing common configuration issues...\n');
  
  // Check and fix metro.config.js
  try {
    const metroConfig = fs.readFileSync('metro.config.js', 'utf8');
    if (metroConfig.includes('./app/global.css')) {
      console.log('🔧 Fixing metro.config.js CSS path...');
      const fixedConfig = metroConfig.replace('./app/global.css', './app/globals.css');
      fs.writeFileSync('metro.config.js', fixedConfig);
      console.log('✅ Metro config fixed');
    } else {
      console.log('✅ Metro config is correct');
    }
  } catch (error) {
    console.log('❌ Could not check metro.config.js');
  }

  console.log('\n🚀 Step 5: Recommended next steps...\n');
  
  console.log('1. Restart your development server:');
  console.log('   npx expo start --clear');
  console.log('');
  console.log('2. If using physical device, ensure:');
  console.log('   - Same WiFi network as development machine');
  console.log('   - Firewall allows Expo connections');
  console.log('');
  console.log('3. If using emulator:');
  console.log('   - Restart the emulator');
  console.log('   - Use "npx expo run:android" for direct installation');
  console.log('');
  console.log('4. Alternative connection methods:');
  console.log('   - Use tunnel mode: npx expo start --tunnel');
  console.log('   - Use localhost: npx expo start --localhost');
  console.log('');
  console.log('5. If issues persist:');
  console.log('   - Check Windows Defender/Antivirus settings');
  console.log('   - Verify port 8081 is not blocked');
  console.log('   - Try different USB port/cable');

  console.log('\n📊 Step 6: System diagnostics...\n');
  
  // Check Node version
  runCommand('node --version', 'Checking Node.js version');
  
  // Check Expo CLI version
  runCommand('npx expo --version', 'Checking Expo CLI version');
  
  // Check React Native version
  try {
    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    console.log(`📋 React Native version: ${packageJson.dependencies['react-native']}`);
    console.log(`📋 Expo SDK version: ${packageJson.dependencies['expo']}`);
  } catch (error) {
    console.log('❌ Could not read package.json versions');
  }

  console.log('\n✨ Troubleshooting complete!');
  console.log('If connection issues persist, try the recommended steps above.');
}

// Run the troubleshooter
troubleshootConnection().catch(console.error);