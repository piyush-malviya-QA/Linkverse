# LinkVerse Hybrid Share System Setup Guide

This guide explains how to set up and use the enhanced hybrid share functionality with Expo Development Client and EAS.

## 🚀 Overview

The hybrid share system provides three processing strategies:

1. **Background Processing** - Silent processing with notifications (Best UX)
2. **Foreground Processing** - Immediate processing with UI feedback
3. **Lightweight Processing** - Minimal UI interruption with notification updates

## 📦 Installation

### 1. Install Dependencies

```bash
npm install expo-notifications expo-task-manager expo-background-fetch expo-device
```

### 2. Build Development Client

```bash
# Install EAS CLI if not already installed
npm install -g @expo/eas-cli

# Build development client for Android
eas build --profile development --platform android

# Install on device/emulator
# The build will provide download link or you can use:
# eas build:run -p android
```

## 🔧 Configuration

### App Configuration (app.json)
```json
{
  "android": {
    "permissions": [
      "android.permission.RECEIVE_BOOT_COMPLETED",
      "android.permission.WAKE_LOCK",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.POST_NOTIFICATIONS",
      "android.permission.INTERNET",
      "android.permission.ACCESS_NETWORK_STATE"
    ],
    "intentFilters": [
      {
        "action": "android.intent.action.SEND",
        "category": ["android.intent.category.DEFAULT"],
        "data": [{"mimeType": "text/plain"}]
      }
    ]
  }
}
```

### EAS Build Configuration (eas.json)
```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": {
        "buildType": "apk",
        "gradleCommand": ":app:assembleDebug"
      }
    }
  }
}
```

## 🎯 How It Works

### Share Flow Decision Tree

```
User shares link → LinkVerse selected
                ↓
        Check app state & capabilities
                ↓
    ┌─────────────────────────────────┐
    │ App in Background/Inactive?     │
    └─────────────────────────────────┘
                ↓
        ┌─────────────┐    ┌─────────────┐
        │     YES     │    │     NO      │
        └─────────────┘    └─────────────┘
                ↓                  ↓
    Background available?   Background preferred?
                ↓                  ↓
        ┌─────────────┐    ┌─────────────┐
        │ Background  │    │ Foreground  │
        │ Processing  │    │ Processing  │
        └─────────────┘    └─────────────┘
                ↓                  ↓
        ┌─────────────┐    ┌─────────────┐
        │ Lightweight │    │   Show UI   │
        │ Processing  │    │  Feedback   │
        └─────────────┘    └─────────────┘
```

## 🔄 Processing Strategies

### 1. Background Processing (Optimal)
- **When**: App backgrounded + background tasks available
- **Behavior**: 
  - Silent processing
  - Progress notifications
  - Success/error notifications
  - No UI interruption
- **User Experience**: Seamless, non-intrusive

### 2. Foreground Processing
- **When**: App in foreground or background unavailable
- **Behavior**:
  - Queue-based processing
  - Real-time UI updates
  - Immediate feedback
- **User Experience**: Interactive with visual feedback

### 3. Lightweight Processing
- **When**: Background unavailable but app backgrounded
- **Behavior**:
  - Minimal notifications
  - Queue processing
  - Reduced UI interaction
- **User Experience**: Minimal interruption

## 📱 Features

### Multiple Share Handling
- **Queue System**: Handles multiple simultaneous shares
- **Sequential Processing**: Avoids API rate limits
- **Batch Notifications**: Aggregated feedback for multiple shares
- **Retry Logic**: Automatic retry for failed shares

### Smart Notifications
- **Processing**: "Processing link from domain.com..."
- **Success**: "Link saved successfully! ✅"
- **Error**: "Failed to process link ❌ - Tap to retry"
- **Queue**: "3 links are being processed in background"

