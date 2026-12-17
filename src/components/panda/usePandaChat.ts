'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PandaController } from './pandaController';
import { PandaVoice, takeSpeechChunks } from './pandaVoice';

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

export function usePandaChat() {
  const brainRef = useRef<PandaController | null>(null);
  if (!brainRef.current) brainRef.current = new PandaController();
  const brain = brainRef.current;
  const voiceRef = useRef<PandaVoice | null>(null);
  if (!voiceRef.current) voiceRef.current = new PandaVoice(brain);
  const voice = voiceRef.current;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceOn, setVoiceOnState] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [canListen, setCanListen] = useState(false);

  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // handy for tuning animations in development: window.__pandu.state etc.
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __pandu?: PandaController }).__pandu = brain;
    setCanListen(!!getRecognitionCtor());
    if ('speechSynthesis' in window) window.speechSynthesis.getVoices(); // warm up voice list
    return () => {
      abortRef.current?.abort();
      recognition.current?.stop();
      voice.stop();
    };
  }, [brain, voice]);

  const setVoiceOn = useCallback(
    (on: boolean) => {
      voice.enabled = on;
      if (!on) voice.stop();
      setVoiceOnState(on);
    },
    [voice],
  );

  const greet = useCallback(
    (withVoice: boolean) => {
      brain.greet();
      if (withVoice && voice.enabled) {
        voice.unlock();
        voice.beginReply();
        voice.say(PANDA_GREETING);
        voice.endReply();
      }
    },
    [brain, voice],
  );

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      setError(null);

      // A new question interrupts whatever Pandu was saying.
      abortRef.current?.abort();
      voice.unlock(); // we're inside a user gesture: allow audio
      voice.beginReply();
      if (!voice.enabled) brain.replyActive = true;

      const history: ChatMessage[] = [...messages.filter((m) => m.content), { role: 'user', content: text }];
      setMessages([...history, { role: 'assistant', content: '' }]);
      setBusy(true);
      brain.setThinking(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let full = '';
      let speechBuffer = '';
      let firstSent = false;

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: history }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error || 'Pandu could not answer right now.');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          if (!chunk) continue;
          if (!full) brain.setThinking(false);
          full += chunk;
          setMessages([...history, { role: 'assistant', content: full }]);

          if (voice.enabled) {
            speechBuffer += chunk;
            const { chunks, rest } = takeSpeechChunks(speechBuffer, firstSent);
            speechBuffer = rest;
            chunks.forEach((c) => {
              voice.say(c);
              firstSent = true;
            });
          } else {
            brain.textTalking = true;
          }
        }
        if (voice.enabled && speechBuffer.trim()) voice.say(speechBuffer);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          setError((e as Error).message || 'Something went wrong.');
          setMessages(history.concat(full ? [{ role: 'assistant', content: full }] : []));
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setBusy(false);
          brain.setThinking(false);
          voice.endReply();
          if (!voice.enabled) {
            // let the mouth finish the last words of a text-only reply
            window.setTimeout(() => {
              brain.textTalking = false;
              brain.replyActive = false;
            }, 500);
          }
        }
      }
    },
    [brain, messages, voice],
  );

  const toggleListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    if (listening) {
      recognition.current?.stop();
      return;
    }
    voice.stop();
    voice.unlock();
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
    const finish = () => {
      setListening(false);
      brain.setListening(false);
    };
    rec.onend = finish;
    rec.onerror = finish;
    recognition.current = rec;
    setListening(true);
    brain.setListening(true);
    rec.start();
  }, [brain, listening, send, voice]);

  const stopSpeaking = useCallback(() => voice.stop(), [voice]);

  return {
    brain,
    messages,
    busy,
    error,
    listening,
    voiceOn,
    setVoiceOn,
    canListen,
    canSpeak: true,
    send,
    greet,
    toggleListening,
    stopSpeaking,
  };
}
