# LinkVerse Share Sheet Integration

This document explains how to set up and test the Android share sheet functionality in your LinkVerse app.

## 🎯 What's Been Implemented

Your LinkVerse app now supports being a share target on Android devices. When users share links from other apps (like YouTube, Chrome, etc.), LinkVerse will appear in the share sheet and automatically save the shared links.

## 📁 Files Modified/Created

### 1. Configuration Files
- **`app.json`** - Added Android intent filters for share functionality
- **`package.json`** - Updated dependencies

### 2. New Files Created
- **`app/share.tsx`** - Main share handler screen
- **`utils/shareHandler.ts`** - Utility functions for processing shared content
- **`SHARE_SETUP.md`** - This documentation file

### 3. Modified Files
- **`app/_layout.tsx`** - Added deep linking support for share intents
- **`app/(tabs)/index.tsx`** - Added test button for share functionality

## 🔧 Key Features

### Automatic Link Processing
- **URL Extraction**: Automatically extracts URLs from shared text
- **Preview Generation**: Fetches link previews using Microlink API
- **Auto-Categorization**: Intelligently categorizes links based on domain and content
- **Auto-Save**: Saves links without user interaction

### Smart Categorization
The app automatically categorizes shared links:
- 🎥 **Video**: YouTube, Vimeo, Twitch
- 💻 **Development**: GitHub, StackOverflow
- 📰 **News**: News websites, BBC, CNN
- 🎨 **Design**: Dribbble, Behance
- 💼 **Business**: LinkedIn
- 📚 **Education**: Coursera, Udemy
- 🎭 **Entertainment**: Netflix, Spotify
- 🏥 **Health**: Health-related content
- ⚡ **Technology**: Tech-related content
- 📌 **Other**: Default category

## 🚀 How to Test

### Method 1: Using the Test Button
1. Run your app: `npm start` or `expo start`
2. Navigate to the home screen
3. Tap the green "🔗 Test Share" button
4. This will simulate sharing a YouTube link and show the share processing screen

### Method 2: Real Share Testing (Android Device/Emulator)
1. Build and install the app on an Android device or emulator
2. Open any app with shareable links (YouTube, Chrome, etc.)
3. Share a link and look for "LinkVerse" in the share sheet
4. Tap LinkVerse to automatically save the link

### Method 3: Deep Link Testing
You can test the share functionality using ADB commands:

```bash
# Test with a YouTube link
adb shell am start \
  -W -a android.intent.action.SEND \
  -t "text/plain" \
  --es android.intent.extra.TEXT "https://www.youtube.com/watch?v=dQw4w9WgXcQ" \
  com.yourpackage.linkverse

# Test with a GitHub link
adb shell am start \
  -W -a android.intent.action.SEND \
  -t "text/plain" \
  --es android.intent.extra.TEXT "https://github.com/facebook/react" \
  com.yourpackage.linkverse
```

## 📱 User Experience Flow

1. **User shares a link** from another app (e.g., YouTube)
2. **LinkVerse appears** in the Android share sheet
3. **User taps LinkVerse** - app opens automatically
4. **Processing screen** shows while analyzing the link
5. **Auto-categorization** happens based on the link content
6. **Link is saved** automatically to the user's collection
7. **Success screen** shows with link preview and options to:
   - View all saved links
   - Add another link manually

## 🔧 Android Manifest Configuration

The app.json includes these intent filters:

```json
"intentFilters": [
  {
    "action": "android.intent.action.SEND",
    "category": ["android.intent.category.DEFAULT"],
    "data": [
      {
        "mimeType": "text/plain"
      }
    ]
  },
  {
    "action": "android.intent.action.SEND",
    "category": ["android.intent.category.DEFAULT"],
    "data": [
      {
        "mimeType": "text/*"
      }
    ]
  }
]
```

## 🛠️ Technical Implementation

### Share Handler (`app/share.tsx`)
- Processes incoming shared content
- Extracts URLs from text
- Fetches link previews
- Auto-categorizes content
- Saves to local storage
- Provides user feedback

### Utility Functions (`utils/shareHandler.ts`)
- `getSharedContent()`: Extracts shared content from deep links
- `extractUrlFromText()`: Finds URLs in text using regex
- `isValidUrl()`: Validates URL format

### Deep Link Handling (`app/_layout.tsx`)
- Listens for incoming share intents
- Routes to share handler screen
- Passes shared content as parameters

## 🎨 UI/UX Features

### Processing State
- Loading spinner with "Processing Shared Link" message
- Shows the URL being processed
- Smooth animations and transitions

### Success State
- Checkmark icon with success message
- Link preview with favicon, title, and description
- Action buttons for next steps

### Error Handling
- Clear error messages for various failure scenarios
- Fallback options when link processing fails
- Graceful degradation

## 📋 Next Steps for Production

1. **Test on Real Devices**: Test the share functionality on various Android devices
2. **Handle Edge Cases**: Add more robust error handling for malformed URLs
3. **Optimize Performance**: Cache frequently accessed data
4. **Add Analytics**: Track share usage and popular domains
5. **Enhance Categories**: Add more sophisticated categorization logic
6. **User Preferences**: Allow users to customize auto-categorization rules

## 🐛 Troubleshooting

### Share Sheet Not Appearing
- Ensure the app is properly installed on the device
- Check that intent filters are correctly configured in app.json
- Verify the app package name matches your configuration

### Links Not Processing
- Check internet connectivity for preview fetching
- Verify the Microlink API is accessible
- Check console logs for error messages

### App Not Opening from Share
- Ensure deep linking is properly configured
- Check that the URL scheme matches your app configuration
- Verify the share handler screen is properly registered in the router

## 📞 Support

If you encounter any issues with the share functionality, check:
1. Console logs for error messages
2. Network connectivity for preview fetching
3. App permissions for file system access
4. Android version compatibility

The share functionality has been designed to work seamlessly with your existing LinkVerse app architecture and provides a smooth user experience for saving shared links.