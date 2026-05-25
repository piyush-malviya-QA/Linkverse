# Execution Plan: Dot-Popover + Screen Design Alignment

## Overview

This plan covers the integration of a `DotPopover` (3-dot menu dropdown) for link rows across all list screens, plus targeted design alignment updates for **Add Link**, **Link Detail**, and **Dead Links** screens per the mobile prototype.

---

## 1. New Component: `components/DotPopover.tsx`

An absolute-positioned dropdown menu styled to match the prototype's `.dot-popover` CSS.

### Visual Spec
- **Position**: absolute, right-aligned below the trigger button (`right: 0`, `top: 36`)
- **Size**: `minWidth: 160`
- **Surface**: `backgroundColor: N.canvas`, `borderWidth: 1`, `borderColor: N.line2`, `borderRadius: 12`
- **Shadow**: `shadowColor: '#000'`, `shadowOffset: {0, 12}`, `shadowOpacity: 0.14`, `shadowRadius: 32`, `elevation: 8`
- **Overflow**: hidden

### Item Spec
- **Layout**: `flexDirection: 'row'`, `alignItems: 'center'`, `gap: 10`
- **Padding**: `11px 14px`
- **Border**: `borderBottomWidth: 1`, `borderBottomColor: N.line` between items; last item has no border
- **Icon wrapper**: `width: 34`, `height: 34`, `borderRadius: 10`, `backgroundColor: N.panel`
- **Icon**: Ionicons, `size: 17`, `color: N.text2`
- **Label**: `fontSize: 14`, `color: N.text`
- **Danger variant**: `color: N.red`, icon bg `N.redSoft`, icon color `N.red`

### Props
```ts
interface DotPopoverAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}

interface DotPopoverProps {
  visible: boolean;
  actions: DotPopoverAction[];
}
```

### Z-Index / Clipping Strategy
- The popover container uses `zIndex: 100` and `elevation: 10`
- Parent `LinkRow` `TouchableOpacity` must use `overflow: 'visible'`
- On Android, if clipped by `FlatList` row boundaries, wrap the popover in a `Modal` with `transparent` background, calculating position from the trigger button's on-screen coordinates. Keep the same visual styling regardless of wrapper.

---

## 2. Modified Component: `components/LinkRow.tsx`

### State
- `menuOpen: boolean` — local state, one popover per row instance

### Changes
1. Remove `onMenu?: () => void` from props.
2. Add action callback props:
   - `onPin?: () => void`
   - `onArchive?: () => void`
   - `onShare?: () => void`
   - `onDelete?: () => void`
   - `isPinned?: boolean`
3. The 3-dot button (`ellipsis-vertical`) toggles `menuOpen`.
4. When `menuOpen === true`, render `<DotPopover>` absolutely positioned inside the right action column.
5. Construct `actions` array from available callbacks:
   - Pin/Unpin: `isPinned ? 'Unpin' : 'Pin'`, icon `isPinned ? 'star' : 'star-outline'`
   - Archive (`archive-outline`)
   - Share (`share-outline`)
   - Delete (`trash-outline`, `danger: true`)
6. Each action calls its callback then `setMenuOpen(false)`.
7. Row container style: add `overflow: 'visible'` to prevent clipping.

---

## 3. Modified Screen: `app/(tabs)/index.tsx` (Home / Library)

### Current State
- `LinkRow` has `onMenu={() => { /* TODO: show bottom sheet */ }}`

### Changes
1. Import `updateLink`, `deleteLink` from `../../utils/db`.
2. Import `{ Share } from 'react-native'`.
3. Implement handler functions:
    - `handlePinLink(id: string)` — toggle `pinned` field via `updateLink`, then refresh list
    - `handleArchiveLink(id: string)` — set `state: 'archived'` via `updateLink`, then refresh list
    - `handleShareLink(link: LinkType)` — `Share.share({ message: link.url })`
    - `handleDeleteLink(id: string)` — `Alert.alert` confirmation ("Delete Link?", "This cannot be undone."), then `deleteLink(id)`, then refresh list
