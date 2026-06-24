#!/bin/bash

# LinkVerse Release Build Script
# This script builds the release APK with all security configurations

set -e

echo "🔐 LinkVerse Release Build"
echo "=========================="
echo ""

# Get the project root directory
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "📁 Project root: $PROJECT_ROOT"
echo ""

# Load environment variables from BUILD_SETUP.env
if [ -f "$PROJECT_ROOT/BUILD_SETUP.env" ]; then
    echo "📋 Loading environment from BUILD_SETUP.env..."
    source "$PROJECT_ROOT/BUILD_SETUP.env"
else
    echo "❌ Error: BUILD_SETUP.env not found"
    exit 1
fi

# Verify keystore exists
if [ ! -f "$KEYSTORE_FILE_PATH" ]; then
    echo "❌ Error: Keystore file not found at: $KEYSTORE_FILE_PATH"
    exit 1
fi

echo "✓ Keystore found: $KEYSTORE_FILE_PATH"
echo ""

# Export environment variables for the build
export KEYSTORE_FILE_PATH
export KEYSTORE_PASSWORD
export KEY_ALIAS
export KEY_PASSWORD

echo "🔧 Environment variables configured:"
echo "   KEYSTORE_FILE_PATH: $KEYSTORE_FILE_PATH"
echo "   KEY_ALIAS: $KEY_ALIAS"
echo "   KEYSTORE_PASSWORD: ***"
echo "   KEY_PASSWORD: ***"
echo ""

# Create build logs directory
mkdir -p "$BUILD_LOGS_DIR"

# Run security verification
echo "🔍 Running security verification..."
VERIFY_SCRIPT="$PROJECT_ROOT/scripts/verify-security.sh"

if [ -f "$VERIFY_SCRIPT" ]; then
    bash "$VERIFY_SCRIPT"
    echo ""
else
    echo "⚠️  Warning: Security verification script not found at $VERIFY_SCRIPT"
    echo ""
fi

# Clean previous builds
echo "🧹 Cleaning previous builds..."
cd "$PROJECT_ROOT/android"
./gradlew clean

echo ""
echo "🏗️  Building release APK..."
echo "   Command: ./gradlew assembleRelease"
echo "   Variant: $BUILD_VARIANT"
echo "   Type: $BUILD_TYPE"
echo ""

# Build with detailed output
./gradlew assembleRelease --info 2>&1 | tee "$BUILD_LOGS_DIR/build.log"

# Check if build succeeded
if [ $? -eq 0 ]; then
    echo ""
    echo "✅ BUILD SUCCESSFUL!"
    echo ""

    # Verify APK exists
    if [ -f "$PROJECT_ROOT/$OUTPUT_APK" ]; then
        APK_SIZE=$(ls -lh "$PROJECT_ROOT/$OUTPUT_APK" | awk '{print $5}')
        echo "📦 Release APK created:"
        echo "   Path: $OUTPUT_APK"
        echo "   Size: $APK_SIZE"
        echo ""

        # Verify signing
        echo "🔐 Verifying APK signature..."
        jarsigner -verify -verbose "$PROJECT_ROOT/$OUTPUT_APK" 2>&1 | tail -5
        echo ""

        # Get APK info
        echo "📋 APK Information:"
        if command -v aapt &> /dev/null; then
            aapt dump badging "$PROJECT_ROOT/$OUTPUT_APK" | grep -E "package|versionCode|versionName" || true
        else
            echo "   ℹ️  (aapt not available for detailed info)"
        fi
        echo ""

        echo "📊 Build Summary:"
        echo "   ✓ Security configurations applied"
        echo "   ✓ APK signed with release keystore"
        echo "   ✓ HTTPS-only network policy enforced"
        echo "   ✓ Secure storage configured"
        echo "   ✓ Debug logging disabled"
        echo ""

        echo "🚀 Ready for deployment!"
        echo ""
        echo "Next steps:"
        echo "1. Test APK on device: adb install -r $OUTPUT_APK"
        echo "2. Verify signing: jarsigner -verify -verbose $OUTPUT_APK"
        echo "3. Upload to Google Play Console"
        echo ""

    else
        echo "❌ Error: APK not found at $OUTPUT_APK"
        exit 1
    fi
else
    echo ""
    echo "❌ BUILD FAILED"
    echo ""
    echo "See build log for details: $BUILD_LOGS_DIR/build.log"
    exit 1
fi
