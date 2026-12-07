# Bluchart — Product Requirements Document (PRD)

- **App Name:** Bluchart
- **Author:** Shivansh Mishra
- **Target Platform:** Android 8.0+ (API 26+)
- **Architecture Mode:** 100% Offline P2P Bluetooth Dual-Radio + Multi-Hop Mesh Relay

---

## 1. Executive Summary

Bluchart is an offline-first, peer-to-peer Bluetooth chat and multi-hop mesh relay mobile messenger for Android. It operates with zero reliance on cellular networks, Wi-Fi infrastructure, cloud servers, phone numbers, or email accounts. Devices discover nearby peers via Bluetooth Low Energy (BLE) advertisements, exchange end-to-end encrypted text and telemetry over BLE GATT, dynamically spin up Bluetooth Classic RFCOMM sockets for high-throughput file/voice transfers, and forward encrypted packets across multi-hop mesh relays.

---

## 2. Target Users

1. **Outdoor & Expedition Teams:** Hikers, mountaineers, campers, and maritime crews outside cellular coverage.
2. **Emergency Responders & Civilians in Blackouts:** Disaster-resilient local communications and offline SOS broadcasting.
3. **Privacy-Critical Users:** Zero metadata leakage, zero cloud accounts, local hardware-backed X25519 keys, and visual MITM verification.
4. **Campus, Conference & Transit Groups:** High-density proximity group chat and local document sharing.

---

## 3. Core Product Features

### 3.1 Dual-Radio Hybrid Routing
- **BLE Discovery & Low-Latency Layer (`react-native-ble-plx`):**
  - Custom 128-bit Service UUID `0000BC01-0000-1000-8000-00805F9B34FB`
  - Compact manufacturer payload: `protocolVersion (1B)`, `nodeIdHash (6B)`, `flags (1B: online/SOS/meshEnabled)`, `displayNamePrefix (8B)`
  - GATT characteristics (`RX_CHAR`, `TX_CHAR`, `ACK_CHAR`) with negotiated MTU up to 512 bytes for text, emojis, read receipts, and X25519 key handshakes.
- **Bluetooth Classic High-Throughput Layer (`react-native-bluetooth-classic`):**
  - On-demand RFCOMM socket spin-up for files up to 5 MB, batch images, and PTT voice notes.
  - Automatic RFCOMM teardown after transfer completion to conserve battery.

### 3.2 Multi-Hop Mesh Relay (Store-and-Forward)
- Compact envelope (`MeshPacket`) with `packetId` (UUIDv4), `ttl` (default 3, configurable 1–5), `hopCount`, `iv`, `ciphertext`, and `authTag`.
- SQLite `seen_packets` deduplication table and `mesh_relay_queue` outbox with 24-hour automatic expiry purge.

### 3.3 End-to-End Encryption & Safety Verification
- Persistent **X25519** identity keypair stored in Android Keystore / `expo-secure-store`.
- `nodeId` derived from first 16 hex chars of `SHA-256(publicKey)`.
- **ECDH + HKDF-SHA256** 32-byte symmetric session keys.
- **AES-256-GCM** per-packet encryption with unique 96-bit IV and strict auth tag verification.
- **6-digit numeric Safety Code + 4-emoji visual fingerprint** from `SHA-256(sort([localPubKey, peerPubKey]))`.

### 3.4 Chunked File Transfer with LZ4 & Resume
- Supports images, PDFs, and documents up to **5 MB**.
- LZ4 compression prior to AES-256-GCM encryption.
- **4,096-byte (4 KB) chunks** tagged with `transferId`, `chunkIndex`, `totalChunks`, and `CRC32` checksum.
- SQLite `file_transfers` bitmap (`received_mask`) enables seamless resume from the exact missing chunk after disconnect/re-entry into range.

### 3.5 Push-to-Talk (PTT) Walkie-Talkie Voice Notes
- Hold-to-record 5–15s low-bitrate (16 kbps) Opus/AAC voice notes (~20 KB per 10s) for sub-2s radio transfer.
- Interactive waveform playback inside chat bubbles.

### 3.6 Offline Emergency SOS Beacon & Group Channels
- Non-connectable BLE broadcast SOS mode carrying emergency status, battery %, last cached GNSS coordinates (no internet), and SOS text.
- Proximity group rooms (`#general-nearby` and password-derived symmetric group key rooms).

### 3.7 Persistent Android Foreground Service & Auto-Reconnect
- `BluchartRadioService` foreground service (`FOREGROUND_SERVICE_CONNECTED_DEVICE`) with persistent low-priority status notification (`"Bluchart Radio Active · X peers nearby"`).
- Automatic SQLite outbox flushing when a target peer enters BLE range.

---

## 4. Non-Functional Requirements

- **Zero Internet Policy:** Zero HTTP calls, zero analytics SDKs, zero cloud dependencies.
- **Database Integrity:** SQLite with `PRAGMA journal_mode = WAL;` and indexed queries.
- **Sunlight & Night Legibility:** Tactical AMOLED Dark-First palette (`#000000` canvas, `#00E676` primary accent, `#38BDF8` secondary accent) plus Light mode option.
- **15-Second Onboarding:** Display name + geometric avatar + single unified Android permission card.
