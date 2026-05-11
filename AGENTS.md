# LinkVerse — Agent Notes

React Native bookmark manager built with Expo SDK 55. File-based routing via `expo-router`, local SQLite via `expo-sqlite`, styling via NativeWind (Tailwind), UI components via `react-native-paper`.

## Project structure

- `app/` — Expo Router pages. `app/_layout.tsx` is the root layout; `app/(tabs)/` contains the main tab screens. `app/index.tsx` just redirects to `/(tabs)`.
- `components/` — Reusable UI components. **Note:** `eslint.config.js` explicitly ignores this directory.
- `utils/` — DB layer, share handlers, link checkers, platform detection, polyfills.
- `constants/` — Design tokens (`theme.ts`), image/icon assets.
- `interfaces/` — Shared TypeScript types (e.g., `Link`, `Collection`).

## Developer commands

- `npm start` — Start the Expo dev server.
- `npm run android` / `npm run ios` — Run on device/simulator via `expo run:*`.
- `npm run web` — Start web dev server.
- `npm run lint` — Run ESLint (`expo lint`).
- `npm run clean` — Deep clean (`react-native-clean-project`). Useful when Metro or native builds get stuck.
- `npm run fix:connection` — Run connection-fix script.
- `npx expo-doctor@latest` — Validate Expo SDK compatibility.

## Styling & theming

- **NativeWind**: Tailwind classes work in JSX. Config in `tailwind.config.js`; CSS entry is `app/globals.css`. Babel preset includes `nativewind`.
- **Design tokens**: Use `N` object from `constants/theme.ts` for Notion-style colors (e.g., `N.inkMuted`, `N.tagBlue`). Do not hardcode matching hex values elsewhere.
- **Dark mode**: `react-native-paper` themes (`lightTheme` / `darkTheme`) are chosen via `useColorScheme()` in the tab layout.

## Database & migrations

- Uses `expo-sqlite` (legacy `openDatabaseAsync` API). DB file: `linkverse.db`.
- **Migrations are imperative and tracked via AsyncStorage keys** (`db_migrated_v1` through `v6`). Adding a schema change requires a new migration key and an `ALTER TABLE` or `CREATE TABLE` block in `utils/db.ts`.
- Default collections are seeded in `runMigrationV6` if the collections table is empty.

## Share extension & deep linking

- Receives shared URLs via `react-native-receive-sharing-intent`.
- **Do NOT call `clearReceivedFiles()`** — it permanently disables warm-start processing. Rely on `getReceivedFiles()`; the native layer nulls the intent after each read.
- Deep link schemes: `linkverse://` and `com.save.linkverse://`.

## Background tasks

- `expo-background-task` (replaces deprecated `expo-background-fetch`) is registered at app startup (see `app/_layout.tsx`). Minimum interval is 1440 minutes (1 day) via `registerTaskAsync`. It uses WorkManager (Android) and BGTaskScheduler (iOS) for reliable background execution.
- `expo-notifications` handler is set up in the root layout; channels are created on Android.

## Build & deploy

- EAS config in `eas.json`. Build profiles:
  - `development` — debug APK with dev client.
  - `preview` — internal distribution APK.
  - `production` — AAB with auto-incremented version.
- Sentry DSN is hardcoded in `app/_layout.tsx`.

## Lint / typecheck quirks

- `eslint.config.js` ignores `dist/*` **and `components/*`**. Linting components is skipped by design.
- `tsconfig.json` path alias: `@/*` maps to `./*`.

## Dependency notes

- `patch-package` + `postinstall-postinstall` are installed. Patches live in `patches/` if any are present.
- Several packages have exact versions pinned to Expo SDK 55 compat (e.g., `expo-*`, `react-native-reanimated`, `react-native-gesture-handler`). Prefer `expo install` when adding deps.
