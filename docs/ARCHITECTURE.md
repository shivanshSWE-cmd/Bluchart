# Bluchat — Offline BLE Mesh P2P Messenger Architecture

- **Target Platform:** **Android Kotlin** (Jetpack Compose + Material 3, Android 8.0+ / API 26–35+)
- **Transport:** 100% Bluetooth Low Energy (BLE) — simultaneous **Central** (`BluetoothLeScanner` + `BluetoothGatt`) and **Peripheral** (`BluetoothLeAdvertiser` + `BluetoothGattServer`)
- **Zero-Internet Guarantee:** Zero HTTP clients, zero cellular/Wi-Fi APIs, zero `INTERNET` permission in `AndroidManifest.xml`

---

## 1. System Architecture

```mermaid
flowchart TB
    UI["Jetpack Compose UI\n(RadarChats, Chat, GroupQR, Onboarding)"] --> VM["BluchatViewModel\n(StateFlow + Live 30h Countdown Ticker)"]
    VM --> CRYPTO["Security Layer\n(Ed25519 + X25519 + HKDF-SHA256 + AES-256-GCM)"]
    VM --> MEDIA["Media Pipeline\n(WebP/JPEG Compressor + 16kbps AAC/Opus Voice)"]
    VM --> DB["SQLCipher Encrypted DB + EncryptedMediaStore\n(30h TTL + Zero-Overwrite Purge)"]
    VM --> ROUTER["MeshRouter\n(BloomFilter + seen_packets + TTL Store-and-Forward)"]
    ROUTER --> CHUNK["ChunkTransferManager\n(MTU-Aware Fragmentation + Seq + CRC32)"]
    CHUNK --> BLE["BleMeshEngine (Android Foreground Service)\nSimultaneous GATT Server (Peripheral) + GATT Client (Central)"]
    WM["WorkManager EphemeralPurgeWorker\n(15m Periodic + On-Launch Purge)"] --> DB
```

---

## 2. BLE GATT Service & Characteristic UUID Schema

| Role | Name | 128-bit UUID | Properties / Permissions | Purpose |
|---|---|---|---|---|
| **Primary Service** | `BLUCHAT_MESH_SERVICE` | `0000BC70-0000-1000-8000-00805F9B34FB` | Advertised Primary | Identifies Bluchat mesh nodes |
| **Characteristic** | `CHAR_RX_WRITE` | `0000BC71-0000-1000-8000-00805F9B34FB` | `WRITE \| WRITE_NO_RESPONSE` | Incoming mesh envelopes & chunks from Central |
| **Characteristic** | `CHAR_TX_NOTIFY` | `0000BC72-0000-1000-8000-00805F9B34FB` | `READ \| NOTIFY` + `CCCD (00002902)` | Outgoing mesh envelopes & chunks from Peripheral |
| **Characteristic** | `CHAR_HANDSHAKE` | `0000BC73-0000-1000-8000-00805F9B34FB` | `READ \| WRITE \| NOTIFY` + `CCCD` | Ed25519 + X25519 public identity & ECDH handshake |
| **Characteristic** | `CHAR_ACK_NOTIFY` | `0000BC74-0000-1000-8000-00805F9B34FB` | `WRITE_NO_RESPONSE \| NOTIFY` + `CCCD` | Delivery receipts (`ACK`) & missing-chunk `NACK` |

### BLE Advertising Manufacturer Payload (Company ID `0xBC70`, 16 bytes)
| Offset | Size | Field | Description |
|---|---|---|---|
| `0` | `1B` | `protocolVersion` | `0x01` |
| `1..8` | `8B` | `nodeIdPrefix` | First 8 bytes of `SHA-256(ed25519PublicKey)` |
| `9` | `1B` | `flags` | Bit 0: Online, Bit 1: Mesh Relay Enabled, Bit 2: Ephemeral 30h |
| `10..15` | `6B` | `aliasBytes` | UTF-8 short handle prefix |

---

## 3. Binary Packet Framing & MTU Chunking Structure

### 3.1 Top-Level `MeshEnvelope` Binary Frame
```text
+--------+---------+------+-----+----------+------------+-------------+---------------+----------+------------+-----------+
| Magic  | Version | Type | TTL | HopCount | PacketID   | SenderID    | RecipientID   | Created  | CipherLen  | Payload   |
| 2B     | 1B      | 1B   | 1B  | 1B       | 16B UUID   | 8B Hash     | 8B Hash/Bcast | 8B Epoch | 4B uint32  | N bytes   |
+--------+---------+------+-----+----------+------------+-------------+---------------+----------+------------+-----------+
| IV (12B) | AuthTag (16B) | Ed25519 Signature (64B) over Header + IV + Ciphertext + AuthTag                             |
+----------+---------------+---------------------------------------------------------------------------------------------+
```
- `Type`: `0x01 = CHAT`, `0x02 = GROUP_CHAT`, `0x03 = KEY_HANDSHAKE`, `0x04 = ACK`, `0x05 = CHUNK_DATA`, `0x06 = CHUNK_NACK`
- `RecipientID`: 8-byte peer node prefix, or `0xFFFFFFFFFFFFFFFF` (`BROADCAST_ALL`) for group/relay frames.

### 3.2 MTU-Aware `ChunkFrame` Header (`24 bytes` + chunk data)
When a payload (or negotiated `MeshEnvelope`) exceeds `negotiatedMtu - 3` (ATT header overhead), `ChunkTransferManager` splits it into slices of `maxSlice = max(20, negotiatedMtu - 27)` bytes:
```text
+----------------+-------------+-------------+-------------+--------------+
| TransferID (8B)| SeqIndex(2B)| TotalCnt(2B)| Flags (1B)  | CRC32 (4B)   | DataLen (2B) | ChunkBytes (<= maxSlice) |
+----------------+-------------+-------------+-------------+--------------+
```
- `Flags`: `0x01 = FIRST`, `0x02 = LAST`, `0x04 = COMPRESSED_WEBP`, `0x08 = VOICE_AAC`
- Every slice is verified against IEEE `CRC32` before marking its bit in `receivedMask`; missing sequences trigger `CHUNK_NACK`.

---

## 4. Cryptographic Handshake Flow (Ed25519 + X25519 + AES-256-GCM)

```mermaid
sequenceDiagram
    participant A as Node A (Central)
    participant B as Node B (Peripheral)
    Note over A,B: Both hold persistent Ed25519 Identity + X25519 Keypair in Android Keystore
    A->>B: Connect GATT + requestMtu(512) + enable CCCD notifications
    A->>B: Write CHAR_HANDSHAKE: [edPubA(32B) | xPubA(32B) | timestamp(8B) | edSigA(64B)]
    B->>B: Verify edSigA over (edPubA || xPubA || timestamp)
    B->>A: Notify CHAR_HANDSHAKE: [edPubB(32B) | xPubB(32B) | timestamp(8B) | edSigB(64B)]
    A->>A: Verify edSigB over (edPubB || xPubB || timestamp)
    Note over A,B: Both derive shared = X25519(xPriv, peerXPub)
    Note over A,B: sessionKey = HKDF-SHA256(shared, salt="BLUCHAT_V1", info=sort(edPubA, edPubB))
    A->>B: Write CHAR_RX_WRITE: AES-256-GCM(sessionKey, iv, plaintext, AAD) + Ed25519 Sig
    B->>B: Verify Ed25519 Sig + AES-256-GCM AuthTag -> Deliver & Reply CHAR_ACK_NOTIFY
```

---

## 5. Ephemeral 30-Hour Database Schema (SQLCipher)

Every record carries `created_at` and `expires_at = created_at + 108_000_000L` (30 hours in ms):
- `peers (node_id TEXT PK, ed25519_pub BLOB, x25519_pub BLOB, display_name TEXT, last_rssi INT, last_seen INT)`
- `chats (chat_id TEXT PK, peer_node_id TEXT, is_group INT, title TEXT, created_at INT, expires_at INT)`
- `group_keys (room_id TEXT PK, room_name TEXT, key_bytes BLOB, created_at INT, expires_at INT)`
- `messages (message_id TEXT PK, chat_id TEXT, sender_id TEXT, content_type TEXT, body TEXT, media_path TEXT, ack_state TEXT, created_at INT, expires_at INT)`
- `seen_packets (packet_id TEXT PK, expires_at INT)`
- `mesh_relay_queue (packet_id TEXT PK, raw_frame BLOB, ttl INT, expires_at INT)`

### 30-Hour Purge & Secure Deletion
1. **On-Launch + Every 15 Minutes (`WorkManager`):** Queries `media_path` for rows where `expires_at <= now`, overwrites each encrypted file on disk with `0x00` bytes + `fsync` before `delete()`, then deletes expired rows inside a SQLCipher transaction and runs `PRAGMA wal_checkpoint(TRUNCATE);`.
2. **Memory Buffer Scrubbing:** `ByteArray` key/plaintext buffers are explicitly zeroed via `Arrays.fill(buf, 0.toByte())` immediately after use.
