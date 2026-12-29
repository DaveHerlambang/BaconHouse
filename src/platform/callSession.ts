export type CallRole = 'idle' | 'host' | 'ringing' | 'guest';

export interface CallLeaveSignal {
  type: 'call-end' | 'call-decline';
  /** Omitted = everyone in the household channel. */
  to?: string;
}

/**
 * Tracks who is actually part of a family call, so one person declining or leaving
 * never hangs up on everybody else. The caller (host) is the hub: guests only talk to the host.
 */
export class CallSession {
  role: CallRole = 'idle';
  hostId = '';
  /** Members who are being rung and have not answered yet (host only). */
  private pending = new Set<string>();
  /** Members who accepted (host only). */
  private joined = new Set<string>();

  startHosting(selfId: string, invitedIds: string[]) {
    this.reset();
    this.role = 'host';
    this.hostId = selfId;
    this.pending = new Set(invitedIds.filter((id) => id && id !== selfId));
  }

  /** Returns false when already busy with another call. */
  receiveInvite(fromId: string): boolean {
    if (this.role === 'ringing' && this.hostId === fromId) return true;
    if (this.role !== 'idle') return false;
    this.role = 'ringing';
    this.hostId = fromId;
    return true;
  }

  /** Returns false when the invite is no longer valid (e.g. the caller already hung up). */
  accept(hostId: string): boolean {
    if (this.role !== 'ringing' || this.hostId !== hostId) return false;
    this.role = 'guest';
    return true;
  }

  peerAccepted(fromId: string): boolean {
    if (this.role !== 'host') return false;
    this.pending.delete(fromId);
    this.joined.add(fromId);
    return true;
  }

  /**
   * `ended`: nobody is left, close the call. `declined` / `left`: the call goes on without them.
   */
  peerLeft(
    fromId: string,
    type: CallLeaveSignal['type'],
  ): 'ended' | 'declined' | 'left' | 'ignored' {
    if (this.role === 'ringing' || this.role === 'guest') {
      return type === 'call-end' && fromId === this.hostId ? 'ended' : 'ignored';
    }
    if (this.role !== 'host') return 'ignored';
    // Same member dismissed the ring on a second device after answering on the first one
    if (type === 'call-decline' && this.joined.has(fromId)) return 'ignored';
    const wasJoined = this.joined.delete(fromId);
    this.pending.delete(fromId);
    if (this.joined.size === 0 && (wasJoined || this.pending.size === 0)) return 'ended';
    return wasJoined ? 'left' : 'declined';
  }

  isParticipant(peerId: string): boolean {
    if (this.role === 'host') return this.joined.has(peerId);
    if (this.role === 'guest') return peerId === this.hostId;
    return false;
  }

  /** Resets the session and returns the one signal that must be sent (null when not in a call). */
  leave(): CallLeaveSignal | null {
    const { role, hostId } = this;
    this.reset();
    if (role === 'host') return { type: 'call-end' };
    if (role === 'guest') return { type: 'call-end', to: hostId };
    if (role === 'ringing') return { type: 'call-decline', to: hostId };
    return null;
  }

  reset() {
    this.role = 'idle';
    this.hostId = '';
    this.pending.clear();
    this.joined.clear();
  }
}
