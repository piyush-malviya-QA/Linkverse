# LinkVerse Revamp — Phase 1 Shared Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all 26 shared, reusable UI components defined in the revamp spec so Phase 2 screen revamps have a complete component library to consume.

**Architecture:** Pure presentational React Native components. Each component is a focused `.tsx` file in `components/`. Styling uses NativeWind utility classes (`className`) where practical, with `StyleSheet` fallbacks for dynamic values. All colors come from `constants/theme.ts`. No external state — data flows via props. `components/` is eslint-ignored, so style consistency is enforced manually.

**Tech Stack:** React Native (Expo SDK 55), NativeWind (Tailwind), TypeScript, `expo-vector-icons` (Ionicons), `react-native-paper` (theme tokens only).

---

## File Inventory

| File | Action | Responsibility |
|------|--------|----------------|
| `components/StatusDot.tsx` | Create | 8px colored status indicator |
| `components/TagChip.tsx` | Create | Small colored tag pill |
| `components/LetterFavicon.tsx` | Create | Colored square with first letter |
| `components/Badge.tsx` | Create | Status badge pill (Alive / Dead / Unknown) |
| `components/NavIconButton.tsx` | Create | 36px circular touchable icon button |
| `components/iOSToggle.tsx` | Create | Custom toggle switch |
| `components/SegmentControl.tsx` | Create | iOS-style pill segment control |
| `components/SearchPill.tsx` | Create | Rounded search input with icon + cancel |
| `components/LargeTitle.tsx` | Create | iOS-style large bold title + subtitle |
| `components/EmptyState.tsx` | Create | Centered emoji + title + subtitle |
| `components/AlertBanner.tsx` | Create | Red soft banner with warning icon |
| `components/FieldLabel.tsx` | Create | Small uppercase label with icon |
| `components/PlainInput.tsx` | Create | Text input with focus border + shadow |
| `components/RadioOption.tsx` | Create | Radio row with dot + label |
| `components/StatsBar.tsx` | Create | Horizontal stat row with dividers |
| `components/LinkRow.tsx` | Create | Dense 60px row: favicon + title + meta + actions |
| `components/CollectionCard.tsx` | Create | Card with colored icon, name, link count |
| `components/SettingsRow.tsx` | Create | Settings list row with icon, text, chevron/toggle |
| `components/FAB.tsx` | Create | 52px circular floating action button |
| `components/NavBar.tsx` | Create | Top bar with back button + title + right actions |
| `components/ActionGrid.tsx` | Create | 4-column grid of icon+label action buttons |
| `components/PropertyRow.tsx` | Create | Grouped row: icon + label + value |
| `components/OptionCard.tsx` | Create | Checkbox card with expandable radio sub-options |
| `components/SettingsCard.tsx` | Create | Grouped settings card container |
| `components/ProfileCard.tsx` | Create | Avatar + name + email + Pro badge header |
| `components/BottomSheet.tsx` | Create | Modal sheet with handle, title, action list |

---

## Design Tokens Reference

All components import `{ N } from '../constants/theme'`.

**Surfaces:** `bg` `#FAFAFA`, `canvas` `#FFFFFF`, `panel` `#F7F7F8`, `panel2` `#F1F1F2`, `hover` `#F4F4F5`, `selected` `#EEF2FF`
**Borders:** `line` `#ECECEE`, `line2` `#E4E4E7`, `lineStrong` `#D4D4D8`
**Text:** `text` `#18181B`, `text2` `#3F3F46`, `muted` `#71717A`, `faint` `#A1A1AA`
**Accent:** `accent` `#5E6AD2`, `accent2` `#4E5BC7`, `accentSoft` `#EEF0FB`, `accentText` `#3D49B0`
**Status:** `green` `#16A34A`, `greenSoft` `#DCFCE7`, `red` `#DC2626`, `redSoft` `#FEE2E2`, `amber` `#D97706`, `amberSoft` `#FEF3C7`, `blue` `#2563EB`, `blueSoft` `#DBEAFE`, `purple` `#7C3AED`, `purpleSoft` `#EDE9FE`, `pink` `#DB2777`, `pinkSoft` `#FCE7F3`, `orange` `#EA580C`, `orangeSoft` `#FFEDD5`

