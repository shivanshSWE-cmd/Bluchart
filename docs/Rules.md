# Bluchart — Engineering Rules & Boundaries

---

## 1. Approved Stack & Libraries

| Domain | Approved Package | Purpose |
|---|---|---|
| Core | `react-native`, `expo` (Bare Workflow) | Native Android runtime |
| Language | `typescript` (Strict Mode) | Strict static typing (`strict: true`) |
| BLE | `react-native-ble-plx` | BLE scanning, advertising, GATT |
| BT Classic | `react-native-bluetooth-classic` | High-throughput RFCOMM sockets |
| State | `zustand` + `immer` | Immutable client state |
| Database | `expo-sqlite` | Offline SQLite with WAL mode |
| Navigation | `@react-navigation/native`, `native-stack`, `bottom-tabs` | Screen routing |
| Crypto | `react-native-quick-crypto`, `@noble/curves`, `@noble/ciphers`, `@noble/hashes` | X25519, HKDF-SHA256, AES-256-GCM, SHA-256 |
| Secure Storage | `expo-secure-store` | Keypair storage in Android Keystore |
| Haptics / Media | `expo-haptics`, `expo-av`, `expo-file-system`, `expo-location`, `expo-battery` | Tactile UX, PTT voice, cached GNSS, battery telemetry |
| Visuals | `react-native-svg` | Sonar radar & vector telemetry icons |

---

## 2. Prohibited Libraries & Patterns

- **NO internet-dependent SDKs:** No `axios`, `firebase`, analytics, crashlytics, or remote API calls.
- **NO `any` types:** All packet envelopes, SQLite rows, radio states, and props must be strictly typed.
- **NO unauthenticated encryption:** Never use ECB or unauthenticated CBC; always use AES-256-GCM with a unique 96-bit IV per packet and verify the 16-byte `authTag`.
- **NO mock stubs or skipped error handlers:** Every service must implement real logic, validation, and explicit error handling.
- **NO direct SQLite queries inside UI components:** Route all persistence through `DatabaseService` (`src/services/storage/`).
- **NO hardcoded theme colors:** Always consume tokens from `useTheme()` (`src/theme/ThemeProvider.tsx`).

---

## 3. Security & Radio Invariants

1. Private X25519 keys never leave `KeychainIdentityService` / `expo-secure-store`.
2. Any packet failing AES-256-GCM auth tag verification MUST be rejected and logged as a security event without storing or displaying plaintext.
3. Mesh relay packets MUST be deduplicated via `seen_packets` before decrementing `ttl` and re-queueing.
4. RFCOMM sockets MUST be torn down promptly upon transfer completion or idle timeout to preserve battery.
5. `PRAGMA journal_mode = WAL;` MUST be executed during SQLite initialization before any read/write operations.
