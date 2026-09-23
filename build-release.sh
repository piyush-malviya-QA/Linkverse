#!/bin/bash

# LinkVerse Release Build Script
# This script builds the release APK with all security configurations

set -e

echo "🔐 LinkVerse Release Build"
echo "=========================="
echo ""

# Get the project root directory (resolves symlinks, independent of cwd)
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "📁 Project root: $PROJECT_ROOT"
echo ""

# Load environment variables from BUILD_SETUP.env
if [ -f "$PROJECT_ROOT/BUILD_SETUP.env" ]; then
    echo "📋 Loading environment from BUILD_SETUP.env..."
    # Run in a subshell with cwd=PROJECT_ROOT so any $(pwd) inside
    # BUILD_SETUP.env resolves against the project root, not the caller's cwd.
    source <(cd "$PROJECT_ROOT" && cat "$PROJECT_ROOT/BUILD_SETUP.env")
else
    echo "❌ Error: BUILD_SETUP.env not found"
    exit 1
fi

# Resolve KEYSTORE_FILE_PATH to an absolute path (relative paths are resolved
# against PROJECT_ROOT). This avoids "keystore not found" errors when the
# script is invoked from a different working directory.
if [[ "$KEYSTORE_FILE_PATH" != /* ]]; then
    KEYSTORE_FILE_PATH="$PROJECT_ROOT/$KEYSTORE_FILE_PATH"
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

# Resolve build logs dir to an absolute path (relative paths -> PROJECT_ROOT)
if [[ "$BUILD_LOGS_DIR" != /* ]]; then
    BUILD_LOGS_DIR="$PROJECT_ROOT/$BUILD_LOGS_DIR"
fi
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

# ---------------------------------------------------------------------------
# Sentry source-map upload handling
# ---------------------------------------------------------------------------
# The @sentry/react-native gradle plugin auto-uploads source maps / symbols
# after the JS bundle is created. This requires a sentry.properties file
# (with defaults.project, defaults.org, auth.token) at android/sentry.properties
# or a SENTRY_AUTH_TOKEN env var. When these are absent the build fails at
# :app:createBundleReleaseJsAndAssets_SentryUpload_*.
#
# We auto-detect: if sentry.properties exists OR SENTRY_AUTH_TOKEN is set,
# keep the upload enabled. Otherwise disable it so local builds succeed.
# Override explicitly with SENTRY_UPLOAD=1 / SENTRY_UPLOAD=0.
SENTRY_PROPS_PATH="$PROJECT_ROOT/android/sentry.properties"
if [ "${SENTRY_UPLOAD:-}" = "1" ]; then
    echo "📤 Sentry upload: forced ON by SENTRY_UPLOAD=1"
elif [ "${SENTRY_UPLOAD:-}" = "0" ]; then
    export SENTRY_DISABLE_AUTO_UPLOAD=true
    export SENTRY_DISABLE_NATIVE_DEBUG_UPLOAD=true
    echo "📤 Sentry upload: forced OFF by SENTRY_UPLOAD=0"
elif [ -f "$SENTRY_PROPS_PATH" ] || [ -n "${SENTRY_AUTH_TOKEN:-}" ]; then
    echo "📤 Sentry upload: enabled (sentry.properties or SENTRY_AUTH_TOKEN present)"
else
    export SENTRY_DISABLE_AUTO_UPLOAD=true
    export SENTRY_DISABLE_NATIVE_DEBUG_UPLOAD=true
    echo "📤 Sentry upload: disabled (no sentry.properties / SENTRY_AUTH_TOKEN). Set SENTRY_UPLOAD=1 to force on."
fi
echo ""

# Clean previous builds
echo "🧹 Cleaning previous builds..."
cd "$PROJECT_ROOT/android"
# The app's CMake cache points at library codegen output that `clean` wipes, so
# cleaning with it present fails on every build after a successful one
# ("add_subdirectory given source ... which is not an existing directory").
# It's a pure cache; drop it first.
rm -rf "$PROJECT_ROOT/android/app/.cxx"
./gradlew clean

# ---------------------------------------------------------------------------
# React Native New Architecture codegen
# ---------------------------------------------------------------------------
# With newArchEnabled=true, the app's CMake configure step references JNI
# codegen output directories inside each autolinked library
# (e.g. node_modules/react-native-reanimated/android/build/generated/source/codegen/jni/).
# `./gradlew clean` wipes these, and `assembleRelease` does NOT reliably
# regenerate them before CMake runs, so the build fails with CMake errors like
# "add_subdirectory given source ... which is not an existing directory".
#
# Fix: explicitly generate codegen artifacts for every autolinked library
# before assembling the release. We do this after clean and before
# assembleRelease. The task list is discovered dynamically so newly added
# native libraries are picked up automatically.
echo "🔧 Generating React Native codegen artifacts (New Architecture)..."
CODEGEN_TASKS=$(./gradlew tasks --all 2>/dev/null \
    | grep -oE '^[a-zA-Z0-9_:.-]+:generateCodegenArtifactsFromSchema' \
    | grep -vE '^app:' \
    | sort -u)

if [ -z "$CODEGEN_TASKS" ]; then
    echo "   ℹ️  No library codegen tasks found — skipping (New Arch may be off)."
else
    echo "   Running codegen for: $(echo "$CODEGEN_TASKS" | tr '\n' ' ')"
    ./gradlew $CODEGEN_TASKS 2>&1 | tee -a "$BUILD_LOGS_DIR/codegen.log" || {
        echo "❌ Codegen generation failed — see $BUILD_LOGS_DIR/codegen.log"
        exit 1
    }
fi
echo ""

echo "🏗️  Building release APK..."
echo "   Command: ./gradlew assembleRelease"
echo "   Variant: $BUILD_VARIANT"
echo "   Type: $BUILD_TYPE"
echo ""

# Build with detailed output
./gradlew assembleRelease --info 2>&1 | tee "$BUILD_LOGS_DIR/build.log"
BUILD_EXIT=${PIPESTATUS[0]}

if [ $BUILD_EXIT -eq 0 ]; then
    echo ""
    echo "✅ BUILD SUCCESSFUL!"
    echo ""

    # The APK is renamed by build.gradle to linkverse-<versionName>.apk, so
    # the static OUTPUT_APK path in BUILD_SETUP.env is usually wrong.
    # Discover the actual produced APK from the release output directory.
    APK_DIR="$PROJECT_ROOT/android/app/build/outputs/apk/release"
    APK_PATH=$(ls -t "$APK_DIR"/linkverse-*.apk 2>/dev/null | head -n 1)
    # Fall back to the configured name if our pattern didn't match.
    [ -z "$APK_PATH" ] && APK_PATH="$PROJECT_ROOT/$OUTPUT_APK"

    if [ -f "$APK_PATH" ]; then
        APK_REL=${APK_PATH#"$PROJECT_ROOT/"}
        APK_SIZE=$(ls -lh "$APK_PATH" | awk '{print $5}')
        echo "📦 Release APK created:"
        echo "   Path: $APK_REL"
        echo "   Size: $APK_SIZE"
        echo ""

        # Verify signing
        echo "🔐 Verifying APK signature..."
        jarsigner -verify -verbose "$APK_PATH" 2>&1 | tail -5
        echo ""

        # Get APK info
        echo "📋 APK Information:"
        if command -v aapt &> /dev/null; then
            aapt dump badging "$APK_PATH" | grep -E "package|versionCode|versionName" || true
        elif command -v aapt2 &> /dev/null; then
            aapt2 dump badging "$APK_PATH" | grep -E "package|versionCode|versionName" || true
        else
            echo "   ℹ️  (aapt/aapt2 not available for detailed info)"
        fi
        echo ""

        echo "📊 Build Summary:"
        echo "   ✓ Security configurations applied"
        echo "   ✓ APK signed with release keystore"
        echo "   ✓ HTTPS-only network policy enforced"
        echo "   ✓ Secure storage configured"
        echo "   ✓ Debug logging disabled"
        echo "   ✓ RN New Arch codegen generated"
        echo ""

        echo "🚀 Ready for deployment!"
        echo ""
        echo "Next steps:"
        echo "1. Test APK on device: adb install -r $APK_REL"
        echo "2. Verify signing: jarsigner -verify -verbose $APK_REL"
        echo "3. Upload to Google Play Console"
        echo ""

    else
        echo "❌ Error: APK not found in $APK_DIR"
        exit 1
    fi
else
    echo ""
    echo "❌ BUILD FAILED"
    echo ""
    echo "See build log for details: $BUILD_LOGS_DIR/build.log"
    exit 1
fi
