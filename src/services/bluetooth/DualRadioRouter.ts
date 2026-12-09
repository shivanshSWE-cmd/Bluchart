import { Buffer } from 'buffer';
import { AesGcmCipher } from '@/services/crypto/AesGcmCipher';
import { EcdhSessionManager } from '@/services/crypto/EcdhSessionManager';
import { KeychainIdentityService } from '@/services/crypto/KeychainIdentityService';
import { AndroidForegroundRadioService } from '@/services/foreground/AndroidForegroundRadioService';
import { SosBeaconService } from '@/services/mesh/SosBeaconService';
import { StoreAndForwardEngine } from '@/services/mesh/StoreAndForwardEngine';
import { DatabaseService } from '@/services/storage/DatabaseService';
import { FileChunker } from '@/services/transfer/FileChunker';
import type { MessageRow, MessageStatus } from '@/types/db.types';
import type {
  AckPayload,
  ChatPayload,
  FileChunkPayload,
  FileMetaPayload,
  KeyExchangePayload,
  MeshPacket,
  SosPayload,
} from '@/types/packet.types';
import type { Peer } from '@/types/peer.types';
import { Logger } from '@/utils/logger';
import { BROADCAST_ALL, generateUuidV4 } from '@/utils/packetCodec';
import { confirmBluetoothPermissions } from '@/utils/permissionsHelper';
import { rssiToDistance, rssiToProximityRing } from '@/utils/rssiToDistance';
import { BleManagerService, type DiscoveredBlePeer } from './BleManagerService';
import { ClassicRfcommService } from './ClassicRfcommService';

export interface RouterEventSink {
  onPeerUpdated?: (peer: Peer) => void;
  onMessageReceived?: (message: MessageRow, extra?: { voiceWaveform?: number[]; durationMs?: number }) => void;
  onMessageStatusChanged?: (messageId: string, status: MessageStatus) => void;
  onSosAlertReceived?: (sos: SosPayload, hopCount: number) => void;
  onTransferProgress?: (transferId: string, percent: number, speedKbps?: number) => void;
  onRelayStatsIncrement?: () => void;
  onSecurityAlert?: (reason: string, packetId: string) => void;
}

class DualRadioRouterImpl {
  private meshEngine: StoreAndForwardEngine | null = null;
  private localNodeId = '';
  private defaultTtl = 3;
  private sink: RouterEventSink = {};
  private knownPeers = new Map<string, Peer>();
  private initialized = false;

  configureSink(sink: RouterEventSink): void {
    this.sink = sink;
  }

  setDefaultTtl(ttl: number): void {
    this.defaultTtl = Math.max(1, Math.min(5, ttl));
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await DatabaseService.initialize();
    const keys = await KeychainIdentityService.getOrCreateKeypair();
    this.localNodeId = keys.nodeId;

    const existingPeers = await DatabaseService.getAllPeers();
    for (const row of existingPeers) {
      const rssi = row.last_rssi ?? -78;
      this.knownPeers.set(row.node_id, {
        nodeId: row.node_id,
        publicKey: row.public_key,
        displayName: row.display_name,
        avatarId: row.avatar_id ?? 'hexagon',
        statusText: row.status_text ?? 'Bluchart Node',
        lastRssi: rssi,
        estimatedMeters: rssiToDistance(rssi),
        proximityRing: rssiToProximityRing(rssi),
        hopCount: row.hop_count,
        isDirect: row.hop_count <= 1,
        isConnected: false,
        isVerified: row.is_verified === 1,
        isSosActive: false,
        meshEnabled: true,
        lastSeen: row.last_seen,
      });
    }

    this.meshEngine = new StoreAndForwardEngine(
      this.localNodeId,
      async (packet) => this.handleDecryptedOrLocalPacket(packet),
      async (relayedPacket, excludeSenderId) =>
        this.forwardPacketToNeighbors(relayedPacket, excludeSenderId)
    );

    BleManagerService.configureCallbacks({
      onPeerDiscovered: (discovered) => {
        void this.handleBlePeerDiscovered(discovered);
      },
      onPacketReceived: (packet, rssi) => {
        void this.handleInboundMeshPacket(packet, rssi);
      },
    });

    this.initialized = true;
  }

