/**
 * Pandu's voice. Plays replies with the owner's ElevenLabs voice (via /api/tts, key stays
 * on the server) and exposes per-character timing so the jaw follows the real audio.
 * Falls back to the browser's speech synthesis when ElevenLabs isn't configured or fails.
 */
import { visemeForChar, type PandaController, type Viseme, type VisemeSource } from './pandaController';

interface Alignment {
  chars: string[];
  starts: number[];
  ends: number[];
}

interface TtsResult {
  buffer: AudioBuffer;
  alignment: Alignment | null;
}

interface QueueItem {
  text: string;
  data: Promise<TtsResult | null>;
}

type AudioCtxCtor = typeof AudioContext;

function pickBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
  for (const re of [/Google US English/i, /Samantha/i, /Aria|Jenny|Guy/i, /Daniel/i]) {
    const v = voices.find((x) => re.test(x.name));
    if (v) return v;
  }
  return voices.find((v) => v.localService) ?? voices[0] ?? null;
}

export class PandaVoice implements VisemeSource {
  enabled = true;
  /** null = not known yet; false once the server says ElevenLabs isn't configured */
  private elevenAvailable: boolean | null = null;
  private ctx: AudioContext | null = null;
  private queue: QueueItem[] = [];
  private playing = false;
  private streamDone = true;
  private generation = 0;
  private aborter: AbortController | null = null;
  private source: AudioBufferSourceNode | null = null;
  private current_: { alignment: Alignment | null; startAt: number } | null = null;
  private lastText = '';

  constructor(private brain: PandaController) {
    brain.visemeSource = this;
  }

  /** Must be called from a user gesture (click / key / mic) so audio may play on iOS/Safari. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor: AudioCtxCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtxCtor }).webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    }
    void this.ctx?.resume();
    if ('speechSynthesis' in window && this.elevenAvailable !== true) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    }
  }

  /** Stop everything right now (new question, mute, close). */
  stop() {
    this.generation++;
    this.aborter?.abort();
    this.aborter = null;
    this.queue = [];
    this.streamDone = true;
    try {
      this.source?.stop();
    } catch {
      /* already stopped */
    }
    this.source = null;
    this.current_ = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    this.playing = false;
    this.brain.onSpeechAudible(false);
    this.brain.textTalking = false;
    this.brain.replyActive = false;
  }

  /** A new reply begins; sentences will be pushed as they stream in. */
  beginReply() {
    this.stop();
    this.streamDone = false;
    this.lastText = '';
    this.aborter = new AbortController();
    this.brain.replyActive = true;
  }

  /** Text for the reply has finished streaming. */
  endReply() {
    this.streamDone = true;
    this.maybeFinish();
  }

  /** Queue a chunk of speech (one or more sentences). */
  say(text: string) {
    const clean = text.trim();
    if (!clean || !this.enabled) return;
    const gen = this.generation;
    const previous = this.lastText;
    this.lastText = clean;
    const item: QueueItem = { text: clean, data: this.fetchTts(clean, previous, gen) };
    this.queue.push(item);
    if (!this.playing) void this.pump(gen);
  }

