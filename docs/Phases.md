# 🚀 Bluchart — Development Phases

---

## Overview

The project is divided into **6 phases**, each building on the previous one. Every phase has clear deliverables, acceptance criteria, and estimated timelines.

```mermaid
gantt
    title Bluchart Development Roadmap
    dateFormat  YYYY-MM-DD
    section Phase 1
        Project Setup & Onboarding    :p1, 2026-08-10, 7d
    section Phase 2
        Bluetooth Core                 :p2, after p1, 10d
    section Phase 3
        Chat System                    :p3, after p2, 12d
    section Phase 4
        Profile & Settings             :p4, after p3, 7d
    section Phase 5
        File Sharing & Groups          :p5, after p4, 10d
    section Phase 6
        Polish, Testing & Release      :p6, after p5, 10d
```

---

## Phase 1 — Project Setup & Onboarding 🏁

**Duration:** ~1 week  
**Goal:** Set up the project foundation, navigation, and onboarding flow.

### Tasks

- [ ] Initialize React Native project (Expo bare workflow)
- [ ] Configure TypeScript, ESLint, Prettier
- [ ] Set up folder structure as per `Architecture.md`
- [ ] Configure path aliases (`@/components`, `@/services`, etc.)
- [ ] Set up theme system (colors, typography, spacing) from `Design.md`
- [ ] Install and configure React Navigation
- [ ] Create `AppNavigator` with Stack & Tab navigators
- [ ] Build **Onboarding Screen** (3-slide intro with illustrations)
  - Slide 1: "Chat without Internet"
  - Slide 2: "Powered by Bluetooth"
  - Slide 3: "Private & Secure"
- [ ] Build **Profile Setup Screen**
  - Display name input
  - Avatar selection (preset avatars)
  - Status message input
- [ ] Save profile to AsyncStorage
- [ ] Build **Permission Request Screen**
  - Bluetooth permission
  - Location permission (required for BLE)
  - Notification permission
- [ ] Set up SQLite database with initial schema
- [ ] Create reusable common components (Button, Input, Avatar, Header)
- [ ] First-launch detection (show onboarding only once)

### Deliverables
- ✅ App launches and shows onboarding flow
- ✅ User can set profile (name, avatar, status)
- ✅ Permissions are requested and handled
- ✅ Navigation structure is complete
- ✅ Design system is implemented

### Acceptance Criteria
- App builds and runs on Android emulator
- Onboarding is smooth with animations
- Profile is persisted across app restarts
- All permissions are handled gracefully (granted & denied states)

---

## Phase 2 — Bluetooth Core 📡

**Duration:** ~1.5 weeks  
**Goal:** Implement Bluetooth scanning, discovery, and connection management.

### Tasks

- [ ] Set up `react-native-ble-plx` for BLE scanning
- [ ] Set up `react-native-bluetooth-classic` for data transfer
- [ ] Build `BluetoothManager` service
  - Initialize Bluetooth adapter
  - Check Bluetooth state (ON/OFF)
  - Request Bluetooth enable
- [ ] Build `BleScanner` service
  - Scan for nearby BLE devices
  - Filter for Bluchart-compatible devices
  - Stop scan after timeout or connection
- [ ] Build `ConnectionPool` service
  - Manage active connections
  - Handle disconnect events
  - Auto-reconnect logic
- [ ] Build **Scan Screen**
  - Animated radar/pulse scanning animation
  - List of discovered devices with name & signal strength
  - "Tap to connect" interaction
  - Loading state during connection
- [ ] Build `DeviceCard` component
  - Device name, avatar placeholder, signal indicator
  - Connection status badge
- [ ] Create `useBluetoothStore` (Zustand)
  - Scanning state
  - Discovered devices list
  - Connected devices list
  - Bluetooth adapter state
- [ ] Create `useBluetooth` custom hook
  - Start/stop scanning
  - Connect/disconnect device
  - Connection status listeners
- [ ] BLE advertising (make device discoverable)
- [ ] Implement device-to-device handshake protocol
- [ ] Handle edge cases
  - Bluetooth turned off mid-scan
  - Device goes out of range
  - Connection refused

### Deliverables
- ✅ App can scan and discover nearby Bluetooth devices
- ✅ App can establish BT connection with another device
- ✅ Connection state is managed and displayed
- ✅ Edge cases are handled gracefully

