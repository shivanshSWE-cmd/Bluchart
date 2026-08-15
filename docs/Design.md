# 🎨 Bluchart — Design System

---

## 1. Brand Identity

**App Name:** Bluchart  
**Tagline:** Chat without the internet.  
**Personality:** Modern, Trustworthy, Minimal, Tech-forward  
**Logo Concept:** A Bluetooth icon merged with a chat bubble — electric blue gradient

---

## 2. Color Palette

### Primary Colors

| Name | Hex | RGB | Usage |
|---|---|---|---|
| **Electric Blue** | `#2979FF` | rgb(41, 121, 255) | Primary buttons, links, active states |
| **Deep Blue** | `#1565C0` | rgb(21, 101, 192) | Primary dark variant, headers |
| **Light Blue** | `#82B1FF` | rgb(130, 177, 255) | Primary light variant, highlights |
| **Ice Blue** | `#E3F2FD` | rgb(227, 242, 253) | Primary surface tint, backgrounds |

### Secondary Colors

| Name | Hex | RGB | Usage |
|---|---|---|---|
| **Cyan Accent** | `#00E5FF` | rgb(0, 229, 255) | Accents, notifications, badges |
| **Teal** | `#26A69A` | rgb(38, 166, 154) | Success states, online indicators |
| **Amber** | `#FFB300` | rgb(255, 179, 0) | Warnings, pending states |
| **Coral Red** | `#FF5252` | rgb(255, 82, 82) | Errors, destructive actions, offline |

### Neutral Colors

| Name | Hex | RGB | Usage |
|---|---|---|---|
| **Black** | `#0A0A0A` | rgb(10, 10, 10) | Dark mode background |
| **Charcoal** | `#1A1A2E` | rgb(26, 26, 46) | Dark mode cards, surfaces |
| **Dark Gray** | `#2D2D44` | rgb(45, 45, 68) | Dark mode elevated surfaces |
| **Medium Gray** | `#6B7280` | rgb(107, 114, 128) | Secondary text, placeholders |
| **Light Gray** | `#E5E7EB` | rgb(229, 231, 235) | Borders, dividers (light mode) |
| **Off White** | `#F8FAFC` | rgb(248, 250, 252) | Light mode background |
| **Pure White** | `#FFFFFF` | rgb(255, 255, 255) | Light mode cards, surfaces |

### Message Bubble Colors

| Name | Hex | Usage |
|---|---|---|
| **Sent Bubble** | `#2979FF` | Outgoing message background |
| **Sent Text** | `#FFFFFF` | Outgoing message text |
| **Received Bubble (Light)** | `#F1F5F9` | Incoming message background (light mode) |
| **Received Bubble (Dark)** | `#2D2D44` | Incoming message background (dark mode) |
| **Received Text (Light)** | `#1E293B` | Incoming message text (light mode) |
| **Received Text (Dark)** | `#E2E8F0` | Incoming message text (dark mode) |

### Gradient Definitions

```
Primary Gradient:    linear-gradient(135deg, #2979FF, #00E5FF)
Header Gradient:     linear-gradient(180deg, #1565C0, #2979FF)
Scanning Pulse:      radial-gradient(circle, #2979FF33, transparent)
Card Shimmer:        linear-gradient(90deg, transparent, #2979FF15, transparent)
```

---

## 3. Dark & Light Theme

### Light Theme

```typescript
const lightTheme = {
  background:       '#F8FAFC',
  surface:          '#FFFFFF',
  surfaceElevated:  '#F1F5F9',
  primary:          '#2979FF',
  primaryDark:      '#1565C0',
  primaryLight:     '#E3F2FD',
  textPrimary:      '#0F172A',
  textSecondary:    '#64748B',
  textTertiary:     '#94A3B8',
  border:           '#E2E8F0',
  divider:          '#F1F5F9',
  shadow:           'rgba(0, 0, 0, 0.08)',
  statusBar:        'dark-content',
};
```

### Dark Theme

