# Setting Up Release Signing for LinkVerse Android

## Step 1: Create Release Keystore

Navigate to your android/app directory and create a release keystore:

```bash
cd android/app
keytool -genkey -v -keystore linkverse-release-key.keystore -alias linkverse-key -keyalg RSA -keysize 2048 -validity 10000
```

You'll be prompted for:
- Keystore password (remember this!)
- Key password (can be same as keystore password)
- Your name, organization, city, state, country

## Step 2: Create gradle.properties (Secure)

Create `android/gradle.properties` (if it doesn't exist) and add:

```properties
LINKVERSE_UPLOAD_STORE_FILE=linkverse-release-key.keystore
LINKVERSE_UPLOAD_KEY_ALIAS=linkverse-key
LINKVERSE_UPLOAD_STORE_PASSWORD=your_keystore_password
LINKVERSE_UPLOAD_KEY_PASSWORD=your_key_password
```

**Important**: Add `gradle.properties` to `.gitignore` to keep credentials secure!

## Step 3: Update build.gradle

Add this to your `android/app/build.gradle`:

```groovy
android {
    ...
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            if (project.hasProperty('LINKVERSE_UPLOAD_STORE_FILE')) {
                storeFile file(LINKVERSE_UPLOAD_STORE_FILE)
                storePassword LINKVERSE_UPLOAD_STORE_PASSWORD
                keyAlias LINKVERSE_UPLOAD_KEY_ALIAS
                keyPassword LINKVERSE_UPLOAD_KEY_PASSWORD
            }
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.release  // Changed from debug!
            minifyEnabled enableProguardInReleaseBuilds
            proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
        }
    }
}
```

## Step 4: Build and Get SHA-1

Now build your properly signed release APK:

```bash
cd android
./gradlew assembleRelease
```

Get the SHA-1 fingerprint:

```bash
./gradlew signingReport
```

Look for the "release" variant - it should now show your actual release certificate SHA-1.

## Step 5: Security Checklist

- [ ] Keep your keystore file secure and backed up
- [ ] Never commit keystore or gradle.properties to git
- [ ] Use the same keystore for all future app updates
- [ ] Store keystore password securely (password manager)

## Alternative: Using EAS Build (Recommended)

If you want Expo to manage your certificates:

```bash
npm install -g @expo/eas-cli
eas build --platform android --profile production
```

This automatically creates and manages release certificates for you.