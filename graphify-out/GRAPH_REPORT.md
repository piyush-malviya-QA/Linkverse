# Graph Report - .  (2026-06-01)

## Corpus Check
- 100 files · ~118,066 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 782 nodes · 1232 edges · 63 communities (32 shown, 31 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 49 edges (avg confidence: 0.77)
- Token cost: 21,000 input · 5,000 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Link Detail & Resurface|Link Detail & Resurface]]
- [[_COMMUNITY_Collections & UI Controls|Collections & UI Controls]]
- [[_COMMUNITY_Link Card Display|Link Card Display]]
- [[_COMMUNITY_Collection Management|Collection Management]]
- [[_COMMUNITY_Add Link Flow|Add Link Flow]]
- [[_COMMUNITY_Link Analysis Pipeline|Link Analysis Pipeline]]
- [[_COMMUNITY_Quick Save Flow|Quick Save Flow]]
- [[_COMMUNITY_App Initialization|App Initialization]]
- [[_COMMUNITY_Tab Navigation|Tab Navigation]]
- [[_COMMUNITY_HTTP Fetching|HTTP Fetching]]
- [[_COMMUNITY_URL Analysis Utils|URL Analysis Utils]]
- [[_COMMUNITY_Home Feed|Home Feed]]
- [[_COMMUNITY_Database Layer|Database Layer]]
- [[_COMMUNITY_Search UI|Search UI]]
- [[_COMMUNITY_Shared UI Primitives|Shared UI Primitives]]
- [[_COMMUNITY_Search Screen State|Search Screen State]]
- [[_COMMUNITY_Dead Links Manager|Dead Links Manager]]
- [[_COMMUNITY_Tag Input|Tag Input]]
- [[_COMMUNITY_Profile & Toggles|Profile & Toggles]]
- [[_COMMUNITY_TTL Cache|TTL Cache]]
- [[_COMMUNITY_Filter Dropdown|Filter Dropdown]]
- [[_COMMUNITY_Notifications|Notifications]]
- [[_COMMUNITY_Custom Dialog|Custom Dialog]]
- [[_COMMUNITY_Display Components|Display Components]]
- [[_COMMUNITY_Custom Tab Bar|Custom Tab Bar]]
- [[_COMMUNITY_Collection Data Fetch|Collection Data Fetch]]
- [[_COMMUNITY_Action Components|Action Components]]
- [[_COMMUNITY_User Agent Manager|User Agent Manager]]
- [[_COMMUNITY_Link Fetch Helpers|Link Fetch Helpers]]
- [[_COMMUNITY_Selection Controls|Selection Controls]]
- [[_COMMUNITY_Module Group 30|Module Group 30]]
- [[_COMMUNITY_Module Group 31|Module Group 31]]
- [[_COMMUNITY_Module Group 32|Module Group 32]]
- [[_COMMUNITY_Module Group 33|Module Group 33]]
- [[_COMMUNITY_Module Group 35|Module Group 35]]
- [[_COMMUNITY_Module Group 36|Module Group 36]]
- [[_COMMUNITY_Module Group 37|Module Group 37]]
- [[_COMMUNITY_Module Group 38|Module Group 38]]
- [[_COMMUNITY_Module Group 39|Module Group 39]]
- [[_COMMUNITY_Module Group 40|Module Group 40]]
- [[_COMMUNITY_Module Group 41|Module Group 41]]
- [[_COMMUNITY_Module Group 42|Module Group 42]]
- [[_COMMUNITY_Module Group 43|Module Group 43]]
- [[_COMMUNITY_Module Group 44|Module Group 44]]
- [[_COMMUNITY_Module Group 45|Module Group 45]]
- [[_COMMUNITY_Module Group 46|Module Group 46]]
- [[_COMMUNITY_Module Group 47|Module Group 47]]
- [[_COMMUNITY_Module Group 48|Module Group 48]]
- [[_COMMUNITY_Module Group 49|Module Group 49]]
- [[_COMMUNITY_Module Group 50|Module Group 50]]
- [[_COMMUNITY_Module Group 51|Module Group 51]]
- [[_COMMUNITY_Module Group 52|Module Group 52]]
- [[_COMMUNITY_Module Group 53|Module Group 53]]
- [[_COMMUNITY_Module Group 54|Module Group 54]]
- [[_COMMUNITY_Module Group 55|Module Group 55]]
- [[_COMMUNITY_Module Group 56|Module Group 56]]
- [[_COMMUNITY_Module Group 57|Module Group 57]]
- [[_COMMUNITY_Module Group 58|Module Group 58]]
- [[_COMMUNITY_Module Group 59|Module Group 59]]
- [[_COMMUNITY_Module Group 60|Module Group 60]]
- [[_COMMUNITY_Module Group 61|Module Group 61]]
- [[_COMMUNITY_Module Group 62|Module Group 62]]

