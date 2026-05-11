# Graph Report - /Volumes/piyush/QA/personal/Linkverse/Linkverse  (2026-05-11)

## Corpus Check
- 82 files · ~139,295 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 273 nodes · 420 edges · 44 communities (29 shown, 15 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 61 edges (avg confidence: 0.81)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_URL Analysis & Saving|URL Analysis & Saving]]
- [[_COMMUNITY_Database & Collections|Database & Collections]]
- [[_COMMUNITY_UI Assets & Navigation|UI Assets & Navigation]]
- [[_COMMUNITY_Project Documentation|Project Documentation]]
- [[_COMMUNITY_Link Display Components|Link Display Components]]
- [[_COMMUNITY_Core Data Types|Core Data Types]]
- [[_COMMUNITY_App Infrastructure|App Infrastructure]]
- [[_COMMUNITY_ID Generation|ID Generation]]
- [[_COMMUNITY_User Agent Manager|User Agent Manager]]
- [[_COMMUNITY_Link Details & Recovery|Link Details & Recovery]]
- [[_COMMUNITY_Android MainActivity|Android MainActivity]]
- [[_COMMUNITY_DB Migrations|DB Migrations]]
- [[_COMMUNITY_Share Handler|Share Handler]]
- [[_COMMUNITY_Android MainApplication|Android MainApplication]]
- [[_COMMUNITY_Collection Picker|Collection Picker]]
- [[_COMMUNITY_Build Configuration|Build Configuration]]
- [[_COMMUNITY_User Agent Helpers|User Agent Helpers]]
- [[_COMMUNITY_Dialog & Snackbar|Dialog & Snackbar]]
- [[_COMMUNITY_Tab Layout|Tab Layout]]
- [[_COMMUNITY_OEmbed Types|OEmbed Types]]
- [[_COMMUNITY_ESLint Config|ESLint Config]]
- [[_COMMUNITY_PostCSS Config|PostCSS Config]]
- [[_COMMUNITY_UserAgentManager|UserAgentManager]]
- [[_COMMUNITY_TagInput|TagInput]]
- [[_COMMUNITY_TagColor|TagColor]]
- [[_COMMUNITY_Bottom Navigation|Bottom Navigation]]
- [[_COMMUNITY_CustomTabBar|CustomTabBar]]
- [[_COMMUNITY_MainApplication|MainApplication]]

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 15 edges
2. `LinkVerse` - 11 edges
3. `analyzeUrl()` - 10 edges
4. `generateLinkId()` - 10 edges
5. `fetchOEmbed()` - 10 edges
6. `N Notion design tokens` - 10 edges
7. `initDb()` - 9 edges
8. `findByUrl()` - 9 edges
9. `Link` - 9 edges
10. `UserAgentManager` - 8 edges

## Surprising Connections (you probably didn't know these)
- `Save Icon` --conceptually_related_to--> `handleSave()`  [INFERRED]
  assets/icons/save.png → app/(tabs)/addlink.tsx
- `react-native-receive-sharing-intent` --semantically_similar_to--> `AndroidManifest Intent Filters`  [INFERRED] [semantically similar]
  AGENTS.md → docs/superpowers/plans/2026-05-11-android-startup-share-fixes.md
- `react-native-receive-sharing-intent` --semantically_similar_to--> `react-native-share-menu`  [INFERRED] [semantically similar]
  AGENTS.md → docs/superpowers/plans/2026-05-11-android-startup-share-fixes.md
- `repingStaleLinks function` --semantically_similar_to--> `repingStaleLinks()`  [INFERRED] [semantically similar]
  app/(tabs)/index.tsx → utils/backgroundLinkChecker.ts
- `Search Icon` --conceptually_related_to--> `SearchRoute()`  [INFERRED]
  assets/icons/search.png → components/PureMaterialBottomNavigation.tsx

## Hyperedges (group relationships)
- **Manual and share-based link saving flow** — app_quicksave_quicksave, app_tabs_addlink_addlink, app_quicksave_analyze, app_tabs_addlink_analyzeurl [INFERRED 0.85]
- **Stale link health monitoring** — app_tabs_index_repingstalelinks, utils_backgroundlinkchecker_repingstalelinks, utils_backgroundlinkchecker_backgroundtask, app_tabs_index_index [INFERRED 0.85]
- **NativeWind build toolchain** — tailwind_config_tailwindconfig, metro_config_config, babel_config_babelconfig, postcss_config_postcssconfig [EXTRACTED 1.00]
- **Database Migration Pipeline** — db_runmigration, db_runmigrationv2, db_runmigrationv3, db_runmigrationv4, db_runmigrationv5, db_runmigrationv6 [EXTRACTED 1.00]
- **Link Auto-Save Pipeline** — autosave_autosave, autosave_fetchlinkmetadata, urlresolver_resolveurl, linkchecker_checklinkstatus, getplatform_getplatform [INFERRED 0.85]
- **Share Intent Handling System** — agents_react_native_receive_sharing_intent, 2026_05_11_android_startup_share_fixes_androidmanifest_intent_filters, 2026_05_11_android_startup_share_fixes_quicksave_screen, agents_clearreceivedfiles_warning, 2026_05_11_android_startup_share_fixes_react_native_share_menu [INFERRED 0.75]
- **Dead Link Detection Feature** — monetization_strategy_dead_link_detection, 2026_05_11_android_startup_share_fixes_deadlinks_screen, monetization_strategy_repingstalelinks_bug, monetization_strategy_lastcheckedat_field, monetization_strategy_runmigrationv2 [INFERRED 0.85]
- **LinkVerse Core Tech Stack** — agents_expo_router, agents_expo_sqlite, agents_nativewind, agents_react_native_paper [EXTRACTED 1.00]
- **App Branding Configuration** — app_json, volumes_piyush_qa_personal_linkverse_linkverse_assets_images_logo_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_logo_png [EXTRACTED 1.00]
- **UI Icon Library** — volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_arrow_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_home_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_link_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_logo_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_person_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_play_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_save_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_search_png, volumes_piyush_qa_personal_linkverse_linkverse_assets_icons_star_png [INFERRED 0.75]

