'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Copy,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Route,
  TrendingDown,
  Users,
} from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readLocalData, sidebarData, writeLocalData } from '../lib/local-data';
import {
  defaultToken,
  isMint,
  isTokenRef,
  sections,
  usd,
  workspaceUrl,
  type Section,
  type TokenProfile,
} from '../lib/market-types';
import { AskNecFlow } from './ask-necflow';
import { Attribution, ThemeToggle, Wordmark } from './brand';
import { Graveyard } from './graveyard-ledger';
import { MigrationRadar, TokenExplorer } from './live-discovery';
import { CommunityAnalysis, DataStatus, Overview } from './market-analysis';
import { buildScenario, getMigration, snapshots } from './migration-data';
import { MigrationEvidence } from './migration-evidence';
import { Timeline } from './timeline';
import { NecOrb, useQuietBreath, type NecOrbMode } from './nec-orb';
import { usePriceWatch } from './nec-price-watch';
import { TokenPalette } from './token-palette';
import { WorkbenchSkeleton, WorkspaceDataSkeleton } from './workbench-loading';
import { WorkbenchNumber } from './workbench-number';
import {
  illustrativeTokens,
  SolanaMark,
  TokenIcon,
  type Token,
} from './tokens';
import { useMarket } from './use-market';
import { scrollToWorkspaceStart, WorkspaceLink } from './workspace-link';

const tokenViews = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    icon: LayoutGrid,
  },
  {
    id: 'migration-timeline',
    label: 'Migration Timeline',
    shortLabel: 'Timeline',
    icon: Route,
  },
  {
    id: 'community-intelligence',
    label: 'Community Intelligence',
    shortLabel: 'Community',
    icon: Users,
  },
] as const;