  async startRadioStack(sosActive = false, promptForPermissions = true): Promise<boolean> {
    await this.initialize();
    const profile = await KeychainIdentityService.getIdentityProfile();
    if (profile) {
      BleManagerService.updateLocalBeacon({
        nodeId: profile.nodeId,
        displayName: profile.displayName,
        sos: sosActive,
        meshEnabled: true,
      });
    }
    const permStatus = await confirmBluetoothPermissions(promptForPermissions);
    if (permStatus.bluetoothGranted) {
      await ClassicRfcommService.initialize(false);
      const scanningStarted = await BleManagerService.startScanning(false);
      await AndroidForegroundRadioService.start(this.knownPeers.size, sosActive);
      return scanningStarted;
    }
    Logger.warn('DualRadioRouter', 'Bluetooth/Location permissions pending; radio standby mode');
    return false;
  }

  async stopRadioStack(): Promise<void> {
    BleManagerService.stopScanning();
    await ClassicRfcommService.teardownAll();
    await AndroidForegroundRadioService.stop();
  }

  private async handleBlePeerDiscovered(discovered: DiscoveredBlePeer): Promise<void> {
    if (discovered.nodeId === this.localNodeId) {
      return;
    }
    const existing = this.knownPeers.get(discovered.nodeId);
    const updated: Peer = {
      nodeId: discovered.nodeId,
      bleDeviceId: discovered.bleDeviceId,
      btClassicAddress: existing?.btClassicAddress ?? discovered.bleDeviceId,
      publicKey: existing?.publicKey ?? '',
      displayName:
        existing?.displayName || discovered.beacon.displayNamePrefix || `Node-${discovered.nodeId.slice(0, 4)}`,
      avatarId: existing?.avatarId ?? 'radar',
      statusText: existing?.statusText ?? 'Nearby via BLE',
      lastRssi: discovered.rssi,
      estimatedMeters: rssiToDistance(discovered.rssi),
      proximityRing: rssiToProximityRing(discovered.rssi),
      hopCount: 1,
      isDirect: true,
      isConnected: existing?.isConnected ?? false,
      isVerified: existing?.isVerified ?? false,
      isSosActive: discovered.beacon.flags.sos,
      meshEnabled: discovered.beacon.flags.meshEnabled,
      lastSeen: discovered.discoveredAt,
    };

    this.knownPeers.set(updated.nodeId, updated);
    await DatabaseService.upsertPeer({
      node_id: updated.nodeId,
      public_key: updated.publicKey,
      display_name: updated.displayName,
      avatar_id: updated.avatarId,
      status_text: updated.statusText,
      last_rssi: updated.lastRssi,
      hop_count: updated.hopCount,
      is_verified: updated.isVerified ? 1 : 0,
      last_seen: updated.lastSeen,
    });

    this.sink.onPeerUpdated?.(updated);
    await AndroidForegroundRadioService.updateStatus(this.knownPeers.size, updated.isSosActive);

    // Flush queued SQLite outbox messages & pending mesh relays when peer appears in BLE range
    await this.flushQueuedMessagesForPeer(updated.nodeId);
    await this.meshEngine?.flushRelayQueueToNewPeers();
  }

  /**
   * Sends a text or proximity group chat message over BLE GATT (<= 512B MTU), or queues in SQLite.
   */
  async sendTextMessage(params: {
    chatId: string;
    recipientNodeId: string;
    text: string;
    groupRoom?: string;
    groupPassphrase?: string;
  }): Promise<MessageRow> {
    await this.initialize();
    const messageId = generateUuidV4();
    const now = Date.now();

    const row: MessageRow = {
      message_id: messageId,
      chat_id: params.chatId,
      sender_id: this.localNodeId,
      content_type: 'TEXT',
      body: params.text,
      media_uri: null,
      media_size: null,
      hop_count: 1,
      status: 'Queued',
      timestamp: now,
    };

    await DatabaseService.insertMessage(row);
    await DatabaseService.upsertChat({
      chat_id: params.chatId,
      peer_node_id: params.groupRoom ? null : params.recipientNodeId,
      is_group: params.groupRoom ? 1 : 0,
      title: params.groupRoom ?? this.knownPeers.get(params.recipientNodeId)?.displayName ?? params.recipientNodeId,
      unread_count: 0,
      updated_at: now,
    });

    const payload: ChatPayload = {
      messageId,
      chatId: params.chatId,
      contentType: params.groupRoom ? 'GROUP_TEXT' : 'TEXT',
      text: params.text,
      groupRoom: params.groupRoom,
      sentAt: now,
    };

    const deliveredOverRadio = await this.transmitEncryptedPayload({
      packetType: 'CHAT',
      recipientId: params.groupRoom ? BROADCAST_ALL : params.recipientNodeId,
      plaintextJson: JSON.stringify(payload),
      groupRoom: params.groupRoom,
      groupPassphrase: params.groupPassphrase,
      messageId,
    });

    const finalStatus: MessageStatus = deliveredOverRadio ? 'Delivered' : 'Queued';
    row.status = finalStatus;
    await DatabaseService.updateMessageStatus(messageId, finalStatus);
    this.sink.onMessageStatusChanged?.(messageId, finalStatus);

    return row;
  }