4. Pass these handlers as props to each `LinkRow`:
   ```tsx
   <LinkRow
     link={item.link}
     onPress={() => router.push(`/links/${item.link.id}`)}
     onOpen={() => Linking.openURL(item.link.url)}
     onPin={() => handlePinLink(item.link.id)}
     onArchive={() => handleArchiveLink(item.link.id)}
     onShare={() => handleShareLink(item.link)}
     onDelete={() => handleDeleteLink(item.link.id)}
   />
   ```
5. After any mutation, call `fetchLinks()` to refresh the list state.

---

## 4. Modified Screen: `app/(tabs)/search.tsx` (Search)

### Changes
Same as Home screen: implement `handlePinLink`, `handleArchiveLink`, `handleShareLink`, `handleDeleteLink` and pass them to each `LinkRow`.

---

## 5. Modified Screen: `app/resurface.tsx` (Resurface)

### Changes
Same as Home screen: implement the four handlers and pass them to each `LinkRow`.

---

## 6. Modified Screen: `app/addlink.tsx` (Add Link)

### A. Fetched Preview Card Redesign

**Current**: Plain bordered box with close button, title, description, domain row.

**Target**:
- Outer wrapper:
  - `marginBottom: 18`
  - `borderWidth: 1.5`, `borderColor: N.accent`
  - `borderRadius: 12`
  - `shadowColor: N.accent`, `shadowOffset: {0, 0}`, `shadowOpacity: 0.15`, `shadowRadius: 6` (glow)
  - `overflow: 'hidden'`
- Inner gradient header (`LinearGradient`):
  - `colors: ['#EEF0FB', '#F5E0E9']`
  - `start: {x: 0, y: 0}`, `end: {x: 1, y: 1}`
  - `padding: 10px 12px`
  - `flexDirection: 'row'`, `alignItems: 'center'`, `gap: 10`
  - Left: Letter favicon (`width: 32`, `height: 32`, `borderRadius: 8`, `backgroundColor: N.canvas`, `borderWidth: 1`, `borderColor: N.line2`, bold letter)
  - Middle: Domain label (`fontSize: 10`, uppercase, `letterSpacing: 0.06 * 10`, `color: N.accentText`, `fontFamily: 'monospace'`, `fontWeight: '600'`) + Title (`fontSize: 13`, `fontWeight: '600'`, `color: N.text`, ellipsis)
  - Right: Clear button (`width: 24`, `height: 24`, `borderRadius: 12`, `backgroundColor: 'rgba(0,0,0,0.08)'`, `close` icon 11px)

**Note**: Remove the separate description/domain text block below the preview. All info lives in the gradient header.

### B. Action Buttons — 3-Button Row

**Current**: Text-only Cancel + Paste on the left, pill Save on the right.

**Target**: Three equal-width buttons in a single row (`flexDirection: 'row'`, `gap: 8`):

1. **Cancel**
   - `flex: 1`, `height: 52`, `borderRadius: 12`
   - `backgroundColor: N.panel`, `borderWidth: 1`, `borderColor: N.line2`
   - `color: N.text2`, `fontSize: 15`, `fontWeight: '600'`
   - On press: `clearAll(); router.back();`

2. **Paste**
   - Same dimensions as Cancel
   - `color: N.accent`, `fontWeight: '600'`
   - Left icon: `clipboard-outline`, `size: 15`
   - On press: `handlePaste()`

3. **Save**
   - Same dimensions
   - `backgroundColor: N.accent`, white text
   - Left icon: `add`, `size: 15`, white
   - On press: `handleSave()`
   - Keep disabled when `!linkData || isAnalyzing`

---

## 7. Modified Screen: `app/links/[id].tsx` (Link Detail)

### A. Emoji / Favicon Overlap

**Current**: 72px emoji view inside the gradient cover.

**Target**:
- Move the emoji/favicon `View` **after** the `LinearGradient` cover, not inside it.
- Position: `marginTop: -20` to overlap the cover/content boundary.
- Size: `width: 44`, `height: 44`, `borderRadius: 12`
- Surface: `backgroundColor: N.canvas`, `borderWidth: 1`, `borderColor: N.line2`
- Shadow: `shadowColor: '#000'`, `shadowOffset: {0, 2}`, `shadowOpacity: 0.08`, `shadowRadius: 4`, `elevation: 3`
- Left margin: `marginLeft: 16`
- Content: emoji/favicon text, `fontSize: 22`

