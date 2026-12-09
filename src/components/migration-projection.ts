import {
  groups,
  roundedShares,
  totalAmount,
  type Asset,
  type Evidence,
  type Flow,
  type Group,
  type Migration,
} from './migration-data';

export const stages = [
  'Payment and funding',
  'Selected token',
  'Payouts and transfers',
  'Later buys',
];
export const columns = [116, 416, 735, 998];
export const sceneWidth = 1120;
export const sceneHeight = 408;

export type Stage = 0 | 1 | 2 | 3;
export type Node = {
  id: string;
  label: string;
  group: Group;
  stage: Stage;
  x: number;
  y: number;
  members: { asset: Asset; amount: number }[];
  flows: Flow[];
  share: number;
};

export type Link = {
  id: string;
  start: Node;
  end: Node;
  evidence: Evidence;
  amount: number;
  share: number;
  flows: Flow[];
};

function place(flows: Flow[], stage: 0 | 2 | 3) {
  const endpoint = stage === 0 ? 'from' : 'to';
  const members = new Map<string, { asset: Asset; amount: number }>();
  for (const flow of flows) {
    const asset = flow[endpoint];
    const entry = members.get(asset.id);
    if (entry) entry.amount += flow.amount;
    else members.set(asset.id, { asset, amount: flow.amount });
  }
  const occupied = groups.filter(({ id }) =>
    flows.some((flow) => flow[endpoint].group === id),
  );
  const flowsByGroup = occupied.map(({ id }) => flows.filter(flow => flow[endpoint].group === id));
  const shares = roundedShares(flowsByGroup.map(totalAmount));
  return occupied.map(({ id, label }, index): Node => ({
    id: `${stage}-${id}`,
    label,
    group: id,
    stage,
    x: columns[stage],
    y: occupied.length === 1 ? 219 : 62 + (287 * index) / (occupied.length - 1),
    members: [...members.values()]
      .filter(({ asset }) => asset.group === id)
      .sort((a, b) => b.amount - a.amount),
    flows: flowsByGroup[index],
    share: shares[index],
  }));
}

export function projectMigration(data: Migration) {
  const center: Node = {
    id: 'focal',
    label: data.focal.label,
    group: data.focal.group,
    stage: 1,
    x: columns[1],
    y: 219,
    members: [{ asset: data.focal, amount: data.inflow }],
    flows: data.origins,
    share: 1,
  };
  const columnsByStage = [
    place(data.origins, 0),
    [center],
    place(data.destinations, 2),
    place(data.nextWave, 3),
  ];
  const bundles = [data.origins, data.destinations, data.nextWave].flatMap(
    (flows, stage) => {
      const byPair = new Map<string, Omit<Link, 'amount' | 'share'>>();
      for (const flow of flows) {
        const start =
          stage === 1
            ? center
            : columnsByStage[stage].find(
                (node) => node.group === flow.from.group,
              );
        const end =
          stage === 0
            ? center
            : columnsByStage[stage + 1].find(
                (node) => node.group === flow.to.group,
              );
        if (!start || !end) continue;
        const id = `${start.id}:${end.id}:${flow.evidence}`;
        const bundle = byPair.get(id);
        if (bundle) bundle.flows.push(flow);
        else
          byPair.set(id, {
            id,
            start,
            end,
            evidence: flow.evidence,
            flows: [flow],
          });
      }
      const bundles = [...byPair.values()];
      const amounts = bundles.map(bundle => totalAmount(bundle.flows));
      const shares = roundedShares(amounts);
      return bundles.map((bundle, index): Link => ({ ...bundle, amount: amounts[index], share: shares[index] }));
    },
  );
  return { nodes: columnsByStage.flat(), links: bundles };
}

export function curve({ start, end, evidence }: Link, braid = 0) {
  const gap = end.x - start.x;
  const separation =
    evidence === 'community' ? 12 : evidence === 'transfer' ? -10 : 0;
  return `M${start.x} ${start.y} C${start.x + gap * 0.48} ${start.y + braid + separation},${end.x - gap * 0.45} ${end.y - braid + separation},${end.x} ${end.y}`;
}
