# Beta Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix three beta issues: URL extraction from mixed text in addlink flow, responsive layout for small screens, and safe area inset handling for bottom navigation.

**Architecture:** Create two new utility modules (`urlExtractor.ts`, `responsive.ts`), then systematically migrate screen files and components to use responsive sizing and safe area insets, while fixing the URL extraction bug in `addlink.tsx`.

**Tech Stack:** React Native, Expo SDK 55, NativeWind (Tailwind), react-native-safe-area-context, TypeScript

---

## File Structure

| File | Change | Responsibility |
|------|--------|---------------|
| `utils/urlExtractor.ts` | **CREATE** | Shared URL extraction from mixed text |
| `utils/responsive.ts` | **CREATE** | Safe area insets hook, scale factor, breakpoints |
| `app/(tabs)/index.tsx` | MODIFY | Responsive layout, FAB insets, color tokens |
| `app/addlink.tsx` | MODIFY | URL extraction on paste, responsive layout, insets |
| `app/links/[id].tsx` | MODIFY | Responsive layout, insets |
| `app/quicksave.tsx` | MODIFY | Responsive layout, insets (style only) |
| `app/deadlinks.tsx` | MODIFY | Responsive layout, footer insets |
| `app/resurface.tsx` | MODIFY | Responsive layout, insets |
| `components/LinkCard.tsx` | MODIFY | Responsive thumbnail, fonts, color tokens |
| `components/CustomSnackbar.tsx` | MODIFY | Bottom margin with insets |
| `components/CustomDialog.tsx` | MODIFY | Responsive sizing |
| `components/CollectionPicker.tsx` | MODIFY | Responsive layout, bottom padding with insets |
| `components/TagInput.tsx` | MODIFY | Responsive sizing |
| `components/Tooltip.tsx` | MODIFY | Responsive sizing |
| `tailwind.config.js` | MODIFY | Add responsive breakpoints |

---

## Task 1: Create URL Extraction Utility

**Files:**
- Create: `utils/urlExtractor.ts`

- [ ] **Step 1: Create `utils/urlExtractor.ts`**

```typescript
const URL_REGEX = /https?:\/\/[^\s]+/;

const TRAILING_JUNK = /[.,)>\]'"!?]+$/;

const WWW_REGEX = /(?:^|\s)(www\.[^\s]+\.[^\s]+)/;

export function extractUrl(text: string): string | null {
  if (!text?.trim()) return null;

  const httpMatch = text.match(URL_REGEX);
  if (httpMatch) {
    return httpMatch[0].replace(TRAILING_JUNK, '');
  }

  const wwwMatch = text.match(WWW_REGEX);
  if (wwwMatch) {
    return 'https://' + wwwMatch[1].replace(TRAILING_JUNK, '');
  }

  return null;
}
```

- [ ] **Step 2: Run lint to verify no syntax errors**

Run: `npm run lint -- --no-error-on-unmatched-pattern utils/urlExtractor.ts 2>&1 || npx tsc --noEmit utils/urlExtractor.ts 2>&1 || echo "Lint/tsc not configured for isolated file — skip"`
Expected: No TypeScript errors

- [ ] **Step 3: Commit**

```bash
git add utils/urlExtractor.ts
git commit -m "feat: add urlExtractor utility for extracting URLs from mixed text"
```

---

## Task 2: Fix AddLink URL Extraction on Paste

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Add import for extractUrl at top of `app/addlink.tsx`**

Add after the existing imports (around line 29):

```typescript
import { extractUrl } from '../utils/urlExtractor';
```

- [ ] **Step 2: Modify `handlePaste` to extract URL from pasted text**

Replace the current `handlePaste` function (around lines 296-301):