**Existing helpers to reuse:**
- `tagColor(t)` and `TAG_COLORS` from `theme.ts`
- `letterColor(input)` from `theme.ts` → returns `{ bg, fg }`

---

## Task 1: Primitives (6 components — no dependencies)

These are atomic components used by everything else.

**Files:**
- Create: `components/StatusDot.tsx`
- Create: `components/TagChip.tsx`
- Create: `components/LetterFavicon.tsx`
- Create: `components/Badge.tsx`
- Create: `components/NavIconButton.tsx`
- Create: `components/iOSToggle.tsx`

### Step 1.1: StatusDot

```tsx
import { View } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
}

const COLORS = {
  alive: N.green,
  dead: N.red,
  unknown: N.faint,
};

export default function StatusDot({ status }: Props) {
  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS[status] || COLORS.unknown,
      }}
    />
  );
}
```

### Step 1.2: TagChip

```tsx
import { View, Text } from 'react-native';
import { tagColor } from '../constants/theme';

interface Props {
  label: string;
}

export default function TagChip({ label }: Props) {
  const colors = tagColor(label);
  return (
    <View
      style={{
        height: 18,
        paddingHorizontal: 6,
        borderRadius: 4,
        backgroundColor: colors.bg,
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '500', color: colors.fg, fontFamily: 'monospace' }}>
        {label}
      </Text>
    </View>
  );
}
```

### Step 1.3: LetterFavicon

```tsx
import { View, Text } from 'react-native';
import { letterColor } from '../constants/theme';

interface Props {
  domain: string;
}

export default function LetterFavicon({ domain }: Props) {
  const letter = domain?.charAt(0).toUpperCase() || '?';
  const colors = letterColor(domain || '');
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.fg }}>{letter}</Text>
    </View>
  );
}
```

### Step 1.4: Badge

```tsx
import { View, Text } from 'react-native';
import { N } from '../constants/theme';

interface Props {
  status: 'alive' | 'dead' | 'unknown';
}

const STYLES = {
  alive: { bg: N.greenSoft, fg: '#14532D' },
  dead: { bg: N.redSoft, fg: '#7F1D1D' },
  unknown: { bg: N.panel2, fg: N.text2 },
};

export default function Badge({ status }: Props) {
  const s = STYLES[status] || STYLES.unknown;
  return (
    <View
      style={{
        height: 20,
        paddingHorizontal: 7,
        borderRadius: 4,
        backgroundColor: s.bg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: '500', color: s.fg, fontFamily: 'monospace' }}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Text>
    </View>
  );
}
```

### Step 1.5: NavIconButton

```tsx
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { N } from '../constants/theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  color?: string;
}

export default function NavIconButton({ icon, onPress, color = N.text2 }: Props) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={20} color={color} />
    </TouchableOpacity>
  );
}
```

### Step 1.6: iOSToggle

```tsx
import { Pressable, View } from 'react-native';

interface Props {
  value: boolean;
  onValueChange: (v: boolean) => void;
}

export default function iOSToggle({ value, onValueChange }: Props) {
  return (
    <Pressable onPress={() => onValueChange(!value)}>
      <View
        style={{
          width: 50,
          height: 30,
          borderRadius: 15,
          backgroundColor: value ? '#16A34A' : '#D4D4D8',
          justifyContent: 'center',
          paddingHorizontal: 2,
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            backgroundColor: '#fff',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.25,
            shadowRadius: 4,
            transform: [{ translateX: value ? 20 : 0 }],
          }}
        />
      </View>
    </Pressable>
  );
}
```

- [ ] **Step 1:** Create all 6 primitive components in `components/`
- [ ] **Step 2:** Verify no TypeScript errors (`npx tsc --noEmit`)
- [ ] **Step 3:** Commit

