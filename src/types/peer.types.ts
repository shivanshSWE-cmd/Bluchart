export type ProximityRing = 'immediate' | 'near' | 'edge';

export interface Peer {
  nodeId: string;
  bleDeviceId?: string;
  btClassicAddress?: string;
  publicKey: string;
  displayName: string;
  avatarId: string;
  statusText: string;
  lastRssi: number;
  estimatedMeters: number;
  proximityRing: ProximityRing;
  hopCount: number;
  isDirect: boolean;
  isConnected: boolean;
  isVerified: boolean;
  isSosActive: boolean;
  meshEnabled: boolean;
  lastSeen: number;
}

export interface SafetyVerification {
  numericCode: string; // 6 digits
  emojis: [string, string, string, string];
  fingerprintHex: string;
}

export interface LocalIdentity {
  nodeId: string;
  publicKeyHex: string;
  displayName: string;
  avatarId: string;
  statusText: string;
  createdAt: number;
}

export interface ProximityGroup {
  chatId: string;
  roomName: string;
  hasPassphrase: boolean;
  unreadCount: number;
  updatedAt: number;
}
