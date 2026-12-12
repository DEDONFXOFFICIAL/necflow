'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  BookmarkPlus,
  Check,
  ClipboardPaste,
  Download,
  Route,
  Sparkles,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { pickFeaturedToken, workspaceUrl, type TokenProfile, type TokenPulse } from '../lib/market-types';
import { flowBucket, type MigrationTrace, type TraceAsset } from '../lib/trace-types';
import { Attribution } from './brand';
import { destinationToken, percent } from './migration-data';
import { migrationStory } from './migration-story';
import { VerdictPill } from './migration-story-view';
import { TokenSearch } from './token-search';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

const nectraderDownload = 'https://github.com/DEDONFXOFFICIAL/nectrader/releases/latest';
const repository = 'https://github.com/DEDONFXOFFICIAL/necflow';

/** Sellers' next buys, most common first, with each token's share of all next buys. */
function nextBuys(trace: MigrationTrace) {
  const counts = new Map<string, { asset: TraceAsset; count: number }>();
  for (const row of trace.laterBuys) {
    const entry = counts.get(row.asset.id) ?? { asset: row.asset, count: 0 };
    entry.count++;
    counts.set(row.asset.id, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).flatMap(({ asset, count }) => {
    const token = destinationToken(asset);
    return token ? [{ token, share: count / trace.laterBuys.length, count }] : [];
  }).slice(0, 4);
}

/** One short line on the 30-day follow-up: how many sellers were followed and what they did. */
function followLine(trace: MigrationTrace) {
  const follow = trace.followUp;
  if (!follow?.sellers) return null;
  const rotated = trace.laterBuys.filter(row => flowBucket(row.asset.group) === 'tokens').length;
  const waiting = Math.max(0, follow.sellers - follow.bought);
  return `${follow.sellers} sellers followed for ${follow.days} days · ${rotated} moved into other tokens${waiting ? ` · ${waiting} still waiting` : ''}`;
}

const count = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

const stats = [
  { value: '30 days', label: 'Each seller followed after the sale' },
  { value: '50', label: 'Wallets reviewed per token' },
  { value: '4', label: 'Ways to read a community' },
  { value: '1 tap', label: 'To follow, on web or phone' },
];

const builtOn = ['CoinGecko', 'Solana', 'Jupiter', 'Phantom', 'Solflare', 'Seeker'];

const alerts = [
  'Rotation alerts', 'Price exit plans', 'Watchlist on any device', 'Notification inbox',
  'Swaps confirmed on Solana', 'No account needed',
];

const steps = [
  { Icon: ClipboardPaste, title: 'Paste a token', text: 'Any Solana mint address, or pick one from the Radar or the Graveyard.' },
  { Icon: Route, title: 'See where its people went', text: 'Sellers are followed for 30 days to the next token they bought.' },
  { Icon: BookmarkPlus, title: 'Follow or watch', text: 'Follow them in one tap, or get an alert the moment they move.' },
];

const audiences = [
  { Icon: TrendingDown, title: 'Holders', text: 'See when your community starts leaving, and where it is heading, before the chart shows it.' },
  { Icon: Users, title: 'Traders', text: 'Find the tokens communities are rotating into while they are still early.' },
  { Icon: Sparkles, title: 'Communities', text: 'Know who is arriving, who is leaving and which communities you share people with.' },
];

const questions = [
  { q: 'Where does the data come from?', a: 'Live on-chain trades and pools from the CoinGecko API, read straight from Solana. Nothing is self-reported.' },
  { q: 'Do I need an account?', a: 'No. Research is open to everyone. Connect a Solana wallet only when you want to follow a community.' },
  { q: 'Which wallets work?', a: 'Phantom, Solflare and other Solana wallets on the web, and Seeker or any Android wallet in NecTrader.' },
  { q: 'Is my swap safe?', a: 'You approve every swap in your own wallet. NecFlow only calls it done once Solana confirms it.' },
  { q: 'What does it cost?', a: 'Research is free. Swaps go through Jupiter with a 0.5% NecFlow fee shown before you approve.' },
];

/** A token for the live panels, chosen after load so each visit shows a different community. */
function useFeatured() {
  const panel = useRef<HTMLDivElement>(null);
  const [featured, setFeatured] = useState<string | null>(null);
  useEffect(() => {
    const pick = () => setFeatured(pickFeaturedToken());
    if (!panel.current || typeof IntersectionObserver !== 'function') { pick(); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      pick();
      observer.disconnect();
    }, { rootMargin: '300px' });
    observer.observe(panel.current);
    return () => observer.disconnect();
  }, []);
  return { panel, featured };
}

