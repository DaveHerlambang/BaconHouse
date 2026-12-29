import type { RealtimeChannel } from '@supabase/supabase-js';
import { HOUSEHOLD_CODE, supabase } from '@/lib/supabase';
import { CallSession, type CallLeaveSignal } from '@/platform/callSession';
import type { ChatMessage } from '@/types/models';

export interface WebRTCStatus {
  mode: 'p2p-connected' | 'signaling-ready' | 'local-preview';
  connectedPeers: string[];
  hasNativeRTC: boolean;
}

interface SignalPayload {
  from: string;
  to?: string;
  type: 'presence' | 'offer' | 'answer' | 'ice' | 'chat-fallback' | 'call-invite' | 'call-accept' | 'call-decline' | 'call-end';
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
  private onCallDeclinedCb: ((fromId: string) => void) | null = null;
  private onCallConnectedCb: (() => void) | null = null;
  private onStreamsCb: ((streams: { local: MediaStream | null; remote: MediaStream | null }) => void) | null = null;
  private remoteStreams = new Map<string, MediaStream>();
  private session = new CallSession();

  connect(
    memberId: string,
    handlers: {
      onMessage: (msg: ChatMessage) => void;
      onStatus: (status: WebRTCStatus) => void;
      onPresence?: (onlineMemberIds: string[]) => void;
      onIncomingCall?: (fromId: string, mode: 'audio' | 'video') => void;
      onCallConnected?: () => void;
      onCallEnded?: () => void;
      onCallDeclined?: (fromId: string) => void;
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
    this.onCallDeclinedCb = handlers.onCallDeclined ?? null;
    this.onStreamsCb = handlers.onStreams ?? null;

    if (!supabase || typeof RTCPeerConnection === 'undefined') {
      this.emitStatus('local-preview');
      this.onPresenceCb?.([memberId]);
      return;
    }

    const ch = supabase.channel(`baconhouse:rtc:${HOUSEHOLD_CODE}`, {
      config: {
        // Private channel: join is authorized by RLS on realtime.messages (migration 0004)
        private: true,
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
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.emitStatus('local-preview');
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
    const remote = Array.from(this.remoteStreams.values()).pop() ?? null;
    this.onStreamsCb?.({ local: this.localStream, remote });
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
      if (!this.session.isParticipant(peerId)) return;
      const stream = event.streams?.[0] ?? new MediaStream([event.track]);
      this.remoteStreams.set(peerId, stream);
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

    // Only people who actually joined the call may receive our mic / camera
    if (this.session.isParticipant(peerId)) {
      this.attachLocalMedia(pc);
    }

    return pc;
  }

  private attachLocalMedia(pc: RTCPeerConnection) {
    const stream = this.localStream;
    if (!stream) return;
    const senders = pc.getSenders();
    stream.getTracks().forEach((track) => {
      if (!senders.some((s) => s.track?.id === track.id)) {
        pc.addTrack(track, stream);
      }
    });
  }

  /** Stops sending our mic / camera to someone who left while the call continues with others. */
  private async detachLocalMedia(peerId: string) {
    await this.enqueuePeerTask(peerId, async () => {
      const pc = this.peers.get(peerId);
      pc?.getSenders().forEach((sender) => {
        if (sender.track) pc.removeTrack(sender);
      });
    });
    if (this.peers.has(peerId)) await this.renegotiateWith(peerId);
  }

  private handlePeerLeft(fromId: string, type: CallLeaveSignal['type']) {
    const wasHost = this.session.role === 'host';
    const outcome = this.session.peerLeft(fromId, type);
    if (outcome === 'ignored') return;
    if (type === 'call-decline') this.onCallDeclinedCb?.(fromId);

    if (outcome === 'ended') {
      this.session.reset();
      // Anyone still being rung must stop ringing too
      if (wasHost) void this.sendSignal({ from: this.memberId, type: 'call-end' });
      this.stopLocalMediaOnly();
      this.onCallEndedCb?.();
    } else if (outcome === 'left') {
      this.remoteStreams.delete(fromId);
      this.emitStreams();
      void this.detachLocalMedia(fromId);
    }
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
      if (!this.session.receiveInvite(payload.from)) {
        await this.sendSignal({ from: this.memberId, to: payload.from, type: 'call-decline' });
        return;
      }
      const mode = (payload.data as { mode?: 'audio' | 'video' } | undefined)?.mode ?? 'audio';
      this.onIncomingCallCb?.(payload.from, mode);
      return;
    }

    if (payload.type === 'call-accept') {
      if (!this.session.peerAccepted(payload.from)) {
        // Answered just after we hung up — let them know instead of leaving them in a dead call
        await this.sendSignal({ from: this.memberId, to: payload.from, type: 'call-end' });
        return;
      }
      // Peer accepted — attach our tracks and send fresh WebRTC offer
      this.attachLocalMedia(this.createPeer(payload.from, true));
      await this.renegotiateWith(payload.from);
      this.onCallConnectedCb?.();
      return;
    }

    if (payload.type === 'call-end' || payload.type === 'call-decline') {
      this.handlePeerLeft(payload.from, payload.type);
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
      this.session.startHosting(this.memberId, Object.keys(this.channel?.presenceState() ?? {}));
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      if (this.session.role !== 'host') {
        // Hung up while the browser was still asking for mic / camera permission
        stream.getTracks().forEach((t) => t.stop());
        return { ok: true };
      }
      this.localStream = stream;
      this.emitStreams();
      await this.sendSignal({ from: this.memberId, type: 'call-invite', data: { mode } });
      return { ok: true };
    } catch {
      return { ok: false, error: 'Izin mikrofon/kamera ditolak browser.' };
    }
  }

  async answerMediaCall(peerId: string, mode: 'audio' | 'video'): Promise<{ ok: boolean; error?: string }> {
    try {
      let stream: MediaStream | null = null;
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video',
        });
      }
      if (!this.session.accept(peerId)) {
        stream?.getTracks().forEach((t) => t.stop());
        return { ok: false, error: 'Panggilannya keburu ditutup.' };
      }
      if (stream) {
        this.localStream = stream;
        this.emitStreams();
        this.attachLocalMedia(this.createPeer(peerId, false));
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
    this.remoteStreams.clear();
    this.emitStreams();
  }

  stopMediaCall() {
    this.stopLocalMediaOnly();
    const signal = this.session.leave();
    if (signal) void this.sendSignal({ from: this.memberId, ...signal });
  }

  disconnect() {
    this.stopMediaCall();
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
