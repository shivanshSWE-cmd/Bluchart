# 📘 Bluchart — Product Requirements Document (PRD)

---

## 1. Product Overview

**Product Name:** Bluchart  
**Tagline:** *Chat without the internet. Connect via Bluetooth.*  
**Version:** 1.0  
**Platform:** Android (Primary), iOS (Future)  
**Category:** Communication / Messaging  

Bluchart is a **peer-to-peer Bluetooth-based chat application** that allows users to send and receive text messages, emojis, and small files without requiring any internet connection or cellular network. It leverages Bluetooth Classic and BLE (Bluetooth Low Energy) to establish direct device-to-device communication.

---

## 2. Problem Statement

In many real-world scenarios, internet and cellular connectivity is unavailable or unreliable:

- **Remote areas** — hiking, camping, rural zones
- **Disaster zones** — earthquakes, floods, network outages
- **Restricted environments** — airplanes, underground facilities, exams
- **Privacy-conscious users** — no data goes through any server
- **Events & gatherings** — crowded venues with poor network

There is no mainstream, user-friendly app that provides a **beautiful, modern chat experience** purely over Bluetooth.

---

## 3. Target Users

| User Segment | Description |
|---|---|
| 🏕️ **Outdoor Enthusiasts** | Hikers, campers, trekkers who need communication in remote areas |
| 🎓 **Students** | Quick file/note sharing in classrooms without internet |
| 🛡️ **Privacy-Focused Users** | People who want zero-server, zero-internet communication |
| 🏢 **Event Attendees** | Conference & event participants for quick peer chats |
| 🌍 **Users in Low-Connectivity Areas** | Rural or disaster-hit regions with no network |
| 👨‍💻 **Developers / Tech Enthusiasts** | Users interested in P2P and Bluetooth tech |

---

## 4. Core Features

### 4.1 Bluetooth Discovery & Pairing
- Scan for nearby Bluetooth devices
- Show available Bluchart users with their profile name & avatar
- One-tap pairing with auto-accept option
- Support for both **Bluetooth Classic** and **BLE**

### 4.2 Real-Time Chat
- One-on-one text messaging over Bluetooth
- Message status indicators: Sent ✓, Delivered ✓✓
- Timestamps on every message
- Typing indicator
- Emoji support (system emoji picker)

### 4.3 Group Chat (Phase 2+)
- Create a group with nearby connected users
- Broadcast messages to all group members
- Group naming and member management

### 4.4 File Sharing (Phase 2+)
- Send small files (images, documents) up to **5 MB**
- Progress bar for file transfer
- File preview before sending

### 4.5 User Profile
- Set display name
- Choose or upload a profile avatar
- Status message (e.g., "Available", "Busy")
- Profile stored locally on-device

### 4.6 Chat History
- Messages stored locally in **SQLite** database
- Search through past conversations
- Clear chat / Delete individual messages
- Export chat as `.txt` file

### 4.7 Notifications
- In-app notification for new messages
- Sound & vibration alerts
- Notification badge on app icon

### 4.8 Settings
- Toggle Bluetooth discoverability
- Dark / Light theme switch
- Notification preferences
- Language selection (English default)
- About & Help section

---

## 5. Non-Functional Requirements

| Requirement | Details |
|---|---|
| **Performance** | Messages should send/receive in < 500ms over Bluetooth |
| **Range** | Effective within standard Bluetooth range (~10–30 meters) |
| **Battery** | Optimized BLE usage to minimize battery drain |
| **Storage** | Chat history should not exceed 50 MB locally |
| **Security** | All messages encrypted using AES-256 before transmission |
| **Offline** | App must work 100% offline — zero internet dependency |
| **Compatibility** | Android 8.0 (API 26) and above |

---

## 6. User Stories

| # | As a... | I want to... | So that... |
|---|---|---|---|
| US-01 | User | Scan for nearby Bluetooth devices | I can find people to chat with |
| US-02 | User | Send a text message via Bluetooth | I can communicate without internet |
| US-03 | User | See message delivery status | I know my message was received |
| US-04 | User | Set my display name and avatar | Others can recognize me |
| US-05 | User | Search my chat history | I can find old messages quickly |
| US-06 | User | Switch between dark and light theme | I can use the app comfortably |
| US-07 | User | Send files to a connected user | I can share images/docs offline |
| US-08 | User | Create a group chat | I can message multiple people at once |
| US-09 | User | Receive notifications for new messages | I don't miss any messages |
| US-10 | User | Export my chat history | I can save conversations externally |

---

## 7. Success Metrics

| Metric | Target |
|---|---|
| Successful Bluetooth connection rate | ≥ 95% |
| Message delivery latency | < 500ms |
| App crash rate | < 0.5% |
| User retention (7-day) | ≥ 40% |
| Average session duration | ≥ 5 minutes |
| User satisfaction (in-app rating) | ≥ 4.2 / 5 |

---

## 8. Assumptions & Constraints

### Assumptions
- Users have Bluetooth-enabled devices (Android 8.0+)
- Users grant Bluetooth and location permissions (required for BLE scanning)
- Both users have Bluchart installed

### Constraints
- Bluetooth range limited to ~10–30 meters
- File transfer limited to 5 MB per file
- No internet-based features (no cloud sync, no accounts)
- No message relay — only direct device-to-device

---

## 9. Future Scope (v2.0+)

- 🍎 **iOS Support** via cross-platform framework
- 🔗 **Mesh Networking** — relay messages through intermediate devices
- 🎙️ **Voice Messages** over Bluetooth
- 📍 **Location Sharing** via Bluetooth
- 🌐 **Hybrid Mode** — Bluetooth + WiFi Direct for extended range
- 🔐 **End-to-End Encryption** with key exchange handshake
- 📊 **Analytics Dashboard** for connection stats

---

> **Document Version:** 1.0  
> **Last Updated:** August 6, 2026  
> **Author:** Bluchart Team
