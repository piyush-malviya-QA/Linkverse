# Share Intent Fix — Config Plugin Design

**Date:** 2026-05-13  
**Branch:** re-surface-2.0  
**Platform:** Android only

---

## Problem

The app does not appear in Android's share sheet. Root cause: `expo prebuild` generates malformed intent filter action names in `AndroidManifest.xml`:

```
android.intent.action.android.intent.action.SEND
```

instead of:

```
android.intent.action.SEND
```

Expo SDK 55 prepends `android.intent.action.` to whatever is in the `app.json` `intentFilters[].action` field. Since `app.json` already contains the full string `"android.intent.action.SEND"`, the prefix gets doubled. A manual fix was applied on `main` (commit `b5551fe`) but was lost when `re-surface-2.0` was branched and prebuild regenerated the manifest.

---

## Decision

Write a custom Expo config plugin (`withAndroidManifest`) that post-processes the generated manifest and rewrites doubled action name prefixes. This fix is durable — it survives every future `expo prebuild` run — and is self-documenting as a named plugin in `app.json`.

**Rejected alternatives:**
- Fix `app.json` action names to short form (`"SEND"`) — correct but relies on undocumented Expo convention, easy to re-break.
- Manually patch manifest + exclude from prebuild management — creates drift between config and reality over time.

---

## Architecture

```
app.json plugins array
  └─ plugins/withShareIntentFix.ts
        └─ withAndroidManifest (Expo mod)
              └─ walks manifest > application > activity > intentFilter > action
                    └─ rewrites android:name: removes doubled android.intent.action. prefix
```

Runs at **prebuild time only** — no runtime code, no new npm dependencies.

---

## Implementation

### File: `plugins/withShareIntentFix.ts`

- Import `withAndroidManifest` from `@expo/config-plugins`
- Walk `modResults.manifest.application[0].activity`
- For each activity, walk `intent-filter[*].action[*]`
- For each action, read `$['android:name']`
- Apply regex replace: `/^(android\.intent\.action\.){2,}/` → `"android.intent.action."`
- Return the modified manifest mod

### File: `app.json`

Add to `plugins` array:
```json
"./plugins/withShareIntentFix"
```

---

## Data Flow

1. Developer runs `expo run:android` or `expo prebuild`
2. Expo generates `AndroidManifest.xml` with doubled action names
3. `withShareIntentFix` runs in the mod pipeline, corrects the action names
4. Final manifest written to `android/app/src/main/AndroidManifest.xml` with correct actions
5. Android build proceeds; app registers correctly with the share sheet

---

## Error Handling

- If no doubled prefix is found, the manifest passes through unchanged — the plugin is a safe no-op
- Plugin does not throw; malformed or missing action entries are skipped

---

## Verification Steps

1. Run `expo prebuild --clean`
2. Inspect `android/app/src/main/AndroidManifest.xml` — confirm SEND action is `android.intent.action.SEND`
3. Run `expo run:android`
4. Open Chrome on device, share any URL → LinkVerse must appear in the share sheet
5. Tap LinkVerse → app opens and navigates to quick save screen with the shared URL
