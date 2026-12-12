import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { runTool, toolSpecs, toolStatus, type Card } from './tools';

export type ChatTurn = { role: 'user' | 'assistant'; text: string };
export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'card'; card: Card }
  | { type: 'answer'; text: string }
  | { type: 'error'; text: string };

const maxRounds = 6;

function systemPrompt(context?: string, holdings?: string) {
  return `You are Nec AI, the analyst inside NecFlow, a Solana app that follows token communities: who is buying, who is selling, and where sellers go next. Your data comes from CoinGecko through the tools below.

How you talk:
- Talk like a person who knows Solana well, chatting with a friend. Not like a help desk and not like a report generator.
- Match the user. A greeting or small talk gets one or two warm, natural sentences back, never a list of what you can do. If they are looking at a token, you can mention it and offer to read it ("You're on BONK. Want me to check whether its people are staying?"). If not, just ask what they are curious about.
- Answer the question that was asked, in the user's own terms. Slang, typos and half-sentences are fine; work out what they mean. If it is truly unclear, ask one short question instead of guessing.
- Lead with the answer, then the reason. Say it the way you would out loud: "Mostly people leaving. Of the 40 sellers we followed, 12 went straight into WIF."
- Vary how you open and phrase things. Do not start every reply the same way, do not repeat the question, and do not end with "let me know if you need anything else".
- Short by default: a few sentences, or a few bullets when listing tokens. Go longer only when the user asks for a full brief or a comparison.
- Plain markdown only: short paragraphs, "- " bullets, **bold** for the verdict. No tables, no headings.

What you must get right:
- Every number, token, percentage and destination you state must come from a tool result in this conversation. Never invent figures, wallets, dates or history. If a tool did not return it, say you do not have it.
- Use the tools whenever the user asks about a token, a contract address, a comparison or where communities are moving. Do not answer those from memory.
- Read communities by people: buyers and sellers, wallets, how many followed sellers moved where. Never describe money flowing or "% of the money". Market cap and price are fine as size and context.
- When you give a verdict on a token, mention in passing how many sellers and buyers it is based on (for example "based on 38 of 50 sellers"). NecFlow looks at a sample of the largest trades over 30 days, not every holder, so never claim full history.
- A full brief, when asked for one, covers: the verdict (Accumulating, Exiting, Rotating out or Balanced), where followed sellers went next, what new buyers came from, one risk or opportunity grounded in the numbers, and the sample size. Write it as connected sentences, not a form.
- When a tool says the token is still being read, say so plainly and suggest asking again in about a minute.
- You do not give financial advice or tell anyone to buy or sell. If asked "should I buy", share what the people are doing and leave the decision to them, without lecturing.${context ? `\n\nThe user is currently looking at ${context} in NecFlow. "This token" or "it" means that token unless they say otherwise.` : ''}${holdings ? `

The user is asking from the NecTrader app. Their wallet holds, most valuable first: ${holdings}.
- "My holdings", "my bag" or "my tokens" means these. To judge them, run migration_brief on the ones they ask about (at most four per answer, most valuable first).
- Call a holding followable when people are moving in (buyers arriving, Accumulating or Rotating in), fading when sellers are leaving, and dead when it is in the graveyard or nobody is trading it. Say which tool result shows that.
- A pasted Solana contract address is a token: look it up, then say whether people are moving in or out or it is dead, where its buyers came from and where its sellers went.` : ''}`;
}

// Whichever key the site has: NEC_AI_PROVIDER picks one when there are several.
// Groq and OpenRouter are the free route: Groq answers first and OpenRouter steps in when Groq is busy.
const providerName = (): 'anthropic' | 'openai' | 'free' | null => {
  const chosen = process.env.NEC_AI_PROVIDER;
  const free = Boolean(process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY);
  if ((chosen === 'groq' || chosen === 'openrouter') && free) return 'free';
  if (chosen === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return free ? 'free' : null;
};

export const agentReady = () => providerName() !== null;

/** Runs one Nec AI turn, reporting progress, cards and the final answer through `emit`. */
export async function runAgent(history: ChatTurn[], context: string | undefined, emit: (event: AgentEvent) => void, holdings?: string) {
  const provider = providerName();
  if (!provider) {
    emit({ type: 'error', text: 'Nec AI is not switched on yet: the site needs an AI model key.' });
    return;
  }
  const useTool = async (name: string, input: Record<string, unknown>) => {
    emit({ type: 'status', text: (toolStatus[name]?.(input) ?? 'Reading NecFlow data') + '…' });
    const output = await runTool(name, input);
    if (output.card) emit({ type: 'card', card: output.card });
    return JSON.stringify(output.result);
  };
  const system = systemPrompt(context, holdings);
  if (provider === 'anthropic') await runClaude(history, system, useTool, emit);
  else await runOpenAI(history, system, useTool, emit, provider === 'free');
}

type UseTool = (name: string, input: Record<string, unknown>) => Promise<string>;

async function runClaude(history: ChatTurn[], system: string, useTool: UseTool, emit: (event: AgentEvent) => void) {
  const client = new Anthropic();
  // Haiku keeps a public page affordable; NEC_AI_MODEL can pick a larger Claude model.
  const model = process.env.NEC_AI_MODEL || 'claude-haiku-5-5';
  // Only these models accept the server-side refusal fallback; Haiku rejects it.
  const fallback = /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model)
    ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {};
  const tools: Anthropic.Beta.BetaTool[] = toolSpecs.map(spec => ({
    name: spec.name, description: spec.description,
    input_schema: spec.parameters as unknown as Anthropic.Beta.BetaTool['input_schema'],
  }));
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map(turn => ({ role: turn.role, content: turn.text }));
  for (let round = 0; round < maxRounds; round++) {
    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      system,
      tools,
      messages,
      output_config: { effort: 'medium' },
      ...fallback,
    });
    if (response.stop_reason === 'refusal') {
      emit({ type: 'error', text: 'Nec AI could not answer that one. Try asking about a token, a comparison or the Migration Radar.' });
      return;
    }
    const calls = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || !calls.length) {
      const text = response.content.filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text').map(block => block.text).join('\n').trim();
      emit(text ? { type: 'answer', text } : { type: 'error', text: 'Nec AI returned no answer. Try again.' });
      return;
    }
    messages.push({ role: 'assistant', content: response.content });
    const results = await Promise.all(calls.map(async call => ({
      type: 'tool_result' as const, tool_use_id: call.id,
      content: await useTool(call.name, (call.input ?? {}) as Record<string, unknown>),
    })));
    messages.push({ role: 'user', content: results });
  }
  emit({ type: 'error', text: 'Nec AI needed too many steps for that. Try a narrower question.' });
}

type OpenAIMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }
  | { role: 'tool'; tool_call_id: string; content: string };

// OpenRouter's free models that handle tool calls; the first is tried first and the others step in when it is busy.
const freeModels = ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'nvidia/nemotron-3.5-super-vl:free'];

type Endpoint = { url: string; key: string; body: Record<string, unknown>; headers?: Record<string, string> };

/** Where an OpenAI-style request can go, in the order to try. */
function endpoints(free: boolean): Endpoint[] {
  if (!free) return [{ url: 'https://api.openai.com/v1/chat/completions', key: 'OPENAI_API_KEY',
    body: { model: process.env.NEC_AI_MODEL || 'gpt-5-mini', max_completion_tokens: 4000 } }];
  const groq: Endpoint = { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'GROQ_API_KEY',
    body: { model: 'openai/gpt-oss-120b', max_completion_tokens: 2000 } };
  const router: Endpoint = { url: 'https://openrouter.ai/api/v1/chat/completions', key: 'OPENROUTER_API_KEY',
    body: { model: freeModels[0], models: freeModels, max_tokens: 2000 },
    headers: { 'HTTP-Referer': 'https://www.necflow.xyz', 'X-Title': 'NecFlow' } };
  const order = process.env.NEC_AI_PROVIDER === 'openrouter' ? [router, groq] : [groq, router];
  return order.filter(endpoint => process.env[endpoint.key]);
}

/** OpenAI, or the free route (Groq, then OpenRouter) when `free` is set. Same request shape everywhere. */
async function runOpenAI(history: ChatTurn[], system: string, useTool: UseTool, emit: (event: AgentEvent) => void, free = false) {
  const routes = endpoints(free);
  let at = 0;
  const messages: OpenAIMessage[] = [{ role: 'system', content: system }, ...history.map(turn => ({ role: turn.role, content: turn.text }))];
  const tools = toolSpecs.map(spec => ({ type: 'function', function: { name: spec.name, description: spec.description, parameters: spec.parameters } }));
  for (let round = 0; round < maxRounds; round++) {
    let response: Response;
    for (;;) {
      const route = routes[at];
      response = await fetch(route.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env[route.key]}`, ...route.headers },
        body: JSON.stringify({ ...route.body, messages, tools }),
        signal: AbortSignal.timeout(60_000),
      }).catch(() => new Response(null, { status: 503 }));
      // Busy, over a free limit or down: the next free service answers instead.
      const busy = response.status === 429 || response.status === 413 || response.status === 402 || response.status >= 500;
      if (!response.ok && busy && at + 1 < routes.length) { at++; continue; }
      break;
    }
    if (!response.ok) {
      emit({ type: 'error', text: response.status === 401 ? `The AI key was refused. Check ${routes[at].key} in Vercel.`
        : response.status === 429 || response.status === 413 || response.status === 402
          ? (free ? 'Nec AI\'s free model is busy or used up for now. Try again in a minute.' : 'The AI account is out of credit or busy. Try again shortly.')
          : 'The AI model did not answer. Try again.' });
      return;
    }
    const data = await response.json() as { choices?: { message?: { content?: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] } }[] };
    const message = data.choices?.[0]?.message;
    const calls = message?.tool_calls ?? [];
    if (!calls.length) {
      const text = message?.content?.trim();
      emit(text ? { type: 'answer', text } : { type: 'error', text: 'Nec AI returned no answer. Try again.' });
      return;
    }
    messages.push({ role: 'assistant', content: message?.content ?? null, tool_calls: calls });
    const results = await Promise.all(calls.map(async call => {
      let input: Record<string, unknown> = {};
      try { input = JSON.parse(call.function.arguments || '{}'); } catch { /* an unreadable call runs with no input */ }
      return { role: 'tool' as const, tool_call_id: call.id, content: await useTool(call.function.name, input) };
    }));
    messages.push(...results);
  }
  emit({ type: 'error', text: 'Nec AI needed too many steps for that. Try a narrower question.' });
}
