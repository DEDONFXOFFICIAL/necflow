import Image from 'next/image';
import { Download } from 'lucide-react';
import { nectraderDownloadPath, nectraderVersion } from '../../lib/nectrader';
import styles from './nectrader.module.css';

export default function NecTraderPage() {
  return (
    <section className={styles.hero}>
      <div>
        <h1>See what Solana sellers <em>bought next.</em></h1>
        <p>
          Pick a token or paste its mint address. NecTrader follows a sample of sales from the last
          30 days and shows which tokens those wallets bought next. Explore without connecting a wallet.
        </p>
        <p>
          Connect a Solana wallet to track holdings, set price alerts and review Jupiter swap quotes.
          You approve each trade in your wallet.
        </p>
        <a className={styles.download} href={nectraderDownloadPath}>
          <Download size={20} aria-hidden="true" /> Download for Android
        </a>
        <small>Preview {nectraderVersion} · ARM64 APK · Seeker compatible</small>
      </div>
      <div className={styles.screen}>
        <Image src="/nectrader/migration.jpg" width={1080} height={2400} loading="eager" sizes="(max-width: 400px) 80vw, 320px"
          alt="NecTrader showing token sale payouts and the next tokens bought by sampled sellers" />
      </div>
    </section>
  );
}
