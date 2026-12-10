# NecFlow

**Capital migration intelligence for Solana tokens.**

Tokens die. Capital moves. NecFlow is a research workspace that follows the money around a Solana token: what buyers paid with, what sellers received, which tokens those sellers bought next, and where the community is heading. Open any token by mint address, name, or symbol, and NecFlow reads its pools and trades through CoinGecko and GeckoTerminal to build the picture. Every view has a shareable URL.

**Live app:** [necflow.vercel.app](https://necflow.vercel.app/)

![NecFlow landing page](docs/screenshots/landing.png)

## Features

- **Migration Timeline.** Maps a token's sampled trades over time. It shows what buyers spent in the 24 hours before a sale and what sellers received at the sale. It then follows the sellers over the next 48 hours to see where that capital went. Each destination shows its share of the reviewed value, and the review reports how much of the sample it covers.
- **Flow Pressure (Migration Index).** A dial that compares buy and sell volume in the token's main pool over the last 15 minutes.
- **Community Intelligence.** Shows what reviewed sellers bought after leaving a token, the most common route they took, and how concentrated the top holders are.
- **Migration Radar.** Lists trending Solana pools by 24-hour volume, liquidity, and price move, showing where traders' attention is going.
- **Token Explorer.** Search, rank, and compare Solana token markets, with separate meme and utility views.
- **Graveyard.** A ledger of Solana tokens that peaked at a market cap of $800,000 or more and fell below $5,000. Each record shows the peak date and how far the token has fallen.
- **Nec AI.** A research assistant in every view. It answers questions about price, holders, trading activity, and migration flows from the same live data.
- **Buy and sell.** Jupiter quotes and swaps signed by a Wallet Standard wallet, available from any token.
- **NecTrader API.** Trading research routes: entry-position comparison, observed seller destinations, rotation alerts, and exit-capacity quotes.

The research views work without connecting a wallet. They publish aggregate findings and anonymous ranks, never wallet addresses or transaction signatures.

| Migration Timeline | Migration Radar | Graveyard |
| --- | --- | --- |
| ![Migration Timeline for WIF](docs/screenshots/migration-timeline.png) | ![Migration Radar](docs/screenshots/migration-radar.png) | ![Graveyard ledger](docs/screenshots/graveyard.png) |

## Hackathon

NecFlow is entered in the CoinGecko API × Superteam Long Tail hackathon. CoinGecko powers token discovery, price and market-cap history, the GeckoTerminal pool and trade feeds, and supported wallet and holder analytics. The app uses Solana mint addresses to identify assets and matches public on-chain activity on the server. The research views publish aggregate findings and anonymous ranks, with no wallet connection required. See the [Long Tail listing](https://superteam.fun/earn/hackathon/long-tail) and the [changelog since December 1, 2026](CHANGELOG.md).

## Local setup

Use Node.js 22 or later.

Nec AI lives in [`src/agent`](src/agent). The folder contains the conversation UI, movable launcher, reply logic, and styles.

```sh
npm ci
cp .env.example .env.local
```

Set `COINGECKO_API_KEY` in `.env.local`. Use `COINGECKO_PLAN=demo` for the Demo API or `COINGECKO_PLAN=pro` for a paid API key, including an Analyst key. The paid API family is separate from the subscription tier. CoinGecko wallet history, wallet PnL, and top-holder rows require Analyst access or higher. Set `HELIUS_API_KEY` to enable the named Solana coverage fallbacks. Keep the keys server-side. Run `npm run dev` and open `http://localhost:3000`. Use `npm run typecheck` and `npm run build` to verify changes, then `npm run start` to serve the production build locally.

## Vercel production

Use the standard **Next.js** framework preset with automatic output detection and a server runtime. In the Vercel project, set `COINGECKO_API_KEY` and, when available, `HELIUS_API_KEY` as **Sensitive** Production environment variables. Set `COINGECKO_PLAN` to the corresponding API family and redeploy. The server route handlers own both credentials.

## Data and evidence

- `/api/market` serves search, market data, and aggregates. Migration and balance results are cached for three minutes. Request caps, bounded parallelism, and timeouts preserve partial evidence during upstream failures.
- Explorer requests each market page from CoinGecko. It starts with CoinGecko's Solana Meme category. The Utility & other view shows Solana listings outside that category. Token search checks the full CoinGecko Solana listing index and [CoinGecko Onchain](https://docs.coingecko.com/reference/search-pools) for names and tickers. A Solana mint address lets CoinGecko look up an exact token directly.
- Explorer and Graveyard filter out known Solana stablecoins and assets CoinGecko classifies as stablecoins or tokenized financial products. The Graveyard requires a recorded market-cap peak of at least $800,000. Its current cap filters are below $5,000, $1,000, or $500. The ledger sorts qualifying tokens by current cap, lowest first, and shows up to 10 per page. Each record shows its peak date and the period covered by the provider. Demo access covers up to 365 days. Eligible paid plans can return older data. [CoinGecko historical market caps](https://docs.coingecko.com/reference/coins-id-market-chart)
- Token logos come from CoinGecko listings or GeckoTerminal metadata matched by coin ID or Solana mint. Use the shared `TokenIcon` and `TokenArtwork` components for new views. The source manifest in `src/lib/token-logos.ts` tracks the CoinGecko images bundled for first paint and fallback. Leave the image slot blank when the provider supplies no usable logo. [CoinGecko Onchain token metadata](https://docs.coingecko.com/reference/tokens-data-contract-addresses)
- Price history uses CoinGecko aggregate prices where available. For Solana mints, it can show [GeckoTerminal pool candles](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) at a finer interval and try alternate pools. Sparse coverage is displayed as measured.
- Solana profiles request the token’s 24-hour price change separately. When verified circulating market cap is unavailable, the interface displays the provider’s fully diluted value under its own label. [CoinGecko token pricing](https://docs.coingecko.com/reference/onchain-simple-price)
- The website’s Flow Pressure dial uses the main pool’s rolling 15-minute totals. If totals are unavailable, it uses trades from that same window and flags partial coverage. The one-hour API reading supports released NecTrader exit plans. [Pool data](https://docs.coingecko.com/reference/pool-address) · [Pool trades](https://docs.coingecko.com/reference/pool-trades-contract-address)
- The landing artwork rotates through CoinGecko listings. The adjacent Timeline and Market read previews use observed token figures and classified main-pool trades.
- Holder counts are holding addresses. Coverage varies by mint. Historical holder data is shown only when CoinGecko supplies it. Access to the historical holder API depends on the configured plan.
- Radar ranks observed GeckoTerminal pools. The Timeline starts with up to 300 trades from the main pool in the last 24 hours. It selects up to eight buyers and eight sellers ranked by sampled volume, then checks the largest priced trade per selected wallet. It shows the percentage of sampled volume classified and the separate share covered by wallet histories. No wallet addresses or transaction signatures are included in the migration API response. [Pool trades](https://docs.coingecko.com/reference/pool-trades-contract-address)
- CoinGecko wallet trades and SPL transfers cover activity on either side of a sampled trade. Helius Enhanced Transactions supplements native SOL transfers and wallet-history gaps. Same-wallet links show possible movement of funds. A small labelled deposit-address list and a verified bridge-program list cover exact matches only. Later buys use CoinGecko’s observed USD values where a priced trade can be matched. [Wallet trades](https://docs.coingecko.com/reference/wallet-trades) · [Wallet transfers](https://docs.coingecko.com/reference/wallet-token-transfers) · [Helius history](https://www.helius.dev/docs/enhanced-transactions/transaction-history)
- The Timeline review shows the actual dates covered by the trade sample. Each side reconciles the sampled USD volume with the trades outside the review and the reviewed total. The reviewed total includes pool-leg-only USD, linked wallet activity, retained amounts, and unresolved amounts. Later buys have a separate USD total and require observed pricing.
- Timeline percentages use the reviewed value for each stage. Opening a category shows the split within it. Community compares the first later buys found for the reviewed seller addresses. Helius can add parsed SOL wraps and unwraps when configured. [Helius parsed transfers](https://www.helius.dev/docs/api-reference/rpc/http/gettransfersbyaddress)
- CoinGecko top holders supplies up to 40 Solana holder balance entries. The panel shows concentration within those retrieved balances. When the endpoint cannot supply usable entries, Helius DAS can supply up to 400 token accounts, grouped by owner. Identified program and pool accounts are excluded where the data allows. Mint and freeze authority flags come from CoinGecko token info. [Top holders](https://docs.coingecko.com/reference/top-token-holders-token-address) · [Token info](https://docs.coingecko.com/reference/token-info-contract-address) · [Helius DAS](https://www.helius.dev/docs/api-reference/das/gettokenaccounts)
- Community shows a realized-PnL panel only when CoinGecko returns usable, token-specific buy and sell history for at least two selected wallets. Historical holder churn, average hold time, and wallet destinations at a Graveyard token’s historical peak require additional dated records. The app labels those findings Unavailable. [Wallet PnL](https://docs.coingecko.com/reference/wallet-pnl)

Data provided by [CoinGecko](https://www.coingecko.com/en/api). On-chain data provided by [GeckoTerminal](https://www.geckoterminal.com). Attribution follows the [CoinGecko guide](https://brand.coingecko.com/resources/attribution-guide).

## Wallet swaps

The Timeline's follow sheet quotes swaps through Jupiter on the server. A compatible Wallet Standard wallet must sign before NecFlow submits a swap. Users can select a source by name, mint address, or wallet balance.

Set `JUPITER_API_KEY` to use a Jupiter API key and `SOLANA_RPC_URL` to use a dedicated Solana RPC endpoint. Both are optional. Set `SWAP_SIGNING_SECRET` to a dedicated random secret for order authorization. It otherwise uses an existing server API key.

NecTrader uses a separate `POST /api/trader` position comparison. It compares the connecting address’s earliest buy found in a sample with the first buy seen for other sampled buyers. It returns counts and timestamps without exposing participant addresses. Mobile sell quotes can request Jupiter price impact and compare their size with the main pool’s token balance. The quoted route can use multiple pools. [Jupiter order fields](https://developers.jup.ag/docs/api-reference/swap/order)

### NecTrader research

- Holdings can sell into a selectable CoinGecko-listed Solana stablecoin or migrate to another asset seen in sampled sellers' later swaps. The migration picker shows the percentage of observed first later purchases, the immediate sale payout when available, and the asset used for the later trade. The selected pair still needs a fresh Jupiter quote and wallet approval. [CoinGecko listings](https://docs.coingecko.com/reference/coins-list) · [CoinGecko wallet trades](https://docs.coingecko.com/reference/wallet-trades)
- Rotation compares the last 15 minutes with the preceding 45 minutes using CoinGecko Onchain USD totals for the same main pool and snapshot. The app records an alert at 60% sell volume and a rise of at least 15 percentage points. Each window needs at least ten swaps. The deeper review separates immediate pool payouts from first later purchases found in sampled wallet histories. It reports the trace coverage and discloses Helius when that fallback contributes. [CoinGecko pool data](https://docs.coingecko.com/reference/pool-address) · [Wallet trades](https://docs.coingecko.com/reference/wallet-trades)
- Portfolio overlap compares buyers or sellers in aligned portions of up to 300 recent trades per token across the provider’s sampled pools. A request accepts up to five mints and returns only counts and observation windows. [CoinGecko token trades](https://docs.coingecko.com/reference/token-trades-contract-address)
- Graveyard look-alikes screen up to five Graveyard tokens and five active meme listings. Comparisons use daily price and USD volume over the last 180 days. Each match includes a real price observation 14 days later. Historical holder and Flow Pressure matches still need comparable dated coverage. [CoinGecko historical market data](https://docs.coingecko.com/reference/coins-id-market-chart)
- Exit capacity quotes 10%, 25%, and 100% of a holding through Jupiter. A triggered alert attempts to save a 25% quote while the app is open. Decision replay stores those snapshots on the device and can show a later CoinGecko price comparison or an explicitly approved swap’s confirmed output. No additional API key is needed for the CoinGecko research routes. [Jupiter execution fields](https://developers.jup.ag/docs/api-reference/swap/execute)

## License

See [LICENSE](LICENSE) for MIT terms.
