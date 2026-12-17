import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { PANDA_SYSTEM_PROMPT } from '@/lib/resume';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MODEL = 'claude-opus-5-5';
const MAX_TURNS = 20;
const MAX_CHARS_PER_MESSAGE = 1000;

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(MAX_CHARS_PER_MESSAGE * 4),
      }),
    )
    .min(1)
    .max(MAX_TURNS * 2),
});

// Simple per-IP rate limit (per server instance). Good enough to stop casual abuse
// of the API key; swap for Upstash/Redis if the site gets heavy traffic.
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 12;
const hits = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_REQUESTS_PER_WINDOW;
}

/** Read the key at request time, tolerating stray quotes/whitespace pasted into the dashboard. */
function getApiKey(): string | undefined {
  const raw = process.env.ANTHROPIC_API_KEY ?? process.env.CLAUDE_API_KEY;
  const key = raw?.trim().replace(/^['"]|['"]$/g, '');
  return key || undefined;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic({ apiKey: getApiKey() });
  return client;
}

export async function POST(req: Request) {
  if (!getApiKey()) {
    // Log the real reason for the site owner; visitors only see a friendly message.
    console.error('Panda chat: ANTHROPIC_API_KEY is missing in this deployment environment.');
    return new Response("I'm taking a quick bamboo break right now. Please try again in a little while!", {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(ip)) {
    return Response.json(
      { error: 'Whoa, too many questions at once! Give me a minute to munch some bamboo.' },
      { status: 429 },
    );
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Keep the most recent turns, make sure the conversation starts with a user turn,
  // and cap the visitor's own messages.
  let history = parsed.messages.slice(-MAX_TURNS * 2);
  while (history.length && history[0].role !== 'user') history = history.slice(1);
  if (!history.length || history[history.length - 1].role !== 'user') {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const messages: Anthropic.MessageParam[] = history.map((m) => ({
    role: m.role,
    content: m.role === 'user' ? m.content.slice(0, MAX_CHARS_PER_MESSAGE) : m.content,
  }));

  const stream = getClient().beta.messages.stream({
    model: MODEL,
    max_tokens: 1024, // spoken chat replies are short by design
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' }, // fast, conversational answers
    system: [
      { type: 'text', text: PANDA_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ],
    messages,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === 'refusal') {
          controller.enqueue(
            encoder.encode("Hmm, I can't help with that one. Ask me about Tara's work instead!"),
          );
        }
      } catch (error) {
        if (error instanceof Anthropic.RateLimitError) {
          console.error('Panda chat rate limited by Claude API');
        } else if (error instanceof Anthropic.APIError) {
          console.error(`Panda chat API error ${error.status}:`, error.message);
        } else {
          console.error('Panda chat error:', error);
        }
        controller.enqueue(
          encoder.encode(' Oops, my bamboo connection dropped. Could you ask that again?'),
        );
      } finally {
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    },
  });
}

/** Health check for the site owner: shows whether the key is visible to this deployment. */
export async function GET() {
  return Response.json({ status: getApiKey() ? 'ready' : 'not_configured' });
}