## God Nodes (most connected - your core abstractions)
1. `Link interface` - 29 edges
2. `getDb()` - 21 edges
3. `updateLink()` - 21 edges
4. `analyzeLink()` - 18 edges
5. `getLinks()` - 16 edges
6. `useResponsiveSize()` - 14 edges
7. `Collection interface` - 14 edges
8. `AddLink` - 12 edges
9. `TTLCache` - 11 edges
10. `db utilities` - 11 edges

## Surprising Connections (you probably didn't know these)
- `LanguagePicker` --conceptually_related_to--> `Link interface`  [AMBIGUOUS]
  components/LanguagePicker.tsx → interfaces/interfaces.d.ts
- `AlertBanner` --conceptually_related_to--> `Link interface`  [INFERRED]
  components/AlertBanner.tsx → interfaces/interfaces.d.ts
- `StatsBar` --conceptually_related_to--> `Link interface`  [INFERRED]
  components/StatsBar.tsx → interfaces/interfaces.d.ts
- `CollectionCard` --conceptually_related_to--> `Link interface`  [INFERRED]
  components/CollectionCard.tsx → interfaces/interfaces.d.ts
- `handleSave()` --calls--> `prepareResurfaceOnSave()`  [EXTRACTED]
  app/addlink.tsx → utils/resurfaceEngine.ts

## Hyperedges (group relationships)
- **Link Save Flow: analyzeLink + db + resurfaceEngine + notificationScheduler** — app_addlink_addlink, app_quicksave_quicksavecore, utils_analyzelink_analyzelink, utils_db_db, utils_resurfaceengine_resurfaceengine, utils_notificationscheduler_notificationscheduler [INFERRED 0.95]
- **Search + Filter pattern shared across search screens** — app_search_searchscreen, app__tabs_search_searchtabscreen, components_searchbar_searchbar, components_filterbar_filterbar, components_filterdropdown_filterdropdown [INFERRED 0.85]
- **Settings toggle pattern: SettingsRow uses IOSToggle, used in Settings and Profile** — app_settings_settings, app__tabs_profile_profilescreen, components_settingsrow_settingsrow, components_iostoggle_iostoggle [EXTRACTED 0.95]
- **Selection/Toggle Input Components** — checkboxrow_component, radiooption_component, optioncard_component [INFERRED 0.95]
- **Link Status Display Components** — badge_component, statusdot_component, linkcard_component [INFERRED 0.85]
- **Tag Management and Display System** — taginput_component, tagchip_component, linkcard_component [INFERRED 0.85]
- **URL processing pipeline: extract → clean → fetch** — urlextractor_util, urlcleaner_util, browserfetch_util, urlutils_util [INFERRED 0.85]
- **Bottom-sheet modal pattern** — bottomsheet_component, languagepicker_component, customsnackbar_component [INFERRED 0.75]
- **Resurface engine operations on Link interface** — resurfaceengine_util, link_interface, linkrow_component [INFERRED 0.75]
- **Link analysis pipeline: shortener resolution → metadata + oEmbed parallel fetch → platform classification** — urlresolver_resolveurl, linkpreview_fetchlinkmetadata, oembed_fetchoembed, getplatform_getplatform, analyzelink_analyzelink [EXTRACTED 1.00]
- **TTLCache shared by urlResolver, dnsResolver, linkPreview, and oEmbed for result memoisation** — cache_ttlcache, urlresolver_resolvecache, dnsresolver_dnscache, linkpreview_previewcache, oembed_cache [EXTRACTED 1.00]
- **Background stale-link check pipeline: OS task → checkStaleLinks → checkUrlStatus → updateLink → dead-link notification** — backgroundlinkchecker_registerbackgroundtask, linkcheckerscheduler_checkstalelinks, urlresolver_checkurlstatus, db_updatelink [EXTRACTED 1.00]

