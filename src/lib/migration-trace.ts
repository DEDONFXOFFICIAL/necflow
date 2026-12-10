import 'server-only';
import { getMigrationPoolSample, getMigrationRangeSample, getTraceWalletTrades, getTracePurchasePrices, getTokenMetadata, getTraceTopHolders, getTraceWalletActivity, getTraceWalletPnl, MarketProblem } from './coingecko';
import { hasHeliusKey, heliusReason, heliusRpc, missingHelius, swapLegs, transfers, walletHistory, walletSolConversions, type EnhancedTransaction } from './helius';
import { isMint } from './market-types';
import { solMint } from './swap-types';
import { bridgeLabels, exchangeLabels, retained, traceAsset, unresolved, unwrapSol, walletTransfer, wrapSol } from './trace-labels';
import { migrationHeat, traceCacheSeconds, traceFollowDays, traceHistoryHours, traceRangeCacheSeconds, traceRangeDays, traceRangeHistoryHours, traceWindowHours, type HolderSnapshot, type LaterBuy, type MigrationTrace, type ReviewedSell, type SampleTrade, type TraceAsset, type TraceCoverage, type TraceDepth, type TraceRoute, type TraceSlice, type TraceWindow, type WalletPnlSignal, traceWalletsPerSide } from './trace-types';

const hourMs = 3_600_000;
const walletsPerSide = 8;
const maxCachedTokens = 96;

function cached<T>(load: (key: string) => Promise<T>, seconds = traceCacheSeconds) {
  const entries = new Map<string, { expires: number; result: Promise<T> }>();
  return (key: string) => {
    const entry = entries.get(key);
    if (entry && entry.expires > Date.now()) return entry.result;
    // A bounded cache also deduplicates concurrent requests in this instance.
    entries.delete(key);
    if (entries.size >= maxCachedTokens) entries.delete(entries.keys().next().value!);
    const result = load(key).catch(error => {
      if (entries.get(key)?.result === result) entries.delete(key);
      throw error;
    });
    entries.set(key, { expires: Date.now() + seconds * 1000, result });
    return result;
  };
}

function withinBudget<T>(work: Promise<T>, budget: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(budget.reason);
    budget.addEventListener('abort', abort, { once: true });
    void work.then(resolve, reject).finally(() => budget.removeEventListener('abort', abort));
    if (budget.aborted) abort();
  });
}

async function concurrent<T, R>(items: T[], run: (item: T) => Promise<R>, workers = 4) {
  const results: R[] = [];
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, async () => {
    while (index < items.length) {
      const next = index++;
      results[next] = await run(items[next]);
    }
  }));
  return results;
}

type WalletTrade = SampleTrade & { wallet: string; usd: number };

type InternalBuy = LaterBuy & { wallet: string; signature: string };
const emptyCoverage = (): TraceCoverage => ({ trades: 0, wallets: 0, attempted: 0, matched: 0, sampleUsd: 0, matchedUsd: 0, unpriced: 0, historyWallets: 0, historyUsd: 0 });

function sideSample(trades: SampleTrade[], side: 'buy' | 'sell', limit = walletsPerSide) {
  const rows = trades.filter(trade => trade.side === side);
  const wallets = new Map<string, { total: number; trades: number; largest?: WalletTrade }>();
  const signatures = new Set<string>();
  for (const trade of rows) {
    if (!trade.wallet) continue;
    const { wallet, usd } = trade;
    const entry = wallets.get(wallet) ?? { total: 0, trades: 0 };
    entry.trades++;
    if (usd !== null) {
      entry.total += usd;
      if (!entry.largest || usd > entry.largest.usd) entry.largest = { ...trade, wallet, usd };
    }
    wallets.set(wallet, entry);
  }
  const ranked = [...wallets.entries()].sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]));
  const selected: WalletTrade[] = [];
  for (const [, { largest }] of ranked) {
    if (selected.length === limit) break;
    if (!largest || signatures.has(largest.signature)) continue;
    signatures.add(largest.signature);
    selected.push(largest);
  }
  return { selected, ranked, summary: { ...emptyCoverage(), trades: rows.length, wallets: wallets.size,
    sampleUsd: rows.reduce((sum, row) => sum + (row.usd ?? 0), 0), unpriced: rows.filter(row => row.usd === null).length } };
}

