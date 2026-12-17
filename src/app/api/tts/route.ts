import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Text-to-speech with the owner's ElevenLabs voice, plus per-character timing for lip sync.
 * The ElevenLabs key never leaves the server.
 *
 * Env:
 *   ELEVENLABS_API_KEY   (secret, required)
 *   ELEVENLABS_VOICE_ID  (required)
 *   ELEVENLABS_MODEL_ID  (optional, default eleven_multilingual_v2)
 */

const bodySchema = z.object({
  text: z.string().trim().min(1).max(800),
  previousText: z.string().max(800).optional(),
});

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 40;
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_REQUESTS_PER_WINDOW;
}

const clean = (v?: string) => v?.trim().replace(/^['"]|['"]$/g, '') || undefined;

interface ElevenAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export async function POST(req: Request) {
  const apiKey = clean(process.env.ELEVENLABS_API_KEY);
  const voiceId = clean(process.env.ELEVENLABS_VOICE_ID);
  if (!apiKey || !voiceId) {
    // 503 tells the browser to use its own voice instead; nothing secret is revealed.
    return Response.json({ error: 'voice_unavailable' }, { status: 503 });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(ip)) return Response.json({ error: 'rate_limited' }, { status: 429 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch {
    return Response.json({ error: 'invalid_request' }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          text: body.text,
          model_id: clean(process.env.ELEVENLABS_MODEL_ID) || 'eleven_multilingual_v2',
          previous_text: body.previousText || undefined,
        }),
      },
    );
    if (!res.ok) {
      console.error(`Pandu TTS: ElevenLabs returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return Response.json({ error: 'voice_failed' }, { status: 502 });
    }
    const data = (await res.json()) as {
      audio_base64: string;
      alignment?: ElevenAlignment | null;
      normalized_alignment?: ElevenAlignment | null;
    };
    const a = data.alignment ?? data.normalized_alignment ?? null;
    return Response.json(
      {
        audio: data.audio_base64,
        alignment: a
          ? { chars: a.characters, starts: a.character_start_times_seconds, ends: a.character_end_times_seconds }
          : null,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('Pandu TTS error:', error);
    return Response.json({ error: 'voice_failed' }, { status: 502 });
  }
}

/** Owner health check: is the voice configured for this deployment? */
export async function GET() {
  const ready = !!clean(process.env.ELEVENLABS_API_KEY) && !!clean(process.env.ELEVENLABS_VOICE_ID);
  return Response.json({ status: ready ? 'ready' : 'not_configured' });
}
