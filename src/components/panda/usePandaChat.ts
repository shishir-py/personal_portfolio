'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPandaSignals, type PandaSignals } from './Panda3D';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const PANDA_GREETING =
  "Hi there! I'm Pandu, Tara's panda pal. Ask me anything about Tara's experience, projects or skills.";

/* ---------- Minimal Web Speech API typings (not in TS's DOM lib) ---------- */
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
  const preferred = [
    /Google US English/i,
    /Samantha/i,
    /Aria|Jenny|Guy/i, // Microsoft natural voices
    /Daniel/i,
    /Google UK English Male/i,
  ];
  for (const re of preferred) {
    const v = voices.find((x) => re.test(x.name));
    if (v) return v;
  }
  return voices.find((v) => v.localService) ?? voices[0] ?? null;
}

/** Split streamed text into finished sentences so speech can start early. */
function takeSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  const re = /[^.!?\n]+[.!?]+["')\]]?\s+|[^\n]+\n+/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(buffer))) {
    sentences.push(m[0].trim());
    lastIndex = re.lastIndex;
  }
  return { sentences: sentences.filter(Boolean), rest: buffer.slice(lastIndex) };
}

export function usePandaChat() {
  const signals = useRef<PandaSignals>(createPandaSignals());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canListen, setCanListen] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);

  const voiceOnRef = useRef(voiceOn);
  const pendingUtterances = useRef(0);
  const streaming = useRef(false);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      pendingUtterances.current = 0;
      if (!streaming.current) signals.current.mood = 'idle';
    }
  }, [voiceOn]);

  useEffect(() => {
    setCanListen(!!getRecognitionCtor());
    setCanSpeak(typeof window !== 'undefined' && 'speechSynthesis' in window);
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices(); // warm up voice list
    return () => {
      abortRef.current?.abort();
      recognition.current?.stop();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  const settleMood = useCallback(() => {
    if (!streaming.current && pendingUtterances.current === 0) signals.current.mood = 'idle';
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!voiceOnRef.current || !text.trim() || !('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.rate = 1.02;
      u.pitch = 1.05;
      u.onstart = () => {
        signals.current.mood = 'talking';
      };
      u.onboundary = () => {
        signals.current.speechPulse = 1;
      };
      const done = () => {
        pendingUtterances.current = Math.max(0, pendingUtterances.current - 1);
        settleMood();
      };
      u.onend = done;
      u.onerror = done;
      pendingUtterances.current += 1;
      window.speechSynthesis.speak(u);
    },
    [settleMood],
  );

  const wave = useCallback((seconds = 2.2) => {
    signals.current.waveUntil = performance.now() / 1000 + seconds;
  }, []);

  const greet = useCallback(
    (withVoice: boolean) => {
      wave();
      if (withVoice) speak(PANDA_GREETING);
    },
    [speak, wave],
  );

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setError(null);

      // Unlock speech on iOS/Safari: it must start inside a user gesture.
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        pendingUtterances.current = 0;
        if (voiceOnRef.current) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      }

      const history: ChatMessage[] = [...messages, { role: 'user', content: text }];
      setMessages([...history, { role: 'assistant', content: '' }]);
      setBusy(true);
      streaming.current = true;
      signals.current.mood = 'thinking';

      const controller = new AbortController();
      abortRef.current = controller;
      let full = '';
      let speechBuffer = '';

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: history }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error || 'The panda could not answer right now.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          if (!chunk) continue;
          full += chunk;
          if (!voiceOnRef.current) signals.current.mood = 'talking';
          setMessages([...history, { role: 'assistant', content: full }]);

          speechBuffer += chunk;
          const { sentences, rest } = takeSentences(speechBuffer);
          speechBuffer = rest;
          sentences.forEach(speak);
        }
        if (speechBuffer.trim()) speak(speechBuffer);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          const msg = (e as Error).message || 'Something went wrong.';
          setError(msg);
          setMessages(history.concat(full ? [{ role: 'assistant', content: full }] : []));
        }
      } finally {
        streaming.current = false;
        setBusy(false);
        abortRef.current = null;
        if (!voiceOnRef.current || pendingUtterances.current === 0) {
          // let the mouth finish the last word before closing
          setTimeout(settleMood, voiceOnRef.current ? 0 : 400);
        }
      }
    },
    [busy, messages, settleMood, speak],
  );

  const toggleListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    if (listening) {
      recognition.current?.stop();
      return;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      let transcript = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) transcript += e.results[i][0].transcript;
      }
      if (transcript.trim()) void send(transcript);
    };
    rec.onend = () => {
      setListening(false);
      if (signals.current.mood === 'listening') signals.current.mood = 'idle';
    };
    rec.onerror = () => {
      setListening(false);
      if (signals.current.mood === 'listening') signals.current.mood = 'idle';
    };
    recognition.current = rec;
    setListening(true);
    signals.current.mood = 'listening';
    rec.start();
  }, [listening, send]);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    pendingUtterances.current = 0;
    settleMood();
  }, [settleMood]);

  return {
    signals,
    messages,
    busy,
    error,
    listening,
    voiceOn,
    setVoiceOn,
    canListen,
    canSpeak,
    send,
    greet,
    wave,
    toggleListening,
    stopSpeaking,
  };
}