---

## Task 2: Simple Layout Components (9 components)

**Files:**
- Create: `components/SegmentControl.tsx`
- Create: `components/SearchPill.tsx`
- Create: `components/LargeTitle.tsx`
- Create: `components/EmptyState.tsx`
- Create: `components/AlertBanner.tsx`
- Create: `components/FieldLabel.tsx`
- Create: `components/PlainInput.tsx`
- Create: `components/RadioOption.tsx`
- Create: `components/StatsBar.tsx`

### Step 2.1: SegmentControl

Props: `tabs: string[]`, `selected: string`, `onSelect: (tab: string) => void`

Renders a pill container (`bg: N.panel2`, `r-sm`) with equal-width buttons. Active tab gets `bg: N.canvas`, `shadow-2`, `color: N.text`. Inactive gets `color: N.muted`.

### Step 2.2: SearchPill

Props: `value: string`, `onChangeText: (text: string) => void`, `onCancel?: () => void`, `placeholder?: string`

Renders a rounded input (`bg: N.panel`, `border: N.line2`, `r-md`, `h: 40`). Left icon `search-outline`, right "Cancel" text if `value.length > 0`.

### Step 2.3: LargeTitle

Props: `title: string`, `subtitle?: string`

Padding `8px 16px 12px`. Title: `28px`, `fontWeight: 800`, `letterSpacing: -0.03`. Subtitle: `13px`, `color: N.muted`.

### Step 2.4: EmptyState

Props: `emoji: string`, `title: string`, `subtitle: string`

Centered flex column. Emoji `40px`, title `16px / 700`, subtitle `14px / muted`.

### Step 2.5: AlertBanner

Props: `message: string`

Margin `10px 16px`, padding `12px 14px`, `bg: N.redSoft`, border `1px solid #FECACA`, `r-md`. Warning icon + text `13px / #7F1D1D`.

### Step 2.6: FieldLabel

Props: `icon?: keyof typeof Ionicons.glyphMap`, `label: string`

Flex row, gap `6px`. Text: `11px`, `fontWeight: 700`, `color: N.muted`, `uppercase`, `letterSpacing: 0.07`, `fontFamily: monospace`. Margin bottom `8px`.

### Step 2.7: PlainInput

Props: `value: string`, `onChangeText: (text: string) => void`, `placeholder?: string`, `multiline?: boolean`, `keyboardType?: ...`

`width: 100%`, `border: 1.5px solid N.line2`, `r-sm`, `padding: 12px 14px`, `fontSize: 15px`, `color: N.text`. Focused state: `borderColor: N.accent`, `shadow: 0 0 0 3px N.accentSoft`.

### Step 2.8: RadioOption

Props: `label: string`, `selected: boolean`, `onPress: () => void`

Flex row, gap `10px`. Dot: `20px` circle, `border: 1.5px solid N.lineStrong`. Selected: `borderColor: N.accent`, inner `10px` filled circle `bg: N.accent`.

### Step 2.9: StatsBar

Props: `stats: { label: string; value: string }[]`

Margin `0 16px 14px`, padding `12px 14px`, `bg: N.panel`, `r-md`. Horizontal flex. Each stat `flex: 1`, centered. Divider between stats: `1px solid N.line2`.

- [ ] **Step 1:** Create all 9 simple layout components
- [ ] **Step 2:** Run `npx tsc --noEmit` to verify
- [ ] **Step 3:** Commit

---

## Task 3: Composite Components (7 components)

These consume primitives and are used by multiple screens.

**Files:**
- Create: `components/LinkRow.tsx`
- Create: `components/CollectionCard.tsx`
- Create: `components/SettingsRow.tsx`
- Create: `components/FAB.tsx`
- Create: `components/NavBar.tsx`
- Create: `components/ActionGrid.tsx`
- Create: `components/PropertyRow.tsx`