```typescript
const darkTheme = {
  background:       '#0A0A0A',
  surface:          '#1A1A2E',
  surfaceElevated:  '#2D2D44',
  primary:          '#2979FF',
  primaryDark:      '#82B1FF',
  primaryLight:     '#1A1A2E',
  textPrimary:      '#F1F5F9',
  textSecondary:    '#94A3B8',
  textTertiary:     '#64748B',
  border:           '#2D2D44',
  divider:          '#1E1E36',
  shadow:           'rgba(0, 0, 0, 0.4)',
  statusBar:        'light-content',
};
```

---

## 4. Typography

### Font Family

| Weight | Font | Usage |
|---|---|---|
| **Regular (400)** | `Inter-Regular` | Body text, descriptions |
| **Medium (500)** | `Inter-Medium` | Subtitles, labels, buttons |
| **SemiBold (600)** | `Inter-SemiBold` | Section headers, emphasis |
| **Bold (700)** | `Inter-Bold` | Screen titles, important text |
| **ExtraBold (800)** | `Inter-ExtraBold` | Hero text, branding |

> **Font Source:** [Google Fonts — Inter](https://fonts.google.com/specimen/Inter)  
> **Fallback:** System default sans-serif

### Type Scale

| Name | Size | Line Height | Weight | Usage |
|---|---|---|---|---|
| `hero` | 32px | 40px | ExtraBold (800) | Onboarding titles |
| `h1` | 28px | 36px | Bold (700) | Screen titles |
| `h2` | 24px | 32px | Bold (700) | Section headers |
| `h3` | 20px | 28px | SemiBold (600) | Card titles |
| `h4` | 18px | 24px | SemiBold (600) | Sub-section headers |
| `bodyLarge` | 16px | 24px | Regular (400) | Primary body text |
| `bodyMedium` | 14px | 20px | Regular (400) | Secondary body text, messages |
| `bodySmall` | 12px | 16px | Regular (400) | Captions, timestamps |
| `label` | 14px | 20px | Medium (500) | Input labels, buttons |
| `caption` | 11px | 14px | Medium (500) | Badges, micro text |
| `overline` | 10px | 14px | SemiBold (600) | Category labels, overlines |

### Typography Implementation

```typescript
const typography = {
  hero:       { fontSize: 32, lineHeight: 40, fontFamily: 'Inter-ExtraBold' },
  h1:         { fontSize: 28, lineHeight: 36, fontFamily: 'Inter-Bold' },
  h2:         { fontSize: 24, lineHeight: 32, fontFamily: 'Inter-Bold' },
  h3:         { fontSize: 20, lineHeight: 28, fontFamily: 'Inter-SemiBold' },
  h4:         { fontSize: 18, lineHeight: 24, fontFamily: 'Inter-SemiBold' },
  bodyLarge:  { fontSize: 16, lineHeight: 24, fontFamily: 'Inter-Regular' },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontFamily: 'Inter-Regular' },
  bodySmall:  { fontSize: 12, lineHeight: 16, fontFamily: 'Inter-Regular' },
  label:      { fontSize: 14, lineHeight: 20, fontFamily: 'Inter-Medium' },
  caption:    { fontSize: 11, lineHeight: 14, fontFamily: 'Inter-Medium' },
  overline:   { fontSize: 10, lineHeight: 14, fontFamily: 'Inter-SemiBold' },
};
```

---

## 5. Spacing System

Based on a **4px base unit** scale:

| Token | Value | Usage |
|---|---|---|
| `xxs` | 2px | Micro gaps, icon padding |
| `xs` | 4px | Tight spacing, badge padding |
| `sm` | 8px | Small gaps, inline spacing |
| `md` | 12px | Component internal padding |
| `base` | 16px | Standard padding, margins |
| `lg` | 20px | Section spacing |
| `xl` | 24px | Card padding, large gaps |
| `2xl` | 32px | Section separation |
| `3xl` | 40px | Screen padding top |
| `4xl` | 48px | Major section gaps |
| `5xl` | 64px | Page-level spacing |

---

## 6. Border Radius

| Token | Value | Usage |
|---|---|---|
| `none` | 0px | No rounding |
| `sm` | 4px | Subtle rounding (tags, chips) |
| `md` | 8px | Standard rounding (inputs, cards) |
| `lg` | 12px | Prominent rounding (buttons, modals) |
| `xl` | 16px | Large rounding (message bubbles) |
| `2xl` | 20px | Extra large rounding (bottom sheets) |
| `full` | 9999px | Circular (avatars, FABs) |

### Message Bubble Radius

```typescript
const bubbleRadius = {
  sent: {
    topLeft: 16,
    topRight: 16,
    bottomLeft: 16,
    bottomRight: 4,    // Sharp corner for sent messages
  },
  received: {
    topLeft: 4,         // Sharp corner for received messages
    topRight: 16,
    bottomLeft: 16,
    bottomRight: 16,
  },
};
```

---

## 7. Shadows & Elevation

| Level | Shadow | Usage |
|---|---|---|
| **Level 0** | None | Flat elements |
| **Level 1** | `0 1px 3px rgba(0,0,0,0.08)` | Cards, surfaces |
| **Level 2** | `0 4px 6px rgba(0,0,0,0.10)` | Elevated cards, dropdowns |
| **Level 3** | `0 10px 15px rgba(0,0,0,0.12)` | Modals, bottom sheets |
| **Level 4** | `0 20px 25px rgba(0,0,0,0.15)` | Floating action buttons |

```typescript
const shadows = {
  level1: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  level2: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.10, shadowRadius: 6, elevation: 4 },
  level3: { shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.12, shadowRadius: 15, elevation: 8 },
  level4: { shadowColor: '#000', shadowOffset: { width: 0, height: 20 }, shadowOpacity: 0.15, shadowRadius: 25, elevation: 12 },
};
```

---

## 8. Iconography

| Property | Value |
|---|---|
| **Icon Set** | Ionicons (via `react-native-vector-icons`) |
| **Default Size** | 24px |
| **Small Size** | 18px |
| **Large Size** | 32px |
| **Active Color** | `#2979FF` (Primary) |
| **Inactive Color** | `#94A3B8` (Tertiary text) |
| **Tab Bar Icons** | 28px, outline (inactive), filled (active) |

### Key Icons

| Action | Icon Name |
|---|---|
| Home | `chatbubbles-outline` / `chatbubbles` |
| Scan | `bluetooth-outline` / `bluetooth` |
| Profile | `person-outline` / `person` |
| Settings | `settings-outline` / `settings` |
| Send | `send` |
| Attach | `attach` |
| Back | `chevron-back` |
| Search | `search` |
| More | `ellipsis-vertical` |

---

## 9. Animation Guidelines

| Animation | Duration | Easing | Usage |
|---|---|---|---|
| Screen transition | 300ms | `ease-in-out` | Navigation between screens |
| Button press | 150ms | `ease-out` | Scale down to 0.96 on press |
| Message appear | 250ms | `spring` | Slide up + fade in |
| Typing dots | 600ms | `ease-in-out` | Loop, sequential dot bounce |
| Scan pulse | 2000ms | `ease-out` | Repeating radial pulse |
| Connection success | 400ms | `spring` | Scale + checkmark |
| Theme toggle | 200ms | `linear` | Color transition |
| FAB press | 100ms | `ease-out` | Scale to 0.9 |

---

## 10. Component Specs

### Bottom Tab Bar
```
Height:          60px (+ safe area)
Background:      surface color
Border Top:      1px border color
Active Indicator: 3px bottom bar (primary)
Icon Size:       28px
Label Size:      11px (caption)
Label Gap:       4px below icon
```

### Chat Input Bar
```
Height:          56px minimum (expandable)
Background:      surface color
Input Field:     rounded (radius: full), gray bg
Send Button:     40px circle, primary gradient
Padding:         horizontal 16px, vertical 8px
```

### Message Bubble
```
Max Width:       75% of screen width
Padding:         horizontal 14px, vertical 10px
Border Radius:   see bubble radius section
Font:            bodyMedium (14px)
Timestamp:       caption (11px), right-aligned
Status Icon:     12px, bottom-right
```

### Device Card (Scan)
```
Height:          72px
Border Radius:   12px
Padding:         horizontal 16px
Avatar:          44px circle
Signal Icon:     based on RSSI strength
```

---

> **Document Version:** 1.0  
> **Last Updated:** August 6, 2026  
> **Author:** Bluchart Team