// Picks the largest trade per wallet from each time slice in turn, so a 30-day review
// is not dominated by one busy day.
function spreadSample(trades: SampleTrade[], side: 'buy' | 'sell', since: number, until: number, slices: number, limit: number) {
  const whole = sideSample(trades, side, Infinity);
  const width = Math.max(1, (until - since) / slices);
  const bySlice = Array.from({ length: slices }, (_, slice) => sideSample(trades.filter(trade =>
    Math.min(slices - 1, Math.max(0, Math.floor((trade.at - since) / width))) === slice), side, Infinity).selected);
  const selected: WalletTrade[] = [];
  const wallets = new Set<string>();
  for (let round = 0; selected.length < limit && bySlice.some(list => list.length > round); round++) {
    for (let slice = slices - 1; slice >= 0 && selected.length < limit; slice--) {
      const trade = bySlice[slice].slice(round).find(row => !wallets.has(row.wallet));
      if (!trade) continue;
      wallets.add(trade.wallet);
      selected.push(trade);
    }
  }
  return { ...whole, selected };
}

function sliceTrend(trades: SampleTrade[], since: number, until: number, slices: number): TraceSlice[] {
  const width = Math.max(1, (until - since) / slices);
  const rows = Array.from({ length: slices }, (_, index) => ({ start: since + width * index, end: since + width * (index + 1),
    buyUsd: 0, sellUsd: 0, buys: 0, sells: 0 }));
  for (const trade of trades) {
    const row = rows[Math.min(slices - 1, Math.max(0, Math.floor((trade.at - since) / width)))];
    if (trade.side === 'buy') { row.buys++; row.buyUsd += trade.usd ?? 0; } else { row.sells++; row.sellUsd += trade.usd ?? 0; }
  }
  return rows;
}

function venue(tx: EnhancedTransaction, counterparties: string[]) {
  const exchanges = new Set(counterparties.map(address => exchangeLabels.get(address)));
  if (exchanges.size === 1 && exchanges.has(undefined) === false) return [...exchanges][0];
  const programs = tx.instructions?.flatMap(ix => [ix.programId, ...(ix.innerInstructions ?? []).map(inner => inner.programId)]) ?? [];
  return programs.map(program => program && bridgeLabels.get(program)).find((asset): asset is TraceAsset => !!asset);
}

function route(trade: WalletTrade, asset: TraceAsset, tx?: EnhancedTransaction, usd = trade.usd, via?: TraceRoute['via']): TraceRoute {
  const phase = asset.group === 'unresolved' || asset.group === 'retained' ? asset.group : tx ? 'history' : 'pool';
  return { asset, usd, at: tx ? tx.timestamp * 1000 : trade.at, source: tx ? tx.provider ?? 'Helius' : 'CoinGecko', phase, via };
}

function paymentAsset(mint: string): TraceAsset {
  const asset = traceAsset(mint);
  return { ...asset, id: `payment-${mint}` };
}

function addressTransfer(tx: EnhancedTransaction, addresses: string[]) {
  return tx.type === 'TRANSFER' && addresses.length > 0 && addresses.every(isMint) ? walletTransfer : undefined;
}

function funding(trade: WalletTrade, mint: string, input: { mint: string; amount: number }, history: EnhancedTransaction[]) {
  for (const tx of history) {
    if (input.mint === solMint && tx.solConversion) {
      if (tx.solConversion.type === 'wrap' && tx.solConversion.amount >= input.amount)
        return route(trade, wrapSol, tx);
      break;
    }
    const received = transfers(tx, trade.wallet).filter(move => move.mint === input.mint);
    if (!received.length) continue;
    const sends = received.some(move => move.from === trade.wallet);
    if (sends || received.reduce((sum, move) => sum + move.amount, 0) < input.amount) break;
    const source = venue(tx, received.map(move => move.from));
    if (source) return route(trade, source, tx);
    const exchange = swapLegs(tx, trade.wallet);
    if (exchange?.output.mint === input.mint && exchange.output.amount >= input.amount) {
      // Money from an earlier sale of this same token is a recycled position, not outside capital: count it by the payment asset.
      if (exchange.input.mint === mint) return route(trade, paymentAsset(input.mint));
      return route(trade, traceAsset(exchange.input.mint), tx, trade.usd, 'swap');
    }
    const transfer = addressTransfer(tx, received.map(move => move.from));
    if (transfer) return route(trade, transfer, tx);
    break;
  }
  return route(trade, paymentAsset(input.mint));
}

