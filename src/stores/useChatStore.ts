import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { DatabaseService } from '@/services/storage/DatabaseService';
import type { ChatRow, MessageRow, MessageStatus } from '@/types/db.types';

export interface ActiveTransferProgress {
  transferId: string;
  fileName: string;
  percent: number;
  speedKbps?: number;
}

export interface VoiceMetadata {
  voiceWaveform?: number[];
  durationMs?: number;
}

interface ChatState {
  chats: Record<string, ChatRow>;
  messagesByChat: Record<string, MessageRow[]>;
  voiceMetaByMessage: Record<string, VoiceMetadata>;
  transfers: Record<string, ActiveTransferProgress>;

  upsertChat: (chat: ChatRow) => void;
  addMessage: (msg: MessageRow, voiceMeta?: VoiceMetadata) => void;
  updateMessageStatus: (messageId: string, status: MessageStatus) => void;
  setTransferProgress: (progress: ActiveTransferProgress) => void;
  loadChatHistory: (chatId: string) => Promise<void>;
  hydrateChatsFromDb: () => Promise<void>;
  markChatRead: (chatId: string) => Promise<void>;
  clearChats: () => void;
}

export const useChatStore = create<ChatState>()(
  immer((set) => ({
    chats: {
      'group:#general-nearby': {
        chat_id: 'group:#general-nearby',
        peer_node_id: null,
        is_group: 1,
        title: '#general-nearby',
        unread_count: 0,
        updated_at: Date.now(),
      },
    },
    messagesByChat: {},
    voiceMetaByMessage: {},
    transfers: {},

    upsertChat: (chat) =>
      set((state) => {
        state.chats[chat.chat_id] = chat;
      }),

    addMessage: (msg, voiceMeta) =>
      set((state) => {
        const list = state.messagesByChat[msg.chat_id] ?? [];
        const existingIdx = list.findIndex((m) => m.message_id === msg.message_id);
        if (existingIdx >= 0) {
          list[existingIdx] = msg;
        } else {
          list.push(msg);
          list.sort((a, b) => a.timestamp - b.timestamp);
        }
        state.messagesByChat[msg.chat_id] = list;
        if (voiceMeta) {
          state.voiceMetaByMessage[msg.message_id] = voiceMeta;
        }
      }),

    updateMessageStatus: (messageId, status) =>
      set((state) => {
        for (const list of Object.values(state.messagesByChat)) {
          const item = list.find((m) => m.message_id === messageId);
          if (item) {
            item.status = status;
          }
        }
      }),

    setTransferProgress: (progress) =>
      set((state) => {
        state.transfers[progress.transferId] = progress;
      }),

    loadChatHistory: async (chatId) => {
      const rows = await DatabaseService.getMessagesForChat(chatId);
      set((state) => {
        state.messagesByChat[chatId] = rows;
      });
    },

    hydrateChatsFromDb: async () => {
      const rows = await DatabaseService.getAllChats();
      set((state) => {
        for (const c of rows) {
          state.chats[c.chat_id] = c;
        }
      });
    },

    markChatRead: async (chatId) => {
      await DatabaseService.resetUnreadCount(chatId);
      set((state) => {
        if (state.chats[chatId]) {
          state.chats[chatId].unread_count = 0;
        }
      });
    },

    clearChats: () =>
      set((state) => {
        state.messagesByChat = {};
        state.voiceMetaByMessage = {};
        state.transfers = {};
      }),
  }))
);
