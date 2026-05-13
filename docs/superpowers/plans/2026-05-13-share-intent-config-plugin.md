# Share Intent Config Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create an Expo config plugin that post-processes the generated `AndroidManifest.xml` to fix doubled `android.intent.action.` prefixes in intent filter action names, so the app appears in Android's share sheet after every `expo prebuild` run.

**Architecture:** A single `withAndroidManifest` config plugin (`plugins/withShareIntentFix.ts`) walks the manifest's intent filters at prebuild time and rewrites any action whose `android:name` has the prefix `android.intent.action.` repeated two or more times. The plugin is registered in `app.json` so it runs automatically on every prebuild.

**Tech Stack:** `@expo/config-plugins` (already a transitive dep via Expo SDK 55), TypeScript, `expo prebuild`

---

### Task 1: Create the config plugin

**Files:**
- Create: `plugins/withShareIntentFix.ts`

- [ ] **Step 1: Create the plugin file**

```typescript
import { withAndroidManifest } from '@expo/config-plugins';
import type { ExpoConfig } from '@expo/config-types';

const withShareIntentFix = (config: ExpoConfig) =>
  withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) return mod;

    for (const activity of application.activity ?? []) {
      for (const filter of activity['intent-filter'] ?? []) {
        for (const action of filter.action ?? []) {
          const name = action.$?.['android:name'];
          if (typeof name === 'string') {
            action.$['android:name'] = name.replace(
              /^(android\.intent\.action\.){2,}/,
              'android.intent.action.',
            );
          }
        }
      }
    }

    return mod;
  });

export default withShareIntentFix;
```

- [ ] **Step 2: Verify TypeScript compiles cleanly**

Run from the project root:
```bash
npx tsc --noEmit
```
Expected: no errors. If you see "cannot find module '@expo/config-types'" install it:
```bash
npx expo install @expo/config-types
```
Then re-run `npx tsc --noEmit`.

- [ ] **Step 3: Commit the plugin**

```bash
git add plugins/withShareIntentFix.ts
git commit -m "feat: add config plugin to fix doubled android intent action names"
```

---

### Task 2: Register the plugin in app.json

**Files:**
- Modify: `app.json`

- [ ] **Step 1: Add the plugin to the plugins array**

In `app.json`, find the `"plugins"` array inside `"expo"`. Add `"./plugins/withShareIntentFix"` as the **last** entry (after all other plugins):

```json
"plugins": [
  "expo-router",
  ["expo-splash-screen", { ... }],
  "expo-sqlite",
  "expo-background-task",
  ["@sentry/react-native/expo", { ... }],
  ["expo-sharing", { ... }],
  "./plugins/withShareIntentFix"
]
```

- [ ] **Step 2: Commit the app.json change**

```bash
git add app.json
git commit -m "feat: register withShareIntentFix config plugin in app.json"
```

---

### Task 3: Verify the fix

**Files:**
- Inspect: `android/app/src/main/AndroidManifest.xml`

- [ ] **Step 1: Run prebuild clean**

```bash
npx expo prebuild --clean --platform android
```

Expected: completes without errors.

- [ ] **Step 2: Inspect the generated manifest**

```bash
grep -A2 "intent-filter" android/app/src/main/AndroidManifest.xml | grep "action"
```

Expected output (action names must NOT have doubled prefix):
```
<action android:name="android.intent.action.SEND"/>
...
<action android:name="android.intent.action.VIEW"/>
```

If you see `android.intent.action.android.intent.action.SEND`, the plugin did not run — check that the plugin path in `app.json` matches the actual file path exactly (`./plugins/withShareIntentFix`).

- [ ] **Step 3: Build and install on device**

```bash
npx expo run:android
```

Expected: builds and installs successfully.

- [ ] **Step 4: Test share sheet on device**

1. Open Chrome on the Android device
2. Navigate to any URL (e.g. `https://github.com`)
3. Tap the Android share button
4. Confirm **LinkVerse** appears in the share sheet
5. Tap LinkVerse
6. Confirm the app opens and navigates to the quick save screen with the URL pre-filled

- [ ] **Step 5: Commit verification note**

```bash
git commit --allow-empty -m "chore: verified share intent appears in Android share sheet"
```