```typescript
const handlePaste = async () => {
  const text = await Clipboard.getStringAsync();
  if (text) {
    const extracted = extractUrl(text.trim()) || text.trim();
    setUrl(extracted);
    setUrlError('');
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setLinkData(null);
    if (extracted && validator.isURL(extracted.startsWith('http') ? extracted : 'https://' + extracted, {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_valid_protocol: true,
      allow_underscores: true,
    })) {
      timeoutRef.current = setTimeout(() => {
        Keyboard.dismiss();
        analyzeUrl(extracted);
      }, 800);
    }
  }
};
```

- [ ] **Step 3: Modify `validateUrl` to try extraction as fallback**

Replace the `validateUrl` function (around lines 35-49):

```typescript
const validateUrl = (input: string): { isValid: boolean; url?: string; error?: string } => {
  if (!input?.trim()) return { isValid: false, error: 'Please enter a URL' };
  let formatted = input.trim();
  if (!formatted.startsWith('http://') && !formatted.startsWith('https://')) {
    formatted = 'https://' + formatted;
  }
  const isValid = validator.isURL(formatted, {
    protocols: ['http', 'https'],
    require_protocol: true,
    require_host: true,
    require_valid_protocol: true,
  });
  if (isValid) return { isValid: true, url: formatted };

  const extracted = extractUrl(input.trim());
  if (extracted) {
    let extFormatted = extracted;
    if (!extFormatted.startsWith('http://') && !extFormatted.startsWith('https://')) {
      extFormatted = 'https://' + extFormatted;
    }
    if (validator.isURL(extFormatted, { protocols: ['http', 'https'], require_protocol: true, require_host: true, require_valid_protocol: true })) {
      return { isValid: true, url: extFormatted };
    }
  }

  return { isValid: false, error: 'Please enter a valid URL (e.g., example.com)' };
};
```

- [ ] **Step 4: Modify `handleUrlChange` to try URL extraction on mixed text**

Replace the `handleUrlChange` function (around lines 303-316):

```typescript
const handleUrlChange = (text: string) => {
  setUrl(text);
  setUrlError('');
  if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
  setLinkData(null);

  const trimmed = text.trim();
  if (!trimmed) return;

  const directCheck = validator.isURL(trimmed.startsWith('http') ? trimmed : 'https://' + trimmed, {
    protocols: ['http', 'https'],
    require_protocol: true,
    require_valid_protocol: true,
    allow_underscores: true,
  });

  if (directCheck) {
    timeoutRef.current = setTimeout(() => {
      Keyboard.dismiss();
      analyzeUrl(trimmed);
    }, 800);
    return;
  }

  const extracted = extractUrl(trimmed);
  if (extracted) {
    const formattedExtracted = extracted.startsWith('http') ? extracted : 'https://' + extracted;
    if (validator.isURL(formattedExtracted, { protocols: ['http', 'https'], require_protocol: true, require_valid_protocol: true, allow_underscores: true })) {
      setUrl(formattedExtracted);
      timeoutRef.current = setTimeout(() => {
        Keyboard.dismiss();
        analyzeUrl(formattedExtracted);
      }, 800);
    }
  }
};
```

- [ ] **Step 5: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 6: Commit**

```bash
git add app/addlink.tsx utils/urlExtractor.ts
git commit -m "fix: extract URL from mixed text in addlink paste handler"
```

---

## Task 3: Create Responsive Utility Module

**Files:**
- Create: `utils/responsive.ts`

- [ ] **Step 1: Create `utils/responsive.ts`**

```typescript
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMemo } from 'react';

const DESIGN_WIDTH = 375;

type Breakpoint = 'small' | 'medium' | 'large';

export function useSafeInsets() {
  const insets = useSafeAreaInsets();
  return {
    top: insets.top,
    bottom: insets.bottom || 0,
    left: insets.left,
    right: insets.right,
  };
}

export function useScale() {
  const { width } = useWindowDimensions();
  return useMemo(() => {
    const factor = Math.min(width / DESIGN_WIDTH, 1.2);
    return (size: number) => Math.round(size * factor);
  }, [width]);
}

export function useBreakpoint(): Breakpoint {
  const { width } = useWindowDimensions();
  if (width < 375) return 'small';
  if (width <= 414) return 'medium';
  return 'large';
}

export function useResponsiveSize() {
  const insets = useSafeInsets();
  const scale = useScale();
  const breakpoint = useBreakpoint();
  const isSmall = breakpoint === 'small';
  const isMedium = breakpoint === 'medium';
  const isLarge = breakpoint === 'large';

  return { insets, scale, breakpoint, isSmall, isMedium, isLarge };
}
```