function afterSale(trade: WalletTrade, mint: string, output: { mint: string; amount: number }, history: EnhancedTransaction[], complete: boolean, historySource: 'CoinGecko' | 'Helius') {
  const received = traceAsset(output.mint);
  const routes: TraceRoute[] = [];
  const later: InternalBuy[] = [];
  let touched = false;
  for (const tx of history) {
    const movements = transfers(tx, trade.wallet).filter(move => move.mint === output.mint);
    const debits = movements.filter(move => move.from === trade.wallet);
    const swap = swapLegs(tx, trade.wallet);
    const spendsPayoutAsset = swap?.input.mint === output.mint;
    // Only a buy paid with the payout asset follows the sale's money; a further sale of the token is not a buy.
    if (swap && spendsPayoutAsset && swap.output.mint !== mint && !later.length) {
      const priced = tx.pricedLegs?.filter(leg => leg.from === swap.input.mint && leg.to === swap.output.mint
        && Math.abs(leg.amount - swap.output.amount) <= swap.output.amount * 0.000001);
      later.push({ asset: traceAsset(swap.output.mint), paidWith: traceAsset(swap.input.mint), payoutAsset: received, amount: swap.output.amount,
        observedUsd: priced?.length === 1 ? priced[0].usd : null, matchesPayoutAsset: spendsPayoutAsset,
        wallet: trade.wallet, signature: tx.signature, afterHours: (tx.timestamp * 1000 - trade.at) / hourMs,
        source: tx.provider ?? 'Helius', at: tx.timestamp * 1000 });
    }
    const unwrap = output.mint === solMint && tx.solConversion?.type === 'unwrap' ? tx.solConversion.amount : 0;
    if (!touched && (debits.length || unwrap) && !swap) {
      const recipients = debits.map(move => move.to);
      const destination = unwrap ? unwrapSol : venue(tx, recipients) ?? addressTransfer(tx, recipients) ?? unresolved;
      const amount = trade.usd * Math.min(1, (unwrap || debits.reduce((sum, move) => sum + move.amount, 0)) / output.amount);
      if (amount > 0) routes.push(route(trade, destination, tx, amount));
    }
    if (movements.length || spendsPayoutAsset || (output.mint === solMint && tx.solConversion)) touched = true;
  }
  const remainder = trade.usd - routes.reduce((sum, item) => sum + item.usd, 0);
  if (remainder > 0 && !touched && complete) {
    const kept = route(trade, { ...retained, id: `retained-${received.id}`, label: `${received.label} retained in window` }, undefined, remainder);
    // The phase stays "retained"; the asset keeps the payout's group so the map buckets it with SOL or stablecoins.
    routes.push({ ...kept, asset: { ...kept.asset, group: received.group }, source: historySource });
  } else if (remainder > 0) routes.push(route(trade, received, undefined, remainder));
  return { routes, later };
}

type GeckoActivity = NonNullable<Awaited<ReturnType<typeof getTraceWalletActivity>>>;

function geckoTransactions(activity: GeckoActivity, wallet: string) {
  const transactions = new Map<string, EnhancedTransaction>();
  const seen = new Set<string>();
  for (const trade of activity.trades) {
    const time = Date.parse(trade.block_timestamp);
    if (seen.has(trade.id) || trade.tx_from_address !== wallet || !isMint(trade.pool_address) || !Number.isFinite(time)) continue;
    seen.add(trade.id);
    const tx = transactions.get(trade.tx_hash) ?? { signature: trade.tx_hash, timestamp: Math.floor(time / 1000),
      type: 'SWAP', provider: 'CoinGecko', tokenTransfers: [] };
    tx.tokenTransfers!.push(
      { mint: trade.from_token_address, tokenAmount: Number(trade.from_token_amount), fromUserAccount: wallet, toUserAccount: trade.pool_address },
      { mint: trade.to_token_address, tokenAmount: Number(trade.to_token_amount), fromUserAccount: trade.pool_address, toUserAccount: wallet },
    );
    const usd = Number(trade.volume_in_usd);
    const amount = Number(trade.to_token_amount);
    if (Number.isFinite(usd) && usd > 0 && Number.isFinite(amount) && amount > 0) {
      (tx.pricedLegs ??= []).push({ from: trade.from_token_address, to: trade.to_token_address, amount, usd });
    }
    transactions.set(trade.tx_hash, tx);
  }
  for (const transfer of activity.transfers) {
    const time = Date.parse(transfer.block_timestamp);
    const existing = transactions.get(transfer.tx_hash);
    if (seen.has(transfer.id) || existing?.type === 'SWAP' || !Number.isFinite(time) || (transfer.from_address !== wallet && transfer.to_address !== wallet)) continue;
    seen.add(transfer.id);
    const tx = existing ?? { signature: transfer.tx_hash, timestamp: Math.floor(time / 1000), type: 'TRANSFER',
      provider: 'CoinGecko', tokenTransfers: [] };
    tx.tokenTransfers!.push({ mint: transfer.token_address,
      tokenAmount: Number(transfer.amount ?? (Number(transfer.amount_raw) / 10 ** transfer.decimals)),
      fromUserAccount: transfer.from_address, toUserAccount: transfer.to_address });
    transactions.set(transfer.tx_hash, tx);
  }
  return [...transactions.values()];
}

