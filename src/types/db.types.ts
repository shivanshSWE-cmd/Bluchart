export type MessageStatus = 'Queued' | 'Transmitting' | 'Delivered' | 'Verified';

export type MessageContentType = 'TEXT' | 'VOICE' | 'IMAGE' | 'FILE' | 'SOS';

export type FileTransferState =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'FAILED';

export interface PeerRow {
  node_id: string;
  public_key: string;
  display_name: string;
  avatar_id: string | null;
  status_text: string | null;
  last_rssi: number | null;
  hop_count: number;
  is_verified: number;
  last_seen: number;
}

export interface ChatRow {
  chat_id: string;
  peer_node_id: string | null;
  is_group: number;
  title: string | null;
  unread_count: number;
  updated_at: number;
}

export interface MessageRow {
  message_id: string;
  chat_id: string;
  sender_id: string;
  content_type: MessageContentType;
  body: string | null;
  media_uri: string | null;
  media_size: number | null;
  hop_count: number;
  status: MessageStatus;
  timestamp: number;
}

export interface FileTransferRow {
  transfer_id: string;
  message_id: string;
  file_name: string;
  mime_type: string;
  total_size: number;
  chunk_size: number;
  total_chunks: number;
  received_mask: string;
  crc32: string;
  state: FileTransferState;
}

export interface SeenPacketRow {
  packet_id: string;
  packet_type: string;
  received_at: number;
}

export interface MeshRelayQueueRow {
  packet_id: string;
  raw_packet: string;
  ttl: number;
  expires_at: number;
}
