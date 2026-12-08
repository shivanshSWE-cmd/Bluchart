# Bluchat — Offline BLE Mesh P2P Messenger

**Bluchat** is a 100% offline peer-to-peer (P2P) Android messaging application modeled after Bitchat. It operates exclusively over **Bluetooth Low Energy (BLE)** simultaneously acting as Central (`BluetoothLeScanner` + `BluetoothGatt`) and Peripheral (`BluetoothLeAdvertiser` + `BluetoothGattServer`) with zero `INTERNET` permission and zero cloud servers.

## Core Features
- **Dual-Role BLE Mesh & Store-and-Forward:** Multi-hop TTL relaying with 4096-bit Bloom filter + SQLCipher deduplication (`seen_packets`).
- **MTU-Aware Chunking:** Adaptive fragmentation with `24B` header, sequence indexing, and IEEE `CRC32` slice verification (`ChunkTransferManager`).
- **End-to-End Encryption:** Local Ed25519 identity + X25519 ECDH key agreement + `HKDF-SHA256` + `AES-256-GCM` with header AAD binding (`BluchatCrypto`).
- **Strict 30-Hour Ephemeral Lifecycle:** Every chat, message, group key, media file, and relay frame carries a `30h` (`108,000,000 ms`) expiration timestamp with real-time `HH:MM:SS` UI countdowns, `WorkManager` 15-minute sweeps, and `0x00` disk sector overwrites before deletion.
- **Rich Offline Media & Groups:** Client-side adaptive WebP/JPEG compression (`<= 32 KB`), `16 kbps` AAC voice notes with inline encrypted playback, and offline QR / E2EE 1:1 shared group rooms.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for GATT UUID tables, binary packet layouts, handshake flows, and SQLCipher schema.

## Build & Verify
```bash
gradle testDebugUnitTest lintDebug assembleRelease
```
The signed release APK is output to `app/build/outputs/apk/release/app-release.apk` and published to GitHub Releases as `Bluchat.apk`.