  /**
   * Sends an encrypted file (<= 5 MB) over an on-demand Classic RFCOMM socket using LZ4 + 4KB CRC32 chunks.
   */
  async sendFileOverRfcomm(params: {
    chatId: string;
    recipientNodeId: string;
    fileName: string;
    mimeType: string;
    fileBytes: Uint8Array;
  }): Promise<MessageRow> {
    await this.initialize();
    const peer = this.knownPeers.get(params.recipientNodeId);
    const messageId = generateUuidV4();
    const now = Date.now();

    const row: MessageRow = {
      message_id: messageId,
      chat_id: params.chatId,
      sender_id: this.localNodeId,
      content_type: params.mimeType.startsWith('image/') ? 'IMAGE' : 'FILE',
      body: params.fileName,
      media_uri: null,
      media_size: params.fileBytes.length,
      hop_count: 1,
      status: 'Transmitting',
      timestamp: now,
    };
    await DatabaseService.insertMessage(row);
    this.sink.onMessageStatusChanged?.(messageId, 'Transmitting');

    if (!peer?.publicKey) {
      await DatabaseService.updateMessageStatus(messageId, 'Queued');
      row.status = 'Queued';
      this.sink.onMessageStatusChanged?.(messageId, 'Queued');
      return row;
    }

    const sessionKey = await EcdhSessionManager.getSessionKey(peer.nodeId, peer.publicKey);
    const prepared = FileChunker.prepareTransfer({
      fileBytes: params.fileBytes,
      fileName: params.fileName,
      mimeType: params.mimeType,
      messageId,
      chatId: params.chatId,
      sessionKey,
    });

    const metaPacket = await this.buildEncryptedPacket(
      'FILE_META',
      peer.nodeId,
      sessionKey,
      JSON.stringify({
        meta: prepared.meta,
        fileIv: prepared.encryptedEnvelope.iv,
        fileAuthTag: prepared.encryptedEnvelope.authTag,
      })
    );

    const chunkPackets: MeshPacket[] = [];
    for (const chunk of prepared.chunks) {
      chunkPackets.push(
        await this.buildEncryptedPacket('FILE_CHUNK', peer.nodeId, sessionKey, JSON.stringify(chunk))
      );
    }

    const btAddr = peer.btClassicAddress ?? peer.bleDeviceId;
    if (btAddr) {
      try {
        const stats = await ClassicRfcommService.transmitPacketsAndTeardown(
          btAddr,
          [metaPacket, ...chunkPackets],
          (sent, total) => {
            const percent = Math.round((sent / total) * 100);
            this.sink.onTransferProgress?.(prepared.meta.transferId, percent);
          }
        );
        this.sink.onTransferProgress?.(prepared.meta.transferId, 100, stats.throughputKbps);
        await DatabaseService.updateMessageStatus(messageId, 'Delivered');
        row.status = 'Delivered';
        this.sink.onMessageStatusChanged?.(messageId, 'Delivered');
        return row;
      } catch (err) {
        Logger.warn('DualRadioRouter', 'RFCOMM file transfer deferred to Queued state', err);
      }
    }

    await DatabaseService.updateMessageStatus(messageId, 'Queued');
    row.status = 'Queued';
    this.sink.onMessageStatusChanged?.(messageId, 'Queued');
    return row;
  }

