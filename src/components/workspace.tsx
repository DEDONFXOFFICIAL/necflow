'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Copy,
  Gauge,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Route,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { readLocalData, sidebarData, writeLocalData } from '../lib/local-data';
import type { MigrationTrace, TraceWindow } from '../lib/trace-types';
import {
  changePercent,
  defaultToken,
  isMint,
  isTokenRef,
  sections,
  usd,
  workspaceUrl,
  type Section,
  type TokenProfile,
} from '../lib/market-types';
import { NecAIPanel } from '../agent/nec-ai-panel';
import { NecAI } from '../agent/nec-ai';
import { Attribution, DataCredit, ThemeToggle, Wordmark } from './brand';
import { WalletButton } from './wallet-button';
import { Graveyard, MigrationRadar, TokenExplorer } from './live-discovery';
import { CommunityAnalysis, DataStatus, Overview } from './market-analysis';
import { Coverage, EvidenceState, MigrationEvidence } from './migration-evidence';
import { MigrationIndex } from './migration-index';
import { Timeline, WindowToggle } from './timeline';
import { TokenSearch } from './token-search';
import { TokenTrade } from './token-trade';
import { nativeSol, TokenIcon } from './tokens';
import { useMarket } from './use-market';
import { scrollToWorkspaceStart, WorkspaceLink } from './workspace-link';

const tokenViews = [
  {
    id: 'migration-timeline',
    label: 'Migration Timeline',
    shortLabel: 'Timeline',
    icon: Route,
  },
  {
    id: 'migration-index',
    label: 'Flow Pressure',
    shortLabel: 'Pressure',
    icon: Gauge,
  },
  {
    id: 'community-intelligence',
    label: 'Community Intelligence',
    shortLabel: 'Community',
    icon: Users,
  },
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    icon: LayoutGrid,
  },
] as const;

const discovery = [
  {
    id: 'migration-radar',
    label: 'Migration Radar',
    icon: Radar,
    detail: 'Where the sellers of the biggest Solana meme tokens are moving: young, small tokens they bought next. Then the top 10 trending now.',
  },
  {
    id: 'graveyard',
    label: 'Graveyard',
    icon: TrendingDown,
    detail:
      'Explore Solana tokens that fell below $5,000 after peaking at $800,000 or more.',
  },
  {
    id: 'token-explorer',
    label: 'Token Explorer',
    icon: Compass,
    detail: 'Browse live Solana token markets, by 24h volume or market cap. Each row opens its migration flow.',
  },
  {
    id: 'nec-ai',
    label: 'Nec AI',
    icon: Sparkles,
    detail: 'Answers come only from NecFlow data.',
  },
] as const;

const dataSources: Record<Section, string> = {
  'migration-timeline': '30-day token trades, wallet trades and token metadata',
  'migration-index': 'Main-pool trades and USD volume',
  'community-intelligence': 'Wallet trades, top holders and holder counts',
  overview: 'Prices, market caps, volume and token info',
  'nec-ai': 'NecFlow migration traces, the Migration Radar and CoinGecko markets',
  'migration-radar': 'Top meme tokens, 30-day seller traces, token top pools and trending Solana pools',
  'token-explorer': 'Solana token markets',
  graveyard: 'Market-cap history',
};