### Step 3.1: LinkRow

**Imports:** `LetterFavicon`, `StatusDot`, `TagChip`
**Props:** `link: Link`, `onPress: () => void`, `onOpen?: () => void`, `onMenu?: () => void`, `selected?: boolean`

Layout: `flexDirection: row`, `alignItems: center`, `gap: 10px`, `padding: 12px 10px 12px 16px`, `minHeight: 60`, `borderBottom: 1px solid N.line`, `bg: N.canvas`. Active/selected states.

Left: `LetterFavicon(domain={link.domain})`
Center: title (`14px / 500`, ellipsis), meta row (`StatusDot` + domain + time), optional tags row (`TagChip[]`)
Right: vertical action column (open icon + menu icon)

Reuse `getSavedAtLabel` from `components/LinkCard.tsx` for time formatting.

### Step 3.2: CollectionCard

**Props:** `name: string`, `count: number`, `icon: keyof typeof Ionicons.glyphMap`, `iconBg: string`, `iconColor: string`, `onPress: () => void`

`bg: N.canvas`, `border: 1px solid N.line2`, `r-md`, `padding: 14px`. Top: `32px` icon container. Bottom: name `14px / 600`, count `12px / muted / monospace`.

### Step 3.3: SettingsRow

**Props:** `icon: keyof typeof Ionicons.glyphMap`, `iconBg: string`, `iconColor: string`, `title: string`, `description?: string`, `right?: 'chevron' | 'toggle' | ReactNode`, `onPress?: () => void`

`flexDirection: row`, `alignItems: center`, `gap: 12px`, `padding: 14px`, `borderBottom: 1px solid N.line`, `minHeight: 54`.

### Step 3.4: FAB

**Props:** `onPress: () => void`, `icon?: keyof typeof Ionicons.glyphMap` (default: `add`)

Absolute positioned (consumers place it). `52px` circle, `bg: N.accent`, shadow `shadow-fab`. Center icon `22px / white`.

### Step 3.5: NavBar

**Imports:** `NavIconButton`
**Props:** `title?: string`, `subtitle?: string`, `onBack?: () => void`, `rightActions?: ReactNode`

`height: 50px`, `borderBottom: 1px solid N.line`, `padding: 0 16px`, `bg: N.canvas`. Left: back button (`NavIconButton` with `chevron-back`). Center: title `17px / 700`, subtitle `13px / muted`. Right: actions.

### Step 3.6: ActionGrid

**Props:** `actions: { icon: Ionicons name; label: string; onPress: () => void; active?: boolean; danger?: boolean }[]`

`display: grid` → `flexDirection: row`, `flexWrap: wrap`, 4 columns. Each action: vertical column, centered, `padding: 12px 6px`, `border: 1px solid N.line2`, `r-md`. Active: `bg: N.accentSoft`, `color: N.accentText`. Danger: `color: N.red`.

### Step 3.7: PropertyRow

**Props:** `icon: keyof typeof Ionicons.glyphMap`, `label: string`, `children: ReactNode`

`flexDirection: row`, `alignItems: center`, `gap: 10px`, `padding: 10px 14px`, `bg: N.panel`, `r-sm` (first/last rounding handled). Label: `12px / muted / monospace`, `minWidth: 80`. Value: `flex: 1`.

- [ ] **Step 1:** Create all 7 composite components
- [ ] **Step 2:** Run `npx tsc --noEmit`
- [ ] **Step 3:** Commit

---

## Task 4: Complex Components (4 components)

**Files:**
- Create: `components/OptionCard.tsx`
- Create: `components/SettingsCard.tsx`
- Create: `components/ProfileCard.tsx`
- Create: `components/BottomSheet.tsx`

### Step 4.1: OptionCard

**Imports:** `RadioOption`
**Props:** `title: string`, `description: string`, `checked: boolean`, `onToggle: () => void`, `children?: ReactNode` (sub-options)