  /**
   * Broadcasts an emergency SOS packet over BLE & mesh relay with battery % and cached GNSS coordinates.
   */
  async broadcastSosBeacon(customMessage: string): Promise<SosPayload> {
    await this.initialize();
    const profile = await KeychainIdentityService.getIdentityProfile();
    const sos = await SosBeaconService.buildSosPayload({
      senderId: this.localNodeId,
      senderName: profile?.displayName ?? `Node-${this.localNodeId.slice(0, 4)}`,
      message: customMessage,
    });

    BleManagerService.updateLocalBeacon({
      nodeId: this.localNodeId,
      displayName: sos.senderName,
      sos: true,
      meshEnabled: true,
    });

    const groupKey = KeychainIdentityService.deriveGroupRoomKey('sos-emergency-channel', '');
    const packet = await this.buildEncryptedPacket(
      'SOS',
      BROADCAST_ALL,
      groupKey,
      JSON.stringify(sos)
    );
    await this.forwardPacketToNeighbors(packet, this.localNodeId);
    await AndroidForegroundRadioService.updateStatus(this.knownPeers.size, true);
    return sos;
  }

  async performKeyHandshake(peerNodeId: string): Promise<boolean> {
    await this.initialize();
    const keys = await KeychainIdentityService.getOrCreateKeypair();
    const profile = await KeychainIdentityService.getIdentityProfile();
    const handshake: KeyExchangePayload = {
      nodeId: keys.nodeId,
      publicKeyHex: keys.publicKeyHex,
      displayName: profile?.displayName ?? `Node-${keys.nodeId.slice(0, 4)}`,
      avatarId: profile?.avatarId ?? 'hexagon',
      statusText: profile?.statusText ?? 'Online via Bluetooth Mesh',
    };

    const envelope: MeshPacket = {
      packetId: generateUuidV4(),
      type: 'KEY_EXCHANGE',
      senderId: keys.nodeId,
      recipientId: peerNodeId,
      ttl: this.defaultTtl,
      hopCount: 0,
      timestamp: Date.now(),
      iv: Buffer.from(new Uint8Array(12)).toString('base64'),
      ciphertext: Buffer.from(JSON.stringify(handshake), 'utf8').toString('base64'),
      authTag: Buffer.from(new Uint8Array(16)).toString('base64'),
    };

    return BleManagerService.sendPacketOverGatt(peerNodeId, envelope);
  }

  async handleInboundMeshPacket(packet: MeshPacket, sourceRssi = -70): Promise<void> {
    await this.initialize();
    if (!this.meshEngine) {
      return;
    }

    const existing = this.knownPeers.get(packet.senderId);
    if (existing) {
      existing.lastRssi = sourceRssi;
      existing.estimatedMeters = rssiToDistance(sourceRssi);
      existing.proximityRing = rssiToProximityRing(sourceRssi);
      existing.lastSeen = Date.now();
      this.sink.onPeerUpdated?.(existing);
    }

    const result = await this.meshEngine.handleIncomingPacket(packet);
    if (result.action === 'RELAYED' || result.action === 'DELIVERED_AND_RELAYED') {
      this.sink.onRelayStatsIncrement?.();
    }
  }

