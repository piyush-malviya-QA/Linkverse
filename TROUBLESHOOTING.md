# LinkVerse Hybrid Share System - Troubleshooting Guide

## 🚨 Common Issues & Solutions

### Metro Bundler Import Issues

**Problem**: `Unable to resolve module 'constants/icons'`

**Solutions**:
1. **Clear Metro Cache**:
   ```bash
   npx expo start --clear
   ```

2. **Reset Metro Cache**:
   ```bash
   npx expo start --reset-cache
   ```

3. **Clean Install**:
   ```bash
   rm -rf node_modules
   npm install
   npx expo start --clear
   ```

4. **Check TypeScript Configuration**:
   Ensure `tsconfig.json` has proper path mapping:
   ```json
   {
     "compilerOptions": {
       "baseUrl": ".",
       "paths": {
         "@/*": ["./*"]
       }
     }
   }
   ```

### Share Functionality Issues

**Problem**: Share not working after implementation

**Solutions**:
1. **Check Dependencies**:
   ```bash
   # Install required packages
   npm install expo-notifications expo-task-manager expo-background-fetch expo-device
   ```

2. **Rebuild Development Client**:
   ```bash
   eas build --profile development --platform android
   ```

3. **Test Fallback Mode**:
   The system works without new packages - test basic functionality first

### Background Processing Not Working

**Problem**: Background processing not available

**Expected Behavior**: System automatically falls back to foreground processing

**Check**:
```javascript
import { enhancedShareHandler } from './utils/enhancedShareHandler';

// Check system status
const stats = enhancedShareHandler.getProcessingStats();
console.log('Background available:', stats.background.isBackgroundAvailable);
```

### Notification Issues

**Problem**: Notifications not showing

**Solutions**:
1. **Check Permissions**:
   - Ensure notification permissions are granted
   - Check device notification settings

2. **Test on Physical Device**:
   - Notifications work better on real devices
   - Emulator may have limitations

3. **Check Notification Channels** (Android):
   - Verify channels are created properly
   - Check device notification channel settings

### ADB Testing Issues

**Problem**: ADB commands not working

**Solutions**:
1. **Check ADB Installation**:
   ```bash
   adb version
   ```

2. **Check Device Connection**:
   ```bash
   adb devices
   ```

3. **Check App Installation**:
   ```bash
   adb shell pm list packages | grep com.save.linkverse
   ```

4. **Enable USB Debugging**:
   - Go to Settings > Developer Options
   - Enable USB Debugging

### Build Issues

**Problem**: EAS build failing

**Solutions**:
1. **Check EAS CLI Version**:
   ```bash
   npm install -g @expo/eas-cli@latest
   ```

2. **Login to EAS**:
   ```bash
   eas login
   ```

3. **Check Project Configuration**:
   - Verify `app.json` is valid
   - Check `eas.json` configuration

4. **Clear Build Cache**:
   ```bash
   eas build --clear-cache --profile development --platform android
   ```

## 🔧 Debug Commands

### Check System Status
```bash
# Test share functionality
npm run test:share single youtube

# Check processing stats
node -e "
const { enhancedShareHandler } = require('./utils/enhancedShareHandler');
enhancedShareHandler.initialize().then(() => {
  console.log(enhancedShareHandler.getProcessingStats());
});
"
```

### Monitor Queue
```bash
# Check queue status
node -e "
const { shareQueue } = require('./utils/shareQueue');
console.log('Queue status:', shareQueue.getQueueStatus());
console.log('Queue length:', shareQueue.getQueueLength());
"
```

### Test Notifications
```bash
# Test notification system
node -e "
const { notificationManager } = require('./utils/notificationManager');
notificationManager.initialize().then(() => {
  console.log('Notification manager initialized');
});
"
```

## 📱 Device-Specific Issues

### Android
- **Battery Optimization**: Disable battery optimization for LinkVerse
- **Background App Limits**: Check background app restrictions
- **Notification Settings**: Verify notification channels are enabled

### Emulator
- **Limited Notifications**: Use physical device for full notification testing
- **Background Tasks**: May not work properly in emulator
- **Share Sheet**: Limited share sheet functionality

## 🆘 Emergency Fallback

If the hybrid system causes issues, you can temporarily disable it:

1. **Comment out enhanced handler in `app/_layout.tsx`**:
   ```typescript
   // const result = await enhancedShareHandler.processShare(sharedContent as string);
   ```

2. **Use original share handler**:
   ```typescript
   // Navigate directly to share screen
   router.push({
     pathname: '/share' as any,
     params: { text: sharedContent as string }
   });
   ```

## 📞 Getting Help

1. **Check Console Logs**: Most issues show detailed error messages
2. **Test Step by Step**: Use the testing scripts to isolate issues
3. **Verify Prerequisites**: Ensure all dependencies and permissions are correct
4. **Use Fallback Mode**: The system is designed to work even with missing packages

The hybrid share system is designed to be robust and fault-tolerant. Most issues are related to setup or permissions rather than the core implementation.