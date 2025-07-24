# Getting SHA-1 Certificate Fingerprint for Android - LinkVerse

## Prerequisites

Make sure you have:
- Android Studio installed
- Java Development Kit (JDK) installed
- Your LinkVerse project set up

## Method 1: Using Gradle (Recommended for React Native/Expo)

### Step 1: Open Terminal/Command Prompt

Navigate to your LinkVerse project root directory:

```bash
cd /path/to/your/linkverse-project
```

### Step 2: Navigate to Android Directory

```bash
cd android
```

### Step 3: Run Gradle Signing Report

**On macOS/Linux:**
```bash
./gradlew signingReport
```

**On Windows:**
```bash
gradlew.bat signingReport
```

### Step 4: Find Your SHA-1 Fingerprint

Look for output similar to this:

```
Variant: debug
Config: debug
Store: /Users/yourname/.android/debug.keystore
Alias: AndroidDebugKey
MD5: XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX
SHA1: XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX
SHA-256: XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX
```

**Copy the SHA1 value** - this is what you need for Google Sign-In setup.

## Method 2: Using Keytool (Direct Certificate Access)

### For Debug Certificate (Development)

**On macOS/Linux:**
```bash
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android
```

**On Windows:**
```bash
keytool -list -v -keystore %USERPROFILE%\.android\debug.keystore -alias androiddebugkey -storepass android -keypass android
```

### For Release Certificate (Production)

If you have your own release keystore:

```bash
keytool -list -v -keystore /path/to/your/release-key.keystore -alias your-key-alias
```

You'll be prompted for the keystore password.

## Method 3: Using Android Studio

### Step 1: Open Android Studio

1. Open Android Studio
2. Open your LinkVerse project (select the `android` folder)

### Step 2: Access Gradle Panel

1. Look for the "Gradle" tab on the right side of Android Studio
2. If not visible, go to `View` → `Tool Windows` → `Gradle`

### Step 3: Run Signing Report

1. In the Gradle panel, expand your project
2. Navigate to: `Tasks` → `android` → `signingReport`
3. Double-click on `signingReport`
4. Check the "Run" tab at the bottom for the output

## Method 4: Using Expo CLI (For Expo Managed Projects)

If you're using Expo managed workflow:

```bash
# Install Expo CLI if not already installed
npm install -g @expo/cli

# Get credentials
expo credentials:manager -p android

# Or with newer EAS CLI
npm install -g @expo/eas-cli
eas credentials -p android
```

## For Release APK (Production)

### Important: Debug SHA-1 ≠ Release SHA-1

The debug variant SHA-1 fingerprint will **NOT** work with release APKs. You need different fingerprints for:
- **Debug builds** (development/testing)
- **Release builds** (production/Play Store)

### Getting Release SHA-1 Fingerprint

#### Option 1: If you have your own release keystore

```bash
keytool -list -v -keystore /path/to/your/release.keystore -alias your-release-alias
```

#### Option 2: Using Gradle for release variant

```bash
cd android
./gradlew signingReport
```

Look for the **"release"** variant instead of debug:

```
Variant: release
Config: release
Store: /path/to/release.keystore
Alias: your-release-key
SHA1: [YOUR_RELEASE_SHA1_HERE]
```

#### Option 3: If using EAS Build (Expo)

```bash
# Build release version
eas build --platform android --profile production

# Get release credentials
eas credentials -p android
```

#### Option 4: Extract from existing APK

If you already have a release APK:

```bash
# Extract certificate from APK
unzip -j app-release.apk META-INF/CERT.RSA

# Get fingerprint from certificate
keytool -printcert -file CERT.RSA
```

### Setting up Google Console for Both

In Google Cloud Console, you need to add **BOTH** fingerprints:

1. **Debug SHA-1** - for development/testing
2. **Release SHA-1** - for production APK

### Example Configuration:

```
Package name: com.save.linkverse

Debug SHA-1: A1:B2:C3:... (for development)
Release SHA-1: X1:Y2:Z3:... (for production)
```

## Important Notes for Release

- **Never use debug certificate for production**
- **Keep your release keystore secure and backed up**
- **Use the same release keystore for all app updates**
- **Add both debug and release SHA-1 to Google Console**

## Setting up Google Sign-In

Once you have your SHA-1 fingerprint:

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable Google+ API
4. Go to Credentials > Create Credentials > OAuth 2.0 Client IDs
5. Select "Android" as application type
6. Enter your package name (from app.json): `com.save.linkverse`
7. Enter your SHA-1 certificate fingerprint
8. Save and copy the Client ID

## Adding Google Sign-In to Your App

### 1. Install required packages

```bash
npm install @react-native-google-signin/google-signin
```

### 2. Configure in your app

Add to your `app.json`:

```json
{
  "expo": {
    "android": {
      "googleServicesFile": "./google-services.json"
    }
  }
}
```

### 3. Update Supabase configuration

In your Supabase dashboard:
1. Go to Authentication > Providers > Google
2. Enable Google provider
3. Add your Google Client ID and Client Secret
4. Set redirect URL to your Supabase auth callback

## Common Issues and Solutions

### Issue: "Debug certificate expired"
**Solution**: Delete the debug keystore and let it regenerate
```bash
rm ~/.android/debug.keystore
```

### Issue: "SHA-1 fingerprint not working"
**Solution**: Make sure you're using the correct certificate (debug vs release)

### Issue: "Package name mismatch"
**Solution**: Ensure the package name in Google Console matches your app.json

## Testing Your Setup

1. Build your app with the correct certificate
2. Try to sign in with Google
3. Check Supabase logs for any authentication errors
4. Verify the user appears in your Supabase auth dashboard

## Security Notes

- Never commit your release keystore to version control
- Keep your SHA-1 fingerprints secure
- Use different certificates for debug and release builds
- Regularly rotate your signing certificates for production apps