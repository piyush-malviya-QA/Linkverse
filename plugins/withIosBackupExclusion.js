"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_plugins_1 = require("@expo/config-plugins");

// iOS: keep the local SQLite database out of iCloud / device-to-device backups.
//
// The local DB is stored plaintext (SQLCipher was removed — see
// docs/CHANGES_remove_encryption.md). On iOS, files under the app's Documents
// directory are included in iCloud/Finder backups by default, so without this a
// plaintext copy of the user's links would leave the device. This mirrors the
// Android backup-exclusion rules in withSecurityHardening.js.
//
// expo-file-system exposes no JS API for NSURLIsExcludedFromBackupKey, so we set
// it natively at launch. Runs every launch (idempotent); creates the directory
// first because it may not exist yet when the app starts. This plugin survives
// `expo prebuild --clean`.

const SENTINEL = "LinkVerse: keep the local (plaintext) SQLite DB out of iCloud";

const INJECT = `
    // ${SENTINEL} / device backups.
    if let docsURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first {
      let sqliteDir = docsURL.appendingPathComponent("SQLite", isDirectory: true)
      try? FileManager.default.createDirectory(at: sqliteDir, withIntermediateDirectories: true)
      var resourceValues = URLResourceValues()
      resourceValues.isExcludedFromBackup = true
      var mutableDir = sqliteDir
      try? mutableDir.setResourceValues(resourceValues)
    }

`;

// The line inside application(_:didFinishLaunchingWithOptions:) we insert before.
const ANCHOR = "    return super.application(application, didFinishLaunchingWithOptions: launchOptions)";

function patchSwiftAppDelegate(contents) {
  if (contents.includes(SENTINEL)) return contents; // already patched
  if (!contents.includes(ANCHOR)) {
    // Anchor not found (template changed) — fail loud so the build surfaces it
    // rather than silently shipping a backed-up plaintext DB.
    throw new Error(
      "[withIosBackupExclusion] Could not find the didFinishLaunchingWithOptions return anchor in AppDelegate.swift. Update the plugin's ANCHOR."
    );
  }
  let patched = contents.replace(ANCHOR, INJECT + ANCHOR);
  if (!/^import Foundation$/m.test(patched)) {
    patched = patched.replace(/^import React$/m, "import React\nimport Foundation");
  }
  return patched;
}

const withIosBackupExclusion = (config) => {
  return (0, config_plugins_1.withAppDelegate)(config, (mod) => {
    if (mod.modResults.language === "swift" || /class AppDelegate/.test(mod.modResults.contents)) {
      mod.modResults.contents = patchSwiftAppDelegate(mod.modResults.contents);
    }
    return mod;
  });
};

exports.default = withIosBackupExclusion;
