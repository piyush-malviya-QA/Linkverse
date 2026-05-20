"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config_plugins_1 = require("@expo/config-plugins");

const withShareDialogActivity = (config) =>
  (0, config_plugins_1.withAndroidManifest)(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) return mod;

    // Remove ACTION_SEND intent filter from MainActivity
    const mainActivity = (application.activity ?? []).find(
      (a) => a.$?.["android:name"] === ".MainActivity"
    );
    if (mainActivity) {
      const existingFilters = mainActivity["intent-filter"] ?? [];
      mainActivity["intent-filter"] = existingFilters.filter((f) => {
        const actions = f.action ?? [];
        const hasSend = actions.some(
          (a) => a.$?.["android:name"] === "android.intent.action.SEND"
        );
        return !hasSend;
      });
      // Remove empty array to keep manifest clean
      if (mainActivity["intent-filter"].length === 0) {
        delete mainActivity["intent-filter"];
      }
    }

    // Add ShareDialogActivity with ACTION_SEND intent filter (skip if already present)
    const exists = (application.activity ?? []).some(
      (a) => a.$?.["android:name"] === ".ShareDialogActivity"
    );
    if (!exists) {
      application.activity.push({
        $: {
          "android:name": ".ShareDialogActivity",
          "android:excludeFromRecents": "true",
          "android:exported": "true",
          "android:taskAffinity": "",
          "android:theme": "@style/Theme.App.SplashScreen",
          "android:configChanges":
            "keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize",
          "android:windowSoftInputMode": "adjustResize",
          "android:screenOrientation": "portrait",
        },
        "intent-filter": [
          {
            action: [
              { $: { "android:name": "android.intent.action.SEND" } },
            ],
            category: [
              { $: { "android:name": "android.intent.category.DEFAULT" } },
            ],
            data: [
              { $: { "android:mimeType": "text/plain" } },
            ],
          },
        ],
      });
    }

    return mod;
  });

exports.default = withShareDialogActivity;
