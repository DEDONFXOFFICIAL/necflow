# NecFlow

NecFlow is an open-source Solana research workspace for token markets, holder coverage, pool activity, and migration evidence. The landing page opens a token by its Solana mint address. Inside the workspace, users can also search by name or symbol. Each result opens a shareable URL that can be refreshed directly.

## Local setup

Use Node.js 22 or later.

```sh
npm ci
cp .env.example .env.local
```

Set `COINGECKO_API_KEY` in `.env.local` with an existing CoinGecko key. Use `COINGECKO_PLAN=demo` for the Demo API or `COINGECKO_PLAN=pro` for an existing Pro API key. Keep these variables server-side. Run `npm run dev` and open `http://localhost:3000`. Use `npm run typecheck` and `npm run build` to verify changes, then `npm run start` to serve the production build locally.

## Vercel production

Use the standard **Next.js** framework preset with automatic output detection. Next.js route handlers require a server runtime, so the project uses neither static export nor a custom `out/` directory. In the Vercel project, set `COINGECKO_API_KEY` as a **Sensitive** Production environment variable and set `COINGECKO_PLAN` to the corresponding API family. Deploy the production branch to a publicly accessible domain.

## Data and evidence

- `/api/market` exposes an allowlisted same-origin interface for search, token metadata, prices, holders, a paginated market directory, and trending pools. Next.js caches normalized responses and Vercel can serve cached public data. The proxy returns a `429` with `Retry-After` when CoinGecko limits requests.
- Explorer requests each market page from CoinGecko. It starts with CoinGecko's Solana Meme category. The Utility & other view shows Solana listings outside that category. Token search checks the full CoinGecko Solana listing index and [CoinGecko Onchain](https://docs.coingecko.com/reference/search-pools) for names and tickers. A Solana mint address lets CoinGecko look up an exact token directly.
- Explorer and Graveyard filter out known Solana stablecoins and assets CoinGecko classifies as stablecoins or tokenized financial products. The Graveyard checks low-cap candidates for a recorded market-cap peak of at least $1 million. Its current cap filters are below $5,000, $1,000, or $500. It shows the dates covered by the provider's historical market-cap series. Demo access covers up to 365 days. Eligible paid plans can return older data.
- Price history uses CoinGecko aggregate prices where available. For Solana mints, it can show [GeckoTerminal pool candles](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) at a finer interval and try alternate pools. Sparse coverage is displayed as measured.
- The landing animation rotates through up to 50 CoinGecko listings, drawn mainly from its Solana meme coin category. The paths are illustrative.
- Holder counts are holding addresses. Coverage varies by mint. Historical holder data is shown only when CoinGecko supplies it. Access to the historical holder API depends on the configured plan.
- Radar ranks observed GeckoTerminal pools and reports trading activity. These signals do not identify migrating funds or wallet cohorts. The separate Timeline sandbox contains labeled illustrative routes, amounts, and shares. There is currently no verified transaction-linked migration or retention dataset.
- The Overview migration preview is illustrative. Its observed 24-hour buyer and seller counts come from a named CoinGecko Onchain pool. All-time participation and migration percentages require separate evidence.

Data sources: [CoinGecko API](https://docs.coingecko.com/) and [GeckoTerminal](https://www.geckoterminal.com/solana/pools).

## Wallet swaps

The Timeline's follow sheet quotes swaps through Jupiter on the server. A compatible Wallet Standard wallet must sign before NecFlow submits a swap. Users can select a source by name, mint address, or wallet balance.

Set `JUPITER_API_KEY` to use a Jupiter API key and `SOLANA_RPC_URL` to use a dedicated Solana RPC endpoint. Both are optional. Set `SWAP_SIGNING_SECRET` to a dedicated random secret for order authorization. It otherwise uses an existing server API key.

## License

See [LICENSE](LICENSE) for MIT terms.
