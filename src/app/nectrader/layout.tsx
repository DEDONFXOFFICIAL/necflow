import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SupportEmail } from './support-email';
import styles from './nectrader.module.css';

export const metadata: Metadata = {
  title: { default: 'NecTrader for Android', template: '%s · NecTrader' },
  description: 'Research Solana token activity, set alerts and review Jupiter swap quotes with NecTrader.',
  icons: { icon: '/nectrader/icon.png' },
};

export default function NecTraderLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.site}>
      <header>
        <Link href="/nectrader" className={styles.brand}>
          <Image src="/nectrader/icon.png" alt="" width={44} height={44} />
          NecTrader
        </Link>
        <Link href="/">NecFlow ↗</Link>
      </header>
      <main>{children}</main>
      <footer>
        <Link href="/nectrader">NecTrader</Link>
        <Link href="/nectrader/privacy">Privacy policy</Link>
        <Link href="/nectrader/terms">Terms of use</Link>
        <SupportEmail label="Email support" />
      </footer>
    </div>
  );
}