type FollowResult = { buy?: InternalBuy; capped: boolean };

// Finds a seller's first buy paid with the payout asset between two times. When a page is full, the earlier
// half is searched first so the earliest buy is not missed; the depth keeps the calls bounded.
async function firstLaterBuy(trade: WalletTrade, mint: string, payout: TraceAsset, from: number, to: number,
  budget: AbortSignal, depth = 0): Promise<FollowResult | null> {
  if (budget.aborted || to <= from) return { capped: false };
  const page = await withinBudget(getTraceWalletTrades(trade.wallet, from, to), budget).catch(() => null);
  if (!page) return null;
  if (page.capped && depth < 2) {
    const middle = from + (to - from) / 2;
    const early = await firstLaterBuy(trade, mint, payout, from, middle, budget, depth + 1);
    if (early?.buy || !early) return early;
    const late = await firstLaterBuy(trade, mint, payout, middle, to, budget, depth + 1);
    return late && { ...late, capped: late.capped || early.capped };
  }
  const candidates = page.trades.flatMap(row => {
    const at = Date.parse(row.block_timestamp);
    const amount = Number(row.to_token_amount);
    if (row.tx_from_address !== trade.wallet || !Number.isFinite(at) || at <= trade.at || !isMint(row.to_token_address)
      || row.from_token_address !== payout.mint || row.to_token_address === mint
      || row.to_token_address === row.from_token_address || !(amount > 0)) return [];
    return [{ row, at, amount }];
  }).sort((a, b) => a.at - b.at);
  const first = candidates[0];
  if (!first) return { capped: page.capped };
  const usd = Number(first.row.volume_in_usd);
  return { capped: page.capped, buy: {
    asset: traceAsset(first.row.to_token_address), paidWith: traceAsset(first.row.from_token_address), payoutAsset: payout,
    amount: first.amount, observedUsd: Number.isFinite(usd) && usd > 0 ? usd : null,
    matchesPayoutAsset: first.row.from_token_address === payout.mint, wallet: trade.wallet, signature: first.row.tx_hash,
    source: 'CoinGecko', at: first.at, afterHours: (first.at - trade.at) / hourMs } };
}

