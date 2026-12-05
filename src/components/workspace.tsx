'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  Compass,
  Copy,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Route,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  workspaceUrl,
  type Section,
  type TokenProfile,
} from '../lib/market-types';
import { Attribution, ThemeToggle, Wordmark } from './brand';
import { MigrationRadar, TokenExplorer } from './live-discovery';
import {
  CommunityAnalysis,
  DataStatus,
  EvidenceSummary,
  Overview,
} from './market-analysis';
import { buildScenario, getMigration, snapshots } from './migration-data';
import { Timeline } from './timeline';
import { TokenSearch } from './token-search';
import {
  illustrativeTokens,
  SolanaMark,
  TokenIcon,
  type Token,
} from './tokens';
import { useMarket } from './use-market';

const navigation = [
  {
    id: 'overview',
    label: 'Overview',
    mobile: 'Overview',
    icon: LayoutGrid,
    detail: 'Token brief, market context and evidence coverage.',
  },
  {
    id: 'migration-timeline',
    label: 'Migration Timeline',
    mobile: 'Timeline',
    icon: Route,
    detail: 'Inspect pathways, provenance and evidence gaps.',
  },
  {
    id: 'community-intelligence',
    label: 'Community Intelligence',
    mobile: 'Community',
    icon: Users,
    detail: 'Holder coverage, concentration and historical change.',
  },
  {
    id: 'token-explorer',
    label: 'Token Explorer',
    mobile: 'Explorer',
    icon: Compass,
    detail: 'Search, rank and compare genuine Solana token markets.',
  },
  {
    id: 'migration-radar',
    label: 'Migration Radar',
    mobile: 'Radar',
    icon: Radar,
    detail: 'Watch active pools and emerging on-chain trading venues.',
  },
] as const;