### Acceptance Criteria
- Two physical Android devices can discover each other
- Connection establishes within 5 seconds
- Disconnection is detected and UI updates immediately
- Scanning stops automatically on connection

---

## Phase 3 — Chat System 💬

**Duration:** ~1.5 weeks  
**Goal:** Build the complete chat experience — send, receive, store, and display messages.

### Tasks

- [ ] Build `DataTransfer` service
  - Send data over Bluetooth Classic
  - Receive data listener
  - Message chunking for large payloads
  - Message reassembly on receive
- [ ] Build `CryptoService`
  - AES-256-CBC encryption
  - AES-256-CBC decryption
  - Key generation & exchange
- [ ] Build `ChatService`
  - Send message flow: type → encrypt → send → store
  - Receive message flow: receive → decrypt → store → notify
  - Message status updates (sent, delivered)
- [ ] Build `MessageHandler`
  - Parse incoming Bluetooth data
  - Route to appropriate handler (text, file, status update)
  - Handle malformed data gracefully
- [ ] Build `DatabaseService` operations
  - Insert message
  - Get messages by conversation
  - Get all conversations with last message
  - Search messages
  - Delete message / clear chat
- [ ] Build **Home Screen (Chat List)**
  - List of all conversations
  - Last message preview & timestamp
  - Unread message count badge
  - Pull-to-refresh (re-scan)
  - Empty state for no conversations
- [ ] Build **Chat Screen**
  - Message list (FlatList, inverted)
  - Message bubbles (sent vs received styling)
  - Timestamp display
  - Message status indicators (✓ sent, ✓✓ delivered)
  - Auto-scroll to latest message
- [ ] Build `ChatInput` component
  - Text input with send button
  - Emoji picker toggle
  - Character count (optional)
- [ ] Build `MessageBubble` component
  - Sent message style (right-aligned, primary color)
  - Received message style (left-aligned, secondary color)
  - Timestamp footer
  - Status icon
- [ ] Build `TypingIndicator` component
  - Animated dots when peer is typing
  - Send/receive typing events via BT
- [ ] Create `useChatStore` (Zustand)
  - Active conversations list
  - Current chat messages
  - Unread counts
- [ ] Create `useChat` custom hook
  - Send message
  - Load chat history
  - Mark as read

### Deliverables
- ✅ Two devices can exchange text messages over Bluetooth
- ✅ Messages are encrypted before transmission
- ✅ Chat history is persisted in SQLite
- ✅ Chat UI is responsive and beautiful
- ✅ Message statuses update in real-time

### Acceptance Criteria
- Messages send and receive within 500ms
- Encryption/decryption works correctly
- Chat history survives app restart
- UI handles 500+ messages without lag
- Typing indicator works in real-time

---

## Phase 4 — Profile & Settings ⚙️

**Duration:** ~1 week  
**Goal:** Complete user profile management and app settings.

### Tasks

- [ ] Build **Profile Screen**
  - Display name (editable)
  - Avatar (changeable — presets + camera option)
  - Status message (editable)
  - QR code for quick pairing (optional)
  - Device info (BT address, app version)
- [ ] Build **Settings Screen**
  - 🌓 Theme toggle (Dark / Light)
  - 🔔 Notification preferences (sound, vibration)
  - 📡 Bluetooth settings (discoverability toggle)
  - 🗑️ Clear all chat history
  - 📤 Export chats
  - ℹ️ About section (version, credits)
  - 📄 Privacy policy
- [ ] Implement **Dark / Light Theme**
  - Theme context provider
  - Dynamic color switching
  - Persist theme preference
- [ ] Implement **Chat Export**
  - Export individual chats as `.txt` file
  - Share via system share sheet
- [ ] Build **Chat Search**
  - Search across all conversations
  - Search within a specific chat
  - Highlight matching text
- [ ] Create `useSettingsStore` (Zustand)
  - Theme preference
  - Notification settings
  - Discoverability setting
- [ ] Create `useAuthStore` (Zustand)
  - User profile data
  - Profile update methods

### Deliverables
- ✅ User can view and edit their profile
- ✅ Dark/Light theme works throughout the app
- ✅ Settings are persisted
- ✅ Chat search works correctly
- ✅ Chat export generates valid text file