## Communities (63 total, 31 thin omitted)

### Community 0 - "Link Detail & Resurface"
Cohesion: 0.05
Nodes (58): findLink(), handleMarkDone(), handleReplay(), handleSnooze(), { insets }, load(), [loading, setLoading], removeFromLists() (+50 more)

### Community 1 - "Collections & UI Controls"
Cohesion: 0.05
Nodes (41): ButtonProps, ButtonVariant, VARIANT_STYLES, Props, { bottom }, COLLECTION_ICONS, CollectionPickerProps, [collections, setCollections] (+33 more)

### Community 2 - "Link Card Display"
Cohesion: 0.06
Nodes (43): displayUrl, getSavedAtLabel(), getSavedDay(), LinkRowProps, savedAt, { scale }, TAG_COLORS, imageSource() (+35 more)

### Community 3 - "Collection Management"
Cohesion: 0.05
Nodes (33): [allCollections, setAllCollections], [collection, setCollection], collectionLinks, currentCollection, handleRenameCollection(), { id }, { insets }, [isProcessing, setIsProcessing] (+25 more)

### Community 4 - "Add Link Flow"
Cohesion: 0.06
Nodes (36): [allTags, setAllTags], analyzeUrl(), clearAll(), [collectionId, setCollectionId], handlePaste(), handleSave(), handleSubmit(), handleUrlChange() (+28 more)

### Community 5 - "Link Analysis Pipeline"
Cohesion: 0.06
Nodes (44): analyzeLink, classifyStatus, registerBackgroundTask, TTLCache (LRU+TTL generic cache), getEligibleResurfaceLinks, getLinkById, getLinks, getLinksWithPendingResurface (+36 more)

### Community 6 - "Quick Save Flow"
Cohesion: 0.06
Nodes (35): [allTags, setAllTags], analyze(), [collectionId, setCollectionId], [error, setError], handleSave(), [ignored, setIgnored], { insets }, isMountedRef (+27 more)

### Community 7 - "App Initialization"
Cohesion: 0.06
Nodes (29): [dbInitError, setDbInitError], now, requestBackgroundTaskPermission(), responseSub, { t }, timer, [bgChecks, setBgChecks], currentReminder (+21 more)

### Community 8 - "Tab Navigation"
Cohesion: 0.11
Nodes (35): TabLayout, CollectionsScreen, Index (Library Tab), ProfileScreen, SearchTabScreen, AddLink, CollectionDetailScreen, DeadLinks (+27 more)

### Community 9 - "HTTP Fetching"
Cohesion: 0.09
Nodes (29): browserFetch(), BrowserFetchOptions, BrowserFetchResult, getCoherentNavigationHeaders(), nodeFetchAdapter(), pickCoherentUA(), bodyLooksLikeHtml(), checkUrlStatus() (+21 more)

### Community 10 - "URL Analysis Utils"
Cohesion: 0.13
Nodes (24): AnalysisResult, analyzeLink(), classifyStatus(), extractTitleFromUrlSlug(), getLinkById(), runMigrationV14(), fetchWithTimeout(), getPlatform() (+16 more)

### Community 11 - "Home Feed"
Cohesion: 0.07
Nodes (21): Props, Props, Props, allItems, DAY_GROUPS, EMPTY_MESSAGES, handlersRef, { insets } (+13 more)

### Community 12 - "Database Layer"
Cohesion: 0.12
Nodes (8): deleteCollection(), deleteLink(), findByUrl(), getDb(), getEligibleResurfaceLinks(), getLinksSavedOnDay(), rowToLink(), saveLink()

### Community 13 - "Search UI"
Cohesion: 0.1
Nodes (14): Props, { t }, [allLinks, setAllLinks], [collections, setCollections], [domains, setDomains], [filtered, setFiltered], q, [query, setQuery] (+6 more)

### Community 14 - "Shared UI Primitives"
Cohesion: 0.11
Nodes (20): AlertBanner, BottomSheet, browserFetch, CollectionCard, CustomSnackbar, CustomTabBar, imageValidator, LanguagePicker (+12 more)

