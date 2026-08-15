# 📏 Bluchart — Development Rules & Guidelines

---

## 1. What to Use ✅

### Libraries & Packages (Approved)

| Category | Package | Version | Purpose |
|---|---|---|---|
| **Framework** | `react-native` | Latest stable | Core framework |
| **Language** | TypeScript | 5.x | Type-safe development |
| **BLE** | `react-native-ble-plx` | ^3.x | Bluetooth Low Energy scanning |
| **BT Classic** | `react-native-bluetooth-classic` | ^1.x | Classic BT data transfer |
| **Navigation** | `@react-navigation/native` | ^6.x | Screen navigation |
| **State** | `zustand` | ^4.x | Global state management |
| **Database** | `expo-sqlite` | Latest | Local SQLite storage |
| **Storage** | `@react-native-async-storage/async-storage` | ^1.x | Key-value preferences |
| **Encryption** | `react-native-aes-crypto` | ^2.x | AES-256 message encryption |
| **Notifications** | `react-native-push-notification` | ^8.x | Local push notifications |
| **Icons** | `react-native-vector-icons` | ^10.x | UI icons (Ionicons set) |
| **UUID** | `uuid` | ^9.x | Unique ID generation |
| **Date** | `dayjs` | ^1.x | Lightweight date formatting |
| **Testing** | `jest` + `@testing-library/react-native` | Latest | Unit & component testing |

### Coding Standards

- **Always** use TypeScript — no `.js` files in `src/`
- **Always** use functional components with hooks
- **Always** define prop types with TypeScript interfaces
- **Always** use `const` over `let`; never use `var`
- **Always** use arrow functions for components and callbacks
- **Always** use named exports (avoid default exports except screens)
- **Always** destructure props and state
- **Always** add JSDoc comments on services and utility functions
- **Always** use absolute imports via path aliases (`@/components/...`)
- **Always** keep components under 200 lines — split if larger

### File Naming Conventions

| Type | Convention | Example |
|---|---|---|
| Components | PascalCase | `MessageBubble.tsx` |
| Screens | PascalCase + `Screen` suffix | `ChatScreen.tsx` |
| Hooks | camelCase with `use` prefix | `useBluetooth.ts` |
| Services | PascalCase + `Service`/`Manager` suffix | `ChatService.ts` |
| Stores | camelCase with `use` prefix + `Store` suffix | `useChatStore.ts` |
| Types | camelCase | `message.ts` |
| Utils | camelCase | `formatters.ts` |
| Constants | camelCase | `constants.ts` |

---

## 2. What to Avoid ❌

### Libraries & Packages (Banned)

| Package | Reason |
|---|---|
| `redux` / `@reduxjs/toolkit` | Too heavy; Zustand is simpler and sufficient |
| `axios` | No internet calls needed — app is fully offline |
| `firebase` / any cloud SDK | App is 100% offline, no cloud dependencies |
| `moment.js` | Deprecated & bloated; use `dayjs` instead |
| `styled-components` | Adds unnecessary overhead; use StyleSheet |
| `tailwindcss` / `nativewind` | Not needed; custom design system preferred |
| `lodash` | Use native JS methods; avoid full library import |
| `realm` | Heavier than SQLite, adds native complexity |
| `expo-go` | Use bare workflow for native BT module access |
| Any analytics SDK | No internet, no tracking — respect user privacy |

### Coding Anti-Patterns

- ❌ **No inline styles** — use StyleSheet.create() or theme system
- ❌ **No `any` type** — always provide proper TypeScript types
- ❌ **No class components** — functional components only
- ❌ **No console.log in production** — use a Logger utility with dev-only output
- ❌ **No hardcoded strings** — use constants file for all static text
- ❌ **No hardcoded colors** — always reference theme colors
- ❌ **No nested ternaries** — use early returns or switch statements
- ❌ **No circular imports** — maintain clean dependency graph
- ❌ **No business logic in components** — extract to hooks/services
- ❌ **No direct SQLite calls in components** — use DatabaseService
- ❌ **No magic numbers** — define as named constants

---

## 3. Error Handling Rules

### General Error Handling

