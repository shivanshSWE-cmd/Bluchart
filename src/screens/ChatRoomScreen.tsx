import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Buffer } from 'buffer';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { ChunkProgressBar } from '@/components/ChunkProgressBar';
import { MessageBubble } from '@/components/MessageBubble';
import { PTTButton } from '@/components/PTTButton';
import { SafetyNumberModal } from '@/components/SafetyNumberModal';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import type { RootStackParamList } from '@/navigation/RootNavigator';
import { DualRadioRouter } from '@/services/bluetooth/DualRadioRouter';
import { DatabaseService } from '@/services/storage/DatabaseService';
import { MAX_FILE_SIZE_BYTES } from '@/services/transfer/FileChunker';
import { useChatStore } from '@/stores/useChatStore';
import { usePeerStore } from '@/stores/usePeerStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { MessageRow } from '@/types/db.types';
import { Logger } from '@/utils/logger';
import { generateUuidV4 } from '@/utils/packetCodec';

const QUICK_EMOJIS = ['👍', '📡', '🆘', '✅', '🔋', '📍', '🔒', '⚡'];

export const ChatRoomScreen: React.FC = () => {
  const { colors, typography } = useTheme();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'ChatRoom'>>();
  const { chatId, peerNodeId, title, isGroup } = route.params;

  const identity = useSettingsStore((s) => s.identity);
  const peer = usePeerStore((s) => (peerNodeId ? s.peers[peerNodeId] ?? null : null));
  const markPeerVerified = usePeerStore((s) => s.markPeerVerified);
  const messages = useChatStore((s) => s.messagesByChat[chatId] ?? []);
  const voiceMetaByMessage = useChatStore((s) => s.voiceMetaByMessage);
  const transfers = useChatStore((s) => s.transfers);
  const addMessage = useChatStore((s) => s.addMessage);
  const loadChatHistory = useChatStore((s) => s.loadChatHistory);
  const markChatRead = useChatStore((s) => s.markChatRead);

  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [safetyModalVisible, setSafetyModalVisible] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  useEffect(() => {
    void loadChatHistory(chatId);
    void markChatRead(chatId);
  }, [chatId, loadChatHistory, markChatRead]);

  const { isRecording, elapsedMs, startRecording, stopRecording } = useVoiceRecorder(
    async (note) => {
      const msgId = generateUuidV4();
      const row: MessageRow = {
        message_id: msgId,
        chat_id: chatId,
        sender_id: identity?.nodeId ?? 'LOCAL',
        content_type: 'VOICE',
        body: 'Walkie-Talkie Voice Note',
        media_uri: note.uri || note.bytesBase64,
        media_size: note.byteLength,
        hop_count: 1,
        status: 'Queued',
        timestamp: Date.now(),
      };
      await DatabaseService.insertMessage(row);
      addMessage(row, { voiceWaveform: note.waveform, durationMs: note.durationMs });
      if (peerNodeId) {
        const bytes = Uint8Array.from(Buffer.from(note.bytesBase64, 'base64'));
        void DualRadioRouter.sendFileOverRfcomm({
          chatId,
          recipientNodeId: peerNodeId,
          fileName: `ptt-${Date.now()}.m4a`,
          mimeType: 'audio/mp4',
          fileBytes: bytes,
        });
      }
    }
  );

  const activeTransfer = useMemo(() => {
    const list = Object.values(transfers);
    return list.find((t) => t.percent < 100) ?? null;
  }, [transfers]);

  const handleSendText = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setAttachError(null);

    const sent = await DualRadioRouter.sendTextMessage({
      chatId,
      recipientNodeId: peerNodeId ?? 'BROADCAST_ALL',
      text,
      groupRoom: isGroup ? title : undefined,
    });
    addMessage(sent);
  };

  const handleAttachFile = async () => {
    setAttachError(null);
    if (!peerNodeId || isGroup) {
      setAttachError('Select a direct peer to send RFCOMM encrypted files.');
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const picker = require('expo-document-picker') as {
        getDocumentAsync: (opts: { copyToCacheDirectory: boolean }) => Promise<{
          canceled: boolean;
          assets?: Array<{ uri: string; name: string; mimeType?: string; size?: number }>;
        }>;
      };
      const picked = await picker.getDocumentAsync({ copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets || picked.assets.length === 0) {
        return;
      }
      const asset = picked.assets[0];
      if (typeof asset.size === 'number' && asset.size > MAX_FILE_SIZE_BYTES) {
        setAttachError('File exceeds Bluchart 5 MB RFCOMM limit.');
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('expo-file-system') as {
        readAsStringAsync: (uri: string, opts: { encoding: string }) => Promise<string>;
      };
      const b64 = await fs.readAsStringAsync(asset.uri, { encoding: 'base64' });
      const fileBytes = Uint8Array.from(Buffer.from(b64, 'base64'));
      const msg = await DualRadioRouter.sendFileOverRfcomm({
        chatId,
        recipientNodeId: peerNodeId,
        fileName: asset.name,
        mimeType: asset.mimeType ?? 'application/octet-stream',
        fileBytes,
      });
      addMessage(msg);
    } catch (err) {
      Logger.warn('ChatRoomScreen', 'File pick/transfer error', err);
      setAttachError('File picker unavailable or transfer cancelled.');
    }
  };

  const rssiPillText = isGroup
    ? 'PROXIMITY MESH ROOM'
    : peer
    ? `${peer.lastRssi} dBm · ${peer.isDirect ? 'Direct' : `Mesh · ${peer.hopCount} Hops`}`
    : 'OFFLINE QUEUE';

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bg.primary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          { backgroundColor: colors.bg.elevated, borderBottomColor: colors.border.subtle },
        ]}
      >
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={[typography.h2, { color: colors.text.primary }]}>‹</Text>
        </Pressable>

        <View style={styles.headerCenter}>
          <Text numberOfLines={1} style={[typography.title, { color: colors.text.primary }]}>
            {title}
          </Text>
          <Text
            style={[
              typography.mono,
              {
                color: peer?.isDirect === false ? colors.accent.secondary : colors.accent.primary,
              },
            ]}
          >
            {rssiPillText}
          </Text>
        </View>

        {!isGroup && (
          <View style={styles.headerActions}>
            <Pressable
              onPress={handleAttachFile}
              style={[styles.iconBtn, { borderColor: colors.border.subtle }]}
            >
              <Text style={[typography.monoBold, { color: colors.accent.secondary }]}>📎</Text>
            </Pressable>
            <Pressable
              onPress={() => setSafetyModalVisible(true)}
              style={[
                styles.iconBtn,
                {
                  borderColor: peer?.isVerified ? colors.accent.primary : colors.border.subtle,
                },
              ]}
            >
              <Text
                style={[
                  typography.monoBold,
                  { color: peer?.isVerified ? colors.accent.primary : colors.text.primary },
                ]}
              >
                🛡
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {attachError && (
        <View style={[styles.banner, { backgroundColor: colors.bg.surface }]}>
          <Text style={[typography.caption, { color: colors.status.warning }]}>{attachError}</Text>
        </View>
      )}

      {/* Message Thread */}
      <FlatList
        data={messages}
        keyExtractor={(item) => item.message_id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyThread}>
            <Text style={[typography.monoBold, { color: colors.accent.primary }]}>
              END-TO-END ENCRYPTED · X25519 + AES-256-GCM
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.text.secondary, textAlign: 'center', marginTop: 6 },
              ]}
            >
              Messages sent while out of range remain queued in SQLite WAL and flush automatically
              over BLE or mesh relay.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const vMeta = voiceMetaByMessage[item.message_id];
          return (
            <MessageBubble
              message={item}
              isOwn={item.sender_id === identity?.nodeId || item.sender_id === 'LOCAL'}
              voiceWaveform={vMeta?.voiceWaveform}
              voiceDurationMs={vMeta?.durationMs}
            />
          );
        }}
      />

      {activeTransfer && (
        <ChunkProgressBar
          fileName={activeTransfer.fileName}
          percent={activeTransfer.percent}
          speedKbps={activeTransfer.speedKbps}
        />
      )}

      {showEmojis && (
        <View
          style={[
            styles.emojiBar,
            { backgroundColor: colors.bg.elevated, borderTopColor: colors.border.subtle },
          ]}
        >
          {QUICK_EMOJIS.map((em) => (
            <Pressable key={em} onPress={() => setDraft((prev) => `${prev}${em}`)}>
              <Text style={styles.emojiItem}>{em}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Composer Bar */}
      <View
        style={[
          styles.composer,
          { backgroundColor: colors.bg.elevated, borderTopColor: colors.border.subtle },
        ]}
      >
        <Pressable
          onPress={() => setShowEmojis((prev) => !prev)}
          style={[styles.emojiToggle, { borderColor: colors.border.subtle }]}
        >
          <Text style={{ fontSize: 18 }}>☺</Text>
        </Pressable>

        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Encrypted Bluetooth message..."
          placeholderTextColor={colors.text.muted}
          multiline
          style={[
            styles.textInput,
            typography.body,
            {
              color: colors.text.primary,
              backgroundColor: colors.bg.surface,
              borderColor: colors.border.subtle,
            },
          ]}
        />

        {draft.trim().length > 0 ? (
          <Pressable
            onPress={handleSendText}
            style={[styles.sendBtn, { backgroundColor: colors.accent.primary }]}
          >
            <Text style={[typography.monoBold, { color: '#000000' }]}>SEND</Text>
          </Pressable>
        ) : (
          <PTTButton
            isRecording={isRecording}
            elapsedMs={elapsedMs}
            onPressIn={() => void startRecording()}
            onPressOut={() => void stopRecording()}
          />
        )}
      </View>

      <SafetyNumberModal
        visible={safetyModalVisible}
        localPublicKeyHex={identity?.publicKeyHex ?? ''}
        peer={peer}
        onClose={() => setSafetyModalVisible(false)}
        onToggleVerified={(verified) => {
          if (peer) {
            void markPeerVerified(peer.nodeId, verified);
          }
        }}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  headerCenter: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  listContent: {
    padding: 16,
    flexGrow: 1,
  },
  emptyThread: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  emojiBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  emojiItem: {
    fontSize: 22,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  emojiToggle: {
    width: 40,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  sendBtn: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
