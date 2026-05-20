# Beta Fixes Design — Responsive Layout, URL Extraction, Safe Area Insets

**Date**: 2025-05-15  
**Status**: Approved  
**Scope**: Three production issues reported by beta testers on real devices

---

## Problem Statements

### P1: In-App Flow Fails on Pasted Mixed Text
When a user shares a link with surrounding text (e.g., Hindi characters + URL), the quicksave flow works because `extractUrl()` regex extracts just the URL. But the in-app "Add Link" flow fails because `handlePaste()` and `handleUrlChange()` treat the entire pasted text as a URL, which `validator.isURL()` rejects.

**Example**: `प्रभु कहते हैं https://share.google/UbkM0wbKzLyJmYPJr` — quicksave extracts `https://share.google/UbkM0wbKzLyJmYPJr` and succeeds; addlink validates the entire string and fails.

### P2: Small Screen Layout Breakage
All 400+ dimension values are hardcoded pixels with no responsive scaling. Layouts break on screens smaller than ~6.8 inches (e.g., Nord CE5 at 6.77"). No breakpoints, no `useSafeAreaInsets`, no `PixelRatio` usage. NativeWind/Tailwind is configured but barely used — all styles are `StyleSheet.create()` with fixed values.

### P3: FAB and Bottom Elements Behind Device Navigation Bar
`edgeToEdgeEnabled=true` in gradle.properties makes the app draw behind system bars. But all screens use `SafeAreaView edges={['top','left','right']}` excluding bottom, and the FAB has `bottom: 24` hardcoded. On devices with gesture navigation, the FAB and other bottom-pinned elements sit behind the system nav bar.

---

## Architecture

### Utility Module: `utils/urlExtractor.ts`

A shared URL extraction utility used by both quicksave and addlink flows.

```typescript
export function extractUrl(text: string): string | null
```

- Matches `https?://[^\s]+` regex (same pattern as `quicksaveEntry.tsx`)
- Strips trailing punctuation: `. , ) > ] ' " ! ?`
- Falls back to matching `www.` prefix (prepends `https://`)
- Returns `null` if no URL pattern found

### Utility Module: `utils/responsive.ts`

A responsive scaling and safe area module:

```typescript
export function useSafeInsets(): { top: number; bottom: number; left: number; right: number }
export function useScale(): (size: number) => number
export function useBreakpoint(): 'small' | 'medium' | 'large'
```

- `useSafeInsets()` wraps `useSafeAreaInsets()` and returns bottom inset (zero on unsupported platforms)
- `useScale()` returns a function that scales fixed pixel values based on `width / 375` ratio (375dp is the design baseline for medium phones)
- `useBreakpoint()` returns `'small'` (<375dp), `'medium'` (375-414dp), `'large'` (>414dp)

### Layout Strategy Changes

1. **SafeAreaView**: Change all screens from `edges={['top','left','right']}` to `edges={['top']}` and use `useSafeInsets().bottom` for bottom spacing
2. **FAB**: Replace `bottom: 24` with `bottom: 16 + insets.bottom`
3. **Scroll content padding**: Replace `paddingBottom: 100/120` with `paddingBottom: tabBarHeight + insets.bottom + 24`
4. **Snackbar**: Replace `marginBottom: 80` with `marginBottom: calculatedBottomMargin`
5. **Font sizes**: Use NativeWind responsive classes or scale factor from `useScale()`
6. **Fixed-size elements**: Thumbnail `80x80` → scaled; cover `height: 180` → responsive ratio

---

## Design Details

### P1 Fix: URL Extraction in AddLink

**Files to modify**: `app/addlink.tsx`, new file `utils/urlExtractor.ts`

1. Create `utils/urlExtractor.ts` with `extractUrl()` function
2. In `addlink.tsx` `handlePaste()`: extract URL from pasted text before setting input value
3. In `addlink.tsx` `handleUrlChange()`: if auto-analyze fails on validation, try extracting URL from the text before giving up
4. In `addlink.tsx` `handleSubmit()`/`analyzeUrl()`: if `validateUrl()` fails, try `extractUrl()` as fallback before showing error

The regex pattern:
```
/https?:\/\/[^\s]+/
```
With trailing punctuation strip: `/[.,)>\]'"!?]+$/`

**Unification note**: `quicksaveEntry.tsx` and `shareHandler.ts` both have inline `extractUrl` functions. We'll extract this to the shared utility. However, `shareHandler.ts` is a locked file per AGENTS.md, so we will NOT modify it. Only `quicksaveEntry.tsx` and `addlink.tsx` will use the new shared utility.

### P2 Fix: Responsive Layout with NativeWind

**Files to modify**: All screen files, all component files, `utils/responsive.ts` (new)

Migration priority order:
1. `app/(tabs)/index.tsx` — most visible, has FAB, list, header
2. `app/addlink.tsx` — second entry point
3. `app/quicksave.tsx` — share entry point (locked for content logic, but styling can change)
4. `app/links/[id].tsx` — detail view
5. `app/deadlinks.tsx` — footer bar
6. `app/resurface.tsx` — resurface view
7. Components: `LinkCard`, `CustomSnackbar`, `CustomDialog`, `CollectionPicker`, `TagInput`, `Tooltip`

For each file:
- Replace hardcoded `paddingBottom` values with dynamic calculation using `useSafeInsets()`
- Replace fixed font sizes with NativeWind responsive classes or scaled values
- Replace fixed dimensions (thumbnail 80x80, cover 180) with responsive alternatives
- Use `useScale()` for values that need device-specific scaling
- Use `useBreakpoint()` for layout reorganization on very small screens

NativeWind breakpoint configuration in `tailwind.config.js`:
```javascript
theme: {
  screens: {
    sm: '360',   // compact phones (iPhone SE, small Androids)
    md: '375',   // standard phones
    lg: '414',   // large phones
    xl: '768',   // tablets (future)
  },
},
```

### P3 Fix: Safe Area Insets for Bottom Elements

**Files to modify**: All screen files, `components/CustomSnackbar.tsx`

Key changes:
- `app/(tabs)/index.tsx`: FAB `bottom: 16 + insets.bottom`; list `paddingBottom: tabBarHeight + insets.bottom + 24`
- `components/CustomSnackbar.tsx`: `marginBottom: footerHeight + insets.bottom + 8`
- All screens: Remove `edges={['top','left','right']}` exclusion pattern; use `edges={['top']}` + manual bottom inset
- `app/deadlinks.tsx`: Footer bar `bottom: insets.bottom + 8`
- `app/addlink.tsx` and `app/quicksave.tsx`: Scroll `paddingBottom: 120 + insets.bottom`

### Theme Color Consolidation

While migrating styles, replace all hardcoded color hex values with `N.*` design tokens. Specific colors to replace:

| Raw hex | Token |
|---------|-------|
| `#2d2a26` | `N.ink` |
| `#767468` | `N.inkMuted` |
| `#9c9a94` | `N.inkFaint` |
| `#f5f4f1` | `N.bg` |
| `#ffffff` | `N.surface` |
| `#e8e7e3` | `N.border` |
| `#2563eb` | `N.accent` |

---

## Scope Boundaries

### In Scope
- URL extraction fix in addlink flow
- Responsive layout migration for all screens and components
- Safe area inset handling for FAB, snackbar, scroll content, footer bars
- Color token consolidation during style migration
- NativeWind breakpoint configuration

### Out of Scope
- Modifying `utils/shareHandler.ts` or Android native share intent code (locked files)
- Modifying `app/quicksaveEntry.tsx` content logic (but styling changes okay)
- Adding new features beyond fixing the three reported issues
- Changing the database schema or migration logic
- Modifying the share intent Android native layer
- Decoupling the bottom tab bar (CustomTabBar exists but is unused — not in scope to activate)
- Adding `react-native-device-info` (expo-device already installed, sufficient for platform checks)

---

## Files Modified

| File | Change Type | Scope |
|------|-------------|-------|
| `utils/urlExtractor.ts` | **NEW** | URL extraction utility |
| `utils/responsive.ts` | **NEW** | Responsive scaling and insets |
| `app/(tabs)/index.tsx` | Modify | Responsive layout + insets + FAB |
| `app/addlink.tsx` | Modify | URL extraction paste handler + responsive layout |
| `app/links/[id].tsx` | Modify | Responsive layout + insets |
| `app/quicksave.tsx` | Modify | Responsive layout + insets (style only) |
| `app/deadlinks.tsx` | Modify | Responsive layout + insets |
| `app/resurface.tsx` | Modify | Responsive layout + insets |
| `components/LinkCard.tsx` | Modify | Responsive thumbnail + fonts |
| `components/CustomSnackbar.tsx` | Modify | Bottom margin + insets |
| `components/CustomDialog.tsx` | Modify | Responsive sizing |
| `components/CollectionPicker.tsx` | Modify | Responsive layout + bottom padding |
| `components/TagInput.tsx` | Modify | Responsive sizing |
| `components/Tooltip.tsx` | Modify | Responsive sizing |
| `tailwind.config.js` | Modify | Add screens/breakpoints |
| `constants/theme.ts` | Modify | Add responsive scale tokens if needed |