function Sidebar({
  section,
  token,
  collapsed,
  toggle,
}: {
  section: Section;
  token: string;
  collapsed: boolean;
  toggle: () => void;
}) {
  return (
    <aside className="workspace-sidebar" data-collapsed={collapsed}>
      <div className="sidebar-brand">
        <Wordmark />
        <button
          type="button"
          className="sidebar-toggle icon-button"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          onClick={toggle}
        >
          {collapsed ? (
            <PanelLeftOpen size={17} />
          ) : (
            <PanelLeftClose size={17} />
          )}
        </button>
      </div>
      <p className="technical-label sidebar-label">Research workspace</p>
      <nav className="workspace-nav" aria-label="Workspace navigation">
        {navigation.map(({ id, label, icon: Icon }) => (
          <Link
            key={id}
            prefetch={false}
            href={workspaceUrl(id, token)}
            aria-current={id === section ? 'page' : undefined}
            aria-label={label}
            title={label}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <Link className="sidebar-home" href="/">
        <ArrowUpRight size={16} aria-hidden="true" />
        <span>NecFlow home</span>
      </Link>
    </aside>
  );
}

function MobileNavigation({
  section,
  token,
}: {
  section: Section;
  token: string;
}) {
  return (
    <nav className="workspace-mobile" aria-label="Mobile workspace navigation">
      {navigation.map(({ id, label, mobile, icon: Icon }) => (
        <Link
          key={id}
          prefetch={false}
          href={workspaceUrl(id, token)}
          aria-current={id === section ? 'page' : undefined}
          aria-label={label}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{mobile}</span>
        </Link>
      ))}
    </nav>
  );
}

function TokenContext({ token }: { token: TokenProfile }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="token-context">
      <TokenIcon token={token} />
      <div>
        <strong>
          {token.name} <span>{token.symbol}</span>
        </strong>
        {token.address && <code title={token.address}>{token.address}</code>}
      </div>
      {token.address && (
        <button
          className="icon-button token-copy"
          type="button"
          aria-label={
            copied ? 'Contract address copied' : 'Copy contract address'
          }
          title={copied ? 'Copied' : 'Copy contract address'}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(token.address!);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <Copy size={15} />
        </button>
      )}
      <span className="data-badge">
        <span className="status-dot" /> {token.source}
      </span>
    </div>
  );
}

function IllustrativeSandbox() {
  const [snapshot, setSnapshot] = useState(snapshots.length - 1);
  const [exploration, setExploration] = useState<{
    trail: Token[];
    index: number;
  }>({ trail: [illustrativeTokens[0]], index: 0 });
  const scenario = useMemo(
    () => buildScenario(illustrativeTokens, snapshot),
    [snapshot],
  );
  const token = exploration.trail[exploration.index];
  const data = useMemo(() => getMigration(token, scenario), [token, scenario]);

  function explore(next: Token) {
    setExploration(({ trail, index }) =>
      trail[index].id === next.id
        ? { trail, index }
        : { trail: [...trail.slice(0, index + 1), next], index: index + 1 },
    );
  }

  return (
    <section className="sandbox" aria-labelledby="sandbox-title">
      <div className="sandbox-intro">
        <div>
          <p className="technical-label">Illustrative data</p>
          <h2 id="sandbox-title">Timeline sandbox</h2>
          <p>
            Explore a separate scenario with fictional routes and amounts. These
            links do not describe the selected asset’s observed activity.
          </p>
        </div>
      </div>
      <Timeline
        token={token}
        snapshot={snapshot}
        setSnapshot={setSnapshot}
        trail={exploration.trail}
        trailIndex={exploration.index}
        setTrailIndex={(index) =>
          setExploration(({ trail }) => ({ trail, index }))
        }
        onToken={explore}
        data={data}
      />
    </section>
  );
}

export function Workspace({
  section,
  tokenRef,
}: {
  section: Section;
  tokenRef: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const current = navigation.find(({ id }) => id === section)!;
  const isDirectory =
    section === 'token-explorer' || section === 'migration-radar';
  const profile = useMarket<TokenProfile>(
    isDirectory ? null : { op: 'token', token: tokenRef },
  );
  const token = profile.data;
  const selected = token?.id ?? tokenRef;

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem('necflow-sidebar') === 'collapsed');
    } catch {
      /* The sidebar remains usable. */
    }
  }, []);
  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('necflow-sidebar', next ? 'collapsed' : 'expanded');
    } catch {
      /* Keep the current session state. */
    }
  }

  return (
    <div className="app workspace-app" data-collapsed={collapsed}>
      <a className="skip-link" href="#workspace-main">
        Skip to research
      </a>
      <Sidebar
        section={section}
        token={selected}
        collapsed={collapsed}
        toggle={toggle}
      />
      <div className="workspace-body">
        <header className="workspace-top">
          <div className="workspace-mobile-brand">
            <Wordmark />
          </div>
          <span className="network-pill">
            <SolanaMark /> Solana
          </span>
          {section !== 'token-explorer' && <TokenSearch key={section} />}
          <ThemeToggle />
        </header>
        <main className="workspace-main" id="workspace-main" tabIndex={-1}>
          <div className="workspace-page-heading">
            <p className="technical-label">NecFlow workspace</p>
            <h1>{current.label}</h1>
            <p>{current.detail}</p>
          </div>
          {!isDirectory &&
            (token ? (
              <TokenContext key={token.id} token={token} />
            ) : (
              <DataStatus {...profile} />
            ))}
          <div className="research-content" key={section}>
            {section === 'overview' && token && (
              <Overview key={token.id} token={token} />
            )}
            {section === 'migration-timeline' && (
              <>
                {token && <EvidenceSummary token={token} />}
                <IllustrativeSandbox />
              </>
            )}
            {section === 'community-intelligence' && token && (
              <CommunityAnalysis token={token} />
            )}
            {section === 'token-explorer' && <TokenExplorer />}
            {section === 'migration-radar' && <MigrationRadar />}
          </div>
        </main>
        <Attribution />
      </div>
      <MobileNavigation section={section} token={selected} />
    </div>
  );
}
