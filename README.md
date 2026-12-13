# NecFlow

**Capital migration intelligence for Solana tokens.**

When a token dies, where does its community go next? NecFlow answers that from the token's last 30 days of on-chain trades, or every day since launch for younger tokens. It samples trades from every Solana pool through the CoinGecko API, follows each reviewed seller's payout to the next asset they buy, and groups the result into four buckets: **SOL, Stablecoins, Other tokens, and Unresolved**. Every result states how much of the sampled volume it covers.

**Live app:** [necflow.xyz](https://www.necflow.xyz/)

**Android companion:** [Download NecTrader](https://www.necflow.xyz/nectrader.apk)

![NecFlow landing page](docs/screenshots/landing.png)

## Features

- **Migration Timeline.** The core view. A flow map with four stages: what buyers paid with, the token's sampled trades, what sellers received, and the first asset each seller bought next with that payout, followed for up to 30 days after the sale. It opens on a 30-day view; a 24H switch shows the main pool's latest trades instead. Every stage is grouped into SOL, Stablecoins, Other tokens, and Unresolved. Select a group to see its tokens with logos, USD value, share of the group, and share of all reviewed value. Under the map, an "In plain English" read gives a verdict (Accumulating, Exiting, Rotating out or Balanced) from how many buyers and sellers it saw, says what buyers paid with, where sellers went next and how long they took, and how much of the trading it is based on.
- **Migration Heat.** The share of reviewed sell value that moved into other tokens rather than parking in SOL or stablecoins, shown with the full four-bucket split, the number of sellers reviewed, and the sell volume covered. It appears on the Timeline and in the Graveyard.
- **Life phases.** The price chart marks Launch, Peak, Decline (the first close at half the peak or lower), and Recent from CoinGecko price history and tells the token's price life in a sentence. The technical brief adds how much of the supply is still to unlock and how busy trading is.
- **Flow Pressure.** A dial comparing buy and sell volume across the token's three main pools over the last 15 minutes, with each pool's split and a one-line read.
- **Community Intelligence.** Whether people are coming into a token or leaving, with a 30-day chart of buyers against sellers by period, what the token is, who is buying in, where sellers went next, and how concentrated the top holders are.
- **Migration Radar.** "Communities steadily growing": NecFlow follows the sellers of the biggest Solana meme tokens to their next buy and lists the young tokens (under 30 days old, under $5M market cap, still trading) they moved into. Below it, the top trending Solana tokens on CoinGecko.
- **Graveyard.** Solana tokens that peaked at a market cap of $800,000 or more and fell below $5,000, with peak dates, the decline, and each token's current Migration Heat.
- **Nec AI.** Ask in your own words: "Where did BAN's sellers go?", "Compare TROLL and BAN", "Which young tokens are big communities moving into?". Nec AI calls NecFlow's own tools (migration traces, the Migration Radar, CoinGecko markets), answers with a Migration Brief card, and says how many sellers and buyers it reviewed. Every number comes from a tool result; it gives no financial advice.
- **Buy and sell.** Jupiter quotes and swaps signed by a Wallet Standard wallet, available from any token.
- **NecTrader API.** Trading research routes: entry-position comparison, observed seller destinations, rotation alerts, and exit-capacity quotes.
- **Token Explorer.** Find a Solana token market to trace. Each row opens its migration flow.

The research views work without connecting a wallet. They publish aggregate findings and anonymous ranks, never wallet addresses or transaction signatures.

| Migration Timeline | Migration Radar | Graveyard |
| --- | --- | --- |
| ![30-day Migration Timeline for PENGU](docs/screenshots/migration-timeline.png) | ![Migration Radar](docs/screenshots/migration-radar.png) | ![Graveyard ledger](docs/screenshots/graveyard.png) |

## How CoinGecko API is used

CoinGecko is the core data source. Every migration flow, score, chart, and ranking starts from a CoinGecko API response, and each view credits CoinGecko and GeckoTerminal under its data.

| Endpoint | What NecFlow uses it for |
| --- | --- |
| `/onchain/networks/solana/tokens/{mint}/pools` | Picks the token's main pool. |
| `/onchain/networks/solana/tokens/{mint}/trades/range` | The 30-day Timeline sample: up to 300 trades from every pool in each of 10 equal time slices (fewer for tokens under 2.5 days old), above a minimum USD size set from the token's 24-hour volume. |
| `/onchain/networks/solana/pools/{pool}/trades` | The latest 300 main-pool trades: the 24H Timeline view and Flow Pressure fallback. |
| `/onchain/networks/solana/wallets/{wallet}/trades` and `/transfers` | Where each reviewed seller's payout went after the sale (24 hours in the 30-day view, 2 hours in 24H), how each buyer was funded, and each seller's first later buy paid with the payout, searched up to 30 days after the sale. Drives the payout and next-buy stages and Migration Heat. |
| `/onchain/networks/solana/tokens/{mint}/trades` | USD values for later buys, and NecTrader position and overlap samples. |
| `/onchain/networks/solana/pools/{pool}` | Rolling buy and sell totals for Flow Pressure and NecTrader rotation alerts. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Price history and life phases for tokens without a CoinGecko listing. |
| `/onchain/networks/solana/trending_pools` | Migration Radar. |
| `/onchain/networks/solana/tokens/{mint}`, `/info`, `/tokens/multi/{mints}` | Token names, logos, and mint and freeze authority flags. |
| `/onchain/networks/solana/tokens/{mint}/top_holders` and `/holders_chart` | Holder concentration and holder counts. |
| `/onchain/wallets/{wallet}/pnl` | Realized PnL for sampled wallets in Community Intelligence. |
| `/onchain/simple/networks/solana/token_price/{mint}` | 24-hour on-chain price change. |
| `/onchain/search/pools` | Name and ticker search for on-chain tokens. |
| `/coins/list?include_platform=true` | Maps Solana mints to CoinGecko coin IDs. |
| `/coins/markets` | Token Explorer, the landing page, the Graveyard candidate scan, and stablecoin detection. |
| `/coins/{id}` and `/coins/{id}/market_chart` | Token profiles, price history, life phases, and Graveyard market-cap peaks. |

The migration flow covers at most the last 30 days, the longest window the CoinGecko range endpoints serve. Earlier phases (Launch, Peak, Decline) on older tokens are price context; NecFlow does not claim flows for them.

## How Solana is used

- **Mint addresses identify every asset.** Users open a token by its Solana mint, and all lookups, pools, and destinations are matched by mint, never by ticker.
- **On-chain trades are the evidence.** The Timeline reads Solana DEX swaps from the token's main pool (PumpSwap, Raydium, Orca, Meteora and others, as indexed by GeckoTerminal), including the sender address and the assets on each side.
- **Wallet activity shows where capital went.** For a sample of sellers, NecFlow checks their Solana swaps and SPL token transfers after the sale to find the next asset bought. Addresses are used on the server only; responses contain counts, amounts, and anonymous ranks.
- **Wallet connection and transactions.** Buy and Sell use Wallet Standard wallets (Phantom, Solflare, Backpack and others). NecFlow requests a Jupiter quote, the user signs the swap transaction in their wallet, and NecFlow submits it to Solana.
- **Optional Helius.** With `HELIUS_API_KEY`, NecFlow can also check native SOL transfers and wraps, and fill wallet-history and holder gaps.

## Run it locally

Use Node.js 22 or later.

```sh
npm ci
cp .env.example .env.local
```

Put your CoinGecko key in `.env.local` as `COINGECKO_API_KEY`. A free Demo key from [coingecko.com/en/api](https://www.coingecko.com/en/api/pricing) runs every view; keep `COINGECKO_PLAN=demo`. For a paid key, including Analyst, set `COINGECKO_PLAN=pro`.

```sh
npm run dev          # http://localhost:3000
npm run build && npm run start   # production build
```

| Feature | Demo key | Analyst key or higher |
| --- | --- | --- |
| Timeline 24H pool sample, Flow Pressure, Radar, Explorer, Graveyard, price history and life phases | Yes | Yes |
| 30-day Timeline, seller payouts followed to the next buy, Migration Heat, top holders, wallet PnL | No (the Timeline falls back to 24H) | Yes |
| Life range on listed coins | Up to 365 days | Full history |

Without a key the app builds and starts, but every data view shows "Market data is temporarily unavailable." All other variables in `.env.example` are optional. Keep the keys server-side. Use `npm run typecheck` to check types.

Nec AI's page and launcher live in [`src/agent`](src/agent); its tools, prompt and model loop live in [`src/lib/nec-ai`](src/lib/nec-ai), served by `/api/agent`. It stays off until a model key is set on the server: `GROQ_API_KEY` and/or `OPENROUTER_API_KEY` run it on free models (Groq first, OpenRouter when Groq is busy), or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`.

## Hackathon

NecFlow is entered in the CoinGecko API × Superteam Long Tail hackathon. It was built from December 1, 2026 onward. See the [Long Tail listing](https://superteam.fun/earn/hackathon/long-tail) and the [changelog since December 1, 2026](CHANGELOG.md).

## Vercel production

Use the standard **Next.js** framework preset with automatic output detection and a server runtime. In the Vercel project, set `COINGECKO_API_KEY` and, when available, `HELIUS_API_KEY` and `GROQ_API_KEY` and/or `OPENROUTER_API_KEY` (free models; or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) for Nec AI as **Sensitive** Production environment variables. Set `COINGECKO_PLAN` to the corresponding API family and redeploy. The server route handlers own every credential.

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
- Radar ranks observed GeckoTerminal pools. The 30-day Timeline samples trades from every pool in 10 equal slices of the window, then picks up to 25 buyers and 25 sellers (50 of each with "Review more wallets"), taking the largest priced trade of a different wallet from each slice in turn, newest slice first. The 24H view starts with up to 300 trades from the main pool in the last 24 hours and selects up to eight buyers and eight sellers ranked by sampled volume. Both check the largest priced trade per selected wallet. It shows the percentage of sampled volume classified and the separate share covered by wallet histories. No wallet addresses or transaction signatures are included in the migration API response. [Pool trades](https://docs.coingecko.com/reference/pool-trades-contract-address)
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
