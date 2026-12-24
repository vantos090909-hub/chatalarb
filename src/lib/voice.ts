import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { VoiceResponse, VoiceSeat, VoiceSignal } from '../../shared/types';
import { ApiError, errorText, post } from './api';

const SERVERS: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
/** A connection that has not come up by now is started again, a few times. */
const PATIENCE_MS = 15_000;
const TRIES = 3;
/** Refusals after which there is no point in asking again. */
const FINAL = new Set(['kicked', 'voice_crowded', 'voice_moved', 'feature_off', 'password_needed', 'room_gone', 'vip_only', 'banned', 'session_expired', 'guest_expired']);

/** One direction of sound between this browser and another. */
interface Link {
  id: string;
  peer: RTCPeerConnection;
  startedAt: number;
  audio?: HTMLAudioElement;
}

export interface VoiceState {
  phase: 'off' | 'joining' | 'on';
  seats: VoiceSeat[];
  /** My place in the list. */
  session: string;
  speaking: boolean;
  /** Speakers whose sound has arrived. */
  heard: string[];
  /** The browser waits for a press before it plays sound. */
  blocked: boolean;
  /** Someone's sound could not get through. */
  weak: boolean;
  error: string | null;
}
const OFF: VoiceState = { phase: 'off', seats: [], session: '', speaking: false, heard: [], blocked: false, weak: false, error: null };

