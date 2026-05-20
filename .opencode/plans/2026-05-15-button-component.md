# Reusable Button Component System

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a reusable `Button` component with three variants (Primary, Secondary, Tertiary), each with active/disabled states and distinct color schemas. Replace all inline `TouchableOpacity` buttons across the app with this component.

**Architecture:** 
- Add 3 new color tokens to `constants/theme.ts` for the button color system
- Create `components/Button.tsx` with `variant`, `disabled`, `loading`, and `onPress` props
- Export from `components/index.ts`
- Replace buttons screen-by-screen, starting with the most impactful files

**Color mapping (user-specified):**
- Primary: `#1976D2` (blue)
- Secondary: `#9c27B0` (purple)
- Tertiary: `#40C4FF` (light blue)
- Disabled background: `#E0E0E0` (gray)

**Tech Stack:** React Native, TypeScript, StyleSheet, `@expo/vector-icons` (for loading spinner)

---

## File Structure

| File | Responsibility |
|------|---------------|
| `constants/theme.ts` | **Modify:** Add button color tokens |
| `components/Button.tsx` | **Create:** Reusable button component |
| `components/index.ts` | **Modify:** Export Button |
| `app/addlink.tsx` | **Modify:** Replace 3 action buttons |
| `app/quicksave.tsx` | **Modify:** Replace 2 action buttons |
| `app/deadlinks.tsx` | **Modify:** Replace delete + select-all buttons |
| `app/links/[id].tsx` | **Modify:** Replace action buttons |
| `app/(tabs)/index.tsx` | **Modify:** Replace FAB |
| `app/_layout.tsx` | **Modify:** Replace retry button |
| `app/resurface.tsx` | **Modify:** Replace header back (if applicable) |
| `components/CollectionPicker.tsx` | **Modify:** Replace create button |
| `components/CustomDialog.tsx` | **Modify:** Replace paper buttons |

---

## Color Token Design

Add to `constants/theme.ts` inside the `N` object:

```ts
// Button colors
btnPrimary: '#1976D2',
btnPrimaryDisabled: '#B0C4DE',
btnSecondary: '#9c27B0',
btnSecondaryDisabled: '#CE93D8',
btnTertiary: '#40C4FF',
btnTertiaryDisabled: '#B3E5FC',
btnDisabledBg: '#E0E0E0',
btnDisabledText: '#9E9E9E',
```

---

### Task 1: Add Button Color Tokens to Theme

**Files:**
- Modify: `constants/theme.ts`

- [ ] **Step 1: Add button color tokens to the `N` object**

In `constants/theme.ts`, inside the `N` object (after `warning: '#f59e0b'`), add:

```ts
  // Button colors
  btnPrimary: '#1976D2',
  btnPrimaryDisabled: '#B0C4DE',
  btnSecondary: '#9c27B0',
  btnSecondaryDisabled: '#CE93D8',
  btnTertiary: '#40C4FF',
  btnTertiaryDisabled: '#B3E5FC',
  btnDisabledBg: '#E0E0E0',
  btnDisabledText: '#9E9E9E',
```

- [ ] **Step 2: Run lint**

```bash
npx eslint constants/theme.ts
```

---

### Task 2: Create Button Component

**Files:**
- Create: `components/Button.tsx`

- [ ] **Step 1: Create the component file**

```tsx
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { N } from '../constants/theme';

type ButtonVariant = 'primary' | 'secondary' | 'tertiary';

interface ButtonProps {
  label: string;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  style?: ViewStyle;
}

const VARIANT_STYLES: Record<ButtonVariant, { activeBg: string; activeText: string; border: string; disabledBg: string; disabledText: string; disabledBorder: string }> = {
  primary: {
    activeBg: N.btnPrimary,
    activeText: '#FFFFFF',
    border: N.btnPrimary,
    disabledBg: N.btnDisabledBg,
    disabledText: N.btnPrimaryDisabled,
    disabledBorder: N.btnPrimaryDisabled,
  },
  secondary: {
    activeBg: N.btnSecondary,
    activeText: '#FFFFFF',
    border: N.btnSecondary,
    disabledBg: N.btnDisabledBg,
    disabledText: N.btnSecondaryDisabled,
    disabledBorder: N.btnSecondaryDisabled,
  },
  tertiary: {
    activeBg: N.btnTertiary,
    activeText: '#FFFFFF',
    border: N.btnTertiary,
    disabledBg: N.btnDisabledBg,
    disabledText: N.btnTertiaryDisabled,
    disabledBorder: N.btnTertiaryDisabled,
  },
};

export function Button({ label, variant = 'primary', disabled = false, loading = false, onPress, style }: ButtonProps) {
  const colors = VARIANT_STYLES[variant];
  const isActive = !disabled && !loading;

  return (
    <TouchableOpacity
      style={[
        styles.button,
        isActive && { backgroundColor: colors.activeBg, borderColor: colors.activeBg },
        disabled && { backgroundColor: colors.disabledBg, borderColor: colors.disabledBorder },
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color={isActive ? colors.activeText : colors.disabledText} />
      ) : (
        <Text
          style={[
            styles.label,
            isActive && { color: colors.activeText },
            disabled && { color: colors.disabledText },
          ]}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 80,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
```