function Feature({ id, title, text, link, flip, children }: {
  id: string; title: string; text: string; link?: { href: string; label: string; external?: boolean };
  flip?: boolean; children: React.ReactNode;
}) {
  return (
    <section className={'lp-feature' + (flip ? ' lp-flip' : '')} aria-labelledby={id} data-landing-reveal="">
      <div className="lp-feature-copy">
        <h2 id={id}>{title}</h2>
        <p>{text}</p>
        {link && (link.external
          ? <a className="lp-more" href={link.href} target="_blank" rel="noreferrer">{link.label} <ArrowRight size={15} aria-hidden="true" /></a>
          : <Link className="lp-more" href={link.href} prefetch={false}>{link.label} <ArrowRight size={15} aria-hidden="true" /></Link>)}
      </div>
      <div className="lp-panel">{children}</div>
    </section>
  );
}

function PanelBar({ title, aside }: { title: React.ReactNode; aside?: React.ReactNode }) {
  return <div className="lp-panel-bar"><span>{title}</span>{aside}</div>;
}

function Loading({ lines = 4 }: { lines?: number }) {
  return <div className="lp-panel-body" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index} className="lp-line-skeleton" />)}</div>;
}

export function LandingSections() {
  const { panel, featured } = useFeatured();
  const profile = useMarket<TokenProfile>(featured ? { op: 'token', token: featured } : null);
  const token = profile.data;
  const traceState = useMarket<MigrationTrace>(token?.address ? { op: 'migration-evidence', token: token.address, window: '30d' } : null);
  const pulseState = useMarket<TokenPulse>(token?.address ? { op: 'pulse', token: token.id } : null);
  const trace = traceState.data;
  const story = trace && token ? migrationStory(trace, token.symbol) : null;
  const next = trace ? nextBuys(trace) : [];
  const follow = trace ? followLine(trace) : null;
  const pulse = pulseState.data?.windows.filter(row => row.buyers !== null && row.sellers !== null) ?? [];
  const windowName: Record<string, string> = { m5: '5 min', h1: '1 hour', h6: '6 hours', h24: '24 hours' };

  return (
    <>
      <section className="lp-section lp-stats" aria-label="NecFlow in numbers" data-landing-reveal="">
        <dl>
          {stats.map(({ value, label }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <p className="lp-built">
          <span>Built on</span>
          {builtOn.map(name => <strong key={name}>{name}</strong>)}
        </p>
      </section>

      <div ref={panel}>
        <Feature id="lp-next" title="See where a community goes next"
          text="When people sell a token, NecFlow follows them for 30 days and shows the next token they bought. One map, plain verdicts, live from the chain."
          link={token ? { href: workspaceUrl('migration-timeline', token.id), label: `Open ${token.symbol}'s Timeline` } : undefined}>
          <PanelBar title={token ? <><TokenIcon token={token} /> {token.symbol} · Migration Timeline</> : 'Migration Timeline'}
            aside={story ? <VerdictPill verdict={story.verdict} /> : null} />
          {story && trace ? (
            <div className="lp-panel-body">
              <p className="lp-panel-lead">{story.headline}</p>
              {next.length ? <ol className="lp-bars" role="list">
                {next.map(({ token: item, share }) => (
                  <li key={item.id}>
                    <span className="lp-bar-label"><TokenIcon token={item} /> {item.symbol}</span>
                    <span className="lp-bar"><i style={{ width: `${Math.max(4, share * 100)}%` }} /></span>
                    <span className="lp-bar-value">{percent.format(share)}</span>
                  </li>
                ))}
              </ol> : null}
              {follow && <p className="lp-panel-foot">{follow}</p>}
            </div>
          ) : traceState.error || profile.error ? <div className="lp-panel-body"><p className="lp-panel-foot">This community’s map is loading slowly. Open the Timeline to see it live.</p></div> : <Loading />}
        </Feature>
      </div>

      <Feature id="lp-pulse" flip title="Know who is arriving and who is leaving"
        text="Buyers and sellers counted as people, not dollars, from five minutes to a full day. Flow Pressure and Community Intelligence show the whole picture."
        link={token ? { href: workspaceUrl('community-intelligence', token.id), label: 'Open Community Intelligence' } : undefined}>
        <PanelBar title={token ? `${token.symbol} · people trading` : 'People trading'} aside={<span className="lp-legend"><i data-side="buy" /> Buyers <i data-side="sell" /> Sellers</span>} />
        {pulse.length ? (
          <div className="lp-panel-body">
            <ul className="lp-split" role="list">
              {pulse.map(row => {
                const buyers = row.buyers ?? 0, sellers = row.sellers ?? 0, total = buyers + sellers || 1;
                return (
                  <li key={row.window}>
                    <span className="lp-split-name">{windowName[row.window]}</span>
                    <span className="lp-split-bar" aria-label={`${buyers} buyers, ${sellers} sellers`}>
                      <i data-side="buy" style={{ width: `${(buyers / total) * 100}%` }} />
                      <i data-side="sell" style={{ width: `${(sellers / total) * 100}%` }} />
                    </span>
                    <span className="lp-split-count">{count.format(buyers)} / {count.format(sellers)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : pulseState.error ? <div className="lp-panel-body"><p className="lp-panel-foot">Live counts are busy right now.</p></div> : <Loading />}
      </Feature>

      <Feature id="lp-ai" title="Ask Nec AI in plain words"
        text="Paste a contract address or ask about your holdings. Nec AI reads the same live data and tells you if a community is followable, fading or gone."
        link={{ href: workspaceUrl('nec-ai'), label: 'Ask Nec AI' }}>
        <PanelBar title={<><Sparkles size={15} aria-hidden="true" /> Nec AI</>} aside={<span className="lp-muted">Example</span>} />
        <div className="lp-panel-body lp-chat">
          <p className="lp-bubble lp-bubble-user">Is {token?.symbol ?? 'this token'} still followable?</p>
          <p className="lp-bubble">
            {story
              ? <><strong>{story.verdict === 'accumulating' ? 'Followable.' : story.verdict === 'exiting' || story.verdict === 'rotating' ? 'Fading.' : 'Steady.'}</strong> {story.headline}</>
              : 'Reading 30 days of buyers and sellers…'}
          </p>
        </div>
      </Feature>

      <Feature id="lp-follow" flip title="Follow in one tap, on the web or your phone"
        text="Connect Phantom, Solflare or Seeker and follow a community into its next token. Your wallet signs, Solana confirms, and NecFlow only says done when it is."
        link={{ href: nectraderDownload, label: 'Get NecTrader for Android', external: true }}>
        <PanelBar title={<><Wallet size={15} aria-hidden="true" /> Follow into {next[0]?.token.symbol ?? 'the next token'}</>} />
        <div className="lp-panel-body lp-swap">
          <div><small>You pay</small><strong>0.25 SOL</strong></div>
          <div><small>You receive (estimated)</small><strong>{next[0]?.token.symbol ?? 'Token'}</strong></div>
          <p className="lp-confirmed"><Check size={15} aria-hidden="true" /> Confirmed on Solana</p>
        </div>
      </Feature>

      <section className="lp-feature" aria-labelledby="lp-alerts" data-landing-reveal="">
        <div className="lp-feature-copy">
          <h2 id="lp-alerts">Alerts when a community moves</h2>
          <p>Watch a token and NecTrader tells you when its people start moving, or when your price target is reached, even with the app closed.</p>
          <ul className="lp-checks" role="list">
            {alerts.map(item => <li key={item}><Check size={15} aria-hidden="true" /> {item}</li>)}
          </ul>
        </div>
        <div className="lp-panel">
          <PanelBar title={<><Bell size={15} aria-hidden="true" /> Inbox</>} aside={<span className="lp-muted">3 new</span>} />
          <ul className="lp-panel-body lp-notes" role="list">
            <li><strong>{token?.symbol ?? 'A community'} is rotating</strong><span>Sellers are moving into {next[0]?.token.symbol ?? 'a new token'}.</span></li>
            <li><strong>Take-profit reached</strong><span>Up 40% from the price you paid.</span></li>
            <li><strong>Swap confirmed</strong><span>Solana confirmed your follow.</span></li>
          </ul>
        </div>
      </section>

      <section className="lp-section" aria-labelledby="lp-steps" data-landing-reveal="">
        <header className="lp-heading"><h2 id="lp-steps">How it works</h2><p>Three steps, no account.</p></header>
        <ol className="lp-steps" role="list">
          {steps.map(({ Icon, title, text }, index) => (
            <li key={title}>
              <span className="lp-step-number">{index + 1}</span>
              <Icon size={20} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="lp-section" aria-labelledby="lp-who" data-landing-reveal="">
        <header className="lp-heading"><h2 id="lp-who">Made for everyone in the long tail</h2><p>Tokens die. Communities move. Here is who it helps.</p></header>
        <ul className="lp-cards" role="list">
          {audiences.map(({ Icon, title, text }) => (
            <li key={title}><span className="panel-icon"><Icon size={18} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></li>
          ))}
        </ul>
      </section>

      <section className="lp-section lp-faq" aria-labelledby="lp-faq" data-landing-reveal="">
        <header className="lp-heading"><h2 id="lp-faq">Questions</h2></header>
        <div>
          {questions.map(({ q, a }) => (
            <details key={q}><summary>{q}</summary><p>{a}</p></details>
          ))}
        </div>
      </section>

      <section className="lp-cta" aria-labelledby="lp-cta-title" data-landing-reveal="">
        <div>
          <h2 id="lp-cta-title">Follow the flow</h2>
          <p id="lp-cta-hint">Paste a Solana mint address and see where its community went.</p>
          <TokenSearch prominent mintOnly descriptionId="lp-cta-hint" landmarkLabel="Closing token search" keyboardShortcut={false} />
          <div className="lp-cta-actions">
            <Link className="landing-action" href={workspaceUrl('migration-radar')} prefetch={false}>Open workspace</Link>
            <a className="lp-more" href={nectraderDownload} target="_blank" rel="noreferrer"><Download size={15} aria-hidden="true" /> Get NecTrader</a>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <nav aria-label="Footer">
          <div>
            <h3>Workspace</h3>
            <Link href={workspaceUrl('migration-radar')} prefetch={false}>Migration Radar</Link>
            <Link href={workspaceUrl('graveyard')} prefetch={false}>Graveyard</Link>
            <Link href={workspaceUrl('token-explorer')} prefetch={false}>Token Explorer</Link>
            <Link href={workspaceUrl('nec-ai')} prefetch={false}>Nec AI</Link>
          </div>
          <div>
            <h3>Token analysis</h3>
            <Link href={workspaceUrl('migration-timeline')} prefetch={false}>Migration Timeline</Link>
            <Link href={workspaceUrl('migration-index')} prefetch={false}>Flow Pressure</Link>
            <Link href={workspaceUrl('community-intelligence')} prefetch={false}>Community Intelligence</Link>
            <Link href={workspaceUrl('overview')} prefetch={false}>Overview</Link>
          </div>
          <div>
            <h3>NecTrader</h3>
            <a href={nectraderDownload} target="_blank" rel="noreferrer">Download for Android</a>
            <a href="https://github.com/DEDONFXOFFICIAL/nectrader" target="_blank" rel="noreferrer">NecTrader on GitHub</a>
          </div>
          <div>
            <h3>Project</h3>
            <a href={repository} target="_blank" rel="noreferrer">NecFlow on GitHub</a>
            <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a>
          </div>
        </nav>
        <Attribution showSource={false} />
      </footer>
    </>
  );
}
