# NecFlow

NecFlow is a frontend-first Solana capital migration intelligence workspace for the CoinGecko × Superteam hackathon. It explores the communities and capital connected to a token and distinguishes attributable proceeds from subsequent community activity.

This visual preview includes four workspace views, local token search, dark and light themes, and a four-stage migration timeline. Select any token node to refocus the map. Use the exploration controls to revisit tokens and the date controls to compare three simulated snapshots. Drag or swipe to pan, and use the map controls or `Alt` + scroll to zoom. The focused map also supports the arrow keys, `+`, `-`, `0`, `Home`, and `End`.

All timeline figures and connections are illustrative. Dashed routes represent simulated community activity with an unconfirmed funding source. Fresh capital represents hypothetical funding entering the selected token. The app runs as a static site without credentials or service dependencies.

Token logos are bundled as static assets from [CoinGecko](https://www.coingecko.com/).

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm run typecheck` to check TypeScript and `npm run build` to export the site to `out/`.

## License

See [LICENSE](LICENSE).