function TokenNavigation({
  section,
  token,
}: {
  section: Section;
  token: string;
}) {
  return (
    <nav className="token-views" aria-label="Token analysis views">
      {tokenViews.map(({ id, label, shortLabel, icon: Icon }) => (
        <WorkspaceLink
          key={id}
          view={id}
          token={token}
          aria-current={id === section ? 'page' : undefined}
          aria-label={label}
        >
          <Icon size={16} aria-hidden="true" />
          <span className="token-view-label">{label}</span>
          <span className="token-view-short">{shortLabel}</span>
        </WorkspaceLink>
      ))}
    </nav>
  );
}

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
      <nav className="workspace-nav" aria-label="Platform navigation">
        <WorkspaceLink
          view="migration-timeline"
          token={token}
          aria-current={
            section === 'migration-timeline'
              ? 'page'
              : tokenViews.some(({ id }) => id === section)
                ? 'location'
                : undefined
          }
          aria-label="Token analysis"
          title="Token analysis"
        >
          <LayoutGrid size={19} aria-hidden="true" />
          <span>Token analysis</span>
        </WorkspaceLink>
        {discovery.map(({ id, label, icon: Icon }) => (
          <WorkspaceLink
            key={id}
            prefetch={false}
            view={id}
            token={token}
            aria-current={id === section ? 'page' : undefined}
            aria-label={label}
            title={label}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
          </WorkspaceLink>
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
    <nav className="workspace-mobile" aria-label="Discovery navigation">
      {discovery.filter(({ id }) => id !== 'nec-ai').map(({ id, label, icon: Icon }) => (
        <WorkspaceLink
          key={id}
          prefetch={false}
          view={id}
          token={token}
          aria-current={id === section ? 'page' : undefined}
          aria-label={label}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </WorkspaceLink>
      ))}
    </nav>
  );
}

function TokenContext({
  token,
  tokenRef,
  loading,
  section,
  previous,
  next,
}: {
  token?: TokenProfile;
  tokenRef: string;
  loading: boolean;
  section: Section;
  previous?: string;
  next?: string;
}) {
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const address = token ? token.address : isMint(tokenRef) ? tokenRef : null;
  const copied = address !== null && copiedAddress === address;
  const title = token?.name ?? (loading ? 'Loading token…' : 'Token analysis');
  return (
    <div className="token-context" aria-busy={loading && !token}>
      {token ? (
        <TokenIcon token={token} />
      ) : (
        <span
          className="token-icon token-context-placeholder"
          aria-hidden="true"
        />
      )}
      <div>
        <h1>
          <span className="token-context-name" title={title}>
            {title}
          </span>
          {token && (
            <span className="token-context-symbol" title={token.symbol}>
              {token.symbol}
            </span>
          )}
        </h1>
        {token && (token.price !== null || token.change !== null) && (
          <p className="token-context-quote">
            {token.price !== null && <span>{usd(token.price)}</span>}
            {token.change !== null && <span className="market-change" data-negative={token.change < 0}>
              {changePercent(token.change)} {token.changeScope === 'pool' ? 'pool 24h' : '24h'}
            </span>}
          </p>
        )}
        {address && <code title={address}>{address}</code>}
      </div>
      {address && (
        <button
          className="icon-button token-copy"
          type="button"
          aria-label={
            copied ? 'Contract address copied' : 'Copy contract address'
          }
          title={copied ? 'Copied' : 'Copy contract address'}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address);
              setCopiedAddress(address);
            } catch {
              setCopiedAddress(null);
            }
          }}
        >
          <Copy size={15} />
        </button>
      )}
      {(previous || next) && (
        <nav className="token-trail" aria-label="Token exploration history">
          {[
            { ref: previous, label: 'Previous token', Icon: ArrowLeft },
            { ref: next, label: 'Next token', Icon: ArrowRight },
          ].map(({ ref, label, Icon }) =>
            ref ? (
              <WorkspaceLink
                key={label}
                className="icon-button"
                view={section}
                token={ref}
                aria-label={label}
                title={label}
              >
                <Icon size={15} aria-hidden="true" />
              </WorkspaceLink>
            ) : (
              <button
                key={label}
                className="icon-button"
                type="button"
                aria-label={label}
                disabled
              >
                <Icon size={15} aria-hidden="true" />
              </button>
            ),
          )}
        </nav>
      )}
    </div>
  );
}

export function WorkspaceRoute({ children }: { children: ReactNode }) {
  const { section } = useParams<{ section?: Section }>();
  const search = useSearchParams();
  const tokenRef =
    search.getAll('token').length === 1 ? search.get('token') : null;
  if (
    !section ||
    !sections.includes(section) ||
    (tokenRef !== null && !isTokenRef(tokenRef))
  ) {
    return children;
  }
  return (
    <>
      <Workspace section={section} tokenRef={tokenRef ?? defaultToken} />
      {children}
    </>
  );
}

