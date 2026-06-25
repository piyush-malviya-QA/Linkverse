#!/bin/bash

# LinkVerse Security Configuration Verification Script
# Verifies all security hardening is in place before building

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PASSED=0
FAILED=0

echo "🔍 LinkVerse Security Verification"
echo "==================================="
echo ""

# Helper functions
check_pass() {
    echo "  ✓ $1"
    ((PASSED++))
}

check_fail() {
    echo "  ✗ $1"
    ((FAILED++))
}

# Check manifest security
echo "📋 MANIFEST SECURITY"
echo "---"

if grep -q 'android:allowBackup="false"' "$PROJECT_ROOT/android/app/src/main/AndroidManifest.xml"; then
    check_pass "allowBackup=false"
else
    check_fail "allowBackup not set to false"
fi

if grep -q 'android:networkSecurityConfig="@xml/network_security_config"' "$PROJECT_ROOT/android/app/src/main/AndroidManifest.xml"; then
    check_pass "networkSecurityConfig set"
else
    check_fail "networkSecurityConfig not set"
fi

if ! grep -q 'exp+linkverse' "$PROJECT_ROOT/android/app/src/main/AndroidManifest.xml"; then
    check_pass "exp+linkverse scheme removed"
else
    check_fail "exp+linkverse scheme still present"
fi

if grep -q 'android:fullBackupContent="@xml/secure_store_backup_rules"' "$PROJECT_ROOT/android/app/src/main/AndroidManifest.xml"; then
    check_pass "Backup rules exclusion set"
else
    check_fail "Backup rules exclusion missing"
fi

if grep -q 'android:dataExtractionRules="@xml/secure_store_data_extraction_rules"' "$PROJECT_ROOT/android/app/src/main/AndroidManifest.xml"; then
    check_pass "Data extraction rules set"
else
    check_fail "Data extraction rules missing"
fi

echo ""
echo "🔐 BUILD SIGNING CONFIG"
echo "---"

if grep -q 'signingConfigs {' "$PROJECT_ROOT/android/app/build.gradle"; then
    check_pass "Signing configs block exists"
else
    check_fail "Signing configs block missing"
fi

if grep -q 'release {' "$PROJECT_ROOT/android/app/build.gradle"; then
    check_pass "Release signing config present"
else
    check_fail "Release signing config missing"
fi

if grep -q 'System.getenv("KEYSTORE_FILE_PATH")' "$PROJECT_ROOT/android/app/build.gradle"; then
    check_pass "Keystore env vars referenced"
else
    check_fail "Keystore env vars not set"
fi

echo ""
echo "🛡️ NETWORK SECURITY CONFIGS"
echo "---"

if [ -f "$PROJECT_ROOT/android/app/src/main/res/xml/network_security_config.xml" ]; then
    check_pass "Main network config file exists"
else
    check_fail "Main network config file missing"
fi

if [ -f "$PROJECT_ROOT/android/app/src/debug/res/xml/network_security_config.xml" ]; then
    check_pass "Debug network config file exists"
else
    check_fail "Debug network config file missing"
fi

if grep -q 'cleartextTrafficPermitted="false"' "$PROJECT_ROOT/android/app/src/main/res/xml/network_security_config.xml"; then
    check_pass "Main: HTTPS-only (cleartext disabled)"
else
    check_fail "Main: cleartext traffic allowed (security risk)"
fi

if grep -q 'cleartextTrafficPermitted="true"' "$PROJECT_ROOT/android/app/src/debug/res/xml/network_security_config.xml"; then
    check_pass "Debug: localhost cleartext allowed (dev only)"
else
    check_fail "Debug: localhost cleartext not configured"
fi

echo ""
echo "🔒 SECURE STORE PROTECTION"
echo "---"

if [ -f "$PROJECT_ROOT/android/app/src/main/res/xml/secure_store_backup_rules.xml" ]; then
    check_pass "Backup rules XML exists"
else
    check_fail "Backup rules XML missing"
fi

if [ -f "$PROJECT_ROOT/android/app/src/main/res/xml/secure_store_data_extraction_rules.xml" ]; then
    check_pass "Data extraction rules XML exists"
else
    check_fail "Data extraction rules XML missing"
fi

echo ""
echo "📝 LOGGING SECURITY"
echo "---"

if [ -f "$PROJECT_ROOT/android/app/src/main/java/com/save/linkverse/ShareDialogActivity.kt" ]; then
    check_pass "ShareDialogActivity.kt exists"
else
    check_fail "ShareDialogActivity.kt missing"
fi

if grep -q 'if (BuildConfig.DEBUG)' "$PROJECT_ROOT/android/app/src/main/java/com/save/linkverse/ShareDialogActivity.kt"; then
    check_pass "Logging gated with BuildConfig.DEBUG"
else
    check_fail "Logging not gated (security risk)"
fi

echo ""
echo "⚙️ GRADLE PROPERTIES"
echo "---"

if ! grep -q 'EX_DEV_CLIENT_NETWORK_INSPECTOR=true' "$PROJECT_ROOT/android/gradle.properties"; then
    check_pass "Network inspector disabled in global properties"
else
    check_fail "Network inspector enabled in global (security risk)"
fi

if [ -f "$PROJECT_ROOT/android/app/src/debug/gradle.properties" ] && grep -q 'EX_DEV_CLIENT_NETWORK_INSPECTOR=true' "$PROJECT_ROOT/android/app/src/debug/gradle.properties"; then
    check_pass "Network inspector enabled in debug variant only"
else
    check_fail "Network inspector not configured for debug"
fi

echo ""
echo "🔧 BUILD CONFIGURATION"
echo "---"

if grep -q '"postinstall": "patch-package"' "$PROJECT_ROOT/package.json"; then
    check_pass "Postinstall script registered"
else
    check_fail "Postinstall script missing"
fi

if grep -q '"./plugins/withSecurityHardening"' "$PROJECT_ROOT/app.json"; then
    check_pass "Security hardening plugin registered"
else
    check_fail "Security hardening plugin not registered"
fi

echo ""
echo "🔑 KEYSTORE"
echo "---"

if [ -f "$PROJECT_ROOT/keystores/linkverse-release.keystore" ]; then
    KEYSTORE_SIZE=$(ls -lh "$PROJECT_ROOT/keystores/linkverse-release.keystore" | awk '{print $5}')
    check_pass "Release keystore exists ($KEYSTORE_SIZE)"
else
    check_fail "Release keystore not found"
fi

echo ""
echo "📊 SUMMARY"
echo "=========="
echo "✓ Passed: $PASSED"
echo "✗ Failed: $FAILED"
echo ""

if [ $FAILED -eq 0 ]; then
    echo "✅ All security checks passed! Ready to build."
    exit 0
else
    echo "❌ Security verification failed. Please fix the issues above."
    exit 1
fi
