# 🏗️ Bluchart — Architecture Document

---

## 1. Tech Stack

| Layer | Technology | Reason |
|---|---|---|
| **Framework** | React Native (Expo bare workflow) | Cross-platform, large community, fast development |
| **Language** | TypeScript | Type safety, better DX, fewer runtime errors |
| **Bluetooth** | `react-native-ble-plx` (BLE) + `react-native-bluetooth-classic` | BLE for discovery, Classic for data transfer |
| **State Management** | Zustand | Lightweight, minimal boilerplate, performant |
| **Local Database** | SQLite via `expo-sqlite` | Offline-first, fast, reliable local storage |
| **Navigation** | React Navigation v6 | Industry standard for RN navigation |
| **Notifications** | `react-native-push-notification` | Local push notifications (no server needed) |
| **Encryption** | `react-native-aes-crypto` | AES-256 encryption for message security |
| **Styling** | StyleSheet + Custom Design System | Native performance, consistent theming |
| **Icons** | `react-native-vector-icons` (Ionicons) | Beautiful, comprehensive icon set |
| **Storage** | `@react-native-async-storage/async-storage` | Key-value storage for settings & preferences |
| **Testing** | Jest + React Native Testing Library | Unit & integration testing |
| **Build** | EAS Build (Expo) | Cloud builds, OTA updates |

---

## 2. App Architecture

Bluchart follows a **Feature-Based Modular Architecture** with clear separation of concerns.

```
┌─────────────────────────────────────────────────────┐
│                   PRESENTATION LAYER                │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │  Screens  │  │Components│  │   Navigation     │  │
│  └────┬─────┘  └────┬─────┘  └───────┬──────────┘  │
│       │              │                │              │
├───────┼──────────────┼────────────────┼──────────────┤
│       ▼              ▼                ▼              │
│                   BUSINESS LAYER                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │  Hooks   │  │  Stores  │  │    Services      │  │
│  │ (Custom) │  │ (Zustand)│  │  (BT, Chat, etc) │  │
│  └────┬─────┘  └────┬─────┘  └───────┬──────────┘  │
│       │              │                │              │
├───────┼──────────────┼────────────────┼──────────────┤
│       ▼              ▼                ▼              │
│                     DATA LAYER                       │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────┐  │
│  │  SQLite  │  │  Async   │  │   Bluetooth      │  │
│  │   (DB)   │  │  Storage │  │   (Hardware)     │  │
│  └──────────┘  └──────────┘  └──────────────────┘  │
└─────────────────────────────────────────────────────┘
```

---

## 3. App Flow

```mermaid
flowchart TD
    A[App Launch] --> B{First Time?}
    B -->|Yes| C[Onboarding Screen]
    C --> D[Profile Setup]
    D --> E[Request Permissions]
    B -->|No| E
    E --> F{Permissions Granted?}
    F -->|No| G[Permission Denied Screen]
    F -->|Yes| H[Home / Chat List Screen]
    
    H --> I[Scan for Devices]
    I --> J[Show Nearby Users]
    J --> K[Select User to Chat]
    K --> L[Establish BT Connection]
    L --> M{Connected?}
    M -->|No| N[Connection Failed - Retry]
    N --> I
    M -->|Yes| O[Chat Screen]
    
    O --> P[Send Message]
    O --> Q[Receive Message]
    O --> R[Send File]
    P --> S[Encrypt → Transmit via BT]
    Q --> T[Receive via BT → Decrypt]
    S --> U[Store in SQLite]
    T --> U
    
    H --> V[Settings]
    H --> W[Profile]
    H --> X[Chat History / Search]
```

---

## 4. Bluetooth Communication Flow

