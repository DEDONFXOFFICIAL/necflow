import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { defaultToken, workspaceUrl, type Section } from '../lib/market-types';
import { TokenSearch } from './token-search';

const sections: { route: Section; title: string; detail: string }[] = [
  { route: 'overview', title: 'Overview', detail: 'Price history, trading volume, and market cap.' },
  { route: 'migration-timeline', title: 'Migration Timeline', detail: 'Modeled sale proceeds and their destinations.' },
  { route: 'community-intelligence', title: 'Community Intelligence', detail: 'Holder counts, pool activity, and coverage.' },
  { route: 'token-explorer', title: 'Token Explorer', detail: 'Search the Solana listings covered by CoinGecko.' },
  { route: 'migration-radar', title: 'Migration Radar', detail: 'Trending pools and recent trading activity.' },
  { route: 'graveyard', title: 'Graveyard', detail: 'Tokens ranked by decline from their recorded peak.' },
];

export function LandingSections() {
  return (
    <>
      <section className="ledger-index" aria-labelledby="ledger-index-title">
        <header>
          <h2 id="ledger-index-title">Read the ledger</h2>
          <p>Open a research view to inspect its figures and sources.</p>
        </header>
        <ul>
          {sections.map(({ route, title, detail }) => (
            <li key={route}>
              <Link href={workspaceUrl(route, defaultToken)} prefetch={false}>
                <span><strong>{title}</strong><span>{detail}</span></span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="ledger-index ledger-close" aria-labelledby="landing-close-title">
        <header>
          <h2 id="landing-close-title">Follow the flow</h2>
          <p id="landing-close-hint">Open a token by its Solana mint address.</p>
        </header>
        <TokenSearch
          prominent
          mintOnly
          descriptionId="landing-close-hint"
          landmarkLabel="Open token by mint address"
          keyboardShortcut={false}
        />
      </section>
    </>
  );
}
