"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_plugins_1 = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

// Re-applies the Keep-style share-flow native bits every time `expo prebuild`
// (re)generates the android/ folder. Without this, a clean prebuild on a
// teammate's machine, in CI, or in EAS Build would silently undo all the
// work needed for ShareDialogActivity to function. Keep this plugin in sync
// with any manual edits made to android/app/src/main/java/com/save/linkverse/.
//
// Pairs with plugins/withShareDialogActivity.js, which handles the manifest
// entry for the same activity, and with the local Expo module at
// modules/share-module/, which provides the ShareModule native bridge.

const PKG = "com.save.linkverse";
const PKG_PATH = PKG.replace(/\./g, "/");
const MAIN_ACTIVITY_PATH = `android/app/src/main/java/${PKG_PATH}/MainActivity.kt`;
const MAIN_APPLICATION_PATH = `android/app/src/main/java/${PKG_PATH}/MainApplication.kt`;
const SHARE_DIALOG_ACTIVITY_PATH = `android/app/src/main/java/${PKG_PATH}/ShareDialogActivity.kt`;

const SHARE_DIALOG_ACTIVITY_KT = `package ${PKG}

import android.content.Intent
import android.os.Bundle

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper
import expo.modules.splashscreen.SplashScreenManager

class ShareDialogActivity : ReactActivity() {
    override fun getMainComponentName() = "quicksaveEntry"

    override fun onCreate(savedInstanceState: Bundle?) {
        // Theme.App.SplashScreen is not Theme.AppCompat-derived. Registering
        // the splash swaps it to AppTheme before ReactActivity (which extends
        // AppCompatActivity) calls setContentView, avoiding
        // IllegalStateException: You need to use a Theme.AppCompat theme.
        SplashScreenManager.registerOnActivity(this)

        val text = intent?.getStringExtra(Intent.EXTRA_TEXT) ?: ""
        val subject = intent?.getStringExtra(Intent.EXTRA_SUBJECT) ?: ""
        val raw = if (text.isNotBlank()) text else subject
        if (raw.isNotBlank()) {
            expo.modules.sharemodule.ShareModule.pendingUrl = raw.trim()
        }
        if (BuildConfig.DEBUG) {
            android.util.Log.d(
                "ShareDialog",
                "onCreate hash=\${hashCode()} pendingUrl=\${expo.modules.sharemodule.ShareModule.pendingUrl}"
            )
        }

        super.onCreate(null)
    }

    override fun createReactActivityDelegate(): ReactActivityDelegate {
        return ReactActivityDelegateWrapper(
            this,
            BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
            object : DefaultReactActivityDelegate(
                this,
                mainComponentName,
                fabricEnabled
            ) {}
        )
    }
}
`;

function patchMainActivity(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, "utf8");

  // Strip onNewIntent — share intents are owned by ShareDialogActivity,
  // not MainActivity, so MainActivity does not need to forward them.
  const onNewIntentRe = /[\t ]*\/\/ Required by.*\n[\t ]*override fun onNewIntent\(intent: Intent\)[\s\S]*?setIntent\(intent\)[\t ]*\n[\t ]*\}\n*/;
  if (onNewIntentRe.test(content)) {
    content = content.replace(onNewIntentRe, "");
  }

  if (!content.includes("onNewIntent") && content.includes("import android.content.Intent\n")) {
    content = content.replace("import android.content.Intent\n", "");
  }

  fs.writeFileSync(filePath, content);
}

function patchMainApplication(filePath) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, "utf8");

  // Pre-warm the React runtime in onCreate so ShareDialogActivity opens
  // against a hot bundle (sub-second cold-start UX). Insert exactly once
  // immediately after loadReactNative(this).
  if (!content.includes("reactHost.start()")) {
    content = content.replace(
      /(loadReactNative\(this\)\s*\n)/,
      "$1    // Pre-warm the React runtime so ShareDialogActivity launches with a hot bundle.\n    reactHost.start()\n"
    );
  }

  fs.writeFileSync(filePath, content);
}

function writeShareDialogActivity(filePath) {
  // Always write the file from the template. The activity is referenced by
  // the manifest entry produced by withShareDialogActivity.js — if the file
  // is missing post-prebuild, the build fails to resolve the class.
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, SHARE_DIALOG_ACTIVITY_KT);
}

const withNativeShareFix = (config) => {
  return (0, config_plugins_1.withDangerousMod)(config, [
    "android",
    (mod) => {
      const projectRoot = mod.modRequest.projectRoot;

      patchMainActivity(path.join(projectRoot, MAIN_ACTIVITY_PATH));
      patchMainApplication(path.join(projectRoot, MAIN_APPLICATION_PATH));
      writeShareDialogActivity(path.join(projectRoot, SHARE_DIALOG_ACTIVITY_PATH));

      return mod;
    },
  ]);
};

exports.default = withNativeShareFix;
