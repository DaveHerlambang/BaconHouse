import type { RealtimeChannel } from '@supabase/supabase-js';
import { HOUSEHOLD_CODE, supabase } from '@/lib/supabase';
import type { ChatMessage } from '@/types/models';

export interface WebRTCStatus {
  mode: 'p2p-connected' | 'signaling-ready' | 'local-preview';
  connectedPeers: string[];
  hasNativeRTC: boolean;
}

interface SignalPayload {
  from: string;
  to?: string;
  type: 'presence' | 'offer' | 'answer' | 'ice' | 'chat-fallback' | 'call-invite' | 'call-accept' | 'call-end';
  data?: unknown;
}

const turnUrl = process.env.EXPO_PUBLIC_TURN_URL?.trim();
const turnUsername = process.env.EXPO_PUBLIC_TURN_USERNAME?.trim();
const turnCredential = process.env.EXPO_PUBLIC_TURN_CREDENTIAL?.trim();

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  ...(turnUrl
    ? [
        {
          urls: turnUrl,
          ...(turnUsername ? { username: turnUsername } : {}),
          ...(turnCredential ? { credential: turnCredential } : {}),
        },
      ]
    : []),
];

export class FamilyWebRTCBridge {
  private memberId = '';
  private channel: RealtimeChannel | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private channels = new Map<string, RTCDataChannel>();
  private peerQueues = new Map<string, Promise<void>>();
  private localStream: MediaStream | null = null;
  private onMessageCb: ((msg: ChatMessage) => void) | null = null;
  private onStatusCb: ((status: WebRTCStatus) => void) | null = null;
  private onPresenceCb: ((onlineMemberIds: string[]) => void) | null = null;
  private onIncomingCallCb: ((fromId: string, mode: 'audio' | 'video') => void) | null = null;
  private onCallEndedCb: (() => void) | null = null;
  private onCallConnectedCb: (() => void) | null = null;
  private onStreamsCb: ((streams: { local: MediaStream | null; remote: MediaStream | null }) => void) | null = null;
  private remoteStream: MediaStream | null = null;