  /** VisemeSource: mouth shape for the audio playing right now. */
  current(): Viseme | null {
    const cur = this.current_;
    if (!cur || !cur.alignment || !this.ctx) return null;
    const t = this.ctx.currentTime - cur.startAt;
    const { chars, starts, ends } = cur.alignment;
    if (t < 0 || !chars.length || t > ends[ends.length - 1]) return null;
    // binary search for the character being spoken
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= t) lo = mid;
      else hi = mid - 1;
    }
    const v = visemeForChar(chars[lo]);
    // open a bit more in the middle of each character, close slightly at its edges
    const span = Math.max(0.01, ends[lo] - starts[lo]);
    const phase = Math.min(1, Math.max(0, (t - starts[lo]) / span));
    const env = 0.75 + 0.25 * Math.sin(phase * Math.PI);
    return { open: v.open * env, wide: v.wide, round: v.round };
  }

  /* ------------------------------ internals ------------------------------ */

  private probe: Promise<boolean> | null = null;

  /** Ask once whether the owner's voice is configured (a GET that never errors). */
  private isElevenAvailable(): Promise<boolean> {
    if (this.elevenAvailable !== null) return Promise.resolve(this.elevenAvailable);
    if (!this.probe) {
      this.probe = fetch('/api/tts')
        .then((r) => r.json())
        .then((j: { status?: string }) => (this.elevenAvailable = j.status === 'ready'))
        .catch(() => (this.elevenAvailable = false));
    }
    return this.probe;
  }

  private async fetchTts(text: string, previous: string, gen: number): Promise<TtsResult | null> {
    if (!(await this.isElevenAvailable())) return null;
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, previousText: previous || undefined }),
        signal: this.aborter?.signal,
      });
      if (res.status === 503) {
        this.elevenAvailable = false; // not configured: use the browser voice from now on
        return null;
      }
      if (!res.ok) return null;
      const json = (await res.json()) as { audio: string; alignment: Alignment | null };
      if (gen !== this.generation || !this.ctx) return null;
      this.elevenAvailable = true;
      const bytes = Uint8Array.from(atob(json.audio), (c) => c.charCodeAt(0));
      const buffer = await this.ctx.decodeAudioData(bytes.buffer);
      return { buffer, alignment: json.alignment };
    } catch {
      return null; // network error or aborted: caller falls back to the browser voice
    }
  }

  private async pump(gen: number) {
    this.playing = true;
    while (this.queue.length && gen === this.generation) {
      const item = this.queue.shift()!;
      const data = await item.data;
      if (gen !== this.generation) return;
      if (data && this.ctx) await this.playBuffer(data, gen);
      else await this.speakBrowser(item.text, gen);
    }
    if (gen !== this.generation) return;
    this.playing = false;
    this.maybeFinish();
  }

  private playBuffer(data: TtsResult, gen: number): Promise<void> {
    return new Promise((resolve) => {
      const ctx = this.ctx!;
      const src = ctx.createBufferSource();
      src.buffer = data.buffer;
      src.connect(ctx.destination);
      this.source = src;
      src.onended = () => {
        if (this.source === src) this.source = null;
        if (gen === this.generation) {
          this.current_ = null;
          this.brain.onSpeechAudible(false);
        }
        resolve();
      };
      const startAt = ctx.currentTime + 0.03;
      this.current_ = { alignment: data.alignment, startAt };
      src.start(startAt);
      // TALKING begins when playback actually begins
      window.setTimeout(() => gen === this.generation && this.brain.onSpeechAudible(true), 30);
    });
  }

  private speakBrowser(text: string, gen: number): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const v = pickBrowserVoice();
      if (v) u.voice = v;
      u.rate = 1.02;
      u.pitch = 1.05;
      u.onboundary = () => {
        this.brain.speechPulse = 1;
      };
      let started = false;
      u.onstart = () => {
        started = true;
        if (gen === this.generation) this.brain.onSpeechAudible(true);
      };
      const done = () => {
        if (gen === this.generation) this.brain.onSpeechAudible(false);
        resolve();
      };
      u.onend = done;
      u.onerror = () => {
        if (started || gen !== this.generation) return done();
        // no usable voice on this device: still "talk" silently for about as long as it would take
        this.brain.textTalking = true;
        window.setTimeout(() => {
          this.brain.textTalking = false;
          resolve();
        }, Math.min(8000, 400 + text.length * 55));
      };
      window.speechSynthesis.speak(u);
    });
  }

  private maybeFinish() {
    if (this.streamDone && !this.playing && this.queue.length === 0) {
      this.brain.replyActive = false;
    }
  }
}

/** Split streamed text into speakable chunks: first sentence fast, then ~120+ char chunks. */
export function takeSpeechChunks(buffer: string, firstSent: boolean): { chunks: string[]; rest: string } {
  const sentences: string[] = [];
  const re = /[^.!?\n]+[.!?]+["')\]]?\s+|[^\n]+\n+/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(buffer))) {
    sentences.push(m[0].trim());
    lastIndex = re.lastIndex;
  }
  const chunks: string[] = [];
  let acc = '';
  let first = !firstSent;
  for (const s of sentences.filter(Boolean)) {
    acc = acc ? `${acc} ${s}` : s;
    if (first || acc.length >= 120) {
      chunks.push(acc);
      acc = '';
      first = false;
    }
  }
  // keep an unflushed partial chunk in the buffer so it can grow
  const rest = (acc ? acc + ' ' : '') + buffer.slice(lastIndex);
  return { chunks, rest };
}
