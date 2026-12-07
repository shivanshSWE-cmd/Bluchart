# Bluchart — Tactical AMOLED Design System

---

## 1. Visual Philosophy

Bluchart adopts a **Tactical AMOLED Dark-First** visual language built for outdoor sunlight legibility, zero-glare nighttime operation, and OLED power conservation (`#000000` true black canvas). Heavy drop shadows are replaced with crisp `1px` hairline borders and high-contrast typography.

---

## 2. Color Tokens (`src/theme/tokens.ts`)

| Token | Dark Mode (Default) | Light Mode | Usage |
| --- | --- | --- | --- |
| `bg.primary` | `#000000` | `#F4F6FC` | Main screen canvas (true AMOLED black) |
| `bg.elevated` | `#0D1117` | `#FFFFFF` | Cards, peer sheets, input bars |
| `bg.surface` | `#161B22` | `#E2E8F0` | Incoming chat bubbles, secondary pills |
| `accent.primary` | `#00E676` | `#00A854` | Active BLE signal, radar sweep, primary CTAs |
| `accent.secondary` | `#38BDF8` | `#0284C7` | Mesh relay hops, file chunk transfers |
| `status.warning` | `#F59E0B` | `#D97706` | Weak RSSI (`< -80 dBm`), queued offline |
| `status.danger` | `#EF4444` | `#DC2626` | SOS beacon active, decryption failure |
| `text.primary` | `#F8FAFC` | `#0F172A` | Primary body copy |
| `text.secondary` | `#94A3B8` | `#475569` | Subtitles, last seen |
| `text.muted` | `#64748B` | `#64748B` | Timestamps, dBm telemetry |
| `border.subtle` | `rgba(255,255,255,0.08)` | `rgba(15,23,42,0.08)` | 1px hairline borders |

---

## 3. Typography (`src/theme/typography.ts`)

- **Primary UI Font:** `Plus Jakarta Sans` (weights `500`, `600`, `700`; system fallback cleanly mapped on native/web)
- **Telemetry & Crypto Font:** `JetBrains Mono` (weights `400`, `600`) for node IDs (`#A94F2C`), RSSI (`-64 dBm`), hop counts (`2 hops`), safety numbers, and transfer speeds (`42 KB/s`).

---

## 4. Grid, Spacing & Tactile Rules

- **Strict 8pt Grid:** `4, 8, 16, 24, 32, 40px`
- **Border Radius:** `16px` on cards, peer sheets, and modals; `18px` on chat bubbles with tactical `4px` sender tail corner.
- **Hairline Elevation:** `1px` `border.subtle` borders; zero heavy drop shadows.
- **Haptic Feedback (`expo-haptics`):** Trigger subtle tactile feedback on peer discovery, PTT press/release, SOS slide confirmation, and verified message delivery.

---

## 5. Core UI Components

- **`SonarRadar`:** Animated concentric SVG radar sweep plotting peers by RSSI proximity (`> -60 dBm` inner ~2m, `-60 to -75 dBm` middle ~10m, `< -75 dBm` outer ~25m+), with dashed `#38BDF8` rings for multi-hop mesh peers.
- **`PeerSheet`:** Bottom 55% interactive list of nearby peers & active chats with signal bars, hop badge, unread count, and quick-connect action.
- **`MessageBubble`:** Supports text, PTT audio waveform playback, chunked file attachments, and deterministic 4-stage status (`Queued`, `Transmitting`, `Delivered`, `Verified`).
- **`SafetyNumberModal`:** Displays 6-digit Safety Code, 4-emoji visual fingerprint, peer node ID, and manual "Mark Peer Verified" toggle.
- **`ChunkProgressBar`:** Shows chunk index, total chunks, LZ4 compression ratio, CRC32 check status, and transfer speed (`KB/s`).
- **`PTTButton`:** Hold-to-record button with pulsing `#00E676` ring and live duration readout (`0:00` – `0:15`).
