'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Mic, MicOff, Send, Volume2, VolumeX, X, MessageCircle } from 'lucide-react';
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

function SpeechBubble({ chat }: { chat: Chat }) {
  const last = [...chat.messages].reverse().find((m) => m.role === 'assistant')?.content;
  const text = last ?? PANDA_GREETING;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center px-4">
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

/** Big section for the home page: giant 3D panda on the left, chat on the right. */
export function PandaSection() {
  const chat = usePandaChat();
  const sectionRef = useRef<HTMLElement>(null);
  const greeted = useRef(false);
  const { greet } = chat;

  // Wave when the section scrolls into view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !greeted.current) {
          greeted.current = true;
          greet(false);
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [greet]);

  return (
    <section id="ask-pandu" ref={sectionRef} className="relative py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 md:px-8 lg:px-12">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            Meet <span className="bg-gradient-to-r from-primary-400 to-purple-400 bg-clip-text text-transparent">Pandu</span>
          </h2>
          <p className="mt-3 text-slate-400">
            My AI panda knows my resume inside out. Ask it anything, by typing or with your voice.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="relative h-[460px] overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-primary-900/40 via-dark-100/60 to-dark-200 md:h-[600px] lg:col-span-3">
            <SpeechBubble chat={chat} />
            <Panda3D signals={chat.signals} className="absolute inset-0 pt-16" />
          </div>
          <div className="h-[520px] overflow-hidden rounded-3xl border border-white/10 bg-dark-100/70 backdrop-blur md:h-[600px] lg:col-span-2">
            <ChatPanel chat={chat} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Floating panda chat for every other page. */
export function PandaWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const chat = usePandaChat();

  if (pathname === '/' || pathname?.startsWith('/admin')) return null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-dark-200 sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[680px] sm:max-h-[calc(100vh-8rem)] sm:w-[420px] sm:rounded-3xl sm:border sm:border-white/10 sm:shadow-2xl"
            role="dialog"
            aria-label="Chat with Pandu the panda"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="font-semibold text-white">Pandu · Tara’s AI panda</p>
              <button
                onClick={() => {
                  chat.stopSpeaking();
                  setOpen(false);
                }}
                className="rounded-full p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Close chat"
              >
                <X size={18} />
              </button>
            </div>
            <div className="relative h-[300px] shrink-0 bg-gradient-to-b from-primary-900/40 to-dark-200">
              <Panda3D signals={chat.signals} className="absolute inset-0" />
            </div>
            <div className="min-h-0 flex-1">
              <ChatPanel chat={chat} compact />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!open && (
        <button
          onClick={() => {
            setOpen(true);
            chat.greet(chat.messages.length === 0 && chat.voiceOn);
          }}
          className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-full bg-gradient-to-r from-primary-500 to-purple-500 px-5 py-3 font-medium text-white shadow-xl transition hover:scale-105"
          aria-label="Chat with Pandu the panda"
        >
          <MessageCircle size={20} />
          Ask my panda
        </button>
      )}
    </>
  );
}