- [ ] **Step 2: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 3: Commit**

```bash
git add utils/responsive.ts
git commit -m "feat: add responsive utility with safe insets, scale factor, breakpoints"
```

---

## Task 4: Add Tailwind Responsive Breakpoints

**Files:**
- Modify: `tailwind.config.js`

- [ ] **Step 1: Update `tailwind.config.js` with screen breakpoints**

Read the current `tailwind.config.js`, then add `screens` to the `theme` section:

```javascript
theme: {
  screens: {
    sm: '360',
    md: '375',
    lg: '414',
    xl: '768',
  },
  extend: {
    colors: {
      beige: '#f5f4f1',
    },
  },
},
```

Note: Only add the `screens` key. Keep the existing `extend.colors.beige` and all other config intact.

- [ ] **Step 2: Commit**

```bash
git add tailwind.config.js
git commit -m "feat: add responsive breakpoints to tailwind config"
```

---

## Task 5: Fix Home Screen — FAB, Insets, Responsive Layout

**Files:**
- Modify: `app/(tabs)/index.tsx`

- [ ] **Step 1: Add imports for responsive utility and insets**

Add these imports at the top of the file:

```typescript
import { useResponsiveSize } from '../../utils/responsive';
```

- [ ] **Step 2: Add `useResponsiveSize` hook in the `Index` component**

Add inside `export default function Index()` after the existing hooks:

```typescript
const { insets, scale, isSmall } = useResponsiveSize();
```

- [ ] **Step 3: Update SafeAreaView edges**

Change:
```typescript
<SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
```
To:
```typescript
<SafeAreaView style={styles.container} edges={['top']}>
```

- [ ] **Step 4: Update FAB style to use insets**

Replace the inline FAB style usage. Change `styles.fab` to use dynamic positioning:

```typescript
<TouchableOpacity
  style={[styles.fab, { bottom: 16 + insets.bottom }]}
  onPress={() => router.push('/addlink')}
  activeOpacity={0.85}
>
```

Remove `bottom: 24` from `styles.fab` in the StyleSheet.

- [ ] **Step 5: Update list content padding**

Change `styles.listContent` from static `paddingBottom: 100` to use insets:

In `TabScene`, pass `insets` as a prop, and update the FlatList:

```typescript
contentContainerStyle={[styles.listContent, { paddingBottom: 80 + insets.bottom }]}
```

Remove `paddingBottom: 100` from `styles.listContent` in the StyleSheet.

- [ ] **Step 6: Replace hardcoded color hex values with theme tokens**

In the StyleSheet, replace:
- `#2d2a26` → `N.ink`
- `#767468` → `N.inkMuted`
- `#9c9a94` → `N.inkFaint`
- `#f5f4f1` → `N.bg`
- `#ffffff` → `N.surface`
- `#e8e7e3` → `N.border`
- `#2563eb` → `N.accent`

Note: Some of these colors may already use `N.*` tokens. Only replace the hardcoded hex values.

- [ ] **Step 7: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 8: Commit**

```bash
git add app/(tabs)/index.tsx
git commit -m "fix: home screen responsive layout, FAB safe area insets, color tokens"
```

---

## Task 6: Fix AddLink Screen — Responsive Layout and Insets

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Add responsive import**

Add:
```typescript
import { useResponsiveSize } from '../utils/responsive';
```

- [ ] **Step 2: Add hook in component**

