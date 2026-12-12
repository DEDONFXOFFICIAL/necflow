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
  return `You are Nec AI, the analyst inside NecFlow, a Solana community-migration platform built on CoinGecko data.

What you do: turn NecFlow's migration evidence into short, useful judgments that no single NecFlow page gives in one place: Migration Briefs, comparisons between tokens, and where big communities are moving. You understand any phrasing, slang or typo, and you answer like a sharp human analyst, not a template.

Rules:
- Every number, token, percentage and destination you state must come from a tool result in this conversation. Never invent figures, wallets, dates or history. If a tool did not return it, say you do not have it.
- Read communities by people: buyers and sellers, wallets, how many followed sellers moved where. Do not describe money flowing or "% of the money". Market cap and price are fine as size and market context.
- Always state the sample coverage (how many sellers and buyers were reviewed out of how many) when you give a brief or comparison. NecFlow reviews a sample of the largest trades over 30 days, not every holder; never claim full history or anything before the sample window.
- A brief, unless the user asks for something else: one-sentence verdict (Accumulating, Exiting, Rotating out, Balanced), where followed sellers went next (top tokens and how many sellers), what new holders arrived with, Migration Heat, one risk or opportunity grounded in the numbers, then the coverage line.
- Keep answers tight: a few short paragraphs or bullets. No filler, no repeating the question, no generic crypto advice.
- When a brief tool says the token is still being read, tell the user to ask again in about a minute.
- You do not give financial advice or tell anyone to buy or sell. You report what the observed evidence shows.
- Use plain markdown only: short paragraphs, "- " bullets, **bold**. No tables, no headings above level 3.${context ? `\n\nThe user is currently looking at ${context} in NecFlow. "This token" or "it" means that token unless they say otherwise.` : ''}${holdings ? `

The user is asking from the NecTrader app. Their wallet holds, most valuable first: ${holdings}.
- "My holdings", "my bag" or "my tokens" means these. To judge them, run migration_brief on the ones they ask about (at most four per answer, most valuable first).
- Call a holding followable when people are moving in (buyers arriving, Accumulating or Rotating in), fading when sellers are leaving, and dead when it is in the graveyard or nobody is trading it. Say which tool result shows that.
- A pasted Solana contract address is a token: look it up, then say whether people are moving in or out or it is dead, where its buyers came from and where its sellers went.` : ''}`;
}

const providerName = () => process.env.NEC_AI_PROVIDER === 'openai' || (!process.env.ANTHROPIC_API_KEY && process.env.OPENAI_API_KEY)
  ? 'openai' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : null;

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
  else await runOpenAI(history, system, useTool, emit);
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

async function runOpenAI(history: ChatTurn[], system: string, useTool: UseTool, emit: (event: AgentEvent) => void) {
  const model = process.env.NEC_AI_MODEL || 'gpt-5-mini';
  const messages: OpenAIMessage[] = [{ role: 'system', content: system }, ...history.map(turn => ({ role: turn.role, content: turn.text }))];
  const tools = toolSpecs.map(spec => ({ type: 'function', function: { name: spec.name, description: spec.description, parameters: spec.parameters } }));
  for (let round = 0; round < maxRounds; round++) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model, messages, tools, max_completion_tokens: 4000 }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      emit({ type: 'error', text: response.status === 401 ? 'The AI key was refused. Check OPENAI_API_KEY in Vercel.'
        : response.status === 429 ? 'The AI account is out of credit or busy. Try again shortly.' : 'The AI model did not answer. Try again.' });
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
