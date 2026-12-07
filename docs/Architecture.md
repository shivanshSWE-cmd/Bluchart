# Bluchart — System Architecture Document

---

## 1. Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | React Native (Expo Bare Workflow) | Native Android Bluetooth & JSI crypto support |
| **Language** | TypeScript (Strict Mode) | Full static type safety across app & services |
| **BLE Engine** | `react-native-ble-plx` | Discovery, RSSI telemetry, GATT TX/RX/ACK, SOS beacons |
| **BT Classic** | `react-native-bluetooth-classic` | High-throughput RFCOMM sockets for files & voice |
| **State Management** | Zustand + `immer` | Immutable reactive stores for UI & radio state |
| **Persistence** | `expo-sqlite` (`PRAGMA journal_mode = WAL;`) | Offline messages, peers, transfers, mesh queues |
| **Navigation** | React Navigation v6 (Native Stack + Bottom Tabs) | Onboarding, Radar Home, Chat Room, Mesh/SOS, Settings |
| **Cryptography** | `react-native-quick-crypto` + `@noble/*` JSI/JS | X25519 ECDH, HKDF-SHA256, AES-256-GCM, SHA-256 |
| **Key Storage** | `expo-secure-store` (Android Keystore) | Persistent X25519 private identity key |
| **Compression & Checksums** | LZ4 block codec + IEEE CRC32 | Payload compression & per-chunk integrity |

---

## 2. Repository Layout

```text
Bluchart/
├── docs/
│   ├── PRD.md
│   ├── Architecture.md
│   ├── Rules.md
│   ├── Phases.md
│   ├── Design.md
│   └── Memory.md
├── src/
│   ├── app/               # Entry point, SafeArea, Theme & SQLite initialization
│   ├── navigation/        # RootNavigator, OnboardingStack, MainTabs
│   ├── screens/           # Onboarding, RadarHome, ChatRoom, MeshSOS, ProfileSettings
│   ├── components/        # SonarRadar, PeerSheet, MessageBubble, SafetyNumberModal, ChunkProgressBar, PTTButton
│   ├── services/
│   │   ├── bluetooth/     # BleManagerService, ClassicRfcommService, DualRadioRouter
│   │   ├── mesh/          # StoreAndForwardEngine, PacketDeduplicator, SosBeaconService
│   │   ├── crypto/        # KeychainIdentityService, EcdhSessionManager, AesGcmCipher
│   │   ├── transfer/      # FileChunker, ResumeBitmapTracker, OpusVoiceService
│   │   ├── storage/       # schema.ts, DatabaseService.ts
│   │   └── foreground/    # AndroidForegroundRadioService
│   ├── stores/            # usePeerStore, useChatStore, useMeshStore, useSettingsStore
│   ├── hooks/             # useSonarScanner, useAutoReconnect, useVoiceRecorder
│   ├── utils/             # rssiToDistance, crc32, lz4, packetCodec, permissionsHelper
│   ├── theme/             # tokens.ts, typography.ts, ThemeProvider.tsx
│   ├── types/             # packet.types.ts, peer.types.ts, db.types.ts
│   └── assets/
├── android/               # Native AndroidManifest permissions, ForegroundService declaration
└── __tests__/             # Unit tests for crypto, packet codec, mesh TTL routing, chunk resume
```

---

## 3. Dual-Radio Hybrid Routing Flow

```mermaid
flowchart TD
    A[Outgoing Message / Payload] --> B{Payload Type & Size}
    B -->|Text / ACK / KEY_EXCHANGE / SOS <= 512B MTU| C[BLE GATT TX_CHAR]
    B -->|File <= 5MB / Batch Image / PTT Voice| D[Bluetooth Classic RFCOMM]
    C --> E{Peer Directly Connected?}
    D --> F[Spin Up On-Demand RFCOMM Socket]
    F --> G[Transfer LZ4 + AES-GCM 4KB Chunks + CRC32]
    G --> H[Teardown RFCOMM Socket]
    E -->|Yes| I[Write GATT Characteristic & Wait ACK_CHAR]
    E -->|No| J[Store in SQLite Outbox & Mesh Relay Queue]
    J --> K[Auto-Flush on BLE Discovery / Relay via Neighbors]
```

---

## 4. Cryptographic Session & Packet Envelope

1. **Identity:** X25519 32-byte keypair generated once on onboarding; private key stored in `expo-secure-store`. `nodeId = SHA256(publicKey).slice(0, 16)` (uppercase hex).
2. **Key Agreement:** `sharedSecret = X25519(localPriv, peerPub)` -> `sessionKey = HKDF-SHA256(sharedSecret, salt="BLUCHART_V1_SALT", info="bluchart-e2ee-session", length=32)`.
3. **Packet Encryption:** AES-256-GCM with random 12-byte IV (`nonce`), optional AAD (`packetId|senderId|recipientId`), and 16-byte authentication tag.
4. **Safety Number:** `SHA256(sort([localPubKey, peerPubKey]).join(":"))` mapped deterministically to a 6-digit numeric code (`000000`–`999999`) and a 4-emoji visual fingerprint.

---

## 5. Multi-Hop Store-and-Forward Mesh Engine

- Every `MeshPacket` carries `ttl` (default `3`, max `5`) and `hopCount` (starts at `0`).
- On receipt of a packet where `recipientId !== localNodeId` and `ttl > 0`:
  1. Check `seen_packets` SQLite table. Drop silently if present.
  2. Record `(packet_id, packet_type, received_at)` in `seen_packets`.
  3. Decrement `ttl` by 1, increment `hopCount` by 1.
  4. Insert into `mesh_relay_queue` with `expires_at = now + 24h`.
  5. Broadcast/forward to eligible connected or discovered peers.
  6. Periodically purge expired rows (`expires_at < now`).

---

## 6. SQLite Schema (`PRAGMA journal_mode = WAL;`)

- `peers (node_id TEXT PRIMARY KEY, public_key TEXT NOT NULL, display_name TEXT NOT NULL, avatar_id TEXT, status_text TEXT, last_rssi INTEGER, hop_count INTEGER DEFAULT 1, is_verified INTEGER DEFAULT 0, last_seen INTEGER NOT NULL)`
- `chats (chat_id TEXT PRIMARY KEY, peer_node_id TEXT, is_group INTEGER DEFAULT 0, title TEXT, unread_count INTEGER DEFAULT 0, updated_at INTEGER NOT NULL)`
- `messages (message_id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, sender_id TEXT NOT NULL, content_type TEXT NOT NULL, body TEXT, media_uri TEXT, media_size INTEGER, hop_count INTEGER DEFAULT 1, status TEXT NOT NULL, timestamp INTEGER NOT NULL)`
- `file_transfers (transfer_id TEXT PRIMARY KEY, message_id TEXT NOT NULL, file_name TEXT NOT NULL, mime_type TEXT NOT NULL, total_size INTEGER NOT NULL, chunk_size INTEGER NOT NULL, total_chunks INTEGER NOT NULL, received_mask TEXT NOT NULL, crc32 TEXT NOT NULL, state TEXT NOT NULL)`
- `seen_packets (packet_id TEXT PRIMARY KEY, packet_type TEXT NOT NULL, received_at INTEGER NOT NULL)`
- `mesh_relay_queue (packet_id TEXT PRIMARY KEY, raw_packet TEXT NOT NULL, ttl INTEGER NOT NULL, expires_at INTEGER NOT NULL)`
