# Connection Closure Troubleshooting Guide (Error Code 1006)

## 🚨 Issue Description
**Error**: `Connection closed to device='I2401 - 15 - API 35' for app='com.save.linkverse' with code='1006' and reason=''`

**Error Code 1006**: WebSocket connection closed abnormally (no close frame received)

## 🔧 Immediate Fixes Applied

### 1. Fixed Metro Configuration
- **Issue**: [`metro.config.js`](metro.config.js) was referencing incorrect CSS path
- **Fix**: Changed `'./app/global.css'` → `'./app/globals.css'`
- **Impact**: Prevents build failures that can cause connection drops

### 2. Added Connection Troubleshooter
- **Script**: [`scripts/fix-connection-issues.js`](scripts/fix-connection-issues.js)
- **Usage**: `npm run fix:connection`
- **Features**: Automated diagnosis and fixes for common connection issues

## 🚀 Quick Resolution Steps

### Step 1: Run the Automated Troubleshooter
```bash
npm run fix:connection
```

### Step 2: Clear Development Environment
```bash
# Clear Metro cache
npx expo start --clear

# Alternative: Reset cache completely
npx expo start --reset-cache
```

### Step 3: Restart Development Server
```bash
# Kill any existing processes first
# Windows:
taskkill /f /im node.exe

# Then start fresh
npx expo start --clear
```

### Step 4: Check Device Connection
```bash
# Verify ADB connection
adb devices

# Should show your device as "device" (not "unauthorized")
```

## 🔍 Root Causes & Solutions

### 1. Network Connectivity Issues
**Symptoms**: Intermittent disconnections, slow loading
**Solutions**:
- Ensure device and development machine are on same WiFi network
- Use tunnel mode: `npx expo start --tunnel`
- Try localhost mode: `npx expo start --localhost`

### 2. Firewall/Antivirus Interference
**Symptoms**: Connection drops, port blocking
**Solutions**:
- Add exception for port 8081 in Windows Defender
- Temporarily disable antivirus during development
- Check corporate firewall settings

### 3. USB Connection Issues (Physical Device)
**Symptoms**: Device not recognized, frequent disconnections
**Solutions**:
- Try different USB cable/port
- Enable USB debugging in Developer Options
- Install/update ADB drivers

### 4. Emulator Issues
**Symptoms**: Emulator crashes, connection timeouts
**Solutions**:
- Restart Android emulator
- Increase emulator RAM allocation
- Use `npx expo run:android` for direct installation

### 5. Metro Bundler Problems
**Symptoms**: Build failures, module resolution errors
**Solutions**:
- Clear Metro cache: `npx expo start --clear`
- Delete node_modules and reinstall: `rm -rf node_modules && npm install`
- Check for conflicting processes on port 8081

## 📱 Device-Specific Solutions

### Android Physical Device
1. **Enable Developer Options**:
   - Go to Settings → About Phone
   - Tap "Build Number" 7 times
   - Go back to Settings → Developer Options
   - Enable "USB Debugging"

2. **Check USB Connection**:
   ```bash
   adb devices
   # Should show: [device_id] device
   ```

3. **Network Configuration**:
   - Connect to same WiFi as development machine
   - Disable mobile data during development
   - Check if corporate network blocks required ports

### Android Emulator
1. **Restart Emulator**:
   - Close emulator completely
   - Start fresh from Android Studio/AVD Manager

2. **Increase Resources**:
   - Allocate more RAM (4GB+ recommended)
   - Enable hardware acceleration
   - Use x86_64 system image if available

3. **Alternative Connection**:
   ```bash
   # Direct installation bypasses connection issues
   npx expo run:android
   ```

## 🛠️ Advanced Troubleshooting

### Check Port Availability
```bash
# Windows
netstat -an | findstr :8081

# Should show Metro bundler listening on port 8081
```

### Monitor Connection Status
```bash
# Check device connectivity
adb shell ping -c 3 [your_development_machine_ip]
```

### Debug Network Issues
```bash
# Test with tunnel mode (bypasses local network issues)
npx expo start --tunnel

# Test with localhost (for emulator)
npx expo start --localhost
```

### Verify App Installation
```bash
# Check if app is installed on device
adb shell pm list packages | grep com.save.linkverse

# Uninstall and reinstall if corrupted
adb uninstall com.save.linkverse
npx expo run:android
```

## 🔄 Recovery Procedures

### If Connection Keeps Dropping
1. **Use Development Build**:
   ```bash
   eas build --profile development --platform android
   ```

2. **Install Development Build**:
   ```bash
   adb install path/to/development.apk
   ```

3. **Connect via QR Code**:
   - Scan QR code from Expo Dev Tools
   - Bypasses USB connection issues

### If Metro Bundler Fails
1. **Complete Reset**:
   ```bash
   rm -rf node_modules
   npm install
   npx expo install --fix
   npx expo start --clear
   ```

2. **Check Dependencies**:
   ```bash
   npm audit fix
   npx expo doctor
   ```

## 📊 Monitoring & Prevention

### Regular Maintenance
- Run `npm run fix:connection` weekly
- Keep Expo CLI updated: `npm install -g @expo/eas-cli@latest`
- Monitor device storage (low storage can cause connection issues)

### Connection Health Checks
```bash
# Test share functionality
npm run test:share

# Check system status
node -e "console.log('System check:', new Date())"
```

## 🆘 Emergency Fallback

If all else fails, use the emergency fallback mode:

1. **Disable Enhanced Share Handler** in [`app/_layout.tsx`](app/_layout.tsx:11):
   ```typescript
   // Comment out the enhanced handler initialization
   // await enhancedShareHandler.initialize();
   ```

2. **Use Basic Development Server**:
   ```bash
   npx expo start --dev-client
   ```

3. **Direct APK Installation**:
   ```bash
   npx expo run:android --device
   ```

## 📞 Getting Help

1. **Check Console Output**: Most connection issues show detailed error messages
2. **Run Diagnostics**: Use `npm run fix:connection` for automated diagnosis
3. **Test Incrementally**: Start with basic connection, then add features
4. **Use Fallback Modes**: The system is designed to work even with connection issues

## ✅ Success Indicators

Connection is stable when you see:
- ✅ Metro bundler running on port 8081
- ✅ Device shows as "device" in `adb devices`
- ✅ App loads without timeout errors
- ✅ Hot reload works consistently
- ✅ No frequent reconnection messages

The LinkVerse app is designed to be resilient to connection issues, with multiple fallback mechanisms to ensure functionality even during network instability.