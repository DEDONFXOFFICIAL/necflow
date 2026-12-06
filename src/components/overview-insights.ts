import {
  changePercent,
  number,
  usd,
  type History,
  type HistoryRange,
  type HolderCoverage,
  type PoolActivity,
  type TokenProfile,
} from '../lib/market-types';
import type { Confidence } from './signals';

/**
 * Heuristic rules, independent of provider prices or any forecasting model.
 * Scores interpolate between the listed endpoints and clamp to 0–100.
 * Factor weights sum to 100. An unavailable factor carries no weight.
 * Return and drawdown use the actual chart window, not an all-time peak.
 */
export const healthRules = {
  inputs: {
    trend: { weight: 35, zeroAt: -35, fullAt: 35, label: 'Price trend' },
    drawdown: {
      weight: 25,
      zeroAt: 60,
      fullAt: 0,
      label: 'Drawdown from window peak',
    },
    turnover: {
      weight: 10,
      zeroAt: 0,
      fullAt: 20,
      label: '24h volume / market cap',
    },
    holders: {
      weight: 15,
      zeroAt: -10,
      fullAt: 10,
      label: 'Holding address change',
    },
    swaps: {
      weight: 15,
      zeroAt: 0,
      fullAt: 100,
      label: 'Buy share of pool swaps',
    },
  },
  lifecycle: {
    growing: 75,
    plateau: 50,
    bleeding: 25,
  },
  coverage: {
    mediumWeight: 60,
    highWeight: 100,
    minimumPointsForHigh: 3,
    minimumWindowFractionForHigh: 0.75,
    minimumPoolSwaps: 20,
  },
} as const;

type Input = keyof typeof healthRules.inputs;
type Lifecycle = 'Growing' | 'Plateau' | 'Bleeding' | 'Dying';
type Factor = {
  label: string;
  reading: string;
  source: string;
  weight: number;
  score: number;
};
type Outlook = {
  title: 'Bull' | 'Base' | 'Bear';
  body: string;
  trigger: string;
};

type HealthRead = {
  score: number | null;
  lifecycle: Lifecycle | null;
  confidence: Confidence;
  reason: string;
  factors: Factor[];
  missing: string[];
  outlook: Outlook[];
};

const dayMs = 86_400_000;
const share = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});

function validPoints(points: History['points'], minimum: number) {
  return [
    ...new Map(
      points.filter(
        ([time, value]) =>
          Number.isFinite(time) && Number.isFinite(value) && value >= minimum,
      ),
    ),
  ].sort(([time], [next]) => time - next);
}

function nonnegative(value: number | null | undefined): value is number {
  return value != null && Number.isFinite(value) && value >= 0;
}