```mermaid
sequenceDiagram
    participant A as Device A (Sender)
    participant B as Device B (Receiver)
    
    A->>A: Enable Bluetooth
    A->>A: Start BLE Advertising
    B->>B: Enable Bluetooth
    B->>B: Start BLE Scanning
    B->>A: Discover Device A
    B->>A: Connection Request
    A->>B: Accept Connection
    A->>B: Exchange Device Info (Name, Avatar)
    
    Note over A,B: Connection Established
    
    A->>A: User types message
    A->>A: Encrypt message (AES-256)
    A->>B: Send encrypted data via BT Classic
    B->>B: Receive encrypted data
    B->>B: Decrypt message (AES-256)
    B->>B: Store in SQLite
    B->>B: Show notification
    B->>A: Send delivery acknowledgment
    A->>A: Update status to ✓✓ Delivered
```

---

## 5. Folder & File Structure

```
Bluchart/
├── docs/                          # Project documentation
│   ├── PRD.md
│   ├── Architecture.md
│   ├── Rules.md
│   ├── Phases.md
│   ├── Design.md
│   └── Memory.md
│
├── src/
│   ├── app/                       # App entry & providers
│   │   ├── App.tsx                # Root component
│   │   ├── Providers.tsx          # Context providers wrapper
│   │   └── index.ts
│   │
│   ├── navigation/                # Navigation configuration
│   │   ├── AppNavigator.tsx       # Main stack navigator
│   │   ├── TabNavigator.tsx       # Bottom tab navigator
│   │   ├── types.ts               # Navigation type definitions
│   │   └── index.ts
│   │
│   ├── screens/                   # Screen components
│   │   ├── onboarding/
│   │   │   ├── OnboardingScreen.tsx
│   │   │   └── ProfileSetupScreen.tsx
│   │   ├── home/
│   │   │   └── HomeScreen.tsx      # Chat list / main screen
│   │   ├── chat/
│   │   │   └── ChatScreen.tsx      # Individual chat screen
│   │   ├── scan/
│   │   │   └── ScanScreen.tsx      # BT device scanning
│   │   ├── profile/
│   │   │   └── ProfileScreen.tsx   # User profile view/edit
│   │   ├── settings/
│   │   │   └── SettingsScreen.tsx  # App settings
│   │   └── index.ts
│   │
│   ├── components/                # Reusable UI components
│   │   ├── common/
│   │   │   ├── Button.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Avatar.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Header.tsx
│   │   │   ├── LoadingSpinner.tsx
│   │   │   └── EmptyState.tsx
│   │   ├── chat/
│   │   │   ├── MessageBubble.tsx
│   │   │   ├── ChatInput.tsx
│   │   │   ├── MessageList.tsx
│   │   │   ├── TypingIndicator.tsx
│   │   │   └── ChatHeader.tsx
│   │   ├── scan/
│   │   │   ├── DeviceCard.tsx
│   │   │   ├── ScanAnimation.tsx
│   │   │   └── DeviceList.tsx
│   │   └── index.ts
│   │
│   ├── services/                  # Core business logic services
│   │   ├── bluetooth/
│   │   │   ├── BluetoothManager.ts    # BT connection management
│   │   │   ├── BleScanner.ts          # BLE scanning logic
│   │   │   ├── DataTransfer.ts        # Message send/receive via BT
│   │   │   ├── ConnectionPool.ts      # Manage multiple connections
│   │   │   └── index.ts
│   │   ├── chat/
│   │   │   ├── ChatService.ts         # Chat operations
│   │   │   ├── MessageHandler.ts      # Process incoming/outgoing msgs
│   │   │   └── index.ts
│   │   ├── encryption/
│   │   │   ├── CryptoService.ts       # AES-256 encrypt/decrypt
│   │   │   └── index.ts
│   │   ├── notification/
│   │   │   ├── NotificationService.ts # Local notifications
│   │   │   └── index.ts
│   │   └── storage/
│   │       ├── DatabaseService.ts     # SQLite operations
│   │       ├── PreferencesService.ts  # AsyncStorage operations
│   │       └── index.ts
│   │
│   ├── stores/                    # Zustand state stores
│   │   ├── useAuthStore.ts        # User profile state
│   │   ├── useChatStore.ts        # Chat messages state
│   │   ├── useBluetoothStore.ts   # BT connection state
│   │   ├── useSettingsStore.ts    # App settings state
│   │   └── index.ts
│   │
│   ├── hooks/                     # Custom React hooks
│   │   ├── useBluetooth.ts        # BT scanning & connection hook
│   │   ├── useChat.ts             # Chat operations hook
│   │   ├── usePermissions.ts      # Permission handling hook
│   │   ├── useDatabase.ts         # Database operations hook
│   │   └── index.ts
│   │
│   ├── utils/                     # Utility functions
│   │   ├── constants.ts           # App constants
│   │   ├── helpers.ts             # General helper functions
│   │   ├── formatters.ts          # Date, time, size formatters
│   │   ├── validators.ts          # Input validation
│   │   └── index.ts
│   │
│   ├── theme/                     # Design system & theming
│   │   ├── colors.ts              # Color palette
│   │   ├── typography.ts          # Font sizes, weights, families
│   │   ├── spacing.ts             # Spacing scale
│   │   ├── shadows.ts             # Shadow definitions
│   │   ├── theme.ts               # Combined theme object
│   │   └── index.ts
│   │
│   ├── types/                     # TypeScript type definitions
│   │   ├── message.ts             # Message types
│   │   ├── device.ts              # Bluetooth device types
│   │   ├── user.ts                # User/profile types
│   │   ├── chat.ts                # Chat/conversation types
│   │   └── index.ts
│   │
│   └── assets/                    # Static assets
│       ├── images/
│       ├── icons/
│       ├── fonts/
│       └── animations/            # Lottie animations
│
├── android/                       # Android native code
├── ios/                           # iOS native code (future)
├── __tests__/                     # Test files
│   ├── services/
│   ├── components/
│   └── screens/
│
├── .env                           # Environment variables
├── .gitignore
├── app.json                       # Expo config
├── babel.config.js
├── package.json
├── tsconfig.json
└── README.md
```

