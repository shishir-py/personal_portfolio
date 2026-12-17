'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Compass, Hand, Mic, MicOff, Send, Volume2, VolumeX, MessageCircle } from 'lucide-react';
import { PANDA_GREETING, usePandaChat } from './usePandaChat';

// Three.js is heavy, so load it only in the browser and only when needed.
const Panda3D = dynamic(() => import('./Panda3D'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
      Waking up the panda...
    </div>
  ),
});

const SUGGESTIONS = [
  'What does Tara do at Rippey AI?',
  'What are Tara’s strongest skills?',
  'Tell me about a project Tara is proud of',
  'How can I contact Tara?',
];

type Chat = ReturnType<typeof usePandaChat>;

function ChatPanel({ chat, compact }: { chat: Chat; compact?: boolean }) {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [chat.messages]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    void chat.send(input);
    setInput('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white/10 px-4 py-2.5 text-sm leading-relaxed text-slate-100">
          {PANDA_GREETING}
        </div>
        {chat.messages.map((m, i) => (
          <div
            key={i}
            className={
              m.role === 'user'
                ? 'ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-primary-500 px-4 py-2.5 text-sm leading-relaxed text-white'
                : 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white/10 px-4 py-2.5 text-sm leading-relaxed text-slate-100'
            }
          >
            {m.content || (
              <span className="inline-flex gap-1" aria-label="Pandu is thinking">
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-300 [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-300 [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-300" />
              </span>
            )}
          </div>
        ))}
        {chat.error && <p className="text-center text-xs text-red-400">{chat.error}</p>}
        {chat.messages.length === 0 && (
          <div className={`flex flex-wrap gap-2 pt-1 ${compact ? '' : 'pt-2'}`}>
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void chat.send(s)}
                className="rounded-full border border-primary-400/40 bg-primary-500/10 px-3 py-1.5 text-xs text-primary-200 transition hover:bg-primary-500/25"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/10 p-3">
        {chat.canSpeak && (
          <button
            type="button"
            onClick={() => chat.setVoiceOn(!chat.voiceOn)}
            className="rounded-full p-2 text-slate-300 transition hover:bg-white/10"
            aria-label={chat.voiceOn ? 'Mute Pandu' : 'Unmute Pandu'}
            title={chat.voiceOn ? 'Mute Pandu' : 'Unmute Pandu'}
          >
            {chat.voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        )}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={chat.listening ? 'Listening...' : 'Ask Pandu about Tara...'}
          maxLength={1000}
          className="min-w-0 flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white placeholder:text-slate-400 focus:border-primary-400 focus:outline-none"
          aria-label="Your question"
        />
        {chat.canListen && (
          <button
            type="button"
            onClick={chat.toggleListening}
            className={`rounded-full p-2 transition ${
              chat.listening ? 'animate-pulse bg-red-500 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
            aria-label={chat.listening ? 'Stop listening' : 'Talk to Pandu'}
            title={chat.listening ? 'Stop listening' : 'Talk to Pandu'}
          >
            {chat.listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button
          type="submit"
          disabled={chat.busy || !input.trim()}
          className="rounded-full bg-primary-500 p-2 text-white transition hover:bg-primary-600 disabled:opacity-40"
          aria-label="Send"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}

function SpeechBubble({ chat, hideOnMobile }: { chat: Chat; hideOnMobile?: boolean }) {
  const last = [...chat.messages].reverse().find((m) => m.role === 'assistant')?.content;
  const text = last ?? PANDA_GREETING;
  return (
    <div className={`pointer-events-none absolute inset-x-0 top-4 z-10 justify-center px-4 ${hideOnMobile ? 'hidden sm:flex' : 'flex'}`}>
      <AnimatePresence mode="wait">
        <motion.div
          key={chat.messages.length}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          className="relative w-full max-w-md rounded-2xl bg-white px-4 py-3 text-sm leading-relaxed text-slate-800 shadow-xl"
        >
          <p className="line-clamp-4">{text || 'Hmm, let me think...'}</p>
          <span className="absolute -bottom-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 bg-white" />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

type Mode = 'closed' | 'intro' | 'agent';
const SEEN_KEY = 'pandu-welcome-seen';

/**
 * Pandu on every public page:
 * - first visit to the home page: a welcome popup with "Ask Pandu" and "Manual exploration"
 * - "Ask Pandu" opens the full panda agent (big 3D panda + chat box)
 * - "Manual exploration" closes it and shows the normal site
 * - a floating "Ask Pandu" button reopens the agent at any time
 */
export function PandaWidget() {
  const pathname = usePathname();
  const [mode, setMode] = useState<Mode>('closed');
  const [physics, setPhysics] = useState(true);
  const chat = usePandaChat();
  const { greet, stopSpeaking } = chat;
  const hidden = pathname?.startsWith('/admin');

  useEffect(() => {
    if (hidden || pathname !== '/') return;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      /* storage blocked: still show the welcome */
    }
    const t = setTimeout(() => {
      setMode('intro');
      greet(false);
    }, 600);
    return () => clearTimeout(t);
  }, [pathname, hidden, greet]);

  const explore = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
    stopSpeaking();
    setMode('closed');
  }, [stopSpeaking]);

  const askPandu = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* ignore */
    }
    setMode('agent');
    // Opened by a click, so the browser lets Pandu speak the greeting.
    greet(chat.messages.length === 0 && chat.voiceOn);
  }, [greet, chat.messages.length, chat.voiceOn]);

  useEffect(() => {
    if (mode === 'closed') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && explore();
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mode, explore]);

  if (hidden) return null;

  return (
    <>
      <AnimatePresence>
        {mode !== 'closed' && (
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-dark-300/80 p-0 backdrop-blur-md sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Pandu, Tara's AI panda"
          >
            {mode === 'intro' ? (
              <motion.div
                key="intro"
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 30, scale: 0.95 }}
                className="relative m-4 w-full max-w-xl overflow-hidden rounded-3xl border border-white/10 bg-dark-200 shadow-2xl"
              >
                <div className="relative h-[340px] bg-gradient-to-b from-primary-900/50 via-dark-100/60 to-dark-200 sm:h-[400px]">
                  <SpeechBubble chat={chat} />
                  <Panda3D brain={chat.brain} className="absolute inset-0" />
                </div>
                <div className="px-6 pb-6 pt-2 text-center">
                  <h2 className="text-2xl font-bold text-white">
                    Ask <span className="bg-gradient-to-r from-primary-400 to-purple-400 bg-clip-text text-transparent">Pandu</span> about Tara
                  </h2>
                  <p className="mt-2 text-sm text-slate-400">
                    Chat or talk with my AI panda about my experience, projects and skills, or look around on your own.
                  </p>
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:justify-center">
                    <button
                      onClick={askPandu}
                      className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary-500 to-purple-500 px-6 py-3 font-medium text-white shadow-lg transition hover:scale-105"
                    >
                      <MessageCircle size={18} />
                      Ask Pandu
                    </button>
                    <button
                      onClick={explore}
                      className="flex items-center justify-center gap-2 rounded-full border border-white/20 px-6 py-3 font-medium text-slate-200 transition hover:bg-white/10"
                    >
                      <Compass size={18} />
                      Manual exploration
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="agent"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                className="flex h-full w-full max-w-7xl flex-col overflow-hidden bg-dark-200 sm:h-[90vh] sm:rounded-3xl sm:border sm:border-white/10 sm:shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-6">
                  <p className="font-semibold text-white">
                    Pandu <span className="hidden font-normal text-slate-400 sm:inline">· Tara’s AI panda</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        chat.brain.physicsEnabled = !physics;
                        setPhysics(!physics);
                      }}
                      className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/10"
                      aria-pressed={physics}
                      title="Turn falling and bouncing reactions on or off"
                    >
                      <Hand size={14} />
                      <span className="hidden sm:inline">Physics</span> {physics ? 'on' : 'off'}
                    </button>
                    <button
                      onClick={explore}
                      className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 px-4 py-1.5 text-sm text-slate-200 transition hover:bg-white/10"
                    >
                      <Compass size={16} />
                      Manual exploration
                    </button>
                  </div>
                </div>
                <div className="grid min-h-0 flex-1 grid-rows-[42vh_1fr] lg:grid-cols-5 lg:grid-rows-1">
                  <div className="relative min-h-0 bg-gradient-to-b from-primary-900/40 via-dark-100/60 to-dark-200 lg:col-span-3">
                    <SpeechBubble chat={chat} hideOnMobile />
                    <Panda3D brain={chat.brain} className="absolute inset-0" />
                    <p className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-xs text-slate-400/80">
                      Psst, you can grab Pandu and toss Pandu around
                    </p>
                  </div>
                  <div className="min-h-0 border-t border-white/10 lg:col-span-2 lg:border-l lg:border-t-0">
                    <ChatPanel chat={chat} />
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {mode === 'closed' && (
        <button
          onClick={askPandu}
          className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-full bg-gradient-to-r from-primary-500 to-purple-500 px-5 py-3 font-medium text-white shadow-xl transition hover:scale-105"
          aria-label="Ask Pandu, Tara's AI panda"
        >
          <MessageCircle size={20} />
          Ask Pandu
        </button>
      )}
    </>
  );
}
