# Linkverse - Smart Link Management App

This is a React Native [Expo](https://expo.dev) app for managing and organizing your links with smart categorization.

## Features

- **Smart Categorization**: Automatically categorizes links based on domain, URL patterns, and content
- **Link Analysis**: Extracts title, description, and preview images from URLs
- **Search & Filter**: Search links by title/description and filter by categories
- **Favorites**: Mark important links as favorites
- **Share Integration**: Share links from other apps directly into Linkverse
- **Clean UI**: Modern, intuitive interface with grid/list view options

## Smart Categorization System

The app automatically categorizes links into the following categories:

- **Social Media**: Facebook, Instagram, Twitter, LinkedIn, etc.
- **Technology**: GitHub, Stack Overflow, dev blogs, documentation
- **News**: CNN, BBC, Reuters, news websites
- **Education**: Coursera, Udemy, educational content
- **Entertainment**: Netflix, YouTube, streaming services
- **Business**: Forbes, Bloomberg, business resources
- **Design**: Dribbble, Behance, design tools
- **Shopping**: Amazon, eBay, e-commerce sites
- **Tools & Utilities**: Productivity tools, SaaS platforms
- **Reference**: Wikipedia, dictionaries, reference materials
- **General**: Default category for uncategorized links

The categorization works by analyzing:
1. Domain patterns (most reliable)
2. URL path keywords
3. Page title and description content
4. Special content type detection (videos, documentation, blogs)

## Project Structure

```
app/
├── (tabs)/              # Tab-based navigation screens
│   ├── index.tsx        # Home screen with link grid/list
│   ├── addlink.tsx      # Add new link screen
│   ├── searchscreen.tsx # Search and filter screen
│   └── profile.tsx      # User profile screen
├── links/
│   └── [id].tsx         # Individual link detail screen
└── auth/                # Authentication (if needed)

utils/
├── linkCategorization.ts # Smart categorization logic
├── idGenerator.ts       # Unique ID generation
├── shareHandler.ts      # Share functionality
└── userAgentManager.ts  # User agent management

interfaces/
└── interfaces.d.ts     # TypeScript interfaces

components/             # Reusable UI components
constants/             # App constants (icons, images)
```

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Environment Variables

Create a `.env` file (or set these in your Expo environment) before running the app:

```bash
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key
EXPO_PUBLIC_LINKPREVIEW_API_KEY=your_linkpreview_api_key
```

If either key is missing, the app falls back to local behavior:
- Missing `EXPO_PUBLIC_GEMINI_API_KEY`: AI categorization falls back to local heuristic classification.
- Missing `EXPO_PUBLIC_LINKPREVIEW_API_KEY`: Link preview uses Microlink/HTML scraping fallbacks.

## Development Notes

### Customizing Categorization

To modify or extend the categorization system, edit `utils/linkCategorization.ts`:

```typescript
// Add new categories
export const CATEGORIES: Category[] = [
  {
    id: 'your-category',
    name: 'Your Category',
    icon: 'icon-name',
    domains: ['example.com'],
    keywords: ['keyword1', 'keyword2']
  }
  // ... existing categories
];

// Use the categorization function
import { categorizeLink } from '../utils/linkCategorization';
const category = categorizeLink(url, title, description);
```

### Data Storage

Links are stored locally using Expo FileSystem in JSON format at:
`FileSystem.documentDirectory + 'links.json'`

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Android Production Key Generation & APK Build

1. Generate a release keystore:

```bash
cd android/app
keytool -genkeypair -v -storetype PKCS12 -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

2. Set signing values in `android/gradle.properties` (or your CI secrets):

```properties
MYAPP_UPLOAD_STORE_FILE=app/upload-keystore.jks
MYAPP_UPLOAD_KEY_ALIAS=upload
MYAPP_UPLOAD_STORE_PASSWORD=your_store_password
MYAPP_UPLOAD_KEY_PASSWORD=your_key_password
```

3. Build release APK:

```bash
cd android
./gradlew assembleRelease
```

Output APK:
`android/app/build/outputs/apk/release/app-release.apk`