### Community 15 - "Search Screen State"
Cohesion: 0.11
Nodes (15): [allCollections, setAllCollections], [allDomains, setAllDomains], [allTags, setAllTags], filteredLinks, insets, [links, setLinks], [loading, setLoading], [searchQuery, setSearchQuery] (+7 more)

### Community 16 - "Dead Links Manager"
Cohesion: 0.12
Nodes (9): colors, { insets }, isFocused, [links, setLinks], { t }, Props, Props, Props (+1 more)

### Community 17 - "Tag Input"
Cohesion: 0.16
Nodes (12): addTag(), CHIP_COLORS, colors, [focused, setFocused], handleKeyPress(), handleSubmit(), [input, setInput], inputRef (+4 more)

### Community 18 - "Profile & Toggles"
Cohesion: 0.14
Nodes (9): Props, initials, Props, Props, Props, [deadLinkAlerts, setDeadLinkAlerts], [healthChecks, setHealthChecks], [resurfaceReminders, setResurfaceReminders] (+1 more)

### Community 19 - "TTL Cache"
Cohesion: 0.23
Nodes (4): TTLCache, dnsCache, isPrivateIP(), resolveDNSHost()

### Community 20 - "Filter Dropdown"
Cohesion: 0.2
Nodes (8): FilterDropdownProps, filtered, FilterOption, insets, [searchText, setSearchText], selected, { t }, [visible, setVisible]

### Community 22 - "Custom Dialog"
Cohesion: 0.25
Nodes (3): CustomDialogProps, { t }, theme

### Community 23 - "Display Components"
Cohesion: 0.29
Nodes (8): Badge, LinkCard, PlainInput, SearchPill, SegmentControl, StatusDot, TagChip, TagInput

### Community 25 - "Collection Data Fetch"
Cohesion: 0.4
Nodes (5): fetchData(), fetchCollections(), getCollections(), getDistinctDomains(), getDistinctTags()

### Community 26 - "Action Components"
Cohesion: 0.4
Nodes (5): Button, CollectionPicker, CustomDialog, EmptyState, FAB

### Community 27 - "User Agent Manager"
Cohesion: 0.4
Nodes (5): getHeadersWithUserAgent, getNextChromeAndroid, getNextSafariIOS, UserAgentManager, userAgentManager singleton

### Community 28 - "Link Fetch Helpers"
Cohesion: 0.5
Nodes (4): fetchLinks(), fetchLinks(), getLinks(), searchLinks()

### Community 29 - "Selection Controls"
Cohesion: 0.67
Nodes (4): CheckboxRow, OptionCard, RadioOption, Tooltip

### Community 31 - "Module Group 31"
Cohesion: 0.67
Nodes (3): LargeTitle, NavBar, ProfileCard

### Community 32 - "Module Group 32"
Cohesion: 0.67
Nodes (3): navigateToQuickSave, setupDeepLinking, setupShareIntents

### Community 33 - "Module Group 33"
Cohesion: 0.67
Nodes (3): initDb, DB migrations V1-V14, saveLink

## Ambiguous Edges - Review These
- `LanguagePicker` → `Link interface`  [AMBIGUOUS]
  components/LanguagePicker.tsx · relation: conceptually_related_to

## Knowledge Gaps
- **365 isolated node(s):** `Props`, `{ t }`, `{ id }`, `[collection, setCollection]`, `[links, setLinks]` (+360 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `LanguagePicker` and `Link interface`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `Link interface` connect `Tab Navigation` to `Link Detail & Resurface`, `Collections & UI Controls`, `Link Card Display`, `Collection Management`, `Add Link Flow`, `Quick Save Flow`, `App Initialization`, `URL Analysis Utils`, `Home Feed`, `Database Layer`, `Search UI`, `Search Screen State`, `Dead Links Manager`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Why does `useResponsiveSize()` connect `Collections & UI Controls` to `Link Detail & Resurface`, `Link Card Display`, `Collection Management`, `Add Link Flow`, `Quick Save Flow`, `App Initialization`, `Home Feed`, `Dead Links Manager`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `Collection interface` connect `Tab Navigation` to `Link Detail & Resurface`, `Collections & UI Controls`, `Collection Management`, `Database Layer`, `Search UI`, `Search Screen State`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **What connects `Props`, `{ t }`, `{ id }` to the rest of the system?**
  _365 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Link Detail & Resurface` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._
- **Should `Collections & UI Controls` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._