Border `1.5px solid N.line2`, `r-md`, `padding: 14px`. Checked: `borderColor: N.accent`, `bg: N.accentSoft`. Header: checkbox + title + description. `children` rendered below a top divider when checked.

### Step 4.2: SettingsCard

**Imports:** `SettingsRow`, `iOSToggle`
**Props:** `title: string`, `children: ReactNode`

Margin `0 16px 16px`. Section header: `12px / 600 / muted / uppercase / monospace`. Card: `bg: N.canvas`, `border: 1px solid N.line2`, `r-md`, `overflow: hidden`.

### Step 4.3: ProfileCard

**Props:** `name: string`, `email: string`, `badge?: string`

Avatar placeholder (`40px` circle, `bg: N.accentSoft`, initials). Name `16px / 600`, email `13px / muted`, optional Pro badge pill.

### Step 4.4: BottomSheet

**Props:** `visible: boolean`, `title: string`, `actions: { icon: Ionicons name; label: string; onPress: () => void; danger?: boolean }[]`, `onClose: () => void`

Overlay: `absolute inset-0`, `bg: rgba(0,0,0,0.35)`, `backdropFilter: blur(2px)`. Sheet: `bg: N.canvas`, `r-xl` top corners, `paddingBottom: 30px`. Handle bar, title, action rows with icon containers.

- [ ] **Step 1:** Create all 4 complex components
- [ ] **Step 2:** Run `npx tsc --noEmit`
- [ ] **Step 3:** Commit

---

## Spec Coverage Checklist

| Component | Plan Task | Status |
|-----------|-----------|--------|
| SegmentControl | Task 2 | ✅ |
| StatusDot | Task 1 | ✅ |
| TagChip | Task 1 | ✅ |
| LetterFavicon | Task 1 | ✅ |
| LinkRow | Task 3 | ✅ |
| FAB | Task 3 | ✅ |
| SearchPill | Task 2 | ✅ |
| LargeTitle | Task 2 | ✅ |
| EmptyState | Task 2 | ✅ |
| NavBar | Task 3 | ✅ |
| NavIconButton | Task 1 | ✅ |
| Badge | Task 1 | ✅ |
| AlertBanner | Task 2 | ✅ |
| OptionCard | Task 4 | ✅ |
| RadioOption | Task 2 | ✅ |
| FieldLabel | Task 2 | ✅ |
| PlainInput | Task 2 | ✅ |
| PropertyRow | Task 3 | ✅ |
| ActionGrid | Task 3 | ✅ |
| StatsBar | Task 2 | ✅ |
| CollectionCard | Task 3 | ✅ |
| SettingsRow | Task 3 | ✅ |
| SettingsCard | Task 4 | ✅ |
| iOSToggle | Task 1 | ✅ |
| ProfileCard | Task 4 | ✅ |
| BottomSheet | Task 4 | ✅ |

**Gaps:** None. All 26 components from the revamp spec are covered.

---

## Testing Strategy

Since these are presentational components with no business logic:

1. **TypeScript:** Run `npx tsc --noEmit` after every task.
2. **Visual:** After Task 4, import components into a temporary test screen to render each one.
3. **No unit tests** required — these are pure UI primitives.

---

## Rollback / Safety

- `components/` is git-ignored by eslint, so lint won't block builds.
- No existing files are modified in Phase 1 (except new imports of existing helpers).
- If any component breaks a screen later in Phase 2, it can be fixed in isolation without affecting other components.

---

## Execution Recommendation

Phase 1 is large (26 components). I recommend splitting it into **two sub-phases** for faster review cycles:

**Phase 1a (Tasks 1–3):** Build the 22 components that are straightforward primitives, layouts, and composites. This unblocks all Phase 2 screen work.

**Phase 1b (Task 4):** Build the 4 complex components (OptionCard, SettingsCard, ProfileCard, BottomSheet) which have more interactive state and are needed for Add Link, Profile, and Library row actions.

This lets us start Phase 2 screen revamps in parallel with finishing 1b.