### Acceptance Criteria
- Profile changes reflect immediately across the app
- Theme switch is smooth with no flicker
- Settings persist across app restarts
- Search returns results in < 200ms
- Exported file is readable and properly formatted

---

## Phase 5 — File Sharing & Group Chat 📁👥

**Duration:** ~1.5 weeks  
**Goal:** Add file sharing capability and group chat functionality.

### Tasks

#### File Sharing
- [ ] Implement file selection (image picker, document picker)
- [ ] File size validation (max 5 MB)
- [ ] File chunking for Bluetooth transfer
- [ ] Transfer progress tracking
- [ ] Build file message bubble (preview + download)
- [ ] Image preview in chat (thumbnail)
- [ ] File storage management (local file system)

#### Group Chat
- [ ] Group creation flow
  - Select multiple connected devices
  - Set group name
  - Group avatar (optional)
- [ ] Group message broadcasting
  - Send to all group members via BT
  - Handle partial delivery (some members out of range)
- [ ] Group management
  - Add/remove members
  - Leave group
  - Group info screen
- [ ] Update `DatabaseService` for group conversations
- [ ] Update Chat UI to support group messages
  - Show sender name on each message
  - Different bubble styles per sender

### Deliverables
- ✅ Users can send/receive images and small files
- ✅ File transfer shows progress
- ✅ Group chats work with multiple devices
- ✅ Group management is functional

### Acceptance Criteria
- Files up to 5 MB transfer successfully
- Transfer progress is accurate
- Group messages reach all connected members
- Group operations (create, leave, manage) work correctly

---

## Phase 6 — Polish, Testing & Release 🎨✅

**Duration:** ~1.5 weeks  
**Goal:** Final polish, comprehensive testing, performance optimization, and release preparation.

### Tasks

#### UI Polish
- [ ] Add micro-animations (message send, receive, connect)
- [ ] Add Lottie animations for empty states
- [ ] Smooth screen transitions
- [ ] Haptic feedback on key actions
- [ ] Review all screens for design consistency
- [ ] Accessibility audit (screen reader, contrast ratios)

#### Testing
- [ ] Unit tests for all services (BT, Chat, Crypto, DB)
- [ ] Component tests for critical UI components
- [ ] Integration tests for message flow
- [ ] Manual testing on 3+ physical Android devices
- [ ] Test with various Android versions (8.0 - 14)
- [ ] Stress test: 1000+ messages in a conversation
- [ ] Test BT reconnection after range loss
- [ ] Test app behavior with BT turned off

#### Performance
- [ ] Profile app startup time (target < 2s)
- [ ] Optimize FlatList rendering for large message lists
- [ ] Database query optimization with proper indexing
- [ ] Memory usage monitoring
- [ ] Battery usage audit during active BT connection
- [ ] Bundle size optimization

#### Release Prep
- [ ] Create app icon and splash screen
- [ ] Write Play Store listing (title, description, screenshots)
- [ ] Generate signed APK / AAB
- [ ] Privacy policy page
- [ ] README.md with setup instructions
- [ ] Final code review and cleanup
- [ ] Update all documentation

### Deliverables
- ✅ App is visually polished and animations are smooth
- ✅ All critical paths are tested
- ✅ Performance meets defined benchmarks
- ✅ App is ready for Play Store submission

### Acceptance Criteria
- App startup < 2 seconds
- Zero crash in 30-minute testing session
- All unit tests pass
- Bundle size < 25 MB
- Play Store listing is complete

---

## Phase Summary

| Phase | Name | Duration | Status |
|---|---|---|---|
| 1 | Project Setup & Onboarding | ~1 week | ⬜ Not Started |
| 2 | Bluetooth Core | ~1.5 weeks | ⬜ Not Started |
| 3 | Chat System | ~1.5 weeks | ⬜ Not Started |
| 4 | Profile & Settings | ~1 week | ⬜ Not Started |
| 5 | File Sharing & Groups | ~1.5 weeks | ⬜ Not Started |
| 6 | Polish, Testing & Release | ~1.5 weeks | ⬜ Not Started |

**Total Estimated Timeline:** ~8 weeks

---

> **Document Version:** 1.0  
> **Last Updated:** August 6, 2026  
> **Author:** Bluchart Team