async function checkTrade(trade: WalletTrade, mint: string, asOf: number, budget: AbortSignal, historyMs: number, perPage: number): Promise<{
  capped?: boolean; reason?: string; routes?: TraceRoute[]; later?: InternalBuy[]; providers?: MigrationTrace['historySources'];
  followed?: boolean; followCapped?: boolean; skipped?: boolean;
}> {
  // Out of time: leave the wallet out of the review rather than counting it as checked.
  if (budget.aborted) return { skipped: true };
  const buy = trade.side === 'buy';
  const payment = buy ? trade.fromMint : trade.toMint;
  const amount = buy ? trade.fromAmount : trade.toAmount;
  const baseline = { routes: [route(trade, payment ? buy ? paymentAsset(payment) : traceAsset(payment) : unresolved)] };
  if (!payment || amount === null || amount <= 0) return baseline;
  const from = buy ? trade.at - historyMs : trade.at;
  const to = buy ? trade.at : Math.min(trade.at + historyMs, asOf);
  const gecko = await withinBudget(getTraceWalletActivity(trade.wallet, from, to, payment, perPage), budget).catch(() => null);
  const providers: MigrationTrace['historySources'] = gecko ? ['CoinGecko'] : [];
  let history = gecko ? geckoTransactions(gecko, trade.wallet) : [];
  let capped = Boolean(gecko?.capped);
  let complete = gecko?.complete ?? false;
  const relevant = { mint: payment, amount };
  let reason: string | undefined;

  const merge = (transactions: EnhancedTransaction[]) => {
    const bySignature = new Map(history.map(tx => [tx.signature, tx]));
    for (const tx of transactions) {
      if (bySignature.get(tx.signature)?.type !== 'SWAP') bySignature.set(tx.signature, tx);
    }
    history = [...bySignature.values()];
  };

  try {
    if (!complete && hasHeliusKey() && !budget.aborted) {
      const [alternative, conversions] = await Promise.allSettled([
        walletHistory(trade.wallet, from, to, !buy, budget),
        payment === solMint ? walletSolConversions(trade.wallet, from, to, !buy, budget) : Promise.resolve([]),
      ]);
      const anchor = alternative.status === 'fulfilled' && alternative.value.transactions.find(tx => tx.signature === trade.signature);
      const swap = anchor && swapLegs(anchor, trade.wallet, true);
      if (alternative.status === 'fulfilled' && swap && (buy ? swap.output.mint : swap.input.mint) === mint
        && (buy ? swap.input.mint : swap.output.mint) === payment) {
        merge(alternative.value.transactions);
        capped = alternative.value.capped;
        complete = !capped;
        providers.push('Helius');
      }
      if (conversions.status === 'fulfilled' && conversions.value.length) {
        const bySignature = new Map(history.map(tx => [tx.signature, tx]));
        for (const conversion of conversions.value) {
          const match = bySignature.get(conversion.signature);
          if (!match) bySignature.set(conversion.signature, conversion);
          else if (match.type !== 'SWAP' && !match.events?.swap)
            bySignature.set(match.signature, { ...match, solConversion: conversion.solConversion, provider: undefined });
        }
        history = [...bySignature.values()];
        if (!providers.includes('Helius')) providers.push('Helius');
      }
      if (alternative.status === 'rejected') reason = heliusReason(alternative.reason);
    } else if (!complete && !hasHeliusKey()) {
      reason = 'Some activity, including native SOL transfers, could not be checked.';
    }
  } catch (error) {
    reason = heliusReason(error);
  }
  if (!providers.length) return { ...baseline, reason };
  const time = Math.floor(trade.at / 1000);
  const sameSecond = history.some(tx => tx.signature !== trade.signature && tx.timestamp === time
    && (tx.solConversion || transfers(tx, trade.wallet).length));
  if (sameSecond) return { ...baseline, capped, reason };
  const ordered = history.filter(tx => tx.timestamp >= Math.floor(from / 1000) && tx.timestamp <= Math.floor(to / 1000))
    .filter(tx => buy ? tx.timestamp < time : tx.timestamp > time)
    .sort((a, b) => buy ? b.timestamp - a.timestamp : a.timestamp - b.timestamp);
  const hasUsableHistory = ordered.some(tx => tx.solConversion || transfers(tx, trade.wallet).length > 0 || swapLegs(tx, trade.wallet) !== null)
    || (!buy && complete && asOf >= trade.at + historyMs);
  if (!hasUsableHistory) return { ...baseline, capped, reason };
  if (buy) return { capped, providers, reason, routes: [funding(trade, mint, relevant, ordered)] };
  const sale = afterSale(trade, mint, relevant, ordered, complete && asOf >= trade.at + historyMs,
    providers.includes('Helius') ? 'Helius' : 'CoinGecko');
  if (sale.later.length) return { capped, providers, reason, ...sale, followed: true };
  // No buy in the close window: keep following the seller for up to 30 days, or until now.
  const end = Math.min(trade.at + traceFollowDays * 24 * hourMs, asOf);
  const next = await firstLaterBuy(trade, mint, traceAsset(payment), trade.at + historyMs, end, budget);
  return { capped, providers, reason, ...sale, later: next?.buy ? [next.buy] : sale.later,
    followed: next !== null, followCapped: next?.capped };
}

const rangeUnavailable = 'The 30-day review needs CoinGecko Analyst range trades; this is the latest-trades view.';

export function getMigrationTrace(mint: string, window: TraceWindow = '24h', depth: TraceDepth = 'standard') {
  return window === '24h' ? latestTrace(mint) : depth === 'deep' ? deepTrace(mint) : rangeTrace(mint);
}

const latestTrace = cached(mint => buildTrace(mint, '24h'));
const rangeTrace = cached(mint => rangeOrLatest(mint, 'standard'), traceRangeCacheSeconds);
const deepTrace = cached(mint => rangeOrLatest(mint, 'deep'), traceRangeCacheSeconds);

async function rangeOrLatest(mint: string, depth: TraceDepth) {
  const trace = await buildTrace(mint, '30d', depth);
  if (trace.window === '30d') return trace;
  // No range data (for example on a Demo key): fall back to the latest trades and say so.
  const latest = await latestTrace(mint);
  return { ...latest, limitReason: [rangeUnavailable, latest.limitReason].filter(Boolean).join(' ') };
}