const discovery = [
  {
    id: 'token-explorer',
    label: 'Token Explorer',
    icon: Compass,
    detail: 'Compare Solana tokens by price, market cap, and trading volume.',
  },
  {
    id: 'migration-radar',
    label: 'Migration Radar',
    icon: Radar,
    detail: 'Track volume, price changes, and liquidity in trending Solana pools.',
  },
  {
    id: 'graveyard',
    label: 'Graveyard',
    icon: TrendingDown,
    detail:
      'Find Solana tokens below their recorded highs and down over 30 days.',
  },
] as const;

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
          view="overview"
          token={token}
          aria-current={
            section === 'overview'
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
      {discovery.map(({ id, label, icon: Icon }) => (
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
  primary,
}: {
  token?: TokenProfile;
  tokenRef: string;
  loading: boolean;
  section: Section;
  previous?: string;
  next?: string;
  primary: boolean;
}) {
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const address = token ? token.address : isMint(tokenRef) ? tokenRef : null;
  const copied = address !== null && copiedAddress === address;
  const title = token?.name ?? (loading ? 'Loading token' : 'Token analysis');
  const Heading = primary ? 'h1' : 'p';
  return (
    <div className="token-context" aria-busy={loading && !token}>
      {token ? (
        <TokenIcon token={token} />
      ) : (
        <span
          className="token-icon token-context-placeholder"
          data-loading={loading}
          aria-hidden="true"
        />
      )}
      <div>
        <Heading className="token-context-title">
          <span className="token-context-name" data-loading={loading && !token} title={title}>
            {title}
          </span>
          {token && (
            <span className="token-context-symbol" title={token.symbol}>
              {token.symbol}
            </span>
          )}
        </Heading>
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

function IllustrativeSandbox({
  selected,
  onToken,
  tokenRef,
}: {
  selected: Token;
  onToken: (token: Token, keyboard: boolean) => void;
  tokenRef: string;
}) {
  const [snapshot, setSnapshot] = useState(snapshots.length - 1);
  const catalog = useMemo(
    () => [
      selected,
      ...illustrativeTokens.filter(({ id }) => id !== selected.id),
    ],
    [selected],
  );
  const scenario = useMemo(
    () => buildScenario(catalog, snapshot),
    [catalog, snapshot],
  );
  const data = useMemo(
    () => getMigration(selected, scenario),
    [selected, scenario],
  );

  return (
    <>
      <Timeline
        token={selected}
        snapshot={snapshot}
        setSnapshot={setSnapshot}
        onToken={onToken}
        data={data}
      />
      <MigrationEvidence
        token={selected}
        tokenRef={tokenRef}
        snapshot={snapshot}
        data={data}
      />
    </>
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
  const [thinking, setThinking] = useState(false);
  const watch = usePriceWatch();
  const orbMode: NecOrbMode = watch.alert?.highlight ? 'alert' : thinking ? 'thinking' : 'idle';
  const quiet = useQuietBreath(orbMode === 'idle');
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
  const profile = useMarket<TokenProfile>({ op: 'token', token: tokenRef });
  const token = profile.data ?? (profile.loading ? knownToken : undefined);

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
      data-ask-open={askOpen}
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
            <SolanaMark /> Solana
          </span>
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
          <header className="token-workspace-header">
            <div className="workbench-header-identity">
              <TokenContext
                token={token}
                tokenRef={tokenRef}
                loading={profile.loading}
                section={section}
                previous={trail[tokenIndex - 1]}
                next={tokenIndex >= 0 ? trail[tokenIndex + 1] : undefined}
                primary={!currentDiscovery}
              />
              <button
                type="button"
                className="subtle-button ask-necflow-trigger"
                data-nec-orb-region
                ref={askTrigger}
                aria-label="Ask NecFlow"
                aria-expanded={askOpen}
                aria-controls={askOpen ? 'ask-necflow-panel' : undefined}
                onClick={() => setAskOpen((previous) => !previous)}
              >
                <NecOrb mode={askOpen ? 'idle' : orbMode} quiet={quiet && !askOpen} enabled={!askOpen} />
                <span>Ask NecFlow</span>
              </button>
              <TokenPalette />
            </div>
            <div className="workbench-header-research">
              <TokenNavigation section={section} token={tokenRef} />
              <div className="workbench-token-price" role="group" aria-label="Latest token price">
                {profile.loading && !token ? (
                  <WorkbenchSkeleton kind="metrics" label="Loading token price" />
                ) : (
                  <>
                    <strong><WorkbenchNumber key={tokenRef} value={token?.price} format={usd} empty="Unavailable" /></strong>
                    <span>{token ? 'USD · ' + token.source : 'USD price'}</span>
                  </>
                )}
              </div>
            </div>
          </header>
          {currentDiscovery && section !== 'graveyard' && (
            <header className="workspace-page-heading">
              <p className="technical-label">Discovery</p>
              <h1>{currentDiscovery.label}</h1>
              <p>{currentDiscovery.detail}</p>
              <WorkspaceLink
                className="discovery-return text-link"
                view="overview"
                token={tokenRef}
              >
                <LayoutGrid size={15} aria-hidden="true" /> Token analysis
              </WorkspaceLink>
            </header>
          )}
          <div className="research-content" key={section}>
            {!currentDiscovery && !token && (
              profile.loading ? <WorkspaceDataSkeleton section={section} /> : <DataStatus {...profile} />
            )}
            {section === 'overview' && token && (
              <Overview key={token.id} token={token} />
            )}
            {section === 'migration-timeline' && token && (
              <IllustrativeSandbox
                key={tokenRef}
                selected={token}
                tokenRef={tokenRef}
                onToken={(next, keyboard) => {
                  if (next.id === token.id) return;
                  focusAfterRefocus.current = keyboard ? next.id : null;
                  scrollToWorkspaceStart();
                  router.push(workspaceUrl('migration-timeline', next.id), {
                    scroll: false,
                  });
                }}
              />
            )}
            {section === 'community-intelligence' && token && (
              <CommunityAnalysis token={token} tokenRef={tokenRef} />
            )}
            {section === 'token-explorer' && <TokenExplorer />}
            {section === 'migration-radar' && <MigrationRadar />}
            {section === 'graveyard' && <Graveyard />}
          </div>
        </main>
        <Attribution />
      </div>
      <AskNecFlow
        open={askOpen}
        section={section}
        token={token ?? knownToken}
        tokenRef={tokenRef}
        mode={orbMode}
        quiet={quiet}
        thinking={thinking}
        watch={watch}
        onThinkingChange={setThinking}
        onOpen={() => setAskOpen(true)}
        onClose={(restoreDesktopFocus) => {
          setAskOpen(false);
          if (restoreDesktopFocus) askTrigger.current?.focus();
        }}
      />
      <p className="sr-only" role="status">
        {watch.alert ? watch.alert.rule.symbol + ' price rule met at ' + usd(watch.alert.quote.price) + ' USD.' : ''}
      </p>
      <MobileNavigation section={section} token={tokenRef} />
    </div>
  );
}