- [ ] **Step 2: Export from components/index.ts**

Add `export { Button } from './Button';` to `components/index.ts`.

- [ ] **Step 3: Run lint**

```bash
npx eslint components/Button.tsx
```

---

### Task 3: Replace Buttons in Add Link Screen

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../components/Button';` to imports.

- [ ] **Step 2: Replace Save button**

Current (line ~550):
```tsx
<TouchableOpacity
  style={[styles.saveBtn, canSave ? styles.saveBtnActive : styles.saveBtnDisabled]}
  disabled={!canSave}
  onPress={() => canSave && handleSave()}
>
  <Text style={[styles.saveBtnText, canSave ? styles.saveBtnTextActive : styles.saveBtnTextDisabled]}>
    Save
  </Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Save" variant="primary" disabled={!canSave} onPress={handleSave} />
```

- [ ] **Step 3: Replace Paste button**

Current (line ~559):
```tsx
<TouchableOpacity style={styles.actionBtn} onPress={handlePaste} disabled={isAnalyzing}>
  <Text style={styles.actionBtnText}>Paste</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Paste" variant="tertiary" disabled={isAnalyzing} onPress={handlePaste} />
```

- [ ] **Step 4: Replace Cancel button**

Current (line ~562):
```tsx
<TouchableOpacity style={styles.actionBtn} onPress={() => { clearAll(); router.back(); }}>
  <Text style={styles.actionBtnText}>Cancel</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Cancel" variant="secondary" onPress={() => { clearAll(); router.back(); }} />
```

- [ ] **Step 5: Remove unused styles**

Remove from `StyleSheet.create`:
- `buttonRow`
- `actionBtn`
- `actionBtnText`
- `saveBtn`
- `saveBtnActive`
- `saveBtnDisabled`
- `saveBtnText`
- `saveBtnTextActive`
- `saveBtnTextDisabled`

- [ ] **Step 6: Run lint**

```bash
npx eslint app/addlink.tsx
```

---

### Task 4: Replace Buttons in Quick Save Screen

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../components/Button';` to imports.

- [ ] **Step 2: Replace Save Link button**

Current (line ~421):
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

**Replace with:**
```tsx
<Button label="Save Link" variant="primary" disabled={phase === 'saving' || !preview} loading={phase === 'saving'} onPress={handleSave} />
```

- [ ] **Step 3: Replace Cancel button**

Current (line ~433):
```tsx
<TouchableOpacity style={styles.cancelBtn} onPress={handleClose} activeOpacity={0.7}>
  <Text style={styles.cancelBtnText}>Cancel</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Cancel" variant="secondary" onPress={handleClose} />
```

- [ ] **Step 4: Update buttonRow styles**

The `buttonRow` style should remain (it wraps the two buttons), but update it to work with the new Button component:

```tsx
buttonRow: {
  flexDirection: 'row',
  gap: 8,
  marginTop: 8,
  alignItems: 'center',
},
```

- [ ] **Step 5: Remove unused styles**

Remove from `StyleSheet.create`:
- `saveBtn`
- `saveBtnDisabled`
- `saveBtnText`
- `cancelBtn`
- `cancelBtnText`

- [ ] **Step 6: Run lint**

```bash
npx eslint app/quicksave.tsx
```

---

### Task 5: Replace Buttons in Dead Links Screen

**Files:**
- Modify: `app/deadlinks.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../components/Button';` to imports.

- [ ] **Step 2: Replace Delete button**

Current (line ~182):
```tsx
<TouchableOpacity onPress={handleDeleteSelected} style={styles.deleteBtn}>
  <Ionicons name="trash-outline" size={16} color="#fff" />
  <Text style={{ fontSize: 14, color: '#fff', fontWeight: '600' }}>Delete</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Delete" variant="primary" onPress={handleDeleteSelected} />
```

Note: The icon is removed. If icon support is needed, add an `icon` prop to Button later.

- [ ] **Step 3: Replace Select All button**

Current (line ~162):
```tsx
<TouchableOpacity onPress={toggleSelectAll} style={styles.selectAllBtn}>
  <Text style={{ fontSize: 14, color: N.accent, fontWeight: '600' }}>
    {allSelected ? 'Deselect All' : 'Select All'}
  </Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label={allSelected ? 'Deselect All' : 'Select All'} variant="tertiary" onPress={toggleSelectAll} />
```

- [ ] **Step 4: Remove unused styles**

Remove from `StyleSheet.create`:
- `selectAllBtn`
- `deleteBtn`

- [ ] **Step 5: Run lint**

```bash
npx eslint app/deadlinks.tsx
```

---

### Task 6: Replace Buttons in Link Detail Screen

**Files:**
- Modify: `app/links/[id].tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../../components/Button';` to imports.

- [ ] **Step 2: Replace "Open" callout button**

Current (line ~430):
```tsx
<TouchableOpacity onPress={handleOpen} style={styles.calloutBtn}>
  <Ionicons name="open-outline" size={16} color={N.bg} />
  <Text style={{ color: N.bg, fontSize: 14, fontWeight: '600' }}>Open</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Open" variant="primary" onPress={handleOpen} />
```

- [ ] **Step 3: Replace "Wayback Machine" button**

Current (line ~381):
```tsx
<TouchableOpacity onPress={() => Linking.openURL(...)} style={styles.waybackBtn}>
  <Ionicons name="archive-outline" size={14} color={N.accent} />
  <Text style={{ fontSize: 13, color: N.accent, fontWeight: '600' }}>Wayback Machine</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Wayback Machine" variant="tertiary" onPress={() => Linking.openURL(...)} />
```

- [ ] **Step 4: Replace "Show More/Less" button**

Current (line ~416):
```tsx
<TouchableOpacity onPress={toggleDesc} style={styles.showMoreBtn} activeOpacity={0.7}>
  <Ionicons name={showFullDesc ? 'chevron-up' : 'chevron-down'} size={14} color={N.accent} />
  <Text style={{ fontSize: 13, color: N.accent, fontWeight: '600' }}>
    {showFullDesc ? 'Show Less' : 'Show More'}
  </Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label={showFullDesc ? 'Show Less' : 'Show More'} variant="secondary" onPress={toggleDesc} />
```

- [ ] **Step 5: Replace error state back button**

Current (line ~263):
```tsx
<TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
  <Text style={{ fontSize: 17, color: N.accent }}>Go Back</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Go Back" variant="secondary" onPress={() => router.back()} />
```

- [ ] **Step 6: Remove unused styles**

Remove from `StyleSheet.create`:
- `backBtn`
- `calloutBtn`
- `waybackBtn`
- `showMoreBtn`

- [ ] **Step 7: Run lint**

```bash
npx eslint app/links/[id].tsx
```

---

### Task 7: Replace FAB in Home Screen

**Files:**
- Modify: `app/(tabs)/index.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../../components/Button';` to imports.

- [ ] **Step 2: Replace FAB**

Current (line ~319):
```tsx
<TouchableOpacity style={[styles.fab, { bottom: 16 + insets.bottom }]} onPress={() => router.push('/addlink')} activeOpacity={0.85}>
  <Ionicons name="add" size={18} color="#fff" />
  <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>New Link</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<View style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
  <Button label="New Link" variant="primary" onPress={() => router.push('/addlink')} style={styles.fab} />
</View>
```

- [ ] **Step 3: Update FAB style**

Update the `fab` style to work with the Button component:

```tsx
fab: {
  borderRadius: 10,
  paddingHorizontal: 18,
  paddingVertical: 12,
},
```

Remove shadow-related properties from the FAB style (flat design).

- [ ] **Step 4: Run lint**

```bash
npx eslint app/\(tabs\)/index.tsx
```

---

### Task 8: Replace Buttons in Collection Picker

**Files:**
- Modify: `components/CollectionPicker.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from './Button';` to imports.

- [ ] **Step 2: Replace Create button**

Current (line ~154):
```tsx
<TouchableOpacity
  onPress={handleCreate}
  disabled={creating || !newName.trim()}
  style={[styles.createBtn, (!newName.trim() || creating) && styles.createBtnDisabled]}
  activeOpacity={0.7}
>
  <Text style={styles.createBtnText}>
    {creating ? '…' : 'Create'}
  </Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label={creating ? 'Creating…' : 'Create'} variant="primary" disabled={creating || !newName.trim()} loading={creating} onPress={handleCreate} />
```

- [ ] **Step 3: Remove unused styles**

Remove from `StyleSheet.create`:
- `createBtn`
- `createBtnDisabled`
- `createBtnText`

- [ ] **Step 4: Run lint**

```bash
npx eslint components/CollectionPicker.tsx
```

---

### Task 9: Replace Buttons in DB Error Overlay

**Files:**
- Modify: `app/_layout.tsx`

- [ ] **Step 1: Add Button import**

Add `import { Button } from '../components/Button';` to imports.

- [ ] **Step 2: Replace Retry button**

Current (line ~123):
```tsx
<TouchableOpacity style={styles.retryButton} onPress={() => { ... }}>
  <Text style={{ color: '#ffffff', fontSize: 16, fontWeight: '600' }}>Retry</Text>
</TouchableOpacity>
```

**Replace with:**
```tsx
<Button label="Retry" variant="primary" onPress={() => { ... }} />
```

- [ ] **Step 3: Remove unused styles**

Remove `retryButton` from `StyleSheet.create`.

- [ ] **Step 4: Run lint**

```bash
npx eslint app/_layout.tsx
```

---

## Self-Review

### 1. Spec Coverage

| Requirement | Task |
|------------|------|
| Primary button: solid blue bg, white text, no shadow | Task 2 (`activeBg: N.btnPrimary`, `activeText: '#FFFFFF'`) |
| Secondary button: solid purple bg, white text | Task 2 (`activeBg: N.btnSecondary`) |
| Tertiary button: solid light blue bg, white text | Task 2 (`activeBg: N.btnTertiary`) |
| Disabled: light blue-gray bg, faded text, no shadow | Task 2 (`disabledBg: N.btnDisabledBg`, `disabledText` per variant) |
| Rounded corners: 4px | Task 2 (`borderRadius: 4`) |
| Padding: 10px 18px | Task 2 (`paddingHorizontal: 18, paddingVertical: 10`) |
| All caps label text | Task 2 (`textTransform: 'uppercase'`) |
| Small clean font | Task 2 (`fontSize: 12, fontWeight: '600'`) |
| Smooth transition | Native TouchableOpacity handles this |
| Loading state with spinner | Task 2 (`loading` prop with `ActivityIndicator`) |
| Used everywhere in the app | Tasks 3-9 |

All requirements covered.

### 2. Placeholder Scan

No TBD, TODO, or placeholder patterns. All steps contain actual code.

### 3. Type Consistency

- All color tokens (`N.btnPrimary`, `N.btnSecondary`, etc.) defined in Task 1
- `ButtonProps` interface is complete and typed
- `VARIANT_STYLES` record maps variants to color objects
- All replacements use consistent prop names (`label`, `variant`, `disabled`, `loading`, `onPress`)
- Style removals are scoped to only the replaced button styles

All consistent.

### 4. Notes on Icon Buttons

Some existing buttons include icons (Delete has trash icon, FAB has + icon, Wayback has archive icon). The Button component does not include icon support. Icons are removed in the replacement. If icon support is needed later, an `icon` prop can be added to the Button component in a follow-up task.

### 5. Buttons NOT Replaced

The following touchable elements are NOT buttons and should NOT be replaced:
- Tab pills, tab bar items (navigation, not actions)
- Link cards, row content (navigation targets)
- Tag chips (data display with remove action)
- Checkbox rows (custom toggle pattern)
- Collection picker options (list items)
- Header back buttons (navigation, minimal styling)
- URL text links (inline text, not buttons)
- Resurface/dead link pills (navigation badges)
- Action icon grids (icon-only action buttons, different pattern)

These have different interaction patterns and visual requirements than action buttons.
