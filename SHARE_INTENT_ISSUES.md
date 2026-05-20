# Share Intent Flow - Known Issues & Fix

## ⚠️ IMPORTANT: DO NOT MODIFY THIS FLOW

The share intent flow (files listed below) is highly sensitive to timing changes. Even small delays (setTimeout) or navigation method changes (router.push vs router.replace vs router.back) will break the user experience. **This code should never be modified without thorough testing of the share intent flow on both cold-start and warm-start scenarios.**

## Issue 1: Home Screen Flash (May 2026)
Share intent flow broke starting from builds after commit `2c6dcb4`. The home screen flashes before quicksave appears, and after saving, the app navigates back to home instead of returning to the source app.

### Root Cause
Three changes introduced delays and changed post-save behavior:
1. **`_layout.tsx`**: Added 500ms `setTimeout` before calling `setupShareIntents()`
2. **`shareHandler.ts`**: Added 500ms `setTimeout` + retry logic in `navigateToQuickSave()`
3. **`quicksave.tsx`**: Replaced `BackHandler.exitApp()` with `router.back()` + `minimizeApp()`

### Fix Applied
- Removed 500ms delay in `_layout.tsx`
- Removed 500ms delay + retry logic in `shareHandler.ts`
- Restored `BackHandler.exitApp()` in `quicksave.tsx`

## Issue 2: Warm-Start Share Intent Not Working (May 2026)
After saving a link and returning to the source app, subsequent shares don't trigger the quicksave screen. First share works, but 2nd/3rd shares fail.

### Root Cause
1. `MainActivity.kt` was missing `onNewIntent()` override. With `launchMode="singleTask"`, Android delivers new share intents via `onNewIntent()`, but without overriding it, the new intent was never set on the activity. The library's native module calls `mActivity.getIntent()` which returned the old/null intent.
2. `shareHandler.ts` had a `shareIntentsInitialized` guard that prevented `getReceivedFiles()` from being re-registered after the app returned from background.

### Fix Applied
- Added `onNewIntent()` override in `MainActivity.kt` to forward new intents
- Removed `shareIntentsInitialized` guard in `shareHandler.ts`
- Restored `setupShareIntents()` to the working version from commit `2c6dcb4`

## Expected Flow After Fix
1. User shares URL from source app (cold or warm start)
2. LinkVerse opens → quicksave appears directly (no home screen flash)
3. User saves → app exits back to source app (no navigation to home)
4. User shares again → quicksave appears again (warm-start works)

## Files That Must Not Be Modified Without Testing
- `app/_layout.tsx` — share intent setup timing
- `utils/shareHandler.ts` — navigation to quicksave
- `app/quicksave.tsx` — post-save exit behavior
- `android/app/src/main/java/com/save/linkverse/MainActivity.kt` — onNewIntent() for warm-start

## Reference
- Last working commit: `2c6dcb4` (fix: resolve share intent cold/warm-start and TypeScript errors)
- Breaking commits: `939ef17`, `c1b1c85`, and related share intent refactor commits