  private async handleDecryptedOrLocalPacket(packet: MeshPacket): Promise<void> {
    if (packet.type === 'KEY_EXCHANGE') {
      const handshake = JSON.parse(
        Buffer.from(packet.ciphertext, 'base64').toString('utf8')
      ) as KeyExchangePayload;
      const existing = this.knownPeers.get(handshake.nodeId);
      const updated: Peer = {
        nodeId: handshake.nodeId,
        bleDeviceId: existing?.bleDeviceId,
        btClassicAddress: existing?.btClassicAddress,
        publicKey: handshake.publicKeyHex,
        displayName: handshake.displayName,
        avatarId: handshake.avatarId,
        statusText: handshake.statusText,
        lastRssi: existing?.lastRssi ?? -65,
        estimatedMeters: existing?.estimatedMeters ?? 2.1,
        proximityRing: existing?.proximityRing ?? 'near',
        hopCount: Math.max(1, packet.hopCount),
        isDirect: packet.hopCount <= 1,
        isConnected: true,
        isVerified: existing?.isVerified ?? false,
        isSosActive: existing?.isSosActive ?? false,
        meshEnabled: true,
        lastSeen: Date.now(),
      };
      this.knownPeers.set(updated.nodeId, updated);
      await DatabaseService.upsertPeer({
        node_id: updated.nodeId,
        public_key: updated.publicKey,
        display_name: updated.displayName,
        avatar_id: updated.avatarId,
        status_text: updated.statusText,
        last_rssi: updated.lastRssi,
        hop_count: updated.hopCount,
        is_verified: updated.isVerified ? 1 : 0,
        last_seen: updated.lastSeen,
      });
      this.sink.onPeerUpdated?.(updated);
      return;
    }

    if (packet.type === 'SOS') {
      try {
        const groupKey = KeychainIdentityService.deriveGroupRoomKey('sos-emergency-channel', '');
        const json = AesGcmCipher.decryptText(groupKey, packet, `${packet.packetId}|${packet.senderId}`);
        const sos = JSON.parse(json) as SosPayload;
        this.sink.onSosAlertReceived?.(sos, Math.max(1, packet.hopCount));
      } catch (err) {
        this.sink.onSecurityAlert?.('SOS packet failed AES-GCM authentication', packet.packetId);
        Logger.warn('DualRadioRouter', 'Rejected tampered SOS packet', err);
      }
      return;
    }

    const senderPeer = this.knownPeers.get(packet.senderId);
    if (!senderPeer?.publicKey && packet.recipientId !== BROADCAST_ALL) {
      Logger.warn('DualRadioRouter', `No public key yet for sender ${packet.senderId}`);
      return;
    }

    let sessionKey: Uint8Array;
    try {
      if (packet.recipientId === BROADCAST_ALL) {
        sessionKey = KeychainIdentityService.deriveGroupRoomKey('#general-nearby', '');
      } else {
        sessionKey = await EcdhSessionManager.getSessionKey(
          senderPeer!.nodeId,
          senderPeer!.publicKey
        );
      }
    } catch (err) {
      this.sink.onSecurityAlert?.('ECDH session key derivation failed', packet.packetId);
      Logger.error('DualRadioRouter', 'ECDH failure', err);
      return;
    }

    let plaintextJson: string;
    try {
      plaintextJson = AesGcmCipher.decryptText(
        sessionKey,
        packet,
        `${packet.packetId}|${packet.senderId}`
      );
    } catch (err) {
      this.sink.onSecurityAlert?.('AES-256-GCM auth tag verification failed', packet.packetId);
      Logger.warn('DualRadioRouter', `Rejected tampered packet ${packet.packetId}`, err);
      return;
    }

    if (packet.type === 'ACK') {
      const ack = JSON.parse(plaintextJson) as AckPayload;
      const status: MessageStatus = ack.stage === 'VERIFIED' ? 'Verified' : 'Delivered';
      await DatabaseService.updateMessageStatus(ack.messageId, status);
      this.sink.onMessageStatusChanged?.(ack.messageId, status);
      return;
    }

    if (packet.type === 'CHAT') {
      const chat = JSON.parse(plaintextJson) as ChatPayload;
      const msgRow: MessageRow = {
        message_id: chat.messageId,
        chat_id: chat.chatId,
        sender_id: packet.senderId,
        content_type: chat.contentType === 'VOICE' ? 'VOICE' : 'TEXT',
        body: chat.text ?? null,
        media_uri: chat.compressedAudioBase64 ?? null,
        media_size: chat.compressedAudioBase64 ? chat.compressedAudioBase64.length : null,
        hop_count: Math.max(1, packet.hopCount),
        status: 'Verified',
        timestamp: chat.sentAt,
      };
      await DatabaseService.insertMessage(msgRow);
      this.sink.onMessageReceived?.(msgRow, {
        voiceWaveform: chat.voiceWaveform,
        durationMs: chat.voiceDurationMs,
      });

      if (packet.recipientId !== BROADCAST_ALL && senderPeer?.publicKey) {
        const ackPayload: AckPayload = {
          targetPacketId: packet.packetId,
          messageId: chat.messageId,
          stage: 'VERIFIED',
          receivedAt: Date.now(),
        };
        const ackPacket = await this.buildEncryptedPacket(
          'ACK',
          packet.senderId,
          sessionKey,
          JSON.stringify(ackPayload)
        );
        await BleManagerService.sendPacketOverGatt(packet.senderId, ackPacket).catch(() => false);
      }
      return;
    }

    if (packet.type === 'FILE_META') {
      const parsed = JSON.parse(plaintextJson) as {
        meta: FileMetaPayload;
        fileIv: string;
        fileAuthTag: string;
      };
      await FileChunker.beginIncomingTransfer(parsed.meta, parsed.fileIv, parsed.fileAuthTag);
      return;
    }

    if (packet.type === 'FILE_CHUNK') {
      const chunk = JSON.parse(plaintextJson) as FileChunkPayload;
      const progress = await FileChunker.receiveChunk(chunk);
      this.sink.onTransferProgress?.(chunk.transferId, progress.percent);
      if (progress.isComplete) {
        FileChunker.assembleAndDecrypt(chunk.transferId, sessionKey);
      }
    }
  }

