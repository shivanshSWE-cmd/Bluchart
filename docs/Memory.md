# Bluchart — Memory (AI Context File)

> **⚠️ This file is for AI assistants.** Read this before doing any work on the project.

---

## Project Snapshot

- **App Name:** Bluchart
- **Author:** Shivansh Mishra
- **Target:** Android 8.0+ (API 26+), React Native (Expo Bare Workflow) + TypeScript (Strict Mode)
- **Core Capabilities:**
  - Dual-Radio Hybrid Routing (`react-native-ble-plx` + `react-native-bluetooth-classic`)
  - Multi-Hop Store-and-Forward Mesh Relay (`ttl`, `seen_packets`, `mesh_relay_queue`)
  - End-to-End Encryption (X25519 ECDH + HKDF-SHA256 + AES-256-GCM + 6-digit / 4-emoji Safety Numbers)
  - LZ4 + 4 KB Chunked File Transfers with CRC32 & SQLite resume bitmap
  - Push-to-Talk (PTT) low-bitrate voice notes
  - Offline SOS Beacon & Proximity Group Rooms
  - Persistent Android Foreground Service (`BluchartRadioService`)
  - SQLite WAL database (`src/services/storage/schema.ts`)
  - Tactical AMOLED Dark-First UI (`#000000`, `#00E676`, `#38BDF8`)

---

## Current Status

- **Current Phase:** Phase 6 — Full Implementation & Unit Test Verification
- **Key Entry Points:**
  - `index.ts` -> `src/app/App.tsx`
  - `src/navigation/RootNavigator.tsx`
  - `src/services/storage/DatabaseService.ts`
  - `src/services/bluetooth/DualRadioRouter.ts`
  - `src/services/mesh/StoreAndForwardEngine.ts`
  - `src/services/crypto/EcdhSessionManager.ts`
- **Verification:** Run `npx tsc --noEmit` and `npm test` at repository root (`Bluchart/`).
