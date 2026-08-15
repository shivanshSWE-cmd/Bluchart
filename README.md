# 🔵 Bluchart

**Chat without the internet. Connect via Bluetooth.**

Bluchart is a peer-to-peer Bluetooth-based chat application that allows users to send and receive text messages, emojis, and small files without requiring any internet connection or cellular network.

---

## ✨ Features

- 📡 **Bluetooth Discovery** — Scan and connect to nearby devices
- 💬 **Real-Time Chat** — Send/receive messages over Bluetooth
- 🔒 **AES-256 Encryption** — All messages encrypted before transmission
- 👤 **User Profiles** — Set display name, avatar, and status
- 💾 **Offline Storage** — Chat history stored locally in SQLite
- 🌙 **Dark / Light Theme** — Beautiful, premium UI
- 📁 **File Sharing** — Send images and docs up to 5 MB *(Phase 2)*
- 👥 **Group Chat** — Chat with multiple nearby users *(Phase 2)*

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Framework | React Native (Expo bare workflow) |
| Language | TypeScript |
| Bluetooth | `react-native-ble-plx` + `react-native-bluetooth-classic` |
| State | Zustand |
| Database | SQLite (expo-sqlite) |
| Navigation | React Navigation v6 |
| Encryption | AES-256-CBC |
| Styling | Custom Design System |

---

## 📂 Project Structure

```
Bluchart/
├── docs/                  # Project documentation
│   ├── PRD.md             # Product Requirements Document
│   ├── Architecture.md    # App architecture & tech stack
│   ├── Rules.md           # Development rules & guidelines
│   ├── Phases.md          # Development phases & roadmap
│   ├── Design.md          # Design system (colors, fonts)
│   └── Memory.md          # AI context & progress tracker
│
├── src/                   # Source code
│   ├── app/               # App entry & providers
│   ├── navigation/        # Navigation configuration
│   ├── screens/           # Screen components
│   ├── components/        # Reusable UI components
│   ├── services/          # Core business logic
│   ├── stores/            # Zustand state stores
│   ├── hooks/             # Custom React hooks
│   ├── utils/             # Utility functions
│   ├── theme/             # Design system & theming
│   ├── types/             # TypeScript definitions
│   └── assets/            # Static assets
│
├── android/               # Android native code
└── __tests__/             # Test files
```

---

## 🚀 Development Phases

| Phase | Name | Status |
|---|---|---|
| 1 | Project Setup & Onboarding | ⬜ Not Started |
| 2 | Bluetooth Core | ⬜ Not Started |
| 3 | Chat System | ⬜ Not Started |
| 4 | Profile & Settings | ⬜ Not Started |
| 5 | File Sharing & Groups | ⬜ Not Started |
| 6 | Polish, Testing & Release | ⬜ Not Started |

---

## 🎯 Target Users

- 🏕️ Outdoor enthusiasts (hikers, campers)
- 🎓 Students (quick note sharing)
- 🛡️ Privacy-focused users
- 🏢 Event attendees
- 🌍 Users in low-connectivity areas

---

## 📋 Requirements

- Android 8.0 (API 26) or above
- Bluetooth-enabled device
- Location permission (required for BLE scanning)

---

## 📄 License

This project is private and proprietary.

---

> Built with ❤️ by Shivansh