  private async transmitEncryptedPayload(params: {
    packetType: MeshPacket['type'];
    recipientId: string;
    plaintextJson: string;
    groupRoom?: string;
    groupPassphrase?: string;
    messageId: string;
  }): Promise<boolean> {
    let key: Uint8Array;
    if (params.groupRoom) {
      key = KeychainIdentityService.deriveGroupRoomKey(
        params.groupRoom,
        params.groupPassphrase ?? ''
      );
    } else {
      const peer = this.knownPeers.get(params.recipientId);
      if (!peer?.publicKey) {
        return false;
      }
      key = await EcdhSessionManager.getSessionKey(peer.nodeId, peer.publicKey);
    }

    const packet = await this.buildEncryptedPacket(
      params.packetType,
      params.recipientId,
      key,
      params.plaintextJson
    );

    if (params.recipientId === BROADCAST_ALL) {
      const count = await this.forwardPacketToNeighbors(packet, this.localNodeId);
      return count > 0;
    }

    this.sink.onMessageStatusChanged?.(params.messageId, 'Transmitting');
    try {
      const sent = await BleManagerService.sendPacketOverGatt(params.recipientId, packet);
      if (sent) {
        return true;
      }
    } catch (err) {
      Logger.warn('DualRadioRouter', 'Direct GATT send failed; queueing for mesh relay', err);
    }

    // Store in mesh relay queue so any passing neighbor can forward it
    await DatabaseService.enqueueRelayPacket({
      packet_id: packet.packetId,
      raw_packet: JSON.stringify(packet),
      ttl: packet.ttl,
      expires_at: Date.now() + 24 * 60 * 60 * 1000,
    });
    return false;
  }

  private async buildEncryptedPacket(
    type: MeshPacket['type'],
    recipientId: string,
    sessionKey: Uint8Array,
    plaintextJson: string
  ): Promise<MeshPacket> {
    const packetId = generateUuidV4();
    const aad = `${packetId}|${this.localNodeId}`;
    const encrypted = AesGcmCipher.encryptText(sessionKey, plaintextJson, aad);
    return {
      packetId,
      type,
      senderId: this.localNodeId,
      recipientId,
      ttl: this.defaultTtl,
      hopCount: 0,
      timestamp: Date.now(),
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      authTag: encrypted.authTag,
    };
  }

  private async forwardPacketToNeighbors(
    packet: MeshPacket,
    excludeSenderId: string
  ): Promise<number> {
    let sentCount = 0;
    for (const nodeId of BleManagerService.getConnectedNodeIds()) {
      if (nodeId === excludeSenderId || nodeId === this.localNodeId) {
        continue;
      }
      try {
        const ok = await BleManagerService.sendPacketOverGatt(nodeId, packet);
        if (ok) sentCount += 1;
      } catch {
        // Skip unreachable peer
      }
    }
    return sentCount;
  }

  async flushQueuedMessagesForPeer(peerNodeId: string): Promise<void> {
    const queued = await DatabaseService.getQueuedMessages();
    const peer = this.knownPeers.get(peerNodeId);
    if (!peer?.publicKey) {
      return;
    }

    for (const msg of queued) {
      if (msg.chat_id.includes(peerNodeId) && msg.body) {
        const payload: ChatPayload = {
          messageId: msg.message_id,
          chatId: msg.chat_id,
          contentType: 'TEXT',
          text: msg.body,
          sentAt: msg.timestamp,
        };
        const sent = await this.transmitEncryptedPayload({
          packetType: 'CHAT',
          recipientId: peerNodeId,
          plaintextJson: JSON.stringify(payload),
          messageId: msg.message_id,
        });
        if (sent) {
          await DatabaseService.updateMessageStatus(msg.message_id, 'Delivered');
          this.sink.onMessageStatusChanged?.(msg.message_id, 'Delivered');
        }
      }
    }
  }
}

export const DualRadioRouter = new DualRadioRouterImpl();