## Communities (44 total, 15 thin omitted)

### Community 0 - "URL Analysis & Saving"
Cohesion: 0.17
Nodes (23): handleSave(), showSnack(), Private IP protection in DNS resolution, analyzeUrl(), handlePaste(), handleSave(), handleSubmit(), handleUrlChange() (+15 more)

### Community 1 - "Database & Collections"
Cohesion: 0.14
Nodes (20): fetchCollections(), handleCreate(), createCollection(), deleteCollection(), deleteLink(), deleteLinks(), getCollectionById(), getCollections() (+12 more)

### Community 2 - "UI Assets & Navigation"
Cohesion: 0.09
Nodes (18): App Configuration, ProfileRoute(), SearchRoute(), darkTheme MD3 theme, lightTheme MD3 theme, Arrow Icon, Home Icon, Link Icon (+10 more)

### Community 3 - "Project Documentation"
Cohesion: 0.11
Nodes (24): AndroidManifest Intent Filters, BackHandler.exitApp(), deadlinks Screen, MoveToBack Native Module, Disable New Architecture, quicksave Screen, react-native-share-menu, AsyncStorage Migration Tracking (+16 more)

### Community 4 - "Link Display Components"
Cohesion: 0.13
Nodes (9): getSavedAtLabel(), getSavedDay(), addTag(), handleKeyPress(), handleSubmit(), removeTag(), N Notion design tokens, Notion-style design tokens (+1 more)

### Community 5 - "Core Data Types"
Cohesion: 0.13
Nodes (21): autoSave, fetchLinkMetadata, LinkMetadata, notify, deleteCollection, findByUrl, getLinkById, getLinks (+13 more)

### Community 6 - "App Infrastructure"
Cohesion: 0.16
Nodes (12): requestBackgroundFetchPermission(), requestNotificationPermission(), RootLayout app bootstrap, repingStaleLinks function, Daily background task interval, Stale link batch checking, backgroundTask(), registerBackgroundTask() (+4 more)

### Community 7 - "ID Generation"
Cohesion: 0.2
Nodes (14): analyze URL function, QuickSave share receiver, AddLink manual entry, analyzeUrl function, handleSave function, validateUrl function, Ignore flag for private URLs, oEmbed with link-preview-js fallback (+6 more)

### Community 9 - "Link Details & Recovery"
Cohesion: 0.2
Nodes (10): DeadLinks(), fetchLinks function, fetchLink function, FormattedDescription component, InlineText component, LinkDetails detail view, persistUpdate function, PropertyRow component (+2 more)

### Community 11 - "DB Migrations"
Cohesion: 0.29
Nodes (7): initDb, runMigration, runMigrationV2, runMigrationV3, runMigrationV4, runMigrationV5, runMigrationV6

### Community 13 - "Share Handler"
Cohesion: 0.4
Nodes (5): MainActivity, extractUrl, navigateToQuickSave, setupDeepLinking, setupShareIntents

### Community 15 - "Collection Picker"
Cohesion: 0.83
Nodes (4): CollectionPicker, createCollection, getCollections, Collection

### Community 16 - "Build Configuration"
Cohesion: 1.0
Nodes (3): Babel NativeWind preset, Metro NativeWind config, Tailwind NativeWind config

## Knowledge Gaps
- **55 isolated node(s):** `fetchLinks function`, `validateUrl function`, `handleSave function`, `Layout tab wrapper`, `fetchLink function` (+50 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **15 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `DeadLinks()` connect `Link Details & Recovery` to `Link Display Components`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Why does `N Notion design tokens` connect `Link Display Components` to `URL Analysis & Saving`, `Database & Collections`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `analyzeUrl()` (e.g. with `resolveUrl()` and `findByUrl()`) actually correct?**
  _`analyzeUrl()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Are the 2 inferred relationships involving `generateLinkId()` (e.g. with `analyzeUrl()` and `autoSave()`) actually correct?**
  _`generateLinkId()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Are the 3 inferred relationships involving `fetchOEmbed()` (e.g. with `analyzeUrl()` and `fetchLinkMetadata()`) actually correct?**
  _`fetchOEmbed()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `fetchLinks function`, `validateUrl function`, `handleSave function` to the rest of the system?**
  _55 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Database & Collections` be split into smaller, more focused modules?**
  _Cohesion score 0.14 - nodes in this community are weakly interconnected._