/** Resolves once the browser knows its own addresses, so one message carries them all. */
function gathered(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000);
    peer.addEventListener('icegatheringstatechange', () => {
      if (peer.iceGatheringState !== 'complete') return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * A room's live voice. Whoever speaks sends their sound straight to every other person there; the server only keeps
 * the list and passes on what two browsers need to find each other.
 */
class Voice {
  private state = OFF;
  private listeners = new Set<() => void>();
  private mic: MediaStream | null = null;
  private wants = false;
  private outbox: { to: string; data: VoiceSignal }[] = [];
  /** To the people who hear me, and from the people I hear, by session. */
  private sending = new Map<string, Link>();
  private receiving = new Map<string, Link>();
  private tries = new Map<string, number>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  private again = false;
  private joined = false;
  /** Asks often until the last change among the speakers has had time to settle. */
  private settleBy = 0;
  private present = '';

  constructor(private readonly room: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  snapshot = () => this.state;
  private set(patch: Partial<VoiceState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** Comes in to listen, or to speak. */
  join = async (speak: boolean): Promise<void> => {
    if (this.state.phase === 'off') {
      this.joined = false;
      this.settleBy = Date.now() + 12_000;
      this.present = '';
      this.tries.clear();
      this.set({ ...OFF, phase: 'joining', session: crypto.randomUUID() });
    }
    if (speak) await this.openMic();
    void this.round();
  };

  private openMic = async () => {
    this.set({ error: null });
    const { session } = this.state;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      // They may have left while the browser was asking.
      if (this.state.session !== session || this.state.phase === 'off') return mic.getTracks().forEach((track) => track.stop());
      this.closeMic();
      this.mic = mic;
      this.wants = true;
      // The phone may take the microphone away, for a call for example.
      mic.getAudioTracks()[0].onended = () => this.mic === mic && this.mute();
    } catch {
      this.set({ error: errorText(new ApiError('mic_denied')) });
    }
  };

  private closeMic() {
    this.mic?.getTracks().forEach((track) => track.stop());
    this.mic = null;
    this.wants = false;
    this.sending.forEach(({ peer }) => peer.close());
    this.sending.clear();
    this.outbox = this.outbox.filter(({ data }) => data.type !== 'offer');
  }

  /** Stops speaking and goes on listening. */
  mute = () => {
    this.closeMic();
    this.set({ speaking: false });
    void this.round();
  };

  leave = (error: string | null = null) => {
    const { phase, session } = this.state;
    if (phase === 'off') return;
    clearTimeout(this.timer);
    this.closeMic();
    this.receiving.forEach((link) => this.drop(link));
    this.receiving.clear();
    this.outbox = [];
    this.set({ ...OFF, error });
    void post('voice', { session, leave: true }).catch(() => undefined);
  };

  /** Plays what the browser held back until a press. */
  unblock = () => {
    this.set({ blocked: false });
    this.receiving.forEach(({ audio }) => audio && this.play(audio));
  };

  private play(audio: HTMLAudioElement) {
    audio.play().catch((cause: DOMException) => cause.name === 'NotAllowedError' && this.set({ blocked: true }));
  }

  private drop({ peer, audio }: Link) {
    peer.close();
    if (audio) audio.srcObject = null;
  }

  private async round(): Promise<void> {
    if (this.busy) {
      this.again = true;
      return;
    }
    if (this.state.phase === 'off') return;
    clearTimeout(this.timer);
    this.busy = true;
    const { session } = this.state;
    const signals = this.outbox.splice(0, 20);
    try {
      const answer = await post<VoiceResponse>('voice', { room: this.room, session, join: !this.joined, speak: this.wants, signals });
      if (this.state.session === session) {
        this.joined = true;
        await this.take(answer);
      }
    } catch (cause) {
      if (this.state.session === session) {
        if (cause instanceof ApiError && FINAL.has(cause.code)) this.leave(errorText(cause));
        // Whatever was not delivered goes with the next round.
        else this.outbox.unshift(...signals);
      }
    } finally {
      this.busy = false;
      if (this.snapshot().phase !== 'off') {
        const settling = this.outbox.length > 0 || Date.now() < this.settleBy;
        const next = this.again ? 0 : settling ? 900 : 2500;
        this.again = false;
        this.timer = setTimeout(() => void this.round(), next);
      }
    }
  }

  private audible = ({ session, speaking, ignored }: VoiceSeat) => speaking && !ignored && session !== this.state.session;
  private spent = (session: string) => (this.tries.get(session) ?? 0) >= TRIES;

  private async take({ seats, signals, speaking, refused }: VoiceResponse): Promise<void> {
    if (refused) {
      this.closeMic();
      this.set({ error: errorText(new ApiError(refused)) });
    }
    this.set({ phase: 'on', seats, speaking: speaking && this.wants });
    const present = seats.map((seat) => `${seat.session}${seat.speaking}`).sort().join();
    if (present !== this.present) this.settleBy = Date.now() + 12_000;
    this.present = present;

    // A listener keeps only those the server calls speaking, so whoever is muted goes silent at once.
    for (const [session, link] of this.receiving) {
      if (seats.some((seat) => seat.session === session && this.audible(seat))) continue;
      this.drop(link);
      this.receiving.delete(session);
    }
    const others = seats.filter((seat) => seat.session !== this.state.session);
    for (const [session, link] of this.sending) {
      const late = link.peer.connectionState !== 'connected' && Date.now() - link.startedAt > PATIENCE_MS;
      const gone = !others.some((seat) => seat.session === session);
      if (!gone && !late && link.peer.connectionState !== 'failed') continue;
      link.peer.close();
      this.sending.delete(session);
    }

    for (const { from, data } of signals) {
      if (data.type === 'answer') {
        const link = this.sending.get(from);
        if (link?.id === data.link && link.peer.signalingState === 'have-local-offer') {
          await link.peer.setRemoteDescription({ type: 'answer', sdp: data.sdp }).catch(() => undefined);
        }
      } else if (seats.some((seat) => seat.session === from && this.audible(seat))) {
        await this.receive(from, data).catch(() => undefined);
      }
    }
    if (this.mic && speaking) {
      await Promise.all(others.filter(({ session }) => !this.sending.has(session) && !this.spent(session)).map(({ session }) => this.offer(session).catch(() => undefined)));
    }
    this.review();
  }

  /** Speaker's side: offers my sound to one listener. */
  private async offer(to: string): Promise<void> {
    const mic = this.mic!;
    this.tries.set(to, (this.tries.get(to) ?? 0) + 1);
    const peer = new RTCPeerConnection({ iceServers: SERVERS });
    const link: Link = { id: crypto.randomUUID(), peer, startedAt: Date.now() };
    this.sending.set(to, link);
    peer.addTransceiver(mic.getAudioTracks()[0], { direction: 'sendonly', streams: [mic] });
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') this.tries.delete(to);
      this.review();
    };
    await peer.setLocalDescription(await peer.createOffer());
    await gathered(peer);
    if (this.sending.get(to) === link) this.outbox.push({ to, data: { link: link.id, type: 'offer', sdp: peer.localDescription!.sdp } });
  }

  /** Listener's side: answers a speaker and plays them. */
  private async receive(from: string, { link: id, sdp }: VoiceSignal): Promise<void> {
    const before = this.receiving.get(from);
    if (before) this.drop(before);
    const peer = new RTCPeerConnection({ iceServers: SERVERS });
    const audio = new Audio();
    const link: Link = { id, peer, startedAt: Date.now(), audio };
    this.receiving.set(from, link);
    peer.ontrack = ({ streams, track }) => {
      audio.srcObject = streams[0] ?? new MediaStream([track]);
      this.play(audio);
    };
    peer.onconnectionstatechange = () => this.review();
    await peer.setRemoteDescription({ type: 'offer', sdp });
    await peer.setLocalDescription(await peer.createAnswer());
    await gathered(peer);
    if (this.receiving.get(from) === link) this.outbox.push({ to: from, data: { link: id, type: 'answer', sdp: peer.localDescription!.sdp } });
  }

  private review() {
    if (this.state.phase === 'off') return;
    const heard = [...this.receiving].filter(([, { peer }]) => peer.connectionState === 'connected').map(([session]) => session);
    const weak = [...this.receiving.values()].some(({ peer, startedAt }) => peer.connectionState === 'failed' || (peer.connectionState !== 'connected' && Date.now() - startedAt > PATIENCE_MS));
    if (heard.join() !== this.state.heard.join() || weak !== this.state.weak) this.set({ heard, weak });
  }
}

/** The voice of the room on screen. Leaving the room leaves its voice. */
export function useVoice(room: string, open: boolean) {
  const voice = useMemo(() => new Voice(room), [room]);
  const state = useSyncExternalStore(voice.subscribe, voice.snapshot);
  useEffect(() => () => voice.leave(), [voice]);
  useEffect(() => {
    if (!open) voice.leave();
  }, [voice, open]);
  return { voice, state };
}