Add inside `AddLink()` component after existing hooks:
```typescript
const { insets } = useResponsiveSize();
```

- [ ] **Step 3: Update SafeAreaView edges**

Change:
```typescript
<SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
```
To:
```typescript
<SafeAreaView style={styles.container} edges={['top']}>
```

- [ ] **Step 4: Update ScrollView contentContainerStyle**

Change:
```typescript
contentContainerStyle={{ paddingBottom: 120 }}
```
To:
```typescript
contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
```

- [ ] **Step 5: Replace hardcoded color hex values in StyleSheet with N.* tokens**

In the StyleSheet, replace:
- `#2d2a26` → `N.ink`
- `#767468` → `N.inkMuted`
- `#9c9a94` → `N.inkFaint`
- `#f5f4f1` → `N.bg`
- `#ffffff` → `N.surface`
- `#e8e7e3` → `N.border`
- `#2563eb` → `N.accent`

- [ ] **Step 6: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 7: Commit**

```bash
git add app/addlink.tsx
git commit -m "fix: addlink screen safe area insets, responsive padding, color tokens"
```

---

## Task 7: Fix QuickSave Screen — Responsive Layout and Insets

**Files:**
- Modify: `app/quicksave.tsx`

**AGENTS.md constraint**: `quicksave.tsx` is a locked file for content/flow logic, but styling changes are allowed.

- [ ] **Step 1: Add responsive import**

At the top, add:
```typescript
import { useResponsiveSize } from '../utils/responsive';
```

- [ ] **Step 2: Use insets in QuickSaveCore**

Add inside the component:
```typescript
const { insets } = useResponsiveSize();
```

- [ ] **Step 3: Update SafeAreaView edges**

Change:
```typescript
<SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
```
To:
```typescript
<SafeAreaView style={styles.container} edges={['top']}>
```

- [ ] **Step 4: Update ScrollView contentContainerStyle**

Find the ScrollView and change:
```typescript
contentContainerStyle={{ paddingBottom: 120 }}
```
To:
```typescript
contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
```

- [ ] **Step 5: Replace hardcoded colors with N.* tokens**

Same pattern as previous tasks: replace `#2d2a26`, `#767468`, `#9c9a94`, `#f5f4f1`, `#ffffff`, `#e8e7e3`, `#2563eb` with their N.* equivalents.

- [ ] **Step 6: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 7: Commit**

```bash
git add app/quicksave.tsx
git commit -m "fix: quicksave screen safe area insets, responsive padding, color tokens"
```

---

## Task 8: Fix Link Detail Screen — Responsive Layout and Insets

**Files:**
- Modify: `app/links/[id].tsx`

- [ ] **Step 1: Add responsive import and hook**

Add import:
```typescript
import { useResponsiveSize } from '../../utils/responsive';
```

Add hook inside component:
```typescript
const { insets, scale } = useResponsiveSize();
```

- [ ] **Step 2: Update SafeAreaView edges**

Change `edges={['top', 'left', 'right']}` to `edges={['top']}`.

- [ ] **Step 3: Replace fixed cover image height**

Change `height: 180` to `height: scale(180)`.

- [ ] **Step 4: Replace fixed thumbnail/emoji sizes**

Change `width: 72, height: 72` (emojiWrap) to `width: scale(72), height: scale(72)`.

- [ ] **Step 5: Update scroll content padding**

Change `paddingBottom: 60` to `paddingBottom: 60 + insets.bottom`.

- [ ] **Step 6: Replace hardcoded colors with N.* tokens**

Same color token replacement pattern.

- [ ] **Step 7: Run lint**

Run: `npm run lint`
Expected: No new errors

- [ ] **Step 8: Commit**

```bash
git add app/links/[id].tsx
git commit -m "fix: link detail screen responsive image sizes, safe area insets, color tokens"
```

---

## Task 9: Fix DeadLinks Screen — Footer and Insets