export function computeHealthRead({
  token,
  history,
  days,
  holders,
  pool,
}: {
  token: Pick<TokenProfile, 'cap' | 'volume' | 'source'>;
  history?: History;
  days: HistoryRange;
  holders?: HolderCoverage;
  pool?: PoolActivity | null;
}): HealthRead {
  const factors: Factor[] = [];
  const missing: string[] = [];

  function add(
    input: Input,
    value: number | null,
    reading: string,
    source: string,
  ) {
    const rule = healthRules.inputs[input];
    if (value === null || !Number.isFinite(value)) {
      missing.push(rule.label);
      return;
    }
    const fraction = (value - rule.zeroAt) / (rule.fullAt - rule.zeroAt);
    factors.push({
      label: rule.label,
      reading,
      source,
      weight: rule.weight,
      score: Math.max(0, Math.min(1, fraction)) * 100,
    });
  }

  const prices = validPoints(history?.points ?? [], Number.MIN_VALUE);
  const first = prices[0];
  const latest = prices.at(-1);
  const windowMs = first && latest ? latest[0] - first[0] : 0;
  const returnPercent =
    first && latest && windowMs ? (latest[1] / first[1] - 1) * 100 : null;
  const peak = prices.reduce((high, [, price]) => Math.max(high, price), 0);
  const low = prices.reduce(
    (bottom, [, price]) => Math.min(bottom, price),
    Infinity,
  );
  const drawdown =
    latest && peak && windowMs ? ((peak - latest[1]) / peak) * 100 : null;
  const priceSource = history
    ? `${history.source} · ${days === 1 ? '24h' : `${days}d`} chart`
    : '';
  add('trend', returnPercent, changePercent(returnPercent), priceSource);
  add(
    'drawdown',
    drawdown,
    drawdown === null ? '' : share.format(drawdown / 100),
    priceSource,
  );

  const turnover =
    nonnegative(token.volume) && nonnegative(token.cap) && token.cap > 0
      ? (token.volume / token.cap) * 100
      : null;
  add(
    'turnover',
    turnover,
    turnover === null ? '' : share.format(turnover / 100),
    `${token.source} · 24h volume and market cap`,
  );

  const holderPoints = validPoints(holders?.points ?? [], 0);
  const firstHolder = holderPoints[0];
  const lastHolder = holderPoints.at(-1);
  const holderChange =
    firstHolder &&
    lastHolder &&
    lastHolder[0] > firstHolder[0] &&
    firstHolder[1] > 0
      ? (lastHolder[1] / firstHolder[1] - 1) * 100
      : null;
  add(
    'holders',
    holderChange,
    changePercent(holderChange),
    'CoinGecko Onchain · holder history',
  );

  const buys = pool?.buys24h;
  const sells = pool?.sells24h;
  const hasSwaps =
    nonnegative(buys) &&
    nonnegative(sells) &&
    buys + sells >= healthRules.coverage.minimumPoolSwaps;
  add(
    'swaps',
    hasSwaps ? (buys / (buys + sells)) * 100 : null,
    hasSwaps
      ? `${number.format(buys)} buys / ${number.format(sells)} sells`
      : '',
    pool ? `GeckoTerminal · ${pool.poolName} 24h swaps` : '',
  );

  // One close or market/pool counts alone cannot establish a price trend.
  if (
    returnPercent === null ||
    drawdown === null ||
    !Number.isFinite(returnPercent)
  ) {
    return {
      score: null,
      lifecycle: null,
      confidence: 'low',
      reason:
        'A score needs at least two valid price observations at different times.',
      factors,
      missing,
      outlook: [],
    };
  }

  const weight = factors.reduce((total, factor) => total + factor.weight, 0);
  const score = Math.round(
    factors.reduce((total, factor) => total + factor.score * factor.weight, 0) /
      weight,
  );
  const { growing, plateau, bleeding } = healthRules.lifecycle;
  const lifecycle =
    score >= growing
      ? 'Growing'
      : score >= plateau
        ? 'Plateau'
        : score >= bleeding
          ? 'Bleeding'
          : 'Dying';
  const { coverage } = healthRules;
  const wellCovered =
    prices.length >= coverage.minimumPointsForHigh &&
    windowMs >= days * dayMs * coverage.minimumWindowFractionForHigh;
  const confidence =
    weight >= coverage.highWeight && wellCovered
      ? 'high'
      : weight >= coverage.mediumWeight && wellCovered
        ? 'medium'
        : 'low';

  return {
    score,
    lifecycle,
    confidence,
    reason: `Price moved ${changePercent(returnPercent)} across the available window and finished ${drawdown === 0 ? 'at its observed peak' : `${share.format(drawdown / 100)} below its peak`}.`,
    factors,
    missing,
    outlook: [
      {
        title: 'Bull',
        body: 'An upward break would extend the observed range.',
        trigger: `A recorded price above ${usd(peak)}${hasSwaps ? ' with more 24h buy swaps than sell swaps in the named pool' : ''}.`,
      },
      {
        title: 'Base',
        body: 'Price stays within the observed range.',
        trigger: `Recorded prices stay between ${usd(low)} and ${usd(peak)}, inclusive.`,
      },
      {
        title: 'Bear',
        body: 'A downward break would extend the observed range.',
        trigger: `A recorded price below ${usd(low)}${hasSwaps ? ' with more 24h sell swaps than buy swaps in the named pool' : ''}.`,
      },
    ],
  };
}