async function buildTrace(mint: string, window: TraceWindow, depth: TraceDepth = 'standard'): Promise<MigrationTrace> {
  const range = window === '30d';
  const deep = range && depth === 'deep';
  const budget = AbortSignal.timeout(deep ? 55_000 : range ? 45_000 : 22_000);
  // Wallet checks stop early enough to leave time for token names and logos.
  const walletBudget = AbortSignal.any([budget, AbortSignal.timeout(deep ? 46_000 : range ? 37_000 : 22_000)]);
  const perSide = traceWalletsPerSide[depth];
  const historyHours = range ? traceRangeHistoryHours : traceHistoryHours;
  const historyMs = historyHours * hourMs;
  const asOf = Date.now();
  const result: MigrationTrace = { asOf, windowHours: traceWindowHours, historyHours, pool: null, window: '24h',
    buys: emptyCoverage(), sells: emptyCoverage(), origins: [], destinations: [], laterBuys: [], exits: [], historySources: [] };
  try {
    const rangeSample = range ? await withinBudget(getMigrationRangeSample(mint, traceRangeDays), budget) : null;
    if (range && !rangeSample?.trades.length) return { ...result, reason: rangeUnavailable };
    const sample = rangeSample ?? await withinBudget(getMigrationPoolSample(mint), budget);
    if (!sample) return { ...result, reason: 'GeckoTerminal could not identify a main Solana pool for this mint.' };
    result.pool = { address: sample.address, name: sample.name };
    const since = rangeSample ? rangeSample.since : asOf - traceWindowHours * hourMs;
    if (rangeSample) {
      result.window = '30d';
      result.windowHours = Math.max(1, Math.round((asOf - since) / hourMs));
      result.sample = { since, slices: rangeSample.slices, minUsd: rangeSample.minUsd, walletsPerSide: perSide, depth };
    }
    const recent = sample.trades.filter(trade => trade.at >= since && trade.at <= asOf);
    if (rangeSample) result.trend = sliceTrend(recent, since, asOf, rangeSample.slices);
    const buys = rangeSample ? spreadSample(recent, 'buy', since, asOf, rangeSample.slices, perSide) : sideSample(recent, 'buy');
    const sells = rangeSample ? spreadSample(recent, 'sell', since, asOf, rangeSample.slices, perSide) : sideSample(recent, 'sell');
    result.buys = buys.summary;
    result.sells = sells.summary;
    result.exits = sells.ranked.filter(([, entry]) => entry.total > 0).slice(0, 8)
      .map(([, entry], index) => ({ rank: index + 1, usd: entry.total, trades: entry.trades }));
    if (!recent.length) return { ...result, reason: range ? 'CoinGecko returned no trades for this token in the 30-day window.' : 'GeckoTerminal returned no recent trades for this pool.' };
    result.span = { first: Math.min(...recent.map(row => row.at)), last: Math.max(...recent.map(row => row.at)) };
    // Alternate sellers and buyers so a read that runs out of time still covers both sides.
    const selected = Array.from({ length: Math.max(sells.selected.length, buys.selected.length) },
      (_, index) => [sells.selected[index], buys.selected[index]]).flat().filter((trade): trade is WalletTrade => Boolean(trade));
    const perPage = range ? 300 : 50;
    const outcomes = await concurrent(selected, trade => checkTrade(trade, mint, asOf, walletBudget, historyMs, perPage), range ? 8 : 4);
    const limits = new Set<string>();
    const sources = new Set<MigrationTrace['historySources'][number]>();
    const later: InternalBuy[] = [];
    // Only sells whose wallet activity was checked can show where the payout went next.
    const reviewedSells: ReviewedSell[] = [];
    const followUp = { sellers: 0, bought: 0, withinDay: 0, days: traceFollowDays, capped: 0 };
    outcomes.forEach((outcome, index) => {
      const trade = selected[index];
      const buy = trade.side === 'buy';
      const coverage = buy ? result.buys : result.sells;
      if (outcome.skipped) { limits.add('The review ran out of time before every selected wallet was checked.'); return; }
      coverage.attempted++;
      if (outcome.reason) limits.add(outcome.reason);
      if (outcome.capped) limits.add(`Some wallet histories reached the ${perPage}-transaction cap.`);
      if (outcome.providers?.length) {
        coverage.historyWallets++;
        coverage.historyUsd += trade.usd;
        outcome.providers.forEach(source => sources.add(source));
      }
      if (!outcome.routes) return;
      coverage.matched++;
      coverage.matchedUsd += trade.usd;
      // A token never funds itself: a source equal to the focal token falls back to the payment asset.
      const routes = (buy && trade.fromMint ? outcome.routes.map(row => row.asset.mint === mint ? { ...row, asset: paymentAsset(trade.fromMint!) } : row) : outcome.routes)
        // An anonymous index lets the page count each reviewed trader once, however their trade split.
        .map(row => ({ ...row, party: index }));
      (buy ? result.origins : result.destinations).push(...routes);
      later.push(...(outcome.later ?? []));
      if (!buy && outcome.providers?.length) reviewedSells.push({ usd: trade.usd, routes: outcome.routes, later: outcome.later ?? [] });
      if (!buy && outcome.followed) {
        const next = outcome.later?.[0];
        followUp.sellers++;
        if (outcome.followCapped) followUp.capped++;
        if (next) { followUp.bought++; if ((next.afterHours ?? 0) <= 24) followUp.withinDay++; }
      }
    });
    result.historySources = [...sources];
    if (followUp.sellers) result.followUp = followUp;
    result.laterBuys = later.map(({ wallet: _wallet, signature: _signature, ...row }) => row);
    if (limits.size) result.limitReason = [...limits].join(' ');
    if (!result.buys.matched && !result.sells.matched) result.reason = 'The pool sample did not contain priced trades with a sender address to review.';
    result.heat = migrationHeat(reviewedSells, result.sells.sampleUsd);
    if (budget.aborted) return result;
    const assets = [...result.origins.map(row => row.asset), ...result.destinations.map(row => row.asset),
      ...result.laterBuys.flatMap(row => row.payoutAsset ? [row.asset, row.paidWith, row.payoutAsset] : [row.asset, row.paidWith])];
    const mints = new Set(assets.flatMap(asset => asset.mint ? [asset.mint] : []));
    const purchases = [...new Set(result.laterBuys.flatMap(row => row.asset.mint && row.observedUsd === null ? [row.asset.mint] : []))].slice(0, 3);
    await Promise.allSettled([
      withinBudget(getTokenMetadata(mints), budget).then(metadata => {
        for (const asset of assets) {
          const listed = asset.mint && metadata.get(asset.mint);
          if (listed && asset.group !== 'sol') Object.assign(asset, { label: listed.symbol, name: listed.name, logo: listed.logo,
            group: asset.group === 'tokens' ? listed.kind : asset.group });
        }
      }),
      ...purchases.map(mint => withinBudget(getTracePurchasePrices(mint), budget).then(buys => {
        for (const [index, row] of later.entries()) {
          if (row.asset.mint !== mint || row.observedUsd !== null) continue;
          const matching = buys.filter(buy => buy.signature === row.signature && buy.wallet === row.wallet);
          const amount = matching.reduce((sum, entry) => sum + entry.amount, 0);
          if (matching.length && Math.abs(amount - row.amount) <= row.amount * 0.000001)
            result.laterBuys[index].observedUsd = matching.reduce((sum, entry) => sum + entry.usd, 0);
        }
      })),
    ]);
    // Token metadata can reclassify a later buy (for example as a stablecoin), so score again.
    result.heat = migrationHeat(reviewedSells, result.sells.sampleUsd);
    return result;
  } catch (error) {
    return { ...result, reason: error instanceof MarketProblem ? error.message : 'The GeckoTerminal sample could not load in time.' };
  }
}

