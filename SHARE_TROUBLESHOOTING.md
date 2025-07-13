# Share Functionality Troubleshooting Guide

This guide helps diagnose and fix issues with the LinkVerse app's share functionality.

## Common Issues and Solutions

### 1. Shared Links Not Appearing in Home Screen

**Symptoms:**
- Links are shared to the app but don't show up in the home screen list
- No visual feedback that sharing worked

**Possible Causes & Solutions:**

#### A. File System Issues
```bash
# Check if links.json exists and has correct permissions
ls -la $(expo-cli config --json | jq -r '.exp.slug')/documents/links.json
```

**Solution:** The app automatically creates the file, but ensure the app has write permissions.

#### B. Array Ordering Issues
The home screen was previously reversing the links array, causing display issues.

**Fixed in:** `app/(tabs)/index.tsx` - Removed `.reverse()` call since links are already stored newest-first.

#### C. Automatic Refresh Not Working
**Solution:** Added automatic file monitoring in home screen:
- Checks for file changes every 2 seconds when screen is focused
- Updates display when new links are detected

### 2. No Notifications Appearing

**Symptoms:**
- No notifications when links are processed
- Silent sharing with no feedback

**Solutions:**

#### A. Check Notification Permissions
```javascript
// In your app, check permissions status
import * as Notifications from 'expo-notifications';

const checkPermissions = async () => {
  const { status } = await Notifications.getPermissionsAsync();
  console.log('Notification permission status:', status);
  
  if (status !== 'granted') {
    const { status: newStatus } = await Notifications.requestPermissionsAsync();
    console.log('New permission status:', newStatus);
  }
};
```

#### B. Platform-Specific Issues
- **Android:** Ensure notification channels are properly configured
- **iOS:** Check that notifications are enabled in device settings
- **Web:** Notifications are not supported on web platform

#### C. Notification Manager Initialization
**Fixed:** Updated notification manager to continue working even without permissions, with graceful fallbacks.

### 3. Fields Not Clearing After Analysis

**Symptoms:**
- Share screen shows previous link data after processing
- State persists between shares

**Solution:** Added state clearing in share screen handlers:
```javascript
const handleViewSavedLinks = () => {
    // Clear all state
    setSharedUrl('');
    setPreviewData(null);
    setIsSaved(false);
    setError('');
    setIsProcessing(false);
    
    router.replace('/(tabs)');
};
```

## Debugging Steps

### 1. Enable Debug Logging
Add this to your app's main component:
```javascript
// Enable detailed logging
console.log('Enhanced share handler stats:', enhancedShareHandler.getProcessingStats());
```

### 2. Test Share Functionality
Run the test script:
```bash
node scripts/test-share-functionality.js
```

### 3. Check File System
Verify the links.json file:
```javascript
import * as FileSystem from 'expo-file-system';

const debugFileSystem = async () => {
  const fileUri = FileSystem.documentDirectory + 'links.json';
  const fileInfo = await FileSystem.getInfoAsync(fileUri);
  console.log('File info:', fileInfo);
  
  if (fileInfo.exists) {
    const content = await FileSystem.readAsStringAsync(fileUri);
    console.log('File content:', JSON.parse(content));
  }
};
```

### 4. Monitor Share Queue
Check the share queue status:
```javascript
import { shareQueue } from './utils/shareQueue';

const checkQueue = () => {
  console.log('Queue status:', shareQueue.getQueueStatus());
  console.log('Queue length:', shareQueue.getQueueLength());
};
```

## Testing Share Functionality

### Manual Testing
1. Share a link from another app (browser, social media, etc.)
2. Select LinkVerse as the target app
3. Verify the link appears in the processing screen
4. Check that the link appears in the home screen after processing
5. Verify notifications appear (if permissions granted)

### Automated Testing
Use the provided test script:
```bash
cd your-project-directory
node scripts/test-share-functionality.js
```

## Performance Optimization

### 1. Reduce File System Polling
The home screen checks for file changes every 2 seconds. For better performance:
```javascript
// Increase interval if needed
refreshIntervalRef.current = setInterval(checkForUpdates, 5000); // 5 seconds
```

### 2. Limit Queue Processing
Adjust processing delays in shareQueue.ts:
```javascript
private processingDelay = 2000; // Increase to 2 seconds between items
```

## Common Error Messages

### "No valid URL found in shared content"
- **Cause:** The shared text doesn't contain a recognizable URL
- **Solution:** Improve URL extraction in `utils/shareHandler.ts`

### "Failed to save link"
- **Cause:** File system write permissions or storage issues
- **Solution:** Check app permissions and available storage

### "Notification permissions not granted"
- **Cause:** User denied notification permissions
- **Solution:** App continues to work, but without notifications

## Best Practices

1. **Always handle errors gracefully** - Don't let sharing failures crash the app
2. **Provide visual feedback** - Show processing states and results
3. **Clear state between shares** - Reset all form fields and states
4. **Monitor file changes** - Keep the UI updated when new links are added
5. **Test on real devices** - Sharing works differently on physical devices vs simulators

## Support

If issues persist:
1. Check the app logs for detailed error messages
2. Verify all dependencies are properly installed
3. Test on a physical device (sharing may not work properly in simulators)
4. Ensure the app has proper permissions for file system and notifications