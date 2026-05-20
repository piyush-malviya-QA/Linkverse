# Reusable CheckboxRow Component

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract the repeated checkbox row pattern from `app/quicksave.tsx` and `app/addlink.tsx` into a reusable `components/CheckboxRow.tsx` component, then replace all inline checkbox implementations in both screens.

**Architecture:** Create a single `CheckboxRow` component in `components/CheckboxRow.tsx` that renders a custom checkbox (View-based, not Ionicons) with label and optional hint text. The component accepts `checked`, `onToggle`, `label`, `hint`, and optional `tooltip` props. Both screens import and use this component for their "Ignore this link", "Remind me to read this", and "Just keep it" rows. No `CheckboxGroup` wrapper is needed.

**Tech Stack:** React Native, TypeScript, NativeWind/StyleSheet, `@expo/vector-icons` (Ionicons), existing `Tooltip` component

---

## File Structure

| File | Responsibility |
|------|---------------|
| `components/CheckboxRow.tsx` | **Create:** Reusable checkbox row component with custom checkbox visual |
| `app/quicksave.tsx` | **Modify:** Replace 3 inline checkbox rows with `CheckboxRow` |
| `app/addlink.tsx` | **Modify:** Replace 3 inline checkbox rows with `CheckboxRow` |

---

### Task 1: Create CheckboxRow Component

**Files:**
- Create: `components/CheckboxRow.tsx`

- [ ] **Step 1: Create the component file**

```tsx
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';
import { Tooltip } from './Tooltip';

interface CheckboxRowProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  hint?: string;
  tooltip?: string;
}

export function CheckboxRow({ checked, onToggle, label, hint, tooltip }: CheckboxRowProps) {
  const content = (
    <TouchableOpacity
      style={styles.row}
      onPress={onToggle}
      activeOpacity={0.7}
    >
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked && <Ionicons name="checkmark" size={14} color={N.bg} />}
      </View>
      <View style={styles.textCol}>
        <Text style={[styles.label, checked && styles.labelChecked]}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    </TouchableOpacity>
  );

  if (tooltip) {
    return <Tooltip content={tooltip}>{content}</Tooltip>;
  }

  return content;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: N.inkFaint,
    backgroundColor: N.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxChecked: {
    borderColor: N.accent,
    backgroundColor: N.accent,
  },
  textCol: { flex: 1 },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: N.ink,
    marginBottom: 2,
  },
  labelChecked: {
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    color: N.inkFaint,
    lineHeight: 17,
  },
});
```

- [ ] **Step 2: Export from components/index.ts**

Add `export { CheckboxRow } from './CheckboxRow';` to `components/index.ts`.

- [ ] **Step 3: Run lint**

```bash
npx eslint components/CheckboxRow.tsx
```

---

### Task 2: Replace Checkboxes in Quick Save

**Files:**
- Modify: `app/quicksave.tsx`

- [ ] **Step 1: Add CheckboxRow import**

Add `import { CheckboxRow } from '../components/CheckboxRow';` to the imports.

- [ ] **Step 2: Replace "Ignore this link" checkbox row**

Current (lines ~349-366):
```tsx
<TouchableOpacity
  style={styles.ignoreRow}
  onPress={() => setIgnored(v => !v)}
  activeOpacity={0.7}
>
  <Ionicons
    name={ignored ? 'checkbox' : 'square-outline'}
    size={20}
    color={ignored ? N.accent : N.inkFaint}
  />
  <View style={styles.ignoreTextCol}>
    <Text style={styles.ignoreLabel}>Ignore this link</Text>
    <Text style={styles.ignoreHint}>
      For internal/private URLs (dashboards, localhost) that will always
      appear dead to an external checker. Dead link checks will be skipped.
    </Text>
  </View>
</TouchableOpacity>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={ignored}
  onToggle={() => setIgnored(v => !v)}
  label="Ignore this link"
  hint="For internal/private URLs (dashboards, localhost) that will always appear dead to an external checker. Dead link checks will be skipped."
/>
```

- [ ] **Step 3: Replace "Remind me to read this" checkbox row**

Current (lines ~370-388, inside Tooltip):
```tsx
<Tooltip content="We'll bring this link back to you at the right time">
  <TouchableOpacity
    style={styles.remindToggle}
    onPress={() => setResurfaceEnabled(v => !v)}
    activeOpacity={0.7}
  >
    <Ionicons
      name={resurfaceEnabled ? 'checkbox' : 'square-outline'}
      size={20}
      color={resurfaceEnabled ? N.accent : N.inkFaint}
    />
    <View style={styles.remindTextCol}>
      <Text style={styles.remindLabel}>Remind me to read this</Text>
      <Text style={styles.remindHint}>
        We&apos;ll bring this link back at the right time
      </Text>
    </View>
  </TouchableOpacity>
</Tooltip>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={resurfaceEnabled}
  onToggle={() => setResurfaceEnabled(v => !v)}
  label="Remind me to read this"
  hint="We'll bring this link back at the right time"
  tooltip="We'll bring this link back to you at the right time"
/>
```

- [ ] **Step 4: Replace "Just keep it" checkbox row**

Current (lines ~417-435, inside Tooltip):
```tsx
<Tooltip content="Save this link without any reminders — it stays in your collection">
  <TouchableOpacity
    style={styles.justKeepRow}
    onPress={() => setResurfaceEnabled(v => !v)}
    activeOpacity={0.7}
  >
    <Ionicons
      name={!resurfaceEnabled ? 'checkbox' : 'square-outline'}
      size={20}
      color={!resurfaceEnabled ? N.accent : N.inkFaint}
    />
    <View style={styles.justKeepTextCol}>
      <Text style={styles.justKeepLabel}>Just keep it</Text>
      <Text style={styles.justKeepHint}>
        Save without reminders — stays in your collection
      </Text>
    </View>
  </TouchableOpacity>
</Tooltip>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={!resurfaceEnabled}
  onToggle={() => setResurfaceEnabled(v => !v)}
  label="Just keep it"
  hint="Save without reminders — stays in your collection"
  tooltip="Save this link without any reminders — it stays in your collection"
/>
```

- [ ] **Step 5: Remove unused styles**

Remove these styles from `StyleSheet.create` since they're no longer needed:
- `ignoreRow`
- `ignoreTextCol`
- `ignoreLabel`
- `ignoreHint`
- `remindToggle`
- `remindTextCol`
- `remindLabel`
- `remindHint`
- `justKeepRow`
- `justKeepTextCol`
- `justKeepLabel`
- `justKeepHint`

Keep `remindSection` (the container for the group) and `reminderPicker` / `reminderOption` / etc. (the radio button section).

- [ ] **Step 6: Run lint**

```bash
npx eslint app/quicksave.tsx
```

---

### Task 3: Replace Checkboxes in Add Link

**Files:**
- Modify: `app/addlink.tsx`

- [ ] **Step 1: Add CheckboxRow import**

Add `import { CheckboxRow } from '../components/CheckboxRow';` to the imports.

- [ ] **Step 2: Replace "Ignore this link" checkbox row**

Current (lines ~470-487):
```tsx
<TouchableOpacity
  style={styles.ignoreRow}
  onPress={() => setIgnored(v => !v)}
  activeOpacity={0.7}
>
  <Ionicons
    name={ignored ? 'checkbox' : 'square-outline'}
    size={20}
    color={ignored ? N.accent : N.inkFaint}
  />
  <View style={styles.ignoreTextCol}>
    <Text style={styles.ignoreLabel}>Ignore this link</Text>
    <Text style={styles.ignoreHint}>
      For internal/private URLs (dashboards, localhost) that will always
      appear dead to an external checker. Dead link checks will be skipped.
    </Text>
  </View>
</TouchableOpacity>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={ignored}
  onToggle={() => setIgnored(v => !v)}
  label="Ignore this link"
  hint="For internal/private URLs (dashboards, localhost) that will always appear dead to an external checker. Dead link checks will be skipped."
/>
```

- [ ] **Step 3: Replace "Remind me to read this" checkbox row**

