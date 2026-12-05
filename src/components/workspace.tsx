'use client';

import {
  ArrowRight,
  ArrowUpRight,
  CodeXml,
  Compass,
  LayoutGrid,
  Moon,
  Radar,
  Route,
  Sun,
} from 'lucide-react';
import {
  useEffect,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { Timeline } from './timeline';
import { getMigration, snapshots, tokenBySymbol } from './migration-data';
import { TokenSearch } from './token-search';
import { SolanaMark, TokenIcon, tokens, type Token } from './tokens';

const views = [
  {
    id: 'overview',
    label: 'Overview',
    mobile: 'Overview',
    icon: LayoutGrid,
    title: 'Capital migration',
    description: 'Follow what happens after a token is sold.',
  },
  {
    id: 'token-explorer',
    label: 'Token Explorer',
    mobile: 'Explorer',
    icon: Compass,
    title: 'Token explorer',
    description: 'Choose a Solana token to explore its migration paths.',
  },
  {
    id: 'migration-timeline',
    label: 'Migration Timeline',
    mobile: 'Timeline',
    icon: Route,
    title: 'Migration timeline',
    description:
      'Trace capital and community activity across connected tokens.',
  },
  {
    id: 'migration-radar',
    label: 'Migration Radar',
    mobile: 'Radar',
    icon: Radar,
    title: 'Migration radar',
    description: 'Explore the tokens that appear as destinations after a sale.',
  },
] as const;

type View = (typeof views)[number]['id'];

function ThemeToggle() {
  function toggle() {
    const theme =
      document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('necflow-theme', theme);
    } catch {
      /* The current session still updates. */
    }
  }

  return (
    <button type="button" className="icon-button theme-toggle" onClick={toggle}>
      <Sun className="sun" size={18} aria-hidden="true" />
      <Moon className="moon" size={17} aria-hidden="true" />
      <span className="sr-only to-light">Switch to light mode</span>
      <span className="sr-only to-dark">Switch to dark mode</span>
    </button>
  );
}