---

## 6. Database Schema (SQLite)

### Users Table
```sql
CREATE TABLE users (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    avatar      TEXT,
    status      TEXT DEFAULT 'Available',
    bt_address  TEXT UNIQUE,
    last_seen   INTEGER,
    created_at  INTEGER DEFAULT (strftime('%s', 'now'))
);
```

### Conversations Table
```sql
CREATE TABLE conversations (
    id              TEXT PRIMARY KEY,
    participant_id  TEXT NOT NULL,
    last_message    TEXT,
    last_timestamp  INTEGER,
    unread_count    INTEGER DEFAULT 0,
    created_at      INTEGER DEFAULT (strftime('%s', 'now')),
    FOREIGN KEY (participant_id) REFERENCES users(id)
);
```

### Messages Table
```sql
CREATE TABLE messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id       TEXT NOT NULL,
    content         TEXT NOT NULL,
    type            TEXT DEFAULT 'text',   -- 'text', 'image', 'file'
    status          TEXT DEFAULT 'sent',   -- 'sent', 'delivered', 'read'
    file_path       TEXT,
    file_size       INTEGER,
    timestamp       INTEGER DEFAULT (strftime('%s', 'now')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    FOREIGN KEY (sender_id) REFERENCES users(id)
);
```

### Settings Table
```sql
CREATE TABLE settings (
    key     TEXT PRIMARY KEY,
    value   TEXT NOT NULL
);
```

---

## 7. Key Architecture Decisions

| Decision | Choice | Reasoning |
|---|---|---|
| **State Management** | Zustand over Redux | Less boilerplate, simpler API, excellent performance |
| **Database** | SQLite over Realm | Lighter, no native dependency issues, SQL familiarity |
| **BT Strategy** | BLE for discovery, Classic for data | BLE is power-efficient for scanning; Classic handles larger payloads |
| **Encryption** | AES-256-CBC | Strong, fast symmetric encryption suitable for BT payloads |
| **Navigation** | Stack + Tab | Intuitive UX pattern for messaging apps |
| **Architecture** | Feature-based modules | Scalable, easy to maintain, clear boundaries |

---

> **Document Version:** 1.0  
> **Last Updated:** August 6, 2026  
> **Author:** Bluchart Team