### Auto-Categorization
Links are automatically categorized based on domain and content:
- 🎥 Video (YouTube, Vimeo, Twitch)
- 💻 Development (GitHub, StackOverflow)
- 📰 News (BBC, CNN, news sites)
- 🎨 Design (Dribbble, Behance)
- 💼 Business (LinkedIn)
- 📚 Education (Coursera, Udemy)
- 🎭 Entertainment (Netflix, Spotify)
- 🏥 Health (health-related content)
- ⚡ Technology (tech content)
- 📌 Other (default)

## 🧪 Testing

### 1. Development Testing
```bash
# Start development server
npm start

# Test with ADB (Android Debug Bridge)
adb shell am start \
  -W -a android.intent.action.SEND \
  -t "text/plain" \
  --es android.intent.extra.TEXT "https://www.youtube.com/watch?v=dQw4w9WgXcQ" \
  com.save.linkverse
```

### 2. Real Device Testing
1. Install development build on device
2. Share any link from another app
3. Select LinkVerse from share sheet
4. Observe processing strategy and notifications

### 3. Multiple Share Testing
```bash
# Test multiple shares quickly
for i in {1..3}; do
  adb shell am start \
    -W -a android.intent.action.SEND \
    -t "text/plain" \
    --es android.intent.extra.TEXT "https://example$i.com" \
    com.save.linkverse
  sleep 1
done
```

## 📊 Monitoring

### Processing Statistics
```typescript
import { enhancedShareHandler } from './utils/enhancedShareHandler';

// Get current stats
const stats = enhancedShareHandler.getProcessingStats();
console.log('Queue status:', stats.queue);
console.log('Background status:', stats.background);
console.log('App state:', stats.appState);
```

### Queue Status
- **Pending**: Items waiting to be processed
- **Processing**: Currently being processed
- **Completed**: Successfully processed
- **Failed**: Failed processing (with retry logic)

## 🔧 Customization

### Notification Channels (Android)
- **share-processing**: Default importance, purple light
- **share-success**: High importance, green light
- **share-error**: High importance, red light

### Processing Delays
- **Queue processing**: 1 second between items
- **Multiple shares**: 500ms delay between submissions
- **Retry attempts**: 3 maximum retries per item

### Cleanup
- **Queue cleanup**: Every 30 seconds
- **Old items**: Removed after 5 minutes
- **Notifications**: Auto-dismissed after processing

## 🚨 Troubleshooting

### Background Processing Not Working
1. Check device permissions for background activity
2. Verify background fetch is enabled
3. Ensure app is not battery optimized
4. Check notification permissions

### Notifications Not Appearing
1. Verify notification permissions granted
2. Check notification channels are created
3. Ensure device is not in Do Not Disturb mode
4. Test on physical device (emulator limitations)

### Share Sheet Not Showing App
1. Verify intent filters in app.json
2. Check app package name matches configuration
3. Ensure app is properly installed
4. Test with different content types

### Links Not Processing
1. Check internet connectivity
2. Verify Microlink API accessibility
3. Check console logs for errors
4. Test with different URL formats

## 📈 Performance Optimization

### API Rate Limiting
- Sequential processing prevents API overload
- User agent rotation for better reliability
- Retry logic with exponential backoff

### Memory Management
- Queue cleanup removes old items
- Notification dismissal prevents accumulation
- Background task cleanup on app termination

### Battery Optimization
- Minimal background processing
- Efficient notification handling
- Smart processing strategy selection

## 🔄 Migration from Basic Share

If upgrading from basic share functionality:

1. Install new dependencies
2. Update app.json permissions
3. Rebuild with development client
4. Test all share scenarios
5. Monitor processing statistics

## 📞 Support

For issues with the hybrid share system:

1. Check console logs for error messages
2. Verify all dependencies are installed
3. Test on physical device
4. Check notification and background permissions
5. Review processing statistics

The hybrid share system provides a robust, user-friendly experience for handling shared links with automatic processing, smart notifications, and multiple processing strategies based on app state and device capabilities.