function TokenDirectory({
  token,
  radar,
  snapshot,
  onSelect,
}: {
  token: Token;
  radar: boolean;
  snapshot: number;
  onSelect: (token: Token) => void;
}) {
  const options = radar
    ? getMigration(token.symbol, snapshot).destinations.flatMap(
        ({ to, evidence }) => {
          const next = tokenBySymbol.get(to);
          return next ? [{ item: next, evidence }] : [];
        },
      )
    : tokens.map((item) => ({ item, evidence: null }));
  return (
    <section
      className="glass-panel directory"
      aria-labelledby="directory-title"
    >
      <header className="timeline-header">
        <div className="timeline-title">
          <span className="panel-icon">
            {radar ? <Radar size={19} /> : <Compass size={19} />}
          </span>
          <div>
            <h2 id="directory-title">
              {radar
                ? `Destinations from ${token.symbol}`
                : 'Solana token directory'}
            </h2>
            <p>
              {radar
                ? 'Illustrative destinations for the current origin token'
                : 'Preview tokens available in this workspace'}
            </p>
          </div>
        </div>
        <span className="technical-label directory-label">
          <span className="status-dot" /> Illustrative data
        </span>
      </header>
      <ul className="directory-list">
        {options.map(({ item, evidence }) => (
          <li key={item.symbol}>
            <button type="button" onClick={() => onSelect(item)}>
              <TokenIcon token={item} />
              <strong>{item.symbol}</strong>
              <span>{item.name}</span>
              {evidence && (
                <small className="directory-evidence">
                  {evidence === 'capital'
                    ? 'Attributable capital'
                    : 'Community activity'}
                </small>
              )}
              <ArrowRight size={17} aria-label="Open token timeline" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Workspace() {
  const [view, setView] = useState<View>('overview');
  const [exploration, setExploration] = useState<{
    trail: Token[];
    index: number;
  }>({ trail: [tokens[0]], index: 0 });
  const [snapshot, setSnapshot] = useState(snapshots.length - 1);
  const token = exploration.trail[exploration.index];
  const viewIndex = views.findIndex(({ id }) => id === view);
  const current = views[viewIndex];

  useEffect(() => {
    function syncHash() {
      const hash = window.location.hash;
      const next = views.find(({ id }) => `#${id}` === hash);
      if (next || !hash) setView(next?.id ?? 'overview');
    }
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  function changeView(next: View) {
    setView(next);
    if (window.location.hash !== `#${next}`)
      window.history.pushState(null, '', `#${next}`);
  }

  function explore(next: Token) {
    setExploration(({ trail, index }) =>
      trail[index].symbol === next.symbol
        ? { trail, index }
        : { trail: [...trail.slice(0, index + 1), next], index: index + 1 },
    );
  }

  function selectToken(next: Token) {
    explore(next);
    changeView('migration-timeline');
  }

  function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
    const targetIndex = {
      ArrowLeft: (viewIndex + views.length - 1) % views.length,
      ArrowRight: (viewIndex + 1) % views.length,
      Home: 0,
      End: views.length - 1,
    }[event.key];
    if (targetIndex === undefined) return;
    event.preventDefault();
    const id = views[targetIndex].id;
    changeView(id);
    event.currentTarget.querySelector<HTMLButtonElement>(`#tab-${id}`)?.focus();
  }

  return (
    <div className="app">
      <a className="skip-link" href="#workspace">
        Skip to workspace
      </a>
      <header className="topbar frame">
        <a
          href="#overview"
          className="wordmark"
          aria-label="NecFlow home"
          onClick={(event) => {
            event.preventDefault();
            changeView('overview');
          }}
        >
          {/* The supplied wordmark is already optimized as a static asset. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="wordmark-dark"
            src="/necflow-wordmark.webp"
            width="560"
            height="129"
            alt=""
          />
          <img
            className="wordmark-light"
            src="/necflow-wordmark-light.webp"
            width="560"
            height="129"
            alt=""
          />
        </a>
        <div
          className="navigation"
          role="tablist"
          aria-label="Workspace views"
          data-component="workspace-tabs"
          onKeyDown={navigateTabs}
          style={{ '--active-tab': viewIndex } as CSSProperties}
        >
          <span className="nav-indicator" aria-hidden="true" />
          {views.map(({ id, icon: Icon, label, mobile }) => (
            <button
              type="button"
              key={id}
              id={`tab-${id}`}
              role="tab"
              aria-label={label}
              aria-selected={view === id}
              aria-controls="workspace-view"
              tabIndex={view === id ? 0 : -1}
              onClick={() => changeView(id)}
            >
              <Icon size={16} aria-hidden="true" />
              <span className="desktop-tab-label">{label}</span>
              <span className="mobile-tab-label">{mobile}</span>
            </button>
          ))}
        </div>
        <div className="topbar-tools">
          <div className="network-pill">
            <SolanaMark />
            <span>Solana</span>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="frame" id="workspace" tabIndex={-1}>
        <div
          id="workspace-view"
          role="tabpanel"
          aria-labelledby={`tab-${view}`}
          tabIndex={0}
        >
          <div className="workspace-intro">
            <div className="intro-copy" key={view}>
              <p className="technical-label eyebrow">
                <span aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>{' '}
                Capital migration intelligence
              </p>
              <h1>
                {current.title}
                <span aria-hidden="true">.</span>
              </h1>
              <p>{current.description}</p>
            </div>
            <TokenSearch onSelect={selectToken} />
          </div>
          <div className="workspace-content fade-in" key={view}>
            {view === 'overview' || view === 'migration-timeline' ? (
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
              />
            ) : (
              <TokenDirectory
                token={token}
                radar={view === 'migration-radar'}
                snapshot={snapshot}
                onSelect={selectToken}
              />
            )}
          </div>
        </div>
      </main>

      <footer className="site-footer frame">
        <div>
          <img src="/necflow-mark.webp" width="24" height="14" alt="" />
          <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
            Token imagery from CoinGecko{' '}
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
        <a
          href="https://github.com/DEDONFXOFFICIAL/necflow"
          target="_blank"
          rel="noreferrer"
        >
          <CodeXml size={15} aria-hidden="true" /> <span>GitHub</span>{' '}
          <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </footer>
    </div>
  );
}
