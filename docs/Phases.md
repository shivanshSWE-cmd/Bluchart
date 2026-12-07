# Bluchart — Implementation Phases

| Phase | Deliverable | Scope | Status |
|---|---|---|---|
| **Phase 1** | Documentation & Project Structure | Complete `docs/` specs, root Expo Bare Workflow setup, strict TypeScript config | ✅ Complete |
| **Phase 2** | Native Android & Foreground Radio | `AndroidManifest.xml` permissions (API 26–34+), `BluchartRadioService` declaration, headless foreground radio manager | ✅ Complete |
| **Phase 3** | Crypto, Codec & Dual-Radio Engine | X25519 + HKDF-SHA256 + AES-256-GCM, Safety Numbers, LZ4 + CRC32, `BleManagerService`, `ClassicRfcommService`, `DualRadioRouter`, `StoreAndForwardEngine`, `FileChunker`, `OpusVoiceService` | ✅ Complete |
| **Phase 4** | SQLite WAL & Zustand Stores | 6-table WAL schema (`peers`, `chats`, `messages`, `file_transfers`, `seen_packets`, `mesh_relay_queue`), `usePeerStore`, `useChatStore`, `useMeshStore`, `useSettingsStore` | ✅ Complete |
| **Phase 5** | Tactical AMOLED Theme & Screens | `ThemeProvider`, `SonarRadar`, `PeerSheet`, `MessageBubble`, `SafetyNumberModal`, `ChunkProgressBar`, `PTTButton`, `OnboardingScreen`, `RadarHomeScreen`, `ChatRoomScreen`, `MeshSosScreen`, `ProfileSettingsScreen` | ✅ Complete |
| **Phase 6** | Verification & Unit Tests | Jest unit tests for X25519+AES-GCM, packet codec, mesh TTL deduplication, 4KB chunk resume & CRC32 | ✅ Complete |