**Also**: Adjust gradient cover height from `scale(180)` to `160` (or `scale(160)`).

### B. URL Text Row

**Current**: Pill-shaped `Pressable` with truncated URL.

**Target**:
- Plain text row:
  - `flexDirection: 'row'`, `alignItems: 'center'`, `gap: 6`
  - `marginTop: 8`
- Left icon: `link-outline`, `size: 12`, `color: N.accent`
- URL text: `fontSize: 12`, `color: N.accent`, `fontFamily: 'monospace'`
- Truncation: max 60 chars with ellipsis
- Keep `onPress={handleOpen}`

---

## 8. Modified Screen: `app/deadlinks.tsx` (Dead Links)

### A. Custom Dead Row (Replace LinkRow)

**Current**: Uses `LinkRow`, which renders domain in muted color.

**Target**: Render a custom dead row (do NOT use `LinkRow` component):

```tsx
<TouchableOpacity onPress={...} ...>
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: N.line }}>
    {/* LetterFavicon or status icon */}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: N.text }}>{link.title}</Text>
      <Text numberOfLines={1} style={{ fontSize: 12, color: N.red, fontFamily: 'monospace', marginTop: 2 }}>
        {statusCode ? `${statusCode} · ` : ''}{link.url}
      </Text>
    </View>
  </View>
</TouchableOpacity>
```

**Note**: `statusCode` is not currently stored in the DB. For now, use a heuristic: if `link.status === 'dead'`, prefix with a generic indicator or derive from URL if possible. If the DB schema doesn't support it, skip the status code prefix and just show the URL in red monospace.

### B. Count Text

Add below `AlertBanner`:
- `paddingHorizontal: 16`, `paddingVertical: 10`
- Text: `"Found ${links.length} · Last checked 2 hours ago"`
- Style: `fontSize: 12`, `color: N.muted`, `fontFamily: 'monospace'`

### C. Bulk Actions Card

**Current**: Floating bottom bar.

**Target**: Centered card inside the scroll content (above the list or at the bottom):
- `margin: 16`
- `backgroundColor: N.panel`, `borderRadius: 12`, `padding: 12`
- Inner layout: `alignItems: 'center'`
- Title: `"Bulk actions"`, `fontSize: 13`, `fontWeight: '600'`, `color: N.text`, `marginBottom: 4`
- Subtitle: `"Long-press any row to select multiple links"`, `fontSize: 12`, `color: N.muted`, `marginBottom: 10`
- Button: `height: 36`, `paddingHorizontal: 16`, `borderRadius: 8`, `borderWidth: 1`, `borderColor: N.line2`, `backgroundColor: N.canvas`
- Button text: `"Delete all ${links.length} dead links"`, `fontSize: 13`, `color: N.red`, `fontWeight: '500'`
- On press: existing `handleDeleteAll` logic

---

## File Summary

| File | Action |
|---|---|
| `components/DotPopover.tsx` | **CREATE** |
| `components/LinkRow.tsx` | **MODIFY** — add popover + action props |
| `app/(tabs)/index.tsx` | **MODIFY** — wire popover action handlers |
| `app/(tabs)/search.tsx` | **MODIFY** — wire popover action handlers |
| `app/resurface.tsx` | **MODIFY** — wire popover action handlers |
| `app/addlink.tsx` | **MODIFY** — gradient preview + 3-button row |
| `app/links/[id].tsx` | **MODIFY** — emoji overlap + URL text row |
| `app/deadlinks.tsx` | **MODIFY** — custom dead row + count text + bulk card |

---

## Decisions / Resolved Questions

| # | Question | Decision |
|---|---|---|
| 1 | **Share implementation** | Use native `Share` API from `react-native` with just the URL (`Share.share({ message: link.url })`). |
| 2 | **Pin toggle in popover** | Pass `isPinned` to `LinkRow`. Popover shows **"Pin"** (`star-outline`) when `!isPinned`, **"Unpin"** (`star`) when `isPinned`. Action toggles via `updateLink`. |
| 3 | **Dead Links status code** | Skip the HTTP status code prefix (404, 410, etc.) since it is not stored in the DB schema. Show only the URL in `red` + `monospace`. No schema migration required.

---

*Plan created: 2026-05-20*
