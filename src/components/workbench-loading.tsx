import type { Section } from '../lib/market-types';

export type SkeletonKind = 'chart' | 'table' | 'metrics' | 'map' | 'copy';

export function WorkbenchSkeleton({
  kind = 'copy',
  label = 'Loading market data',
}: {
  kind?: SkeletonKind;
  label?: string;
}) {
  return (
    <div className="workbench-skeleton" data-kind={kind} role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="workbench-skeleton-shape" aria-hidden="true">
        {Array.from({ length: kind === 'table' ? 6 : kind === 'metrics' ? 4 : 3 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
    </div>
  );
}

const panels: Partial<Record<Section, { name: string; kind: SkeletonKind }[]>> = {
  'migration-timeline': [
    { name: 'Migration map', kind: 'map' },
    { name: 'Migration summary', kind: 'metrics' },
    { name: 'Migration evidence', kind: 'table' },
  ],
  'community-intelligence': [
    { name: 'Holder coverage', kind: 'chart' },
    { name: 'Trading activity', kind: 'table' },
    { name: 'Growth and retention', kind: 'copy' },
    { name: 'Where sellers traded next', kind: 'copy' },
  ],
};

export function WorkspaceDataSkeleton({ section }: { section: Section }) {
  if (section === 'overview') return (
    <>
      <section className="research-panel price-panel">
        <h2 className="skeleton-heading">Price history</h2>
        <WorkbenchSkeleton kind="chart" label="Loading price history" />
        <div className="skeleton-market-metrics">
          <WorkbenchSkeleton kind="metrics" label="Loading latest market statistics" />
        </div>
      </section>
      <section className="research-panel">
        <h2 className="skeleton-heading">Market read</h2>
        <WorkbenchSkeleton label="Loading market read" />
      </section>
      <section className="research-panel">
        <h2 className="skeleton-heading">Health read</h2>
        <WorkbenchSkeleton kind="metrics" label="Loading health read" />
      </section>
      <section className="research-panel token-brief">
        <h2 className="skeleton-heading">Technical brief</h2>
        <WorkbenchSkeleton label="Loading technical brief" />
      </section>
    </>
  );
  return panels[section]?.map(({ name, kind }) => (
    <section className="research-panel" key={name}>
      <h2 className="skeleton-heading">{name}</h2>
      <WorkbenchSkeleton kind={kind} label={'Loading ' + name.toLowerCase()} />
    </section>
  ));
}

export function WorkspaceShellSkeleton() {
  return (
    <div className="app">
      <div className="workspace-main workspace-shell-skeleton">
        <WorkbenchSkeleton kind="metrics" label="Loading research workspace" />
        <WorkbenchSkeleton kind="chart" label="Loading token research" />
      </div>
    </div>
  );
}
