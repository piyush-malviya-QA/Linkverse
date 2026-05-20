# UI Alignment: Quick Save & Add Link Screens

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the Quick Save and Add Link screens so they share consistent loading position, preview card style, ignore hint text, always-visible metadata sections, and cancel button behavior.

**Architecture:** Two screen files (`app/quicksave.tsx` and `app/addlink.tsx`) will be modified to converge their UI patterns. No new components are created — existing `TagInput`, `CollectionPicker`, and `Tooltip` components are reused. Changes are purely presentational and behavioral within each screen.

**Tech Stack:** React Native, Expo Router, NativeWind/StyleSheet, TypeScript

---

## File Structure

| File | Responsibility |
|------|---------------|
| `app/quicksave.tsx` | Modify: show metadata sections by default, update ignore hint text, add cancel button |
| `app/addlink.tsx` | Modify: move loading state to top, change preview card to vertical layout matching Quick Save |

---

### Task 1: Add Link — Move Loading State to Top of Body

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Move loading block from bottom to top of body**

Current: Loading block appears at lines 612-617 (bottom of body, after all other content). It should appear at the top of the body, before the URL input.

Move the loading block from its current position to right after `<View style={styles.body}>` (line 415), and remove it from the bottom.

The loading block code to move:
```tsx
{isAnalyzing && !linkData && (
  <View style={styles.loadingBlock}>
    <ActivityIndicator size="small" color={N.accent} />
    <Text style={styles.loadingText}>Fetching link info…</Text>
  </View>
)}
```

Place it immediately after `<View style={styles.body}>` and before the URL input section comment `{/* URL Input */}`.

Delete the same block from its current position at the bottom of the body (after the action buttons).

- [ ] **Step 2: Verify no duplicate loading blocks remain**

Search the file for `isAnalyzing && !linkData` — there should be exactly one occurrence.

- [ ] **Step 3: Run lint**

```bash
npm run lint
```

---

### Task 2: Add Link — Change Preview Card to Match Quick Save Layout

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Replace the horizontal preview card with Quick Save's vertical layout**

Current preview card (lines 449-469) shows a horizontal layout with image thumbnail. Replace it with Quick Save's vertical card style.

**Current code to replace** (lines 449-469):
```tsx
{linkData && (
  <View style={styles.previewSection}>
    <View style={styles.previewCard}>
      {linkData.image ? (
        <Image
          source={{ uri: linkData.image }}
          style={styles.previewThumb}
          resizeMode="cover"
        />
      ) : null}
      <View style={styles.previewContent}>
        <Text style={styles.previewTitle} numberOfLines={2}>{linkData.title}</Text>
        {linkData.description ? (
          <Text style={styles.previewDesc} numberOfLines={2}>{linkData.description}</Text>
        ) : null}
        <Text style={styles.previewDomain}>{linkData.domain}</Text>
        <Text style={styles.previewSaved}>Saved {today}</Text>
      </View>
    </View>
  </View>
)}
```