**Files:**
- Modify: `app/deadlinks.tsx`

- [ ] **Step 1: Add responsive import and hook**

```typescript
import { useResponsiveSize } from '../utils/responsive';
```

```typescript
const { insets } = useResponsiveSize();
```

- [ ] **Step 2: Update SafeAreaView edges**

Change `edges={['top', 'left', 'right']}` to `edges={['top']}`.

- [ ] **Step 3: Fix footer bar position**

Change the absolute-positioned footer from `bottom: 24` to `bottom: 8 + insets.bottom`.

- [ ] **Step 4: Update list content padding**

Change `paddingBottom: 100` to `paddingBottom: 80 + insets.bottom`.

- [ ] **Step 5: Replace hardcoded colors with N.* tokens**

Same color token pattern.

- [ ] **Step 6: Run lint and commit**

```bash
npm run lint
git add app/deadlinks.tsx
git commit -m "fix: deadlinks screen footer safe area insets, responsive padding, color tokens"
```

---

## Task 10: Fix Resurface Screen — Insets

**Files:**
- Modify: `app/resurface.tsx`

- [ ] **Step 1: Add responsive import and hook**

```typescript
import { useResponsiveSize } from '../utils/responsive';
```

```typescript
const { insets } = useResponsiveSize();
```

- [ ] **Step 2: Update SafeAreaView edges**

Change `edges={['top', 'left', 'right']}` to `edges={['top']}`.

- [ ] **Step 3: Update scroll content padding**

Change `paddingBottom: 40` to `paddingBottom: 40 + insets.bottom`.

- [ ] **Step 4: Replace hardcoded colors with N.* tokens**

- [ ] **Step 5: Run lint and commit**

```bash
npm run lint
git add app/resurface.tsx
git commit -m "fix: resurface screen safe area insets, responsive padding, color tokens"
```

---

## Task 11: Fix Components — LinkCard Responsive Sizing

**Files:**
- Modify: `components/LinkCard.tsx`

- [ ] **Step 1: Add responsive import**

```typescript
import { useResponsiveSize } from '../utils/responsive';
```

- [ ] **Step 2: Add hook inside component**

```typescript
const { scale } = useResponsiveSize();
```

- [ ] **Step 3: Replace fixed thumbnail sizes**

Change `width: 80, height: 80` (faviconTile/faviconImg) to `width: scale(80), height: scale(80)`.

Change favicon icon `width: 14, height: 14` to `width: scale(14), height: scale(14)`.

- [ ] **Step 4: Replace hardcoded colors with N.* tokens**

Replace all raw hex values (`#2d2a26`, `#767468`, `#9c9a94`, `#ffffff`, `#e8e7e3`, `#f5f4f1`) with their `N.*` token equivalents.

- [ ] **Step 5: Run lint and commit**

```bash
npm run lint
git add components/LinkCard.tsx
git commit -m "fix: LinkCard responsive thumbnail sizing and color tokens"
```

---

## Task 12: Fix Components — CustomSnackbar Bottom Margin

**Files:**
- Modify: `components/CustomSnackbar.tsx`

- [ ] **Step 1: Add responsive import**

```typescript
import { useSafeInsets } from '../utils/responsive';
```

- [ ] **Step 2: Add hook inside component**

```typescript
const { bottom } = useSafeInsets();
```

- [ ] **Step 3: Replace hardcoded marginBottom**

Change `marginBottom: 80` to `marginBottom: 20 + bottom`.

- [ ] **Step 4: Replace hardcoded colors**

Replace `#4CAF50`, `#FF9800`, `#FFFFFF` with tokens or at minimum update the snackbar margin logic.

- [ ] **Step 5: Run lint and commit**

```bash
npm run lint
git add components/CustomSnackbar.tsx
git commit -m "fix: CustomSnackbar responsive bottom margin with safe area insets"
```

---

## Task 13: Fix Components — CustomDialog, CollectionPicker, TagInput, Tooltip

