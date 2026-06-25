#!/usr/bin/env bash
#
# Upload Android native debug symbols (.so files) to Sentry so native crashes
# (e.g. SIGABRT inside libexpo-sqlite.so) show readable function names and line
# numbers instead of raw addresses.
#
# Why this exists: this project's `sentry.gradle` integration only uploads the
# JS bundle/sourcemaps. Native symbol upload is not wired into gradle, so we do
# it explicitly here after a release build. The release `.so` files still carry
# `symtab/debug/unwind` info, so Sentry can fully symbolicate from them.
#
# Prerequisites:
#   - A release build has been produced (android/app/build/... exists).
#   - SENTRY_AUTH_TOKEN is exported (scopes: project:releases, project:write,
#     org:read). Never commit this token.
#
# Usage:
#   SENTRY_AUTH_TOKEN=xxxx ./scripts/upload-native-symbols.sh
#
set -euo pipefail

cd "$(dirname "$0")/.."

: "${SENTRY_AUTH_TOKEN:?SENTRY_AUTH_TOKEN is not set — create one at https://sentry.io/settings/auth-tokens/ and export it}"

ORG="self-44j"
PROJECT="linkverse"
CLI="node_modules/@sentry/cli/bin/sentry-cli"
LIBS_DIR="android/app/build/intermediates/merged_native_libs/release/mergeReleaseNativeLibs/out/lib"

if [ ! -d "$LIBS_DIR" ]; then
  echo "✗ Native libs not found at $LIBS_DIR"
  echo "  Run a release build first (cd android && ./gradlew assembleRelease)."
  exit 1
fi

echo "▶ Uploading native debug symbols from $LIBS_DIR to $ORG/$PROJECT ..."
"$CLI" debug-files upload \
  --org "$ORG" \
  --project "$PROJECT" \
  --include-sources \
  "$LIBS_DIR"

echo "✓ Native symbols uploaded. New native crashes will now symbolicate in Sentry."
