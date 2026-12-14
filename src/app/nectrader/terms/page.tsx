import Link from 'next/link';
import { SupportEmail } from '../support-email';

export const metadata = {
  title: 'Terms of use',
  description: 'Terms for using NecTrader research, alerts and Solana wallet features.',
};

export default function TermsPage() {
  return (
    <article>
      <h1>Terms of use</h1>
      <small>NecTrader for Android · Updated 15 December 2026</small>
      <p>
        These terms govern your use of NecTrader and the NecFlow services it accesses.
        By using the app you agree to them. If you disagree, stop using the app.
        Read our <Link href="/nectrader/privacy">privacy policy</Link> to see how we handle data.
      </p>

      <h2>Who may use NecTrader</h2>
      <p>
        You must be able to enter into these terms and be permitted to use each feature where
        you live. Use only wallets you have authority to operate. Do not use the app to commit
        fraud, manipulate markets, evade legal restrictions, bypass access controls or disrupt services.
      </p>

      <h2>Making decisions</h2>
      <p>
        NecTrader provides research tools. It does not provide investment advice or recommend
        specific tokens. Reports use sampled transactions. A wallet may represent a bot, a router
        or several people. Data and AI responses may be incomplete, delayed or wrong.
        Verify token addresses and make your own decisions. You could lose your entire investment.
      </p>
      <p>
        An exit plan provides a reminder. It cannot place a trade for you. Background checks
        depend on your device, connection and permissions, so alerts can arrive late or never arrive.
      </p>

      <h2>Wallet approvals and fees</h2>
      <p>
        You control your wallet and are responsible for protecting access to it. Review the
        destination, assets, amount, minimum output, slippage and fees before approving any request.
        Network and third-party fees may apply. NecFlow may receive a referral fee on eligible
        Jupiter swaps. Check the quote for any NecFlow fee.
      </p>
      <p>
        Quotes can expire. Prices and liquidity can change before execution. Failed transactions
        can still incur network fees. We cannot reverse a confirmed Solana transaction,
        recover your keys or restore access to a lost wallet.
      </p>

      <h2>Availability and changes</h2>
      <p>
        Wallets, exchanges, network nodes and data providers operate independently and may impose
        their own terms. Features can change or become unavailable. We cannot guarantee continuous
        access or a particular result. These terms do not limit rights you have under applicable
        law that cannot be waived.
      </p>
      <p>
        We will post revised terms here with an updated date. For questions about these terms,
        email <SupportEmail />. Never send a recovery phrase, private key or password.
      </p>
    </article>
  );
}
