import {
  money,
  percent,
  roundedShares,
  type Asset,
  type Flow,
  type Migration,
} from './migration-data';
import type { Confidence } from './signals';

type RouteAmount = Pick<Asset, 'id' | 'label' | 'group'> & {
  amount: number;
  firstHour: number | null;
  lastHour: number | null;
};

type MigrationReadBlock = {
  total: number;
  shareStatus: 'complete' | 'partial' | 'unavailable';
  routes: (RouteAmount & { share: number | null })[];
};

type MigrationInsight = {
  title: string;
  observation: string;
  body: string;
  confidence: Confidence;
  whatWouldChange: string;
};

type MigrationInsights = {
  inflow: MigrationReadBlock;
  outflow: MigrationReadBlock;
  cards: MigrationInsight[];
};

function validAmount(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function aggregate(
  flows: readonly Flow[],
  side: 'from' | 'to',
  evidence: Flow['evidence'],
) {
  const grouped = new Map<string, RouteAmount>();
  for (const flow of flows) {
    const amount = validAmount(flow.amount);
    if (flow.evidence !== evidence || !amount) continue;
    const { id, label, group } = flow[side];
    const entry = grouped.get(id) ?? {
      id,
      label,
      group,
      amount: 0,
      firstHour: null,
      lastHour: null,
    };
    entry.amount += amount;
    if (Number.isFinite(flow.hour)) {
      entry.firstHour = Math.min(entry.firstHour ?? flow.hour, flow.hour);
      entry.lastHour = Math.max(entry.lastHour ?? flow.hour, flow.hour);
    }
    grouped.set(id, entry);
  }
  return [...grouped.values()];
}

function makeBlock(grouped: RouteAmount[], total: number): MigrationReadBlock {
  const routes = [...grouped].sort((a, b) => b.amount - a.amount);
  const listed = routes.reduce((sum, route) => sum + route.amount, 0);
  const matches = total > 0 && Math.abs(listed - total) <= total * 1e-9;
  const shareStatus = matches
    ? 'complete'
    : total > listed
      ? 'partial'
      : 'unavailable';
  const shares = matches
    ? roundedShares(routes.map(({ amount }) => amount))
    : [];
  return {
    total,
    shareStatus,
    routes: routes.map((route, index) => ({
      ...route,
      share: matches
        ? shares[index]
        : shareStatus === 'partial'
          ? route.amount / total
          : null,
    })),
  };
}

function balanceRoute(
  routes: RouteAmount[],
  group: 'retained' | 'unresolved',
  label: string,
  amount: number,
): RouteAmount[] {
  if (!amount) return [];
  const related = routes.filter((row) => row.group === group);
  const first = related.flatMap((row) =>
    row.firstHour === null ? [] : [row.firstHour],
  );
  const last = related.flatMap((row) =>
    row.lastHour === null ? [] : [row.lastHour],
  );
  return [
    {
      id: `balance-${group}`,
      label,
      group,
      amount,
      firstHour: first.length ? Math.min(...first) : null,
      lastHour: last.length ? Math.max(...last) : null,
    },
  ];
}

/**
 * Derives the read from the Migration contract alone. Timing stays relative to
 * the selected event. The caller supplies its date and provenance label.
 */
export function computeMigrationInsights(
  migration: Migration,
): MigrationInsights {
  const incoming = aggregate(migration.origins, 'from', 'capital');
  const incomingTotal = incoming.reduce((sum, route) => sum + route.amount, 0);
  const inflow = makeBlock(incoming, incomingTotal);

  const proceeds = validAmount(migration.proceeds);
  const retained = validAmount(migration.retained);
  const unresolved = validAmount(migration.unresolved);
  const outgoing = aggregate(migration.destinations, 'to', 'capital');
  const outflow = makeBlock(
    [
      ...outgoing.filter(
        ({ group }) => group !== 'retained' && group !== 'unresolved',
      ),
      ...balanceRoute(outgoing, 'retained', 'Retained balance', retained),
      ...balanceRoute(
        outgoing,
        'unresolved',
        'Unresolved destination',
        unresolved,
      ),
    ],
    proceeds,
  );

  const origin = inflow.routes[0];
  const destination = outflow.routes.find(
    ({ group }) => group !== 'retained' && group !== 'unresolved',
  );
  const later = aggregate(migration.nextWave, 'to', 'community').sort(
    (a, b) => b.amount - a.amount,
  );
  const laterTotal = later.reduce((sum, route) => sum + route.amount, 0);
  const laterLeader = later[0];
  const balanceShare =
    outflow.shareStatus === 'unavailable' || !proceeds
      ? ''
      : ` Together they represent ${percent.format((retained + unresolved) / proceeds)} of sale proceeds.`;

  return {
    inflow,
    outflow,
    cards: [
      {
        title: 'Inflow concentration',
        observation: origin
          ? `${origin.label} supplied ${money.format(origin.amount)} of the ${money.format(inflow.total)} that the example traces into the token before the sale.`
          : 'This window has no attributable inflow entries.',
        body:
          origin?.group === 'fresh'
            ? 'The inflow mix depends on how the external funding is classified.'
            : origin
              ? `That is ${percent.format(origin.amount / inflow.total)} of the traced funding. The higher the share, the more the token’s modeled funding depended on this source.`
              : 'Inflow coverage is too limited to compare sources.',
        confidence: 'low',
        whatWouldChange:
          'Transaction links for the largest sources, or repeated snapshots showing a broader funding mix.',
      },
      {
        title: 'Outflow concentration',
        observation: destination
          ? `${destination.label} received ${money.format(destination.amount)}, the largest amount sent to any named destination in the example.`
          : 'This window has no named capital destination.',
        body:
          destination?.group === 'stablecoins'
            ? `${destination.share === null ? '' : `That accounts for ${percent.format(destination.amount / proceeds)} of the money from the sale. `}The model shows sellers moving some proceeds into a stablecoin.`
            : destination
              ? `${destination.share === null ? '' : `That accounts for ${percent.format(destination.amount / proceeds)} of the money from the sale. `}A high share means the modeled flow went mainly to one destination.`
              : 'The available routes give little basis for identifying a destination.',
        confidence: 'low',
        whatWouldChange:
          'A trace to the final swap, or a verified route with a larger allocation.',
      },
      {
        title: 'Retained and unresolved',
        observation: proceeds
          ? `${money.format(retained)} is marked retained and ${money.format(unresolved)} unresolved.${balanceShare}`
          : 'Sale proceeds are unavailable for a coverage calculation.',
        body: proceeds
          ? 'Retained money stayed in the seller’s balance in this example. Unresolved means the model has no destination for those proceeds.'
          : 'The share of proceeds with a known destination is unavailable.',
        confidence: 'low',
        whatWouldChange:
          'Later balance observations for retained funds and transaction links for unresolved proceeds.',
      },
      {
        title: 'Later purchase activity',
        observation: laterLeader
          ? `${later.length} destinations appear in the later wave, totaling ${money.format(laterTotal)} in purchase activity. ${laterLeader.label} ranks highest.`
          : 'This window has no later community purchase entries.',
        body: laterLeader
          ? 'This part of the map shows later buying. Linking that buying back to the sale requires matching the selling and buying transactions.'
          : 'The available window provides little evidence of subsequent activity.',
        confidence: 'low',
        whatWouldChange:
          'Matching purchase and sale transactions, or a longer observation window with comparable activity.',
      },
    ],
  };
}

export function readMigrationDestinations(migration: Migration) {
  const destinations = aggregate(migration.destinations, 'to', 'capital')
    .filter(({ group }) => group !== 'retained' && group !== 'unresolved');
  const stablecoins = destinations.filter(({ group }) => group === 'stablecoins');
  const stableIds = new Set(stablecoins.map(({ id }) => id));
  const stableAmount = stablecoins.reduce((sum, { amount }) => sum + amount, 0);
  const largestDestination = destinations.sort((a, b) => b.amount - a.amount)[0];
  const laterTokenBuys = migration.nextWave.filter(({ to }) => to.group === 'tokens');
  const stableBuys = aggregate(
    laterTokenBuys.filter(({ from }) => stableIds.has(from.id)),
    'to',
    'community',
  ).sort((a, b) => b.amount - a.amount);
  const laterBuys = stableBuys.length ? stableBuys : aggregate(laterTokenBuys, 'to', 'community')
    .sort((a, b) => b.amount - a.amount);

  return {
    stableAmount,
    laterFromStablecoins: stableBuys.length > 0,
    largestDestination,
    laterLeader: laterBuys[0],
  };
}