  connect(
    memberId: string,
    handlers: {
      onMessage: (msg: ChatMessage) => void;
      onStatus: (status: WebRTCStatus) => void;
      onPresence?: (onlineMemberIds: string[]) => void;
      onIncomingCall?: (fromId: string, mode: 'audio' | 'video') => void;
      onCallConnected?: () => void;
      onCallEnded?: () => void;
      onStreams?: (streams: { local: MediaStream | null; remote: MediaStream | null }) => void;
    },
  ) {
    this.disconnect();
    if (!memberId) return;
    this.memberId = memberId;
    this.onMessageCb = handlers.onMessage;
    this.onStatusCb = handlers.onStatus;
    this.onPresenceCb = handlers.onPresence ?? null;
    this.onIncomingCallCb = handlers.onIncomingCall ?? null;
    this.onCallConnectedCb = handlers.onCallConnected ?? null;
    this.onCallEndedCb = handlers.onCallEnded ?? null;
    this.onStreamsCb = handlers.onStreams ?? null;

    if (!supabase || typeof RTCPeerConnection === 'undefined') {
      this.emitStatus('local-preview');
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
      void this.handleSignal(payload as SignalPayload);
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        this.emitStatus('signaling-ready');
        void ch.track({ memberId: this.memberId, onlineAt: Date.now() });
        void this.sendSignal({ from: this.memberId, type: 'presence' });
      }
    });

    this.channel = ch;
  }

  private emitStatus(override?: WebRTCStatus['mode']) {
    const connectedPeers = Array.from(this.channels.entries())
      .filter(([, dc]) => dc.readyState === 'open')
      .map(([peerId]) => peerId);
    const mode: WebRTCStatus['mode'] =
      override ?? (connectedPeers.length > 0 ? 'p2p-connected' : this.channel ? 'signaling-ready' : 'local-preview');
    this.onStatusCb?.({
      mode,
      connectedPeers,
      hasNativeRTC: typeof RTCPeerConnection !== 'undefined',
    });
  }

  private emitStreams() {
    this.onStreamsCb?.({ local: this.localStream, remote: this.remoteStream });
  }

  private async sendSignal(payload: SignalPayload) {
    if (!this.channel) return;
    await this.channel.send({ type: 'broadcast', event: 'signal', payload });
  }

  private createPeer(peerId: string, initiator: boolean): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.peers.set(peerId, pc);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        void this.sendSignal({
          from: this.memberId,
          to: peerId,
          type: 'ice',
          data: e.candidate.toJSON(),
        });
      }
    };

    pc.ondatachannel = (event) => {
      this.attachDataChannel(peerId, event.channel);
    };

    pc.ontrack = (event) => {
      const stream = event.streams?.[0] ?? new MediaStream([event.track]);
      this.remoteStream = stream;
      this.emitStreams();
      this.onCallConnectedCb?.();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
        this.channels.delete(peerId);
        this.peers.delete(peerId);
        this.emitStatus();
      }
    };

    if (initiator) {
      const dc = pc.createDataChannel('baconhouse-chat', { ordered: true });
      this.attachDataChannel(peerId, dc);
    }

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));
    }

    return pc;
  }

  private attachDataChannel(peerId: string, dc: RTCDataChannel) {
    this.channels.set(peerId, dc);
    dc.onopen = () => this.emitStatus();
    dc.onclose = () => {
      this.channels.delete(peerId);
      this.emitStatus();
    };
    dc.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as ChatMessage;
        this.onMessageCb?.({ ...parsed, viaP2P: true });
      } catch {
        // Ignore malformed data channel packet
      }
    };
  }

  /**
   * Serializes all WebRTC SDP/ICE signaling operations per peer so concurrent
   * offers/answers never race into `Called in wrong state: stable`.
   */
  private enqueuePeerTask(peerId: string, task: () => Promise<void>): Promise<void> {
    const prev = this.peerQueues.get(peerId) ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(task)
      .catch(() => {});
    this.peerQueues.set(peerId, next);
    return next;
  }

  private async renegotiateWith(peerId: string) {
    await this.enqueuePeerTask(peerId, async () => {
      const pc = this.createPeer(peerId, true);
      if (pc.signalingState !== 'stable') return;
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      await this.sendSignal({ from: this.memberId, to: peerId, type: 'offer', data: offer });
    });
  }

  private async handleSignal(payload: SignalPayload) {
    if (!payload || payload.from === this.memberId) return;
    if (payload.to && payload.to !== this.memberId) return;

    if (payload.type === 'presence') {
      if (this.memberId < payload.from) {
        const existingDc = this.channels.get(payload.from);
        if (existingDc?.readyState === 'open') return;
        await this.renegotiateWith(payload.from);
      } else {
        // Only reply to broadcast presence (avoid ping-pong loop when already targeted!)
        if (!payload.to) {
          await this.sendSignal({ from: this.memberId, to: payload.from, type: 'presence' });
        }
      }
      return;
    }

    if (payload.type === 'offer') {
      const peerId = payload.from;
      const sdp = payload.data as RTCSessionDescriptionInit;
      await this.enqueuePeerTask(peerId, async () => {
        const pc = this.createPeer(peerId, false);
        const polite = this.memberId < peerId;
        const offerCollision = pc.signalingState !== 'stable';

        if (offerCollision && !polite) {
          // Perfect Negotiation: impolite peer ignores colliding offer
          return;
        }

        if (offerCollision && polite) {
          await pc.setLocalDescription({ type: 'rollback' });
        }

        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        if (pc.signalingState !== 'have-remote-offer') return;
        const answer = await pc.createAnswer();
        if (pc.signalingState !== 'have-remote-offer') return;
        await pc.setLocalDescription(answer);
        await this.sendSignal({ from: this.memberId, to: peerId, type: 'answer', data: answer });
      });
      return;
    }

    if (payload.type === 'answer') {
      const peerId = payload.from;
      const sdp = payload.data as RTCSessionDescriptionInit;
      await this.enqueuePeerTask(peerId, async () => {
        const pc = this.peers.get(peerId);
        if (pc && pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        }
      });
      return;
    }

    if (payload.type === 'ice') {
      const peerId = payload.from;
      const candidate = payload.data as RTCIceCandidateInit | undefined;
      if (!candidate) return;
      await this.enqueuePeerTask(peerId, async () => {
        const pc = this.peers.get(peerId);
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      });
      return;
    }

    if (payload.type === 'chat-fallback' && payload.data) {
      this.onMessageCb?.(payload.data as ChatMessage);
      return;
    }

    if (payload.type === 'call-invite') {
      const mode = (payload.data as { mode?: 'audio' | 'video' } | undefined)?.mode ?? 'audio';
      this.onIncomingCallCb?.(payload.from, mode);
      return;
    }

    if (payload.type === 'call-accept') {
      // Peer accepted — attach our tracks and send fresh WebRTC offer
      const pc = this.createPeer(payload.from, true);
      if (this.localStream) {
        const senders = pc.getSenders();
        this.localStream.getTracks().forEach((track) => {
          if (!senders.some((s) => s.track?.id === track.id)) {
            pc.addTrack(track, this.localStream!);
          }
        });
      }
      await this.renegotiateWith(payload.from);
      this.onCallConnectedCb?.();
      return;
    }

    if (payload.type === 'call-end') {
      this.stopLocalMediaOnly();
      this.onCallEndedCb?.();
    }
  }

  sendMessage(msg: ChatMessage): boolean {
    let sentP2P = false;
    const raw = JSON.stringify(msg);
    for (const dc of this.channels.values()) {
      if (dc.readyState === 'open') {
        dc.send(raw);
        sentP2P = true;
      }
    }
    // Always also broadcast on Realtime channel so non-P2P devices (Expo Go mobile / fresh tabs)
    // receive messages instantly too (deduplicated cleanly by stable message UUID!)
    if (this.channel) {
      void this.sendSignal({ from: this.memberId, type: 'chat-fallback', data: msg });
    }
    return sentP2P;
  }

  async startMediaCall(mode: 'audio' | 'video'): Promise<{ ok: boolean; error?: string }> {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        return { ok: false, error: 'Browser tidak mendukung akses mikrofon/kamera (butuh HTTPS atau localhost).' };
      }
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      this.emitStreams();
      await this.sendSignal({ from: this.memberId, type: 'call-invite', data: { mode } });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Izin mikrofon/kamera ditolak browser.' };
    }
  }

  async answerMediaCall(peerId: string, mode: 'audio' | 'video'): Promise<{ ok: boolean; error?: string }> {
    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video',
        });
        this.emitStreams();
        const pc = this.createPeer(peerId, false);
        const senders = pc.getSenders();
        this.localStream.getTracks().forEach((track) => {
          if (!senders.some((s) => s.track?.id === track.id)) {
            pc.addTrack(track, this.localStream!);
          }
        });
      }
      await this.sendSignal({ from: this.memberId, to: peerId, type: 'call-accept', data: { mode } });
      this.onCallConnectedCb?.();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Izin mikrofon/kamera ditolak browser.' };
    }
  }

  setAudioEnabled(enabled: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  setVideoEnabled(enabled: boolean) {
    this.localStream?.getVideoTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  private stopLocalMediaOnly() {
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.remoteStream = null;
    this.emitStreams();
  }

  stopMediaCall() {
    this.stopLocalMediaOnly();
    void this.sendSignal({ from: this.memberId, type: 'call-end' });
  }

  disconnect() {
    this.stopLocalMediaOnly();
    for (const dc of this.channels.values()) {
      try {
        dc.close();
      } catch {
        // ignore
      }
    }
    this.channels.clear();
    for (const pc of this.peers.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    this.peerQueues.clear();
    if (this.channel && supabase) {
      void supabase.removeChannel(this.channel);
    }
    this.channel = null;
  }
}

export const webrtcBridge = new FamilyWebRTCBridge();
