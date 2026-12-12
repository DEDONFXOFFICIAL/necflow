import { runAgent, type AgentEvent, type ChatTurn } from '../../../lib/nec-ai/agent';

// A Migration Brief can wait on a 30-day trace (up to about a minute) before the model writes.
export const maxDuration = 120;

const json = (data: unknown, status: number) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// Each visitor gets a few questions per window, so a public page cannot drain the AI account.
const windowMs = 10 * 60_000;
const perWindow = 15;
const seen = new Map<string, number[]>();
function allowed(visitor: string) {
  const now = Date.now();
  const recent = (seen.get(visitor) ?? []).filter(time => now - time < windowMs);
  if (recent.length >= perWindow) return false;
  recent.push(now);
  seen.set(visitor, recent);
  if (seen.size > 5_000) seen.delete(seen.keys().next().value!);
  return true;
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Nec AI only answers on NecFlow.' }, 403);
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!allowed(visitor)) return json({ error: 'You have asked a lot in a short time. Try again in a few minutes.' }, 429);

  let body: { messages?: unknown; context?: unknown; holdings?: unknown };
  try {
    const text = await request.text();
    if (text.length > 40_000) return json({ error: 'That conversation is too long. Start a new chat.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }
  if (!body || typeof body !== 'object') return json({ error: 'Invalid request.' }, 400);
  const turns = Array.isArray(body.messages) ? body.messages : [];
  const history: ChatTurn[] = turns.slice(-16).flatMap(turn => {
    if (!turn || typeof turn !== 'object') return [];
    const row = turn as { role?: unknown; text?: unknown };
    return (row.role === 'user' || row.role === 'assistant') && typeof row.text === 'string' && row.text.trim()
      ? [{ role: row.role, text: row.text.slice(0, 4_000) }] : [];
  });
  while (history.length && history[0].role !== 'user') history.shift();
  if (!history.length || history.at(-1)!.role !== 'user') return json({ error: 'Ask a question first.' }, 400);
  const context = typeof body.context === 'string' && body.context.length <= 120 ? body.context : undefined;
  // NecTrader sends the wallet's holdings (symbol, mint, USD value) so "my holdings" has a meaning.
  const holdings = Array.isArray(body.holdings) ? body.holdings.slice(0, 20).flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const row = item as { symbol?: unknown; mint?: unknown; value?: unknown };
    if (typeof row.symbol !== 'string' || typeof row.mint !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(row.mint)) return [];
    const symbol = row.symbol.replace(/[^\p{L}\p{N} ._$-]/gu, '').slice(0, 16);
    const value = typeof row.value === 'number' && Number.isFinite(row.value) && row.value >= 0 ? ` ~$${row.value.toFixed(2)}` : '';
    return [`${symbol} (${row.mint})${value}`];
  }).join('; ') : '';

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: AgentEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      try {
        await runAgent(history, context, emit, holdings || undefined);
      } catch {
        emit({ type: 'error', text: 'Nec AI hit a problem answering that. Try again.' });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}
