# Upgrade/Downgrade Impact Analysis

## Context
This project is currently an Expo + React Native app with:
- native mobile targets (Android/iOS) and optional web support via Expo Router
- local file-based storage for links (`expo-file-system`)
- URL metadata extraction with a fallback chain (LinkPreview → Microlink → HTML scraping)
- AI categorization flow currently integrated in-app.

---

## 1) Impact of converting the codebase to Flutter

### Executive summary
Converting this codebase from Expo/React Native to Flutter is a **full-platform rewrite**, not a migration-in-place. 
Expect substantial reimplementation effort across UI, navigation, state management, platform integrations, and build/release pipelines.

### Scope impact

#### Application layer
- **UI layer rewrite required**: React Native components (`react-native-paper`, custom components, Expo Router screens) must be rebuilt using Flutter widgets (e.g., Material 3).
- **Navigation rewrite required**: Expo Router file-based navigation maps to Flutter routing (`go_router`, `auto_route`, or Navigator 2.0).
- **State rewrite likely**: React hooks/context patterns will be replaced with a Flutter state solution (Provider, Riverpod, Bloc, etc.).

#### Platform/service integrations
- **Share handling** (`react-native-share-menu`) must be replaced with Flutter share-intent plugins.
- **File persistence** (`expo-file-system`) must be replaced (`path_provider`, `dart:io`, sqflite/hive/isar).
- **Auth and third-party SDKs** (e.g., Google Sign-In, Supabase) must be re-integrated using Flutter packages and re-tested per platform.
- **Camera/clipboard/webview/haptics/icons** all need plugin substitution and behavioral parity testing.

#### Build/release operations
- CI/CD must change from Expo/EAS oriented workflows to Flutter-native pipelines.
- Team workflows (debugging, OTA update strategy, release tooling) will shift.

### Engineering impact
- **High initial cost**: most reusable assets are business logic concepts, not direct code.
- **Parallel-run period recommended**: maintain RN app while Flutter reaches feature parity to reduce business risk.
- **Skill shift**: TypeScript/React expertise to Dart/Flutter expertise.

### Product impact
- Potentially improved animation/render performance in certain flows.
- Higher short-term delivery risk due to parity gaps and regression surface.
- Feature velocity likely decreases during rewrite window.

### Security/compliance impact
- Security posture can improve if secrets are centralized and networking is moved server-side.
- Must revalidate all platform permissions and data handling in the new app.

### Timeline risk bands (order-of-magnitude)
- **POC/architecture validation**: 2–4 weeks.
- **Feature parity MVP**: 2–4 months (team dependent).
- **Production hardening + migration support**: additional 1–2 months.

### Recommendation
Only convert to Flutter if there is a strategic reason (shared skillset, long-term platform strategy, or measurable performance/business gains). 
If current product priorities are feature delivery and lower risk, incremental modernization inside React Native is usually lower cost.

---

## 2) Impact of replacing LinkPreview/Microlink with a self-hosted link-identification server

### Executive summary
Moving metadata extraction from third-party APIs to a self-hosted service is a **high-value architecture improvement** for reliability, control, cost predictability, privacy, and extensibility.
It adds backend ownership and operational overhead, but is generally a strong long-term move.

### Current-state pain points solved
- Third-party dependency outages/rate limits.
- Variable response quality and policy drift.
- API key management in client apps.
- Limited customization of extraction, caching, and anti-bot handling.

### Target-state architecture
- Mobile app calls your server endpoint (e.g., `POST /link/identify`).
- Server fetches and extracts metadata (title, description, og:image, canonical URL, content type, maybe language).
- Optional async enrichment: screenshot, readability extraction, categorization hints.
- Server returns normalized schema and confidence/error diagnostics.

### Benefits
- **Security**: keys and scraping logic stay server-side.
- **Control**: custom retry/caching/normalization/allow-deny rules.
- **Observability**: centralized logs, metrics, and alerting.
- **Cost control**: tune infra instead of paying per-call API vendors.
- **Extensibility**: add domain-specific parsers and ranking rules.

### Costs and risks
- **Ops burden**: uptime, scaling, monitoring, abuse prevention.
- **Legal/compliance**: robots/TOS considerations for crawling.
- **Complexity**: anti-bot pages, JS-rendered pages, timeouts, redirects.
- **Latency**: must optimize with caching and async processing.

### Product/UX impact
- Can improve consistency if response schema is stable.
- Might initially increase failures for difficult domains until extractor matures.
- Better resilience possible with queue/retry and stale-cache returns.

### Recommended migration strategy
1. Build a **thin compatibility layer** that returns the same fields currently consumed by the app.
2. Introduce a **feature flag** in the app:
   - primary: self-hosted endpoint
   - fallback: existing third-party chain for early rollout.
3. Add **domain-level metrics** (success rate, median latency, timeout rate).
4. Roll out gradually by user cohort, then remove third-party dependency.

### Suggested API contract (minimum)
- Input: `url`, optional `clientHints`.
- Output:
  - `resolvedUrl`
  - `title`
  - `description`
  - `image`
  - `siteName`
  - `contentType`
  - `language`
  - `status` (`ok|partial|failed`)
  - `source` (`html|og|cache|fallback`)
  - `fetchedAt`

### Infra baseline
- Stateless API service (Node/Python/Go)
- Redis cache (URL key + TTL)
- Worker queue for expensive enrichments
- Basic WAF/rate limits
- Structured logging + tracing

---

## Combined strategy recommendation
If both changes are being considered together:
1. **Do not do both at once.**
2. First migrate link-identification to self-hosted backend while staying on React Native.
3. Stabilize APIs and telemetry.
4. Then evaluate Flutter rewrite using stable backend contracts.

This sequence reduces risk, preserves delivery velocity, and isolates platform migration from service migration.