**Files:**
- Modify: `components/CollectionPicker.tsx`
- Modify: `components/TagInput.tsx`
- Modify: `components/Tooltip.tsx`
- Modify: `components/CustomDialog.tsx`

- [ ] **Step 1: CollectionPicker — Fix bottom padding**

Add import and hook:
```typescript
import { useSafeInsets } from '../utils/responsive';
const { bottom } = useSafeInsets();
```

Replace `paddingBottom: Platform.OS === 'ios' ? 36 : 20` with `paddingBottom: Math.max(20, bottom)`.

- [ ] **Step 2: CollectionPicker — Hardcoded colors**

Replace `#2d2a26`, `#767468`, `#9c9a94`, `#ffffff`, `#e8e7e3`, `#f5f4f1` with N.* tokens.

- [ ] **Step 3: Run lint on CollectionPicker**

```bash
npm run lint
git add components/CollectionPicker.tsx
git commit -m "fix: CollectionPicker responsive bottom padding and color tokens"
```

- [ ] **Step 4: TagInput, Tooltip, CustomDialog — Replace hardcoded colors**

For each component, replace raw hex colors with `N.*` tokens. No layout changes needed for these small components, but the color consistency ensures the design token system is complete.

- [ ] **Step 5: Run lint and commit all remaining components**

```bash
npm run lint
git add components/TagInput.tsx components/Tooltip.tsx components/CustomDialog.tsx
git commit -m "fix: replace hardcoded colors with theme tokens in TagInput, Tooltip, CustomDialog"
```

---

## Task 14: Verify Build and Manual Testing

- [ ] **Step 1: Run full lint check**

```bash
npm run lint
```

Expected: Clean pass

- [ ] **Step 2: TypeScript type check**

```bash
npx tsc --noEmit
```

Expected: No type errors

- [ ] **Step 3: Build debug APK**

```bash
SENTRY_DISABLE_AUTO_UPLOAD=true ./gradlew assembleDebug
```

Expected: Build succeeds

- [ ] **Step 4: Manual testing checklist**

On a small-screen device (Nord CE5 or similar):

1. **URL extraction**: Copy text like `"Check this https://share.google/abc123 great article"` → Open AddLink → Tap paste → URL should be extracted and auto-analyzed
2. **URL extraction**: Paste plain URL `https://example.com` → Should still work normally
3. **FAB**: FAB should be above device navigation bar, not behind it
4. **Home screen**: All content visible, no clipping, tabs readable
5. **AddLink screen**: Form inputs properly sized, no overflow, keyboard doesn't overlap
6. **Link detail**: Cover image scales properly, no content cut off
7. **Snackbar**: Appears above navigation bar, not hidden behind it
8. **Collections picker**: Bottom sheet has proper padding above navbar

- [ ] **Step 5: Commit any minor fixes from testing**

```bash
git add -A
git commit -m "chore: minor adjustments from device testing"
```

---

## Scope Verification

| Spec Requirement | Task |
|---|---|
| P1: URL extraction from pasted mixed text | Task 1 + Task 2 |
| P2: Responsive layout (NativeWind migration) | Tasks 3-4, 5-10, 11-13 |
| P2: Scale factor for small screens | Task 3 (useScale) |
| P2: Breakpoints for layout reorganization | Task 4 (tailwind screens) |
| P3: FAB above bottom nav bar | Task 5 (FAB positioning) |
| P3: Snackbar above bottom nav bar | Task 12 |
| P3: Scroll content padding with insets | Tasks 5-10 |
| P3: Collection picker bottom padding | Task 13 |
| Color token consolidation | Tasks 5-13 |
| `utils/urlExtractor.ts` created | Task 1 |
| `utils/responsive.ts` created | Task 3 |
| `tailwind.config.js` breakpoints | Task 4 |
| No locked file modifications (shareHandler, native) | All tasks respect this |