# Bluchart — Design System (TextFun-Inspired Midnight & Electric Blue)

---

## 1. Brand & Visual Philosophy

Bluchart blends **Bluetooth P2P reliability** with a modern, energetic **TextFun-inspired** messaging palette:
- **Logo Concept:** A vibrant indigo-to-electric-blue-to-cyan gradient squircle (`#6C5CE7` -> `#2979FF` -> `#00D2FF`) framing a clean white chat speech bubble containing three ascending Bluetooth signal chart bars (`Blu` + `chart`) and a vivid coral accent spark (`#FF4757`).
- **Dark Mode (Default):** Deep Midnight Canvas (`#070B14`) with crisp `#0F172A` surfaces for low-glare legibility and high contrast.
- **Light Mode:** Soft TextFun-inspired Ice-Lilac Canvas (`#F5F7FF`) with clean `#FFFFFF` cards.

---

## 2. Color Tokens (`src/theme/tokens.ts`)

| Token | Dark Mode (Default) | Light Mode | Usage |
| --- | --- | --- | --- |
| `bg.primary` | `#070B14` | `#F5F7FF` | Main screen canvas |
| `bg.elevated` | `#0F172A` | `#FFFFFF` | Cards, peer sheets, input bars |
| `bg.surface` | `#1E293B` | `#E2E8F0` | Incoming chat bubbles, secondary pills |
| `accent.primary` | `#2979FF` | `#1D63FF` | Primary CTAs, radar sweep, outgoing bubbles |
| `accent.secondary` | `#00D2FF` | `#0099E5` | Mesh relay hops, chart bars, file chunk transfers |
| `accent.indigo` | `#6366F1` | `#6C5CE7` | TextFun-inspired gradient companion |
| `status.warning` | `#FECA57` | `#D97706` | Weak RSSI (`< -80 dBm`), queued offline |
| `status.danger` | `#FF4757` | `#FF4757` | SOS beacon active, decryption failure |
| `text.primary` | `#F8FAFC` | `#1E293B` | Primary body copy |
| `text.secondary` | `#94A3B8` | `#475569` | Subtitles, last seen |
| `text.muted` | `#64748B` | `#64748B` | Timestamps, dBm telemetry |
| `border.subtle` | `rgba(148,163,184,0.16)` | `rgba(30,41,59,0.10)` | 1px hairline borders |

---

## 3. Typography & Components

- **Primary UI Font:** `Plus Jakarta Sans` (weights `500`, `600`, `700`)
- **Telemetry & Crypto Font:** `JetBrains Mono` (weights `400`, `600`)
- **Brand Component:** `BluchartLogo` (`src/components/BluchartLogo.tsx`)
- **Core Components:** `SonarRadar`, `PeerSheet`, `MessageBubble`, `SafetyNumberModal`, `ChunkProgressBar`, `PTTButton`