function Workspace({
  section,
  tokenRef,
}: {
  section: Section;
  tokenRef: string;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [trail, setTrail] = useState([tokenRef]);
  const [knownProfiles, setKnownProfiles] = useState(
    () => new Map<string, TokenProfile>(),
  );
  const lastToken = useRef(tokenRef);
  const focusAfterRefocus = useRef<string | null>(null);
  const main = useRef<HTMLElement>(null);
  const askTrigger = useRef<HTMLButtonElement>(null);
  const tokenIndex = trail.indexOf(tokenRef);
  const currentDiscovery = discovery.find(({ id }) => id === section);
  const knownToken = knownProfiles.get(tokenRef);
  const profile = useMarket<TokenProfile>(
    currentDiscovery
      ? null
      : { op: 'token', token: tokenRef },
  );
  const token = profile.data ?? (profile.loading ? knownToken : undefined);
  // The flow opens on the 30-day sample; 24H reads the main pool's latest trades.
  const [traceWindow, setTraceWindow] = useState<TraceWindow>('30d');
  // A deep read (50 buyers and 50 sellers) runs only for the token it was asked for.
  const [deepToken, setDeepToken] = useState<string | null>(null);
  const deep = traceWindow === '30d' && !!token?.address && deepToken === token.address;
  const traceState = useMarket<MigrationTrace>(token?.address && (section === 'migration-timeline' || section === 'community-intelligence')
    ? { op: 'migration-evidence', token: token.address, window: traceWindow, ...(deep ? { depth: 'deep' } : {}) } : null);
  const requestDeep = token?.address ? () => setDeepToken(token.address!) : undefined;
  const trace = traceState.data;

  useEffect(() => {
    const loaded = profile.data;
    if (!loaded) return;
    setKnownProfiles((known) => new Map(known).set(tokenRef, loaded));
  }, [profile.data, tokenRef]);

  useEffect(() => {
    if (token && focusAfterRefocus.current === tokenRef) {
      focusAfterRefocus.current = null;
      main.current?.focus({ preventScroll: true });
    }
  }, [token, tokenRef]);

  useEffect(() => {
    const previous = lastToken.current;
    lastToken.current = tokenRef;
    if (previous === tokenRef) return;
    setTrail((visited) => {
      if (visited.includes(tokenRef)) return visited;
      const from = visited.indexOf(previous);
      return [...(from < 0 ? visited : visited.slice(0, from + 1)), tokenRef];
    });
  }, [tokenRef]);

  useEffect(() => {
    setCollapsed(readLocalData(sidebarData) === 'collapsed');
  }, []);
  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    writeLocalData(sidebarData, next ? 'collapsed' : 'expanded');
  }

  return (
    <div
      className="app workspace-app"
      data-collapsed={collapsed}
      data-ask-open={askOpen && section !== 'nec-ai'}
    >
      <a className="skip-link" href="#workspace-main">
        Skip to research
      </a>
      <Sidebar
        section={section}
        token={tokenRef}
        collapsed={collapsed}
        toggle={toggle}
      />
      <div className="workspace-body">
        <header className="workspace-top">
          <div className="workspace-mobile-brand">
            <Wordmark />
          </div>
          <span className="network-pill">
            <TokenIcon token={nativeSol} /> Solana
          </span>
          {section !== 'token-explorer' && <TokenSearch scope={section === 'graveyard' ? 'discovery' : undefined} />}
          <WalletButton />
          <ThemeToggle />
        </header>
        <main
          className="workspace-main"
          id="workspace-main"
          ref={main}
          data-section={section}
          data-workspace={currentDiscovery ? 'discovery' : 'token'}
          tabIndex={-1}
        >
          {currentDiscovery ? (
            <header className="workspace-page-heading">
              <p className="technical-label">Discovery</p>
              <h1>{currentDiscovery.label}</h1>
              <p>{currentDiscovery.detail}</p>
              <WorkspaceLink
                className="discovery-return text-link"
                view="migration-timeline"
                token={tokenRef}
              >
                <LayoutGrid size={15} aria-hidden="true" /> Token analysis
              </WorkspaceLink>
            </header>
          ) : (
            // Measured frame: the header lays out by the room it has (narrower when Nec AI is open), not the window.
            <div className="token-header-frame">
              <header className="token-workspace-header">
                <TokenContext
                  token={token}
                  tokenRef={tokenRef}
                  loading={profile.loading}
                  section={section}
                  previous={trail[tokenIndex - 1]}
                  next={tokenIndex >= 0 ? trail[tokenIndex + 1] : undefined}
                />
                <TokenNavigation section={section} token={tokenRef} />
                {token && <TokenTrade key={tokenRef} token={token} trace={trace} />}
              </header>
            </div>
          )}
          <div className="research-content" key={section}>
            {!currentDiscovery && !token && <DataStatus {...profile} />}
            {section === 'migration-index' && token && <MigrationIndex key={token.id} token={token} />}
            {section === 'overview' && token && (
              <Overview key={token.id} token={token} />
            )}
            {section === 'migration-timeline' && token && (
              <Fragment key={tokenRef}>
                {trace && (trace.buys.matched > 0 || trace.sells.matched > 0) ? <Timeline
                  token={token}
                  trace={trace}
                  window={traceWindow}
                  onWindow={setTraceWindow}
                  onDeep={requestDeep}
                  onToken={(next, keyboard) => {
                    if (next.id === token.id) return;
                    focusAfterRefocus.current = keyboard ? next.id : null;
                    scrollToWorkspaceStart();
                    router.push(workspaceUrl('migration-timeline', next.id), {
                      scroll: false,
                    });
                  }}
                /> : <section className="timeline glass-panel timeline-shell research-panel">
                  <div className="research-heading"><h2>Migration flow map</h2><WindowToggle value={traceWindow} onChange={setTraceWindow} /></div>
                  <EvidenceState loading={traceState.loading} loadingText={deep ? 'Reviewing 50 buyers and 50 sellers across 30 days of CoinGecko trades. This takes about a minute…' : traceWindow === '30d' ? 'Reviewing 30 days of CoinGecko trades. This can take up to 45 seconds…' : undefined} reason={traceState.error ?? trace?.reason ?? 'No Solana mint is available for this token.'} retry={traceState.error ? traceState.retry : undefined} />
                  {trace?.pool && <><Coverage trace={trace} side="buy" /><Coverage trace={trace} side="sell" /></>}
                </section>}
                <MigrationEvidence token={token} state={traceState} />
              </Fragment>
            )}
            {section === 'community-intelligence' && token && (
              <CommunityAnalysis token={token} tokenRef={tokenRef} traceState={traceState} />
            )}
            {section === 'token-explorer' && <TokenExplorer />}
            {section === 'migration-radar' && <MigrationRadar />}
            {section === 'nec-ai' && <NecAI token={knownToken ? { symbol: knownToken.symbol, id: tokenRef } : undefined} />}
            {section === 'graveyard' && <Graveyard />}
            <DataCredit detail={dataSources[section]} />
          </div>
        </main>
        <Attribution />
      </div>
      {section !== 'nec-ai' && (
        <NecAIPanel
          open={askOpen}
          token={(token ?? knownToken) ? { symbol: (token ?? knownToken)!.symbol, id: tokenRef } : undefined}
          launcher={askTrigger}
          onOpen={() => setAskOpen(true)}
          onClose={(restoreFocus) => {
            setAskOpen(false);
            if (restoreFocus) requestAnimationFrame(() => askTrigger.current?.focus({ preventScroll: true }));
          }}
        />
      )}
      <MobileNavigation section={section} token={tokenRef} />
    </div>
  );
}