```typescript
// ✅ DO: Use try-catch with specific error types
try {
  await BluetoothManager.connect(deviceId);
} catch (error) {
  if (error instanceof BluetoothConnectionError) {
    // Handle connection-specific error
  } else if (error instanceof PermissionDeniedError) {
    // Handle permission error
  } else {
    Logger.error('Unexpected error', error);
  }
}

// ❌ DON'T: Silently swallow errors
try {
  await BluetoothManager.connect(deviceId);
} catch (error) {
  // empty catch block
}
```

### Error Handling Standards

| Scenario | Handling Strategy |
|---|---|
| BT connection fails | Show retry button + user-friendly message |
| BT permission denied | Navigate to permission screen with instructions |
| Message send fails | Mark as "failed" with retry option |
| Database read error | Show fallback empty state + log error |
| Database write error | Queue for retry + notify user |
| Encryption failure | Do NOT send message; alert user |
| File too large (>5MB) | Block send; show size limit message |
| Device out of range | Show "Device disconnected" banner |

### Custom Error Classes

```
src/utils/errors/
├── BluetoothConnectionError.ts
├── BluetoothTransferError.ts
├── PermissionDeniedError.ts
├── DatabaseError.ts
├── EncryptionError.ts
└── index.ts
```

---

## 4. Boundaries for AI (Cursor / Copilot / LLM Rules)

### AI MUST Follow

- ✅ **Read `Memory.md`** before starting any work — understand current project state
- ✅ **Update `Memory.md`** after completing any task — log what was done
- ✅ **Follow this `Rules.md`** strictly — no unapproved libraries
- ✅ **Follow `Architecture.md`** — place files in correct directories
- ✅ **Follow `Design.md`** — use only approved colors, fonts, spacing
- ✅ **Follow `Phases.md`** — work only on the current phase
- ✅ **Ask before adding any new library** not listed in approved list
- ✅ **Write tests** for all services and critical components
- ✅ **Use TypeScript** — never generate `.js` files in `src/`

### AI MUST NOT

- ❌ **Do NOT skip reading `Memory.md`** — it has project context
- ❌ **Do NOT install unauthorized packages** — check approved list first
- ❌ **Do NOT create files outside the defined folder structure**
- ❌ **Do NOT use inline styles** — use theme system
- ❌ **Do NOT add internet/cloud dependencies** — app is 100% offline
- ❌ **Do NOT use `any` type** — always provide proper types
- ❌ **Do NOT delete or overwrite existing tests** without reason
- ❌ **Do NOT change the database schema** without updating Architecture.md
- ❌ **Do NOT modify `docs/` files** unless explicitly asked
- ❌ **Do NOT use deprecated React Native APIs**
- ❌ **Do NOT create monolithic components** — keep under 200 lines

### AI Workflow

```
1. Read Memory.md → Understand project state
2. Read Phases.md → Identify current phase
3. Read Rules.md → Follow coding guidelines
4. Read Architecture.md → Understand file structure
5. Read Design.md → Use correct theme values
6. Write Code → Follow all rules above
7. Update Memory.md → Log completed work
```

---

## 5. Git Rules

### Branch Naming
```
feature/phase-{n}-{feature-name}    →  feature/phase-1-onboarding
bugfix/{description}                →  bugfix/bt-connection-timeout
hotfix/{description}                →  hotfix/crash-on-scan
```

### Commit Message Format
```
type(scope): description

feat(chat): add message bubble component
fix(bluetooth): handle connection timeout
docs(memory): update completed tasks
refactor(services): extract encryption logic
test(chat): add unit tests for ChatService
```

### Git Flow
- `main` — production-ready code
- `develop` — integration branch
- `feature/*` — feature branches from develop
- Always squash merge feature branches
- Never commit directly to `main` or `develop`

---

## 6. Performance Rules

| Rule | Detail |
|---|---|
| **FlatList** | Always use FlatList for message lists, never ScrollView |
| **Memoization** | Use `React.memo`, `useMemo`, `useCallback` for expensive renders |
| **Images** | Compress avatars to max 100KB before storing |
| **BLE Scanning** | Stop scanning after connection — don't scan continuously |
| **Database** | Use indexed queries; batch insert messages |
| **Re-renders** | Avoid passing new object/array literals as props |
| **Bundle Size** | Monitor with `react-native-bundle-visualizer` |

---

> **Document Version:** 1.0  
> **Last Updated:** August 6, 2026  
> **Author:** Bluchart Team
