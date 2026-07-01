"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_plugins_1 = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

// Applies security hardening to the Android build that must survive
// `expo prebuild --clean`. This includes:
// - Manifest: allowBackup=false, remove deeplink schemes, networkSecurityConfig
// - Build: signing config with keystore loading
// - Gradle properties: remove network inspector from production
// - XML configs: network security policy, secure-store backup rules
//
// Without this plugin, any clean prebuild would strip these security
// changes silently, leaving the app vulnerable.

const NETWORK_SECURITY_CONFIG_RELAXED = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="true">localhost</domain>
    <domain includeSubdomains="true">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`;

const NETWORK_SECURITY_CONFIG_STRICT = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="true">*</domain>
  </domain-config>
</network-security-config>
`;

// Legacy backup policy (android:fullBackupContent, Android <= 11). Excludes
// expo-secure-store entries (push token, legacy DB key) and the expo-sqlite
// databases (file/SQLite) from backup.
const SECURE_STORE_BACKUP_RULES = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  <exclude domain="sharedpref" path="Expo.SecureStore.xml" />
  <exclude domain="file" path="SQLite" />
</full-backup-content>
`;

// Android 12+ backup/transfer policy (android:dataExtractionRules). Mirrors the
// backup rules for both cloud backup and device-to-device transfer.
const SECURE_STORE_DATA_EXTRACTION_RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    <exclude domain="sharedpref" path="Expo.SecureStore.xml" />
    <exclude domain="file" path="SQLite" />
  </cloud-backup>
  <device-transfer>
    <exclude domain="sharedpref" path="Expo.SecureStore.xml" />
    <exclude domain="file" path="SQLite" />
  </device-transfer>
</data-extraction-rules>
`;

const SIGNING_CONFIG_SNIPPET = `    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_FILE_PATH") ?: "keystore.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias System.getenv("KEY_ALIAS") ?: "key"
            keyPassword System.getenv("KEY_PASSWORD") ?: ""
        }
    }
`;

function patchManifest(modResults) {
  const application = modResults.manifest.application?.[0];
  if (!application) return;

  // Set allowBackup=false on the application element
  if (!application.$) application.$ = {};
  application.$["android:allowBackup"] = "false";

  // Add networkSecurityConfig reference (will use variant-specific files)
  application.$["android:networkSecurityConfig"] = "@xml/network_security_config";

  // Reference backup/data-extraction rules so secure-store secrets and the
  // SQLite sync databases stay out of cloud backups and device transfers.
  application.$["android:fullBackupContent"] = "@xml/secure_store_backup_rules";
  application.$["android:dataExtractionRules"] = "@xml/secure_store_data_extraction_rules";

  // Remove exp+linkverse scheme from intent filters (only in production)
  for (const activity of application.activity ?? []) {
    for (const filter of activity["intent-filter"] ?? []) {
      if (!filter.data) continue;
      filter.data = filter.data.filter((data) =>
        !(data.$ && data.$["android:scheme"] === "exp+linkverse")
      );
    }
  }
}

function patchBuildGradle(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, "utf8");

  // Check if release config already exists
  if (content.includes("signingConfigs.release")) return;

  // If signingConfigs block doesn't exist, create it before buildTypes
  if (!content.includes("signingConfigs {")) {
    const androidBlockMatch = content.match(
      /(android\s*\{[\s\S]*?)(buildTypes\s*\{)/
    );
    if (androidBlockMatch) {
      content = content.replace(
        androidBlockMatch[0],
        androidBlockMatch[1] + SIGNING_CONFIG_SNIPPET + "\n    " + androidBlockMatch[2]
      );
    }
  } else {
    // signingConfigs block exists, add release config after debug config
    const releaseConfigSnippet = `        release {
            storeFile file(System.getenv("KEYSTORE_FILE_PATH") ?: "keystore.jks")
            storePassword System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias System.getenv("KEY_ALIAS") ?: "key"
            keyPassword System.getenv("KEY_PASSWORD") ?: ""
        }`;

    content = content.replace(
      /(signingConfigs\s*\{[\s\S]*?debug\s*\{[\s\S]*?\}\s*)/,
      "$1\n" + releaseConfigSnippet
    );
  }

  fs.writeFileSync(filePath, content);
}

function patchGradleProperties(projectRoot, isDebugVariant) {
  const propsFile = isDebugVariant
    ? path.join(projectRoot, "android/app/src/debug/gradle.properties")
    : path.join(projectRoot, "android/gradle.properties");

  // Ensure parent directory exists
  const dir = path.dirname(propsFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let content = fs.existsSync(propsFile) ? fs.readFileSync(propsFile, "utf8") : "";

  if (isDebugVariant) {
    // Add network inspector ONLY to debug variant
    if (!content.includes("EX_DEV_CLIENT_NETWORK_INSPECTOR")) {
      content += (content && !content.endsWith("\n") ? "\n" : "") + "EX_DEV_CLIENT_NETWORK_INSPECTOR=true\n";
    }
  } else {
    // Remove network inspector from global properties
    content = content.replace(/EX_DEV_CLIENT_NETWORK_INSPECTOR=true\n?/g, "");
  }

  fs.writeFileSync(propsFile, content);
}

function writeXmlConfig(projectRoot, relativePath, content) {
  const filePath = path.join(projectRoot, relativePath);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, content);
}

const withSecurityHardening = (config) => {
  // Patch main manifest (allowBackup, networkSecurityConfig, remove deeplinks)
  config = (0, config_plugins_1.withAndroidManifest)(config, (mod) => {
    patchManifest(mod.modResults);
    return mod;
  });

  // Write XML configs and patch gradle files
  config = (0, config_plugins_1.withDangerousMod)(config, [
    "android",
    (mod) => {
      const projectRoot = mod.modRequest.projectRoot;

      // Write XML security configs for main (strict: no cleartext)
      writeXmlConfig(
        projectRoot,
        "android/app/src/main/res/xml/network_security_config.xml",
        NETWORK_SECURITY_CONFIG_STRICT
      );
      writeXmlConfig(
        projectRoot,
        "android/app/src/main/res/xml/secure_store_backup_rules.xml",
        SECURE_STORE_BACKUP_RULES
      );
      writeXmlConfig(
        projectRoot,
        "android/app/src/main/res/xml/secure_store_data_extraction_rules.xml",
        SECURE_STORE_DATA_EXTRACTION_RULES
      );

      // Write XML security configs for debug variants (relaxed: allow localhost cleartext)
      writeXmlConfig(
        projectRoot,
        "android/app/src/debug/res/xml/network_security_config.xml",
        NETWORK_SECURITY_CONFIG_RELAXED
      );
      writeXmlConfig(
        projectRoot,
        "android/app/src/debugOptimized/res/xml/network_security_config.xml",
        NETWORK_SECURITY_CONFIG_RELAXED
      );

      // Patch build.gradle to add release signing config
      patchBuildGradle(path.join(projectRoot, "android/app/build.gradle"));

      // Manage gradle.properties: disable network inspector in production
      patchGradleProperties(projectRoot, false); // Global
      patchGradleProperties(projectRoot, true);  // Debug variant

      return mod;
    },
  ]);

  return config;
};

exports.default = withSecurityHardening;