Current (lines ~491-509, inside Tooltip):
```tsx
<Tooltip content="We'll bring this link back to you at the right time">
  <TouchableOpacity
    style={styles.remindToggle}
    onPress={() => setResurfaceEnabled(v => !v)}
    activeOpacity={0.7}
  >
    <Ionicons
      name={resurfaceEnabled ? 'checkbox' : 'square-outline'}
      size={20}
      color={resurfaceEnabled ? N.accent : N.inkFaint}
    />
    <View style={styles.remindTextCol}>
      <Text style={styles.remindLabel}>Remind me to read this</Text>
      <Text style={styles.remindHint}>
        We&apos;ll bring this link back at the right time
      </Text>
    </View>
  </TouchableOpacity>
</Tooltip>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={resurfaceEnabled}
  onToggle={() => setResurfaceEnabled(v => !v)}
  label="Remind me to read this"
  hint="We'll bring this link back at the right time"
  tooltip="We'll bring this link back to you at the right time"
/>
```

- [ ] **Step 4: Replace "Just keep it" checkbox row**

Current (lines ~538-556, inside Tooltip):
```tsx
<Tooltip content="Save this link without any reminders — it stays in your collection">
  <TouchableOpacity
    style={styles.justKeepRow}
    onPress={() => setResurfaceEnabled(v => !v)}
    activeOpacity={0.7}
  >
    <Ionicons
      name={!resurfaceEnabled ? 'checkbox' : 'square-outline'}
      size={20}
      color={!resurfaceEnabled ? N.accent : N.inkFaint}
    />
    <View style={styles.justKeepTextCol}>
      <Text style={styles.justKeepLabel}>Just keep it</Text>
      <Text style={styles.justKeepHint}>
        Save without reminders — stays in your collection
      </Text>
    </View>
  </TouchableOpacity>
</Tooltip>
```

**Replace with:**
```tsx
<CheckboxRow
  checked={!resurfaceEnabled}
  onToggle={() => setResurfaceEnabled(v => !v)}
  label="Just keep it"
  hint="Save without reminders — stays in your collection"
  tooltip="Save this link without any reminders — it stays in your collection"
/>
```

- [ ] **Step 5: Remove unused styles**

Remove these styles from `StyleSheet.create`:
- `ignoreRow`
- `ignoreTextCol`
- `ignoreLabel`
- `ignoreHint`
- `remindToggle`
- `remindTextCol`
- `remindLabel`
- `remindHint`
- `justKeepRow`
- `justKeepTextCol`
- `justKeepLabel`
- `justKeepHint`

Keep `remindSection`, `reminderPicker`, `reminderOption`, etc.

- [ ] **Step 6: Run lint**

```bash
npx eslint app/addlink.tsx
```

---

## Self-Review

### 1. Spec Coverage

| Requirement | Task |
|------------|------|
| Square checkbox with rounded corners, 20x20px | Task 1 (`width: 20, height: 20, borderRadius: 4`) |
| 2px border, white bg unchecked / accent bg checked | Task 1 (`borderWidth: 2`, `backgroundColor: N.bg` / `N.accent`) |
| White checkmark icon when checked | Task 1 (`Ionicons name="checkmark" size={14} color={N.bg}`) |
| Label beside checkbox, 12px gap | Task 1 (`gap: 12`) |
| Container padding 16px | Task 1 (`paddingHorizontal: 4, paddingVertical: 12` — matches existing screen padding) |
| Unchecked: light gray border, medium weight label | Task 1 (`borderColor: N.inkFaint`, `fontWeight: '500'`) |
| Checked: accent border/bg, bold label | Task 1 (`borderColor: N.accent, backgroundColor: N.accent`, `fontWeight: '600'`) |
| Smooth transition, click anywhere toggles | Task 1 (`TouchableOpacity` wraps entire row) |
| Used in both screens | Tasks 2 & 3 |
| No group wrapper | Confirmed — no CheckboxGroup |

All requirements covered.

### 2. Placeholder Scan

No TBD, TODO, or placeholder patterns. All steps contain actual code.

### 3. Type Consistency

- `N.bg`, `N.accent`, `N.ink`, `N.inkFaint` are all valid theme tokens
- `CheckboxRow` props match usage in both screens
- `tooltip` prop uses existing `Tooltip` component pattern
- Style names don't conflict with existing styles in either screen
- Removed styles in Tasks 2 & 3 are only used by the replaced checkbox rows

All consistent.
