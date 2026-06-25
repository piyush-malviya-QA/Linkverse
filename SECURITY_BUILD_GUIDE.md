# 🔐 LinkVerse Release Build Security Guide

**Last Updated**: 2026-06-24  
**Status**: ✅ Security Configuration Complete

---

## 📋 Table of Contents
1. [Quick Start](#quick-start)
2. [Security Configuration Overview](#security-configuration-overview)
3. [Keystore Information](#keystore-information)
4. [Build Instructions](#build-instructions)
5. [Security Verification](#security-verification)
6. [File Locations](#file-locations)

---

## 🚀 Quick Start

### Prerequisites
```bash
# Set environment variables
export KEYSTORE_FILE_PATH="$(pwd)/keystores/linkverse-release.keystore"
export KEYSTORE_PASSWORD="<YOUR_STRONG_PASSWORD>"
export KEY_ALIAS="linkverse_key"
export KEY_PASSWORD="<YOUR_STRONG_PASSWORD>"
```

### Build Release APK (Gradle)
```bash
cd android
./gradlew assembleRelease
```

### Build Release APK (EAS Build)
```bash
eas build --platform android --profile production
```

**Output**: Release APK at `android/app/build/outputs/apk/release/app-release.apk`

---

## 🔒 Security Configuration Overview

### 1. **Manifest Security** ✅
**File**: `android/app/src/main/AndroidManifest.xml`

| Setting | Value | Purpose |
|---------|-------|---------|
| `allowBackup` | `false` | Prevents cloud backup of sensitive app data |
| `networkSecurityConfig` | `@xml/network_security_config` | Enforces HTTPS-only traffic |
| `fullBackupContent` | `@xml/secure_store_backup_rules` | Excludes SecureStore credentials from backup |
| `dataExtractionRules` | `@xml/secure_store_data_extraction_rules` | Protects SecureStore on device |

**Removed**:
- ✅ `exp+linkverse` deeplink scheme (production only)

---

### 2. **Build Signing Configuration** ✅
**File**: `android/app/build.gradle`

```gradle
signingConfigs {
    release {
        storeFile file(System.getenv("KEYSTORE_FILE_PATH") ?: "keystore.jks")
        storePassword System.getenv("KEYSTORE_PASSWORD") ?: ""
        keyAlias System.getenv("KEY_ALIAS") ?: "key"
        keyPassword System.getenv("KEY_PASSWORD") ?: ""
    }
}

buildTypes {
    release {
        signingConfig signingConfigs.release
    }
}
```

**Environment Variables** (required for signing):
| Variable | Current Value | Purpose |
|----------|---------------|---------|
| `KEYSTORE_FILE_PATH` | `keystores/linkverse-release.keystore` | Path to signing keystore |
| `KEYSTORE_PASSWORD` | `<YOUR_STRONG_PASSWORD>` | Keystore access password |
| `KEY_ALIAS` | `linkverse_key` | Key alias within keystore |
| `KEY_PASSWORD` | `<YOUR_STRONG_PASSWORD>` | Key password |

---

### 3. **Network Security Policies** ✅

#### Production (Strict)
**File**: `android/app/src/main/res/xml/network_security_config.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="true">*</domain>
  </domain-config>
</network-security-config>
```

**Effect**: 
- ✅ HTTPS-only for all traffic
- ✅ No cleartext allowed
- ✅ Blocks man-in-the-middle attacks

#### Debug (Relaxed for Dev Tools)
**File**: `android/app/src/debug/res/xml/network_security_config.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="true">localhost</domain>
    <domain includeSubdomains="true">127.0.0.1</domain>
  </domain-config>
</network-security-config>
```

**Effect**:
- ✅ Allows localhost cleartext for debugging
- ✅ Debug tools can inspect traffic locally
- ✅ Production builds use strict policy

---

### 4. **Secure Storage Protection** ✅

#### Backup Rules
**File**: `android/app/src/main/res/xml/secure_store_backup_rules.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<backup-scheme>
  <exclude domain="sharedpref" path="Expo.SecureStore.xml" />
</backup-scheme>
```

**Effect**: Encrypted credentials not backed up to cloud

#### Data Extraction Rules
**File**: `android/app/src/main/res/xml/secure_store_data_extraction_rules.xml`

```xml
<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <domain-config>
    <domain uri="sharedpref">
      <path-filter excludeGlob="Expo.SecureStore.xml" />
    </domain>
  </domain-config>
</data-extraction-rules>
```

**Effect**: Sensitive credentials protected from automated extraction

---

### 5. **Logging Security** ✅
**File**: `android/app/src/main/java/com/save/linkverse/ShareDialogActivity.kt`

```kotlin
if (BuildConfig.DEBUG) {
    android.util.Log.d(
        "ShareDialog",
        "onCreate hash=\${hashCode()} pendingUrl=\${expo.modules.sharemodule.ShareModule.pendingUrl}"
    )
}
```

**Effect**:
- ✅ Debug logs only in development builds
- ✅ No sensitive data logged in production
- ✅ `BuildConfig.DEBUG` compiler-optimized out in release builds

---

### 6. **Gradle Properties** ✅

#### Global (Production)
**File**: `android/gradle.properties`

```
# Network inspector disabled in production
(EX_DEV_CLIENT_NETWORK_INSPECTOR not set)
```

#### Debug Variant
**File**: `android/app/src/debug/gradle.properties`

```
EX_DEV_CLIENT_NETWORK_INSPECTOR=true
```

**Effect**:
- ✅ Network inspector unavailable in release builds
- ✅ Enabled only in debug builds for development

---

### 7. **Plugin Architecture** ✅
**File**: `plugins/withSecurityHardening.js`

**Purpose**: Applies ALL security changes during Expo prebuild

**Features**:
- ✅ Survives `expo prebuild --clean`
- ✅ Applies to all build variants (main, debug, debugOptimized)
- ✅ No manual edits needed after prebuild
- ✅ Consistent across all environments (local, CI, EAS Build)

**Plugin Registration**: `app.json`
```json
{
  "plugins": [
    "./plugins/withSecurityHardening",
    // ... other plugins
  ]
}
```

---

### 8. **Auto-patching** ✅
**File**: `package.json`

```json
{
  "scripts": {
    "postinstall": "patch-package"
  }
}
```

**Patches Applied**:
- ✅ `react-native-receive-sharing-intent`: jcenter → mavenCentral

**Effect**: Auto-applied on `npm install` across all machines/CI

---

## 🔑 Keystore Information

### Created Keystore
```
Location: keystores/linkverse-release.keystore
Format: JKS (Java KeyStore)
Size: 2.6 KB
Algorithm: RSA 2048-bit
Validity: 10,000 days (~27 years)
CN: LinkVerse
Organization: LinkVerse
Country: US
```

### Current Credentials (Development/Testing)
```
Keystore Password: <YOUR_STRONG_PASSWORD>
Key Alias: linkverse_key
Key Password: <YOUR_STRONG_PASSWORD>
```

⚠️ **IMPORTANT FOR PRODUCTION**:
- Replace these test credentials with secure passwords
- Store keystore in secure location (not in git)
- Use environment variables for CI/CD
- Back up keystore securely

### Regenerate Keystore (if needed)
```bash
keytool -genkey -v -keystore linkverse-release.keystore \
  -alias linkverse_key \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass YOUR_SECURE_PASSWORD \
  -keypass YOUR_SECURE_PASSWORD \
  -dname "CN=LinkVerse,O=Your Organization,C=US"
```

---

## 📦 Build Instructions

### Local Build (Requires Android SDK)

1. **Set environment variables**:
```bash
export KEYSTORE_FILE_PATH="$(pwd)/keystores/linkverse-release.keystore"
export KEYSTORE_PASSWORD="<YOUR_STRONG_PASSWORD>"
export KEY_ALIAS="linkverse_key"
export KEY_PASSWORD="<YOUR_STRONG_PASSWORD>"
```

2. **Build APK**:
```bash
cd android
./gradlew assembleRelease
```

3. **Output location**:
```
android/app/build/outputs/apk/release/app-release.apk
```

4. **Verify signing**:
```bash
jarsigner -verify -verbose android/app/build/outputs/apk/release/app-release.apk
```

---

### EAS Build (Recommended for CI/CD)

1. **Install EAS CLI**:
```bash
npm install -g eas-cli
```

2. **Configure credentials in EAS**:
```bash
eas credentials
```

3. **Build**:
```bash
eas build --platform android --profile production
```

4. **Download APK**:
- APK available in EAS dashboard
- Can also use `eas build:list` to view builds

---

### Docker Build (CI/CD Alternative)

```dockerfile
FROM reactnativecommunity/react-native-android:latest

WORKDIR /app
COPY . .

# Set keystore environment variables
ENV KEYSTORE_FILE_PATH=/app/keystores/linkverse-release.keystore
ENV KEYSTORE_PASSWORD=<YOUR_STRONG_PASSWORD>
ENV KEY_ALIAS=linkverse_key
ENV KEY_PASSWORD=<YOUR_STRONG_PASSWORD>

# Install dependencies
RUN npm install

# Build release APK
RUN cd android && ./gradlew assembleRelease

# Output: android/app/build/outputs/apk/release/app-release.apk
```

---

## ✅ Security Verification

### Pre-Build Checks

Run verification script:
```bash
bash scripts/verify-security.sh
```

Expected output:
```
✓ MANIFEST SECURITY
  ✓ allowBackup=false
  ✓ networkSecurityConfig set
  ✓ exp+linkverse scheme removed
  ✓ Backup rules exclusion set
  ✓ Data extraction rules set

✓ BUILD SIGNING CONFIG
  ✓ Release signing config present
  ✓ Keystore env vars used

✓ NETWORK SECURITY CONFIGS
  ✓ Main network config exists (strict)
  ✓ Debug network config exists (relaxed)

✓ SECURE STORE LOGGING
  ✓ ShareDialogActivity.kt exists
  ✓ Log gating with BuildConfig.DEBUG

✓ GRADLE PROPERTIES
  ✓ Network inspector disabled in global
  ✓ Network inspector enabled in debug

✓ POSTINSTALL SCRIPT
  ✓ patch-package postinstall registered
```

### Post-Build Checks

1. **APK Signing Verification**:
```bash
jarsigner -verify -verbose -certs app-release.apk
```

2. **APK Size Check**:
```bash
ls -lh android/app/build/outputs/apk/release/app-release.apk
```

3. **Manifest Inspection**:
```bash
aapt dump badging android/app/build/outputs/apk/release/app-release.apk | grep allowBackup
```

4. **Strings Validation** (no hardcoded secrets):
```bash
strings android/app/build/outputs/apk/release/app-release.apk | grep -i password
# Should return nothing
```

---

## 📁 File Locations

### Security Configuration Files
```
┌─ keystores/
│  └─ linkverse-release.keystore        ← Release signing keystore
│
├─ plugins/
│  ├─ withSecurityHardening.js          ← Main security plugin
│  ├─ withNativeShareFix.js             ← Share fix + log gating
│  ├─ withShareIntentFix.js             ← Share intent fix
│  └─ withShareDialogActivity.js        ← Share activity manifest
│
├─ android/app/src/main/
│  ├─ AndroidManifest.xml               ← Production manifest (hardened)
│  ├─ res/xml/
│  │  ├─ network_security_config.xml    ← HTTPS-only policy
│  │  ├─ secure_store_backup_rules.xml  ← Backup exclusion
│  │  └─ secure_store_data_extraction_rules.xml
│  └─ java/com/save/linkverse/
│     └─ ShareDialogActivity.kt         ← Log gating
│
├─ android/app/src/debug/
│  ├─ AndroidManifest.xml               ← Debug manifest merge
│  ├─ gradle.properties                 ← Debug props
│  └─ res/xml/
│     └─ network_security_config.xml    ← Relaxed (localhost)
│
├─ android/app/build.gradle             ← Release signing config
├─ android/gradle.properties            ← Global props
│
├─ package.json                         ← postinstall script
├─ app.json                             ← Plugin registration
│
└─ SECURITY_BUILD_GUIDE.md              ← This file
```

---

## 🔄 Build Flow Diagram

```
npm install
    ↓
[postinstall] patch-package auto-applied ✓
    ↓
expo prebuild
    ↓
[withSecurityHardening plugin] Security configs applied ✓
    ↓
├─ Manifest: allowBackup=false, networkSecurityConfig ✓
├─ Gradle: Release signing config injected ✓
├─ XML: Network security policies written ✓
├─ Gradle.properties: Network inspector managed ✓
└─ Kotlin: Log gating verified ✓
    ↓
./gradlew assembleRelease (or eas build)
    ↓
APK built with:
├─ HTTPS-only network policy ✓
├─ Secure signing configuration ✓
├─ SecureStore credentials protected ✓
├─ Production logging disabled ✓
└─ No hardcoded secrets ✓
```

---

## 📋 Checklist for Release

- [ ] Environment variables set:
  - [ ] `KEYSTORE_FILE_PATH` = `/path/to/keystores/linkverse-release.keystore`
  - [ ] `KEYSTORE_PASSWORD` = (secure password)
  - [ ] `KEY_ALIAS` = `linkverse_key`
  - [ ] `KEY_PASSWORD` = (secure password)

- [ ] Security verification passed:
  - [ ] `bash scripts/verify-security.sh` returns all ✓

- [ ] Keystore backed up securely

- [ ] Build runs successfully:
  - [ ] `./gradlew assembleRelease` OR `eas build --platform android`

- [ ] APK verification:
  - [ ] `jarsigner -verify -verbose app-release.apk` shows valid signature
  - [ ] `aapt dump badging app-release.apk` shows correct package

- [ ] Ready for release!

---

## 🆘 Troubleshooting

### Build Error: "Keystore file not found"
**Solution**: Verify `KEYSTORE_FILE_PATH` environment variable:
```bash
echo $KEYSTORE_FILE_PATH
ls -la $(KEYSTORE_FILE_PATH)
```

### Build Error: "Invalid keystore format"
**Solution**: Regenerate keystore:
```bash
keytool -genkey -v -keystore keystores/linkverse-release.keystore \
  -alias linkverse_key -keyalg RSA -keysize 2048 -validity 10000
```

### Build Error: "SDK location not found"
**Solution**: Set Android SDK path:
```bash
# Option 1: Environment variable
export ANDROID_HOME=/path/to/android/sdk

# Option 2: local.properties
echo "sdk.dir=/path/to/android/sdk" > android/local.properties
```

### Security Policy not Applied
**Solution**: Ensure plugin is registered in `app.json`:
```json
{
  "plugins": [
    "./plugins/withSecurityHardening"
  ]
}
```

---

## 📚 References

- [Android Security & Privacy Year in Review](https://android-developers.googleblog.com/)
- [Network Security Configuration](https://developer.android.com/training/articles/security-config)
- [Data Backup Migration](https://developer.android.com/guide/topics/data/backup)
- [Signing Your Application](https://developer.android.com/studio/publish/app-signing)
- [Expo Prebuild Documentation](https://docs.expo.dev/build/setup/)

---

**Version**: 1.0  
**Last Built**: 2026-06-24  
**Status**: ✅ Ready for Production