const system = '11111111111111111111111111111111';
const accountsPerPage = 200;
const holderPages = 2;
type TokenAccounts = { total?: number; cursor?: string; last_indexed_slot?: number;
  token_accounts: { address: string; owner: string; mint: string; amount: string | number }[] };

export const getHolderSnapshot = cached(async (mint): Promise<HolderSnapshot> => {
  const budget = AbortSignal.timeout(19_000);
  const rankedProvider = await withinBudget(getTraceTopHolders(mint), budget).catch(() => null);
  if (Array.isArray(rankedProvider?.holders)) {
    const eligible = new Map<string, number>();
    let excluded = 0;
    let unchecked = 0;
    for (const item of rankedProvider.holders.slice(0, 40)) {
      if (!isMint(item.address) || eligible.has(item.address)) continue;
      const balance = Number(item.amount);
      if (!Number.isFinite(balance) || balance <= 0) continue;
      if (bridgeLabels.has(item.address) || exchangeLabels.has(item.address) || /\b(pool|vault|program|burn|liquidity pair)\b/i.test(item.label ?? '')) { excluded++; continue; }
      if (!item.label) unchecked++;
      eligible.set(item.address, balance);
    }
    const amounts = [...eligible.values()].sort((a, b) => b - a);
    const sum = amounts.reduce((total, value) => total + value, 0);
    const whales = Math.min(10, amounts.length);
    if (sum > 0) return { split: { accounts: Math.min(40, rankedProvider.holders.length), excluded, unchecked, owners: amounts.length,
      whales, whaleShare: amounts.slice(0, whales).reduce((total, amount) => total + amount, 0) / sum,
      capped: true, slot: null, source: 'CoinGecko', updatedAt: rankedProvider.last_updated_at } };
  }
  if (!hasHeliusKey()) return { reason: 'CoinGecko top-holder balances were unavailable on this plan or for this token. ' + missingHelius };
  const byAddress = new Map<string, { owner: string; balance: bigint }>();
  const limits = new Set<string>();
  let slot: number | null = null;
  let capped = false;
  for (let page = 1; page <= holderPages; page++) {
    try {
      const response = await heliusRpc<TokenAccounts>('getTokenAccounts', { mint, page, limit: accountsPerPage,
        options: { showZeroBalance: false } }, budget);
      if (!Array.isArray(response.token_accounts)) throw new Error('Invalid holder page');
      if (typeof response.last_indexed_slot === 'number') slot = Math.min(slot ?? Infinity, response.last_indexed_slot);
      let added = 0;
      for (const row of response.token_accounts) {
        if (row.mint !== mint || !isMint(row.address) || !isMint(row.owner) || byAddress.has(row.address)) continue;
        if (!/^\d{1,20}$/.test(String(row.amount))) continue;
        const balance = BigInt(row.amount);
        if (balance === BigInt(0)) continue;
        byAddress.set(row.address, { owner: row.owner, balance });
        added++;
      }
      if (response.token_accounts.length < accountsPerPage) break;
      if (!added || page === holderPages) capped = true;
      if (!added) break;
    } catch (error) {
      limits.add(heliusReason(error));
      capped = true;
      break;
    }
  }
  if (!byAddress.size) return { reason: [...limits][0] ?? 'Helius returned no positive balances for this mint.' };
  const addresses = [...new Set([...byAddress.values()].map(({ owner }) => owner))];
  const chunks = Array.from({ length: Math.ceil(addresses.length / 100) }, (_, i) => addresses.slice(i * 100, (i + 1) * 100));
  const owners = new Map<string, boolean>();
  const checked = await concurrent(chunks, async chunk => {
    try {
      const result = await heliusRpc<{ value: ({ owner?: string; executable?: boolean } | null)[] }>('getMultipleAccounts',
        [chunk, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }], budget);
      if (result.value.length !== chunk.length) throw new Error('Invalid account response');
      result.value.forEach((account, index) => {
        if (account?.owner) owners.set(chunk[index], account.owner === system && !account.executable);
      });
    } catch (error) { return heliusReason(error); }
  });
  checked.forEach(reason => { if (reason) limits.add(reason); });

  let excluded = 0;
  const balances = new Map<string, bigint>();
  for (const { owner, balance } of byAddress.values()) {
    if (owners.get(owner) === false || bridgeLabels.has(owner)) { excluded++; continue; }
    balances.set(owner, (balances.get(owner) ?? BigInt(0)) + balance);
  }
  if (!balances.size) return { reason: 'The returned accounts belong to identified programs or pools.' };
  const ranked = [...balances.values()].sort((a, b) => a > b ? -1 : a < b ? 1 : 0);
  const whales = Math.min(10, ranked.length);
  const sum = (amounts: bigint[]) => amounts.reduce((total, amount) => total + amount, BigInt(0));
  return { split: { accounts: byAddress.size, excluded, unchecked: addresses.filter(address => !owners.has(address)).length,
    owners: ranked.length, whales, whaleShare: Number(sum(ranked.slice(0, whales)) * BigInt(1_000_000) / sum(ranked)) / 1_000_000,
    capped, slot, source: 'Helius' }, limitReason: limits.size ? [...limits].join(' ') : undefined };
});

