# NecFlow

NecFlow is a frontend-first Solana capital migration intelligence workspace for the CoinGecko × Superteam hackathon. It explores where traders go after a token sale and sets apart traceable proceeds from subsequent activity by the same wallet.

This visual preview includes four workspace views, local token search, dark and light themes, and an illustrative timeline. The examples use fictional flows. The app runs as a static site without credentials or service dependencies.

Token logos were sourced from [CoinGecko's market data endpoint](https://docs.coingecko.com/demo/reference/coins-markets) and are bundled as static assets.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. Run `npm run typecheck` to check TypeScript and `npm run build` to export the site to `out/`.

## License

See [LICENSE](LICENSE).
