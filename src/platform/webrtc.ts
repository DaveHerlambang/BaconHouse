import type { RealtimeChannel } from '@supabase/supabase-js';
import { HOUSEHOLD_CODE, supabase } from '@/lib/supabase';
import type { ChatMessage } from '@/types/models';

export interface WebRTCStatus {
  mode: 'p2p-connected' | 'signaling-ready' | 'local-preview';
  connectedPeers: string[];
  hasNativeRTC: boolean;
}

export class FamilyWebRTCBridge {
  private memberId = '';
  private channel: RealtimeChannel | null = null;
  private onMessageCb: ((msg: ChatMessage) => void) | null = null;
  private onStatusCb: ((status: WebRTCStatus) => void) | null = null;
  private onPresenceCb: ((onlineMemberIds: string[]) => void) | null = null;
  private onIncomingCallCb: ((fromId: string, mode: 'audio' | 'video') => void) | null = null;
  private onCallEndedCb: (() => void) | null = null;

  connect(
    memberId: string,
    handlers: {
      onMessage: (msg: ChatMessage) => void;
      onStatus: (status: WebRTCStatus) => void;
      onPresence?: (onlineMemberIds: string[]) => void;
      onIncomingCall?: (fromId: string, mode: 'audio' | 'video') => void;
      onCallConnected?: () => void;
      onCallEnded?: () => void;
      onStreams?: (streams: { local: unknown; remote: unknown }) => void;
    },
  ) {
    this.disconnect();
    if (!memberId) return;
    this.memberId = memberId;
    this.onMessageCb = handlers.onMessage;
    this.onStatusCb = handlers.onStatus;
    this.onPresenceCb = handlers.onPresence ?? null;
    this.onIncomingCallCb = handlers.onIncomingCall ?? null;
    this.onCallEndedCb = handlers.onCallEnded ?? null;

    if (!supabase) {
      this.onStatusCb?.({ mode: 'local-preview', connectedPeers: [], hasNativeRTC: false });
      this.onPresenceCb?.([memberId]);
      return;
    }

    const ch = supabase.channel(`baconhouse:rtc:${HOUSEHOLD_CODE}`, {
      config: {
        broadcast: { self: false },
        presence: { key: memberId },
      },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      const onlineIds = Object.keys(state).filter(Boolean);
      this.onPresenceCb?.(onlineIds.length > 0 ? onlineIds : [this.memberId]);
    });

    ch.on('broadcast', { event: 'signal' }, ({ payload }) => {
      const p = payload as { from?: string; type?: string; data?: unknown };
      if (!p || p.from === this.memberId) return;
      if (p.type === 'chat-fallback' && p.data) {
        this.onMessageCb?.(p.data as ChatMessage);
      } else if (p.type === 'call-invite' && p.from) {
        const mode = (p.data as { mode?: 'audio' | 'video' } | undefined)?.mode ?? 'audio';
        this.onIncomingCallCb?.(p.from, mode);
      } else if (p.type === 'call-end') {
        this.onCallEndedCb?.();
      }
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.onStatusCb?.({ mode: 'signaling-ready', connectedPeers: [], hasNativeRTC: false });
        void ch.track({ memberId: this.memberId, onlineAt: Date.now() });
      }
    });

    this.channel = ch;
  }

  sendMessage(msg: ChatMessage): boolean {
    if (this.channel) {
      void this.channel.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: this.memberId, type: 'chat-fallback', data: msg },
      });
    }
    return false;
  }

  async startMediaCall(mode: 'audio' | 'video'): Promise<{ ok: boolean; error?: string }> {
    if (this.channel) {
      await this.channel.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: this.memberId, type: 'call-invite', data: { mode } },
      });
    }
    return {
      ok: false,
      error: 'Panggilan suara & video saat ini bisa langsung dipakai lewat browser HP atau komputer.',
    };
  }

  async answerMediaCall(_peerId: string, _mode: 'audio' | 'video'): Promise<{ ok: boolean; error?: string }> {
    return {
      ok: false,
      error: 'Panggilan suara & video saat ini bisa langsung dipakai lewat browser HP atau komputer.',
    };
  }

  setAudioEnabled(_enabled: boolean) {}
  setVideoEnabled(_enabled: boolean) {}

  stopMediaCall() {
    if (this.channel) {
      void this.channel.send({
        type: 'broadcast',
        event: 'signal',
        payload: { from: this.memberId, type: 'call-end' },
      });
    }
  }

  disconnect() {
    if (this.channel && supabase) {
      void supabase.removeChannel(this.channel);
    }
    this.channel = null;
  }
}

export const webrtcBridge = new FamilyWebRTCBridge();