export const getWalletPnlSignal = cached(async (mint): Promise<WalletPnlSignal | null> => {
  const budget = AbortSignal.timeout(15_000);
  try {
    const sampled = await withinBudget(getMigrationPoolSample(mint), budget);
    if (!sampled) return null;
    const recent = sampled.trades.filter(trade => trade.at >= Date.now() - traceWindowHours * hourMs && trade.at <= Date.now());
    const buys = sideSample(recent, 'buy');
    const sells = sideSample(recent, 'sell');
    const wallets = new Set([...buys.ranked.map(([wallet]) => wallet), ...sells.ranked.map(([wallet]) => wallet)]);
    const selected = [...new Set([...buys.selected.slice(0, 2), ...sells.selected.slice(0, 2)].map(row => row.wallet))];
    const pnl = await concurrent(selected, wallet => withinBudget(getTraceWalletPnl(wallet, mint), budget).catch(() => null));
    const usable = pnl.filter(value => value !== null).length;
    if (usable < 2) return null;
    const positive = selected.filter((_, index) => (pnl[index] ?? 0) > 0);
    return { checked: selected.length, usable, positive: positive.length,
      bought: positive.filter(wallet => buys.ranked.some(([buyer]) => buyer === wallet)).length,
      sold: positive.filter(wallet => sells.ranked.some(([seller]) => seller === wallet)).length, wallets: wallets.size };
  } catch { return null; }
});
