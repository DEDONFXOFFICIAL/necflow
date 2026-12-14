import Link from 'next/link';
import { SupportEmail } from '../support-email';

export const metadata = {
  title: 'Privacy policy',
  description: 'How the NecTrader Android app handles wallet data, research requests, AI chats and alerts.',
};

export default function PrivacyPage() {
  return (
    <article>
      <h1>Privacy policy</h1>
      <small>NecTrader for Android · Updated 15 December 2026</small>
      <p>
        This policy covers the NecTrader Android app and the NecFlow services it uses.
        You can research a token without creating an account or connecting a wallet.
      </p>

      <h2>Research and network requests</h2>
      <p>
        NecTrader sends searches, token addresses and report requests to NecFlow. We look up
        prices, trades and public blockchain activity through providers including CoinGecko,
        Helius and Solana network nodes. Loading a token image can also contact its host.
        Services that receive requests can see technical information such as your IP address,
        request time and requested URL. We use IP addresses to limit excessive requests.
      </p>

      <h2>Connecting a wallet</h2>
      <p>
        If you connect, your wallet shares the selected public address through Seeker Connect.
        NecTrader and NecFlow use it to look up balances, transaction history and trading activity.
        Your wallet controls signing. NecTrader never asks for your private key or recovery phrase.
      </p>
      <p>
        Quotes and swaps can send your public address, token pair, amounts, order details and
        signed transaction to NecFlow, Jupiter and Solana network providers. Transfers also
        include the recipient address. Confirmed blockchain activity is public and permanent.
        Anyone may be able to link it to other activity involving the same wallet.
      </p>

      <h2>Nec AI</h2>
      <p>
        When you send a question, the app sends up to 12 recent chat messages and details of up to
        20 holdings to NecFlow. These details can include token symbols, mint addresses and estimated
        dollar values. To generate an answer, NecFlow shares relevant context and research results
        with its configured AI provider. This can be Anthropic, OpenAI, Groq or a model provider
        through OpenRouter. Leave personal details and wallet secrets out of your messages.
      </p>

      <h2>Camera, alerts and storage</h2>
      <p>
        The optional camera scanner reads QR codes on your device. It does not upload camera images.
        A decoded address or link can be used in a research or transaction request.
        Watched tokens and exit plans can trigger background requests for prices and seller activity.
        Android may show local notifications on your lock screen.
      </p>
      <p>
        Your device can retain wallet session information, watchlists, alerts, entry prices, exit
        plans, transaction references and pending swap details across restarts. The app checks
        pending swaps for up to 24 hours. Other saved items can remain until you remove them or
        clear app storage. Hosting, wallet, data and AI providers have their own retention policies.
      </p>

      <h2>Your choices and contact</h2>
      <p>
        Disconnect your wallet and revoke access in its settings. Android settings let you disable
        camera access and notifications or clear NecTrader storage. Clearing storage removes local
        plans and alerts and cannot erase blockchain records.
      </p>
      <p>
        For privacy questions or requests to access, correct or delete your data, email{' '}
        <SupportEmail />. Never send a recovery phrase, private key or password.
        See also our <Link href="/nectrader/terms">terms of use</Link>.
      </p>
    </article>
  );
}
