# LinkVerse

LinkVerse is a mobile app to save links from any app, sort them and find them again. It is built with Expo and React Native. The Android app is in testing. The repo has iOS code too but there is no iOS release yet

The whole app works offline and without an account. Free users keep every link on their own phone. Pro users can sync links between the Android app, the browser extension and the web library

## Features

1. **Quick Save** saves a link from the share menu of any app
2. **Link previews** fetch the title, image and site name for you
3. **Clean URLs** remove tracking parts like `utm_source` and open short links to get the real URL
4. **Duplicate check** stops the same link from being saved twice
5. **Collections and tags** keep links sorted
6. **Full text search** looks in the title, URL, domain and tags
7. **Import and export** reads a bookmarks HTML file and exports your library as JSON

These need Pro

1. **Sync** between devices
2. **Dead link checks** find saved pages that no longer open
3. **Resurface reminders** bring back links you saved earlier

## Tech stack

| Part | Tool |
| --- | --- |
| App | Expo 56, React Native 0.85, React 19, TypeScript |
| Screens | Expo Router |
| Styling | NativeWind |
| Local database | `expo-sqlite` with SQLCipher |
| Login and sync | Supabase |
| Payment | Paddle on the LinkVerse website |
| Crash reports | Sentry |

## Run it on your computer

You need Node.js 20 or newer, JDK 17 and Android Studio with the Android SDK. For iOS you need a Mac with Xcode

```bash
git clone https://github.com/piyush-malviya-QA/Linkverse.git
cd Linkverse
npm ci
cp .env.example .env
npm run android
```

Use `npm run ios` for iOS. The app has its own native code so it does not run in Expo Go

### Environment variables

Every `EXPO_PUBLIC_` value ends up inside the app and anyone can read it. Never put a secret in one

| Variable | What it is for |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase `anon` key |
| `EXPO_PUBLIC_SENTRY_DSN` | Sentry address for crash reports |
| `EXPO_PUBLIC_WEBSITE_URL` | Website URL. The default is `https://geassforge.com` |

> The Supabase values have a fallback in `utils/supabase.ts` that points to the real project. Set your own values if you don't want to touch real data

## Tests

```bash
npm run test:offline     # all offline tests
npm run typecheck        # TypeScript check
npm run security:check   # looks for unsafe code patterns
npm run test:links       # tests real links and needs internet
```

The app and the extension must use the same sync rules. This command compares them

```bash
npx tsx test/sync-contract-parity.ts ../Linkverse-extension
```

## Build a release

1. Copy `BUILD_SETUP.env.template` to `BUILD_SETUP.env`
2. Fill in the keystore path and passwords. Git ignores this file
3. Run `./build-release.sh`

Every release build raises the version by itself. The Android version is in `android/version.properties`

## Folders

| Path | What is inside |
| --- | --- |
| `app/` | Screens |
| `components/` | Shared UI parts |
| `utils/` | Link preview, database, import, export and reminders |
| `utils/sync/` | Sync engine and sync rules |
| `modules/` | Native Android modules for sharing and fetching pages |
| `plugins/` | Expo config plugins |
| `supabase/` | Database migrations and edge functions |
| `test/` | Test suites and fixtures |

## Sync

Sync needs an active Pro plan and the user's consent. The database checks both so an old app version can't skip the check. Read [`supabase/PRO_SYNC_MIGRATION.md`](supabase/PRO_SYNC_MIGRATION.md) for details

## Related repos

1. [Linkverse-extension](https://github.com/piyush-malviya-QA/Linkverse-extension) is the browser extension
2. [linkverse-website](https://github.com/piyush-malviya-QA/linkverse-website) is the website, web library and billing

## License

This is a private project. No license is given to copy or reuse the code
