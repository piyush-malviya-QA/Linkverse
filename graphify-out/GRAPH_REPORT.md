# Graph Report - .  (2026-05-12)

## Corpus Check
- 83 files · ~137,429 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 402 nodes · 676 edges · 68 communities (48 shown, 20 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 57 edges (avg confidence: 0.83)
- Token cost: 9,500 input · 2,100 output

## Community Hubs (Navigation)
- [[_COMMUNITY_QuickSave Flow|QuickSave Flow]]
- [[_COMMUNITY_Home & Dead Links UI|Home & Dead Links UI]]
- [[_COMMUNITY_App Bootstrap & Permissions|App Bootstrap & Permissions]]
- [[_COMMUNITY_Link Details & Collections|Link Details & Collections]]
- [[_COMMUNITY_Android Share Fix Plan|Android Share Fix Plan]]
- [[_COMMUNITY_Core Data & AutoSave|Core Data & AutoSave]]
- [[_COMMUNITY_App Config & Assets|App Config & Assets]]
- [[_COMMUNITY_Agent Notes & Tech Stack|Agent Notes & Tech Stack]]
- [[_COMMUNITY_UserAgent Manager|UserAgent Manager]]
- [[_COMMUNITY_Dead Link Recovery|Dead Link Recovery]]
- [[_COMMUNITY_Tag Input|Tag Input]]
- [[_COMMUNITY_Minimize App Bridge|Minimize App Bridge]]
- [[_COMMUNITY_ID Generator|ID Generator]]
- [[_COMMUNITY_Android MainActivity|Android MainActivity]]
- [[_COMMUNITY_DB Migrations|DB Migrations]]
- [[_COMMUNITY_Custom Dialog|Custom Dialog]]
- [[_COMMUNITY_Add Link & Share Intent|Add Link & Share Intent]]
- [[_COMMUNITY_Share Handler|Share Handler]]
- [[_COMMUNITY_Component Barrel|Component Barrel]]
- [[_COMMUNITY_Android Build System|Android Build System]]
- [[_COMMUNITY_Android MainApplication|Android MainApplication]]
- [[_COMMUNITY_Collection Picker|Collection Picker]]
- [[_COMMUNITY_App Icons & Splash|App Icons & Splash]]
- [[_COMMUNITY_NativeWind Toolchain|NativeWind Toolchain]]
- [[_COMMUNITY_Community 24|Community 24]]
- [[_COMMUNITY_Community 25|Community 25]]
- [[_COMMUNITY_Community 26|Community 26]]
- [[_COMMUNITY_Community 39|Community 39]]
- [[_COMMUNITY_Community 40|Community 40]]
- [[_COMMUNITY_Community 41|Community 41]]
- [[_COMMUNITY_Community 42|Community 42]]
- [[_COMMUNITY_Community 43|Community 43]]
- [[_COMMUNITY_Community 44|Community 44]]
- [[_COMMUNITY_Community 45|Community 45]]
- [[_COMMUNITY_Community 46|Community 46]]
- [[_COMMUNITY_Community 47|Community 47]]
- [[_COMMUNITY_Community 64|Community 64]]
- [[_COMMUNITY_Community 65|Community 65]]
- [[_COMMUNITY_Community 66|Community 66]]
- [[_COMMUNITY_Community 67|Community 67]]

## God Nodes (most connected - your core abstractions)
1. `N Notion design tokens` - 17 edges
2. `getDb()` - 16 edges
3. `checkLinkStatus()` - 13 edges
4. `analyzeUrl()` - 12 edges
5. `generateLinkId()` - 12 edges
6. `fetchOEmbed()` - 12 edges
7. `findByUrl()` - 11 edges
8. `resolveUrl()` - 11 edges
9. `analyze` - 11 edges
10. `LinkVerse` - 11 edges

## Surprising Connections (you probably didn't know these)
- `handleSave()` --conceptually_related_to--> `Save Icon`  [INFERRED]
  app/(tabs)/addlink.tsx → assets/icons/save.png
- `SearchRoute()` --conceptually_related_to--> `Search Icon`  [INFERRED]
  /Volumes/piyush/QA/personal/Linkverse/Linkverse/components/PureMaterialBottomNavigation.tsx → assets/icons/search.png
- `ProfileRoute()` --conceptually_related_to--> `Person Icon`  [INFERRED]
  /Volumes/piyush/QA/personal/Linkverse/Linkverse/components/PureMaterialBottomNavigation.tsx → assets/icons/person.png
- `react-native-receive-sharing-intent` --semantically_similar_to--> `AndroidManifest Intent Filters`  [INFERRED] [semantically similar]
  AGENTS.md → docs/superpowers/plans/2026-05-11-android-startup-share-fixes.md
- `react-native-receive-sharing-intent` --semantically_similar_to--> `react-native-share-menu`  [INFERRED] [semantically similar]
  AGENTS.md → docs/superpowers/plans/2026-05-11-android-startup-share-fixes.md

## Hyperedges (group relationships)
- **NativeWind build toolchain** — tailwind_config_tailwindconfig, metro_config_config, babel_config_babelconfig, postcss_config_postcssconfig [EXTRACTED 1.00]
- **UI Icon Library** — volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_arrow_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_home_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_link_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_logo_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_person_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_play_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_save_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_search_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_star_png [INFERRED 0.75]
- **Link Auto-Save Pipeline** — autosave_autosave, autosave_fetchlinkmetadata, urlresolver_resolveurl, linkchecker_checklinkstatus, getplatform_getplatform [INFERRED 0.85]
- **Database Migration Pipeline** — db_runmigration, db_runmigrationv2, db_runmigrationv3, db_runmigrationv4, db_runmigrationv5, db_runmigrationv6 [EXTRACTED 1.00]
- **Link Save Pipeline: resolve URL → check status → fetch metadata → save** — utils_urlresolver_resolveurl, utils_linkchecker_checklinkstatus, utils_oembed_fetchoembed, utils_getplatform_getplatform, app_quicksave_analyze, tabs_addlink_analyzeurl [INFERRED 0.95]
- **Background Task: register → run → check stale links → notify** — utils_backgroundlinkchecker_registerbackgroundtask, utils_backgroundlinkchecker_backgroundtask, utils_backgroundlinkchecker_repingstalelinks, utils_linkchecker_checklinkstatus [EXTRACTED 1.00]
- **Share/Deep-link flow: intent received → extract URL → navigate to QuickSave** — utils_sharehandler_setupshareintents, utils_sharehandler_extracturl, utils_sharehandler_navigatetoquicksave, app_quicksave [EXTRACTED 1.00]
- **Minimize App Native Bridge Pattern** — minimizeapp_module, minimizeapp_package, mainapplication [EXTRACTED 1.00]
- **Android Gradle Build System** — android_root_build, android_settings_gradle, android_app_build [EXTRACTED 1.00]
- **UI Component Barrel Export** — components_index, linkcard_component, customdialog_component, customsnackbar_component, customtabbar_component [EXTRACTED 1.00]
- **All Android launcher icon variants (square, round, foreground) across all pixel densities (mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi) - Linkverse purple gradient chain+bookmark+sparkle brand icon** — ic_launcher, ic_launcher_round, ic_launcher_foreground [EXTRACTED 1.00]
- **Splash screen logo across all pixel densities (mdpi, hdpi, xhdpi, xxhdpi, xxxhdpi) - Linkverse logo displayed at app launch** — splashscreen_logo [EXTRACTED 1.00]
- **All Linkverse brand visual assets sharing the same design language: purple gradient, chain link icon, bookmark icon, sparkle accent** — ic_launcher, ic_launcher_round, ic_launcher_foreground, splashscreen_logo [INFERRED 0.95]

## Communities (68 total, 20 thin omitted)

### Community 0 - "QuickSave Flow"
Cohesion: 0.05
Nodes (66): [allTags, setAllTags], analyze, [collectionId, setCollectionId], [error, setError], handleSave(), isMountedRef, Phase, [phase, setPhase] (+58 more)

### Community 1 - "Home & Dead Links UI"
Cohesion: 0.11
Nodes (20): CustomSnackbar(), onPress(), getSavedAtLabel(), getSavedDay(), tagColor(), AddLinkRoute(), HomeRoute(), ProfileRoute() (+12 more)

### Community 2 - "App Bootstrap & Permissions"
Cohesion: 0.09
Nodes (27): IndexScreen (app/index.tsx), RootLayout (_layout.tsx), [isEmulator, setIsEmulator], requestBackgroundFetchPermission(), requestBackgroundTaskPermission(), requestNotificationPermission(), responseSub, RootLayout app bootstrap (+19 more)

### Community 3 - "Link Details & Collections"
Cohesion: 0.18
Nodes (25): close(), fetchCollections(), getIcon(), handleCreate(), InlineText(), PropertyRow(), createCollection(), deleteCollection() (+17 more)

### Community 4 - "Android Share Fix Plan"
Cohesion: 0.11
Nodes (24): AndroidManifest Intent Filters, BackHandler.exitApp(), deadlinks Screen, MoveToBack Native Module, Disable New Architecture, quicksave Screen, react-native-share-menu, AsyncStorage Migration Tracking (+16 more)

### Community 5 - "Core Data & AutoSave"
Cohesion: 0.13
Nodes (21): autoSave, fetchLinkMetadata, LinkMetadata, notify, deleteCollection, findByUrl, getLinkById, getLinks (+13 more)

### Community 6 - "App Config & Assets"
Cohesion: 0.19
Nodes (14): App Configuration, Arrow Icon, Home Icon, Link Icon, App Logo Icon, Person Icon, Play Icon, Save Icon (+6 more)

### Community 7 - "Agent Notes & Tech Stack"
Cohesion: 0.16
Nodes (14): AGENTS.md — Agent Notes for LinkVerse, expo-background-task (WorkManager/BGTaskScheduler), DB Migrations (AsyncStorage tracked, utils/db.ts), EAS Build Config (eas.json), expo-splash-screen integration, expo-sqlite (local DB), MainActivity (Android), MainApplication (Android Application) (+6 more)

### Community 9 - "Dead Link Recovery"
Cohesion: 0.2
Nodes (10): DeadLinks(), fetchLinks function, fetchLink function, FormattedDescription component, InlineText component, LinkDetails detail view, persistUpdate function, PropertyRow component (+2 more)

### Community 10 - "Tag Input"
Cohesion: 0.54
Nodes (6): addTag(), handleBlur(), handleKeyPress(), handleSubmit(), removeTag(), tagColor()

### Community 12 - "ID Generator"
Cohesion: 0.62
Nodes (5): createSecureRandomPart(), generateAppId(), getAppId(), getAppInfo(), resetUserCounter()

### Community 14 - "DB Migrations"
Cohesion: 0.29
Nodes (7): initDb, runMigration, runMigrationV2, runMigrationV3, runMigrationV4, runMigrationV5, runMigrationV6

### Community 15 - "Custom Dialog"
Cohesion: 0.53
Nodes (4): getIconColor(), getIconName(), handleCancel(), handleConfirm()

### Community 16 - "Add Link & Share Intent"
Cohesion: 0.4
Nodes (6): QuickSave share receiver, AddLink manual entry, handleSave function, validateUrl function, Ignore flag for private URLs, Share intent handling flow

### Community 17 - "Share Handler"
Cohesion: 0.4
Nodes (5): MainActivity, extractUrl, navigateToQuickSave, setupDeepLinking, setupShareIntents

### Community 18 - "Component Barrel"
Cohesion: 0.4
Nodes (5): Components Index (barrel export), CustomDialog Component, CustomSnackbar Component, CustomTabBar Component, LinkCard Component

### Community 19 - "Android Build System"
Cohesion: 0.5
Nodes (4): Android App Build Gradle, Android Root Build Gradle, Android Settings Gradle, Hermes JavaScript Engine

### Community 21 - "Collection Picker"
Cohesion: 0.83
Nodes (4): CollectionPicker, createCollection, getCollections, Collection

### Community 22 - "App Icons & Splash"
Cohesion: 0.83
Nodes (4): Android Launcher Icon (ic_launcher) - Square, Android Adaptive Icon Foreground Layer (ic_launcher_foreground) - Chain+Bookmark+Sparkle on Purple Gradient, Android Launcher Icon Round (ic_launcher_round) - Circular Mask, Splash Screen Logo - Linkverse brand logo on white/transparent background, purple gradient rounded square with chain+bookmark+sparkle icon

### Community 23 - "NativeWind Toolchain"
Cohesion: 1.0
Nodes (3): Babel NativeWind preset, Metro NativeWind config, Tailwind NativeWind config

## Knowledge Gaps
- **112 isolated node(s):** `Android Settings Gradle`, `fetchLinks function`, `validateUrl function`, `handleSave function`, `Layout tab wrapper` (+107 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Expo Router (file-based routing)` connect `Home & Dead Links UI` to `QuickSave Flow`, `App Bootstrap & Permissions`, `Link Details & Collections`, `Agent Notes & Tech Stack`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Why does `AGENTS.md — Agent Notes for LinkVerse` connect `Agent Notes & Tech Stack` to `Home & Dead Links UI`, `App Bootstrap & Permissions`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Why does `react-native-paper (UI components)` connect `Home & Dead Links UI` to `Agent Notes & Tech Stack`, `Custom Dialog`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `analyzeUrl()` (e.g. with `analyze` and `Link Analysis Pipeline`) actually correct?**
  _`analyzeUrl()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Android Settings Gradle`, `fetchLinks function`, `validateUrl function` to the rest of the system?**
  _112 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `QuickSave Flow` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Home & Dead Links UI` be split into smaller, more focused modules?**
  _Cohesion score 0.11 - nodes in this community are weakly interconnected._