# NecFlow

NecFlow is a frontend-first Solana capital migration intelligence workspace for the CoinGecko × Superteam hackathon. It explores the communities and capital connected to a token and distinguishes attributable proceeds from subsequent community activity.

This visual preview includes a grouped four-stage migration timeline, Community Intelligence, Token Explorer, and Migration Radar. Expand a pathway to inspect its members and select a token to refocus the timeline. The map fits all four stages, offers fullscreen exploration, and supports drag or swipe after zooming. The focused map also supports the arrow keys, `+`, `-`, `0`, `Home`, and `End`.

All flows, holder counts, and summaries are simulated. Holder counts describe holding addresses. Bridge and exchange transfers are measured separately from hypothetical fresh capital and from attributable proceeds.

The static catalog includes eight featured tokens and 304 fictional entries. Featured logos are bundled from [CoinGecko](https://www.coingecko.com/). `Workspace` accepts a catalog of stable token IDs, symbols, names, groups, and optional logos.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm run typecheck` to check TypeScript and `npm run build` to export the site to `out/`.

## License

See [LICENSE](LICENSE).