**Replace with** (matching Quick Save's preview card at lines 324-339):
```tsx
{linkData && (
  <View style={styles.previewCard}>
    <Text style={styles.previewTitle} numberOfLines={2}>{linkData.title}</Text>
    {linkData.description ? (
      <Text style={styles.previewDesc} numberOfLines={1}>{linkData.description}</Text>
    ) : null}
    <View style={styles.previewMeta}>
      <Ionicons name="globe-outline" size={12} color={N.inkFaint} />
      <Text style={styles.previewDomain}>{linkData.domain}</Text>
      {linkData.platform && (
        <>
          <Text style={styles.dot}>·</Text>
          <Text style={styles.previewDomain}>{linkData.platform}</Text>
        </>
      )}
    </View>
  </View>
)}
```

Key differences:
- Removed `previewSection` wrapper
- Removed `Image` thumbnail
- Removed "Saved {today}" text
- Added `previewMeta` row with globe icon, domain, and platform badge
- Description uses `numberOfLines={1}` instead of `{2}`

- [ ] **Step 2: Remove unused `Image` import**

The `Image` import from `react-native` is no longer needed. Remove it from the import block (line 7).

- [ ] **Step 3: Remove unused `useMemo` import and `today` variable**

The `useMemo` import (line 4) and the `today` variable (lines 391-394) are no longer needed since "Saved {today}" was removed.

Remove:
```tsx
const today = useMemo(() => new Date().toLocaleDateString('en-US', {
  month: 'long', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit',
}), [linkData]);
```

If `useMemo` is not used elsewhere, remove it from the import.

- [ ] **Step 4: Update styles to match Quick Save's preview card styles**

Replace the current preview-related styles with Quick Save's equivalents:

**Remove these styles:**
```tsx
previewSection: { marginTop: 10 },
previewCard: {
  flexDirection: 'row',
  alignItems: 'flex-start',
  borderWidth: 1,
  borderColor: N.rule,
  borderRadius: 12,
  padding: 16,
  gap: 12,
  backgroundColor: '#faf9f7',
},
previewThumb: {
  width: 64,
  height: 64,
  borderRadius: 8,
  flexShrink: 0,
},
previewContent: {
  flex: 1,
  gap: 6,
},
previewTitle: { fontSize: 16, fontWeight: '600', color: N.ink, lineHeight: 22, marginTop: 4, marginBottom: 4 },
previewDesc: { fontSize: 14, color: N.inkMuted, lineHeight: 20 },
previewDomain: { fontSize: 12, color: N.inkFaint, marginTop: 6 },
previewSaved: { fontSize: 12, color: N.inkFaint },
```

**Add these styles** (matching Quick Save):
```tsx
previewCard: {
  borderWidth: 1,
  borderColor: N.rule,
  borderRadius: 12,
  padding: 16,
  gap: 6,
  backgroundColor: N.panel,
},
previewTitle: { fontSize: 16, fontWeight: '600', color: N.ink, lineHeight: 22 },
previewDesc: { fontSize: 14, color: N.inkMuted, lineHeight: 20 },
previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
previewDomain: { fontSize: 12, color: N.inkFaint },
dot: { color: N.inkFaint },
```

Note: `N.panel` is used instead of `'#faf9f7'` for consistency with Quick Save.

- [ ] **Step 5: Run lint**

```bash
npm run lint
```

---

### Task 3: Quick Save — Update "Ignore this link" Hint Text

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Update the ignore hint text to match Add Link's detailed version**

Current Quick Save hint (line 362-364):
```tsx
<Text style={styles.ignoreHint}>
  For internal/private URLs that will always appear dead
</Text>
```

**Replace with** Add Link's version (from `app/addlink.tsx` lines 484-487):
```tsx
<Text style={styles.ignoreHint}>
  For internal/private URLs (dashboards, localhost) that will always
  appear dead to an external checker. Dead link checks will be skipped.
</Text>
```

- [ ] **Step 2: Update ignoreHint style to use `N.inkFaint` instead of `N.inkMuted`**

Current Quick Save style (line 532):
```tsx
ignoreHint: { fontSize: 12, color: N.inkMuted, lineHeight: 17 },
```

**Replace with** Add Link's style:
```tsx
ignoreHint: { fontSize: 12, color: N.inkFaint, lineHeight: 17 },
```

- [ ] **Step 3: Run lint**

```bash
npm run lint
```

---

### Task 4: Quick Save — Show Tags, Collection, Reminder Sections by Default

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Move metadata sections outside the `preview &&` conditional**

Currently, the Reminder section, Tags section, Collection section, and Save button are all wrapped inside `{preview && (...)}`  (lines 367-461). These should appear even before link analysis completes.

**Current structure** (simplified):
```tsx
{phase === 'analyzing' ? (loading) : preview ? (preview card) : null}
{error ? (error block) : null}
{ignore checkbox}
{preview && (
  <>
    {Reminder section}
    {Tags section}
    {Collection section}
    {Save button}
  </>
)}
```

**New structure:**
```tsx
{phase === 'analyzing' ? (loading) : preview ? (preview card) : null}
{error ? (error block) : null}
{ignore checkbox}
{Reminder section}
{Tags section}
{Collection section}
{Save button}
```

Specifically, remove the `{preview && (` wrapper (line 367) and its closing `)}` (line 461). The Reminder section, Tags, Collection, and Save button should all render unconditionally.

- [ ] **Step 2: Ensure Save button handles missing preview gracefully**

The Save button's `handleSave` function already guards with `if (!preview) return;` at line 213, so it will be a no-op when preview is null. However, the button should appear disabled when there's no preview.

Update the Save button to be disabled when `!preview`:

Current Save button (lines 448-459):
```tsx
<TouchableOpacity
  style={[styles.saveBtn, phase === 'saving' && styles.saveBtnDisabled]}
  onPress={handleSave}
  disabled={phase === 'saving'}
  activeOpacity={0.85}
>
  {phase === 'saving' ? (
    <ActivityIndicator size="small" color="#fff" />
  ) : (
    <Text style={styles.saveBtnText}>Save Link</Text>
  )}
</TouchableOpacity>
```

**Replace with:**
```tsx
<TouchableOpacity
  style={[styles.saveBtn, (phase === 'saving' || !preview) && styles.saveBtnDisabled]}
  onPress={handleSave}
  disabled={phase === 'saving' || !preview}
  activeOpacity={0.85}
>
  {phase === 'saving' ? (
    <ActivityIndicator size="small" color="#fff" />
  ) : (
    <Text style={styles.saveBtnText}>Save Link</Text>
  )}
</TouchableOpacity>
```

- [ ] **Step 3: Run lint**

```bash
npm run lint
```

---

### Task 5: Quick Save — Add Cancel Button

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Add `minimizeApp` import check and `ShareModule` import**

Verify that `minimizeApp` is already imported (line 30) and `ShareModule` is imported (line 13). Both are already present.

- [ ] **Step 2: Replace the single Save button with a button row matching Add Link**

Current Save button (after Task 4 changes):
```tsx
<TouchableOpacity
  style={[styles.saveBtn, (phase === 'saving' || !preview) && styles.saveBtnDisabled]}
  onPress={handleSave}
  disabled={phase === 'saving' || !preview}
  activeOpacity={0.85}
>
  {phase === 'saving' ? (
    <ActivityIndicator size="small" color="#fff" />
  ) : (
    <Text style={styles.saveBtnText}>Save Link</Text>
  )}
</TouchableOpacity>
```

**Replace with** a button row similar to Add Link (but adapted for Quick Save's full-width style):
```tsx
<View style={styles.buttonRow}>
  <TouchableOpacity
    style={[styles.saveBtn, (phase === 'saving' || !preview) && styles.saveBtnDisabled]}
    onPress={handleSave}
    disabled={phase === 'saving' || !preview}
    activeOpacity={0.85}
  >
    {phase === 'saving' ? (
      <ActivityIndicator size="small" color="#fff" />
    ) : (
      <Text style={styles.saveBtnText}>Save Link</Text>
    )}
  </TouchableOpacity>
  <TouchableOpacity
    style={styles.cancelBtn}
    onPress={handleClose}
    activeOpacity={0.7}
  >
    <Text style={styles.cancelBtnText}>Cancel</Text>
  </TouchableOpacity>
</View>
```

The `handleClose` function already exists at lines 290-298 and handles both `standalone` and non-standalone cases correctly.

- [ ] **Step 3: Add button row styles**

Add these styles to the `StyleSheet.create` block:

```tsx
buttonRow: {
  flexDirection: 'row',
  gap: 8,
  marginTop: 8,
  alignItems: 'center',
},
cancelBtn: {
  alignItems: 'center',
  justifyContent: 'center',
  paddingHorizontal: 16,
  paddingVertical: 15,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: N.rule,
},
cancelBtnText: {
  fontSize: 16,
  fontWeight: '600',
  color: N.accent,
},
```

Update the existing `saveBtn` style to use `flex: 1` so it takes remaining space:

Current:
```tsx
saveBtn: {
  backgroundColor: N.accent,
  borderRadius: 12,
  paddingVertical: 15,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 8,
},
```

**Replace with:**
```tsx
saveBtn: {
  flex: 1,
  backgroundColor: N.accent,
  borderRadius: 12,
  paddingVertical: 15,
  alignItems: 'center',
  justifyContent: 'center',
},
```

- [ ] **Step 4: Run lint**

```bash
npm run lint
```

---

## Self-Review

### 1. Spec Coverage

| Requirement | Task |
|------------|------|
| Loading state: move to top of body in add link | Task 1 |
| Preview card: show same as quick save in add link | Task 2 |
| Ignore checkbox: show detailed info from add link in quick save | Task 3 |
| Reminder/Tags/Collection: appear by default on quick save | Task 4 |
| Add Cancel button to quick save | Task 5 |

All requirements covered.

### 2. Placeholder Scan

No TBD, TODO, or placeholder patterns found. All steps contain actual code.

### 3. Type Consistency

- `N.panel` used consistently for preview card background (Task 2)
- `N.inkFaint` used for hint text (Task 3)
- `handleClose` already exists in quicksave.tsx — reused in Task 5
- Style names `previewMeta`, `dot`, `previewCard` are new in addlink.tsx but match quicksave.tsx naming
- `buttonRow`, `cancelBtn`, `cancelBtnText` are new styles in quicksave.tsx

All consistent.
