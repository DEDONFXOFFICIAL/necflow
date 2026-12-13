# Changelog

This log covers NecFlow work from December 1, 2026, the Long Tail hackathon start date. Entries use the Africa/Lagos calendar. Feature work and subsequent reversions are both recorded.

## 2026-12-13

- NecTrader 1.0.20 was rebuilt on the official Solana Mobile Expo Kit Wallet template. The Android preview uses Seeker Connect and adds CoinGecko credit to Wallet, Nec AI, and Exit Plans. [Download NecTrader](https://www.necflow.xyz/nectrader.apk)

## 2026-12-12

- The landing page continues below the hero: live stats, what each read shows, how it works in three steps, who it is for, an FAQ, and a closing search.
- Light mode is the default. The dark theme stays one tap away and is remembered.
- The token workspace opens on a different featured Solana token on each visit instead of always BONK.
- Layouts hold together at every width, including the token header and the Nec AI dock on laptops.
- Nec AI answers like a person: greetings get a short natural reply, and answers lead with the point.
- necflow.xyz serves NecTrader's app verification file the way wallets require, so Phantom shows NecTrader as verified instead of warning that it may be impersonating another app.
- Swaps that a wallet signed alone can be sent through NecFlow. Phantom adds safety checks when it signs, so Jupiter refuses those swaps; NecFlow sends them and then checks on Solana that exactly the quoted tokens moved.
- Every "Get NecTrader" link on the site points to the current release.
- NecTrader 1.0.16 to 1.0.18: Phantom opens once per swap and its approval works, swaps with Phantom and Solflare go through and confirm, swap errors stay on screen, a follow with no balances loaded says so, and the swap sheet has 10%, 20%, 50%, 75% and 100% amount buttons.

## 2026-12-11

- Swaps on NecFlow and NecTrader can carry a NecFlow fee through Jupiter's referral program once a referral account is set on the server. The fee is listed in the swap details, and if Jupiter refuses the fee setting the swap goes through without it.
- Nec AI replaces the old rule-based chat. The chat button opens it beside the page you are on (docked on the right on desktop, a sheet over the dimmed page on phones), and it also has its own page at the end of the sidebar. Ask in your own words: it reads NecFlow's migration traces, the Migration Radar and CoinGecko markets through tools, answers with a Migration Brief card (verdict, buyers and sellers, where sellers went, coverage), can compare two to four tokens, and says how many wallets it reviewed. Every number comes from a tool call, and it gives no financial advice. It runs on Claude Haiku 5.5 when an Anthropic key is set (or the OpenAI API) and stays off until a key is added on the server.
- "Watch destination" now opens a choice: a QR code for NecTrader, which keeps watching that community on your phone and sends a notification when its sellers start buying a token they had not bought before, or a watchlist in this browser. A failed swap now says why (price moved past slippage, balance, expiry or not confirmed).
- Migration Radar retries a failed token lookup instead of showing every destination as unknown, and keeps each big token's seller trace for six hours.
- Migration Radar opens with "Communities steadily growing": NecFlow takes the 16 most-traded Solana meme tokens above $20M market cap, follows the wallets that sold each one in the last 30 days to the next token they bought, and lists the destinations that are under 30 days old, under $5M market cap and still trading. Each row shows how many sellers moved in and from which big tokens, the 24h buyers and sellers, the 24h price and a Growing, Cooling or Falling tag. Nothing is hard-coded: the big tokens and the destinations come from live data, and the big tokens are never listed as destinations. The traces fill in over the first minute or two and are kept for three hours. The intro panel is gone.
- "Trending on Solana now" comes second: the top 10 trending Solana tokens on CoinGecko, the same list and order as NecTrader's trending row, each with its rank, buys and sells, 24h price, age, and a New or Spiking tag.
- Community reads count people, not money: the "Coming in or leaving?" verdict, headline, trend line and chart now compare buyers and sellers (each sampled trade counts once) instead of dollar value, and NecTrader's "Paid at the sale" shares count sellers.
- Token Explorer opens sorted by 24h volume instead of market cap, so the order follows today's trading.
- The connected wallet now sits in the top bar like any Solana app (wallet icon and short address, with copy, Solscan and disconnect) and reconnects on the next visit when the wallet allows it. The swap no longer shows the wallet or a connect button.
- The Follow and Exit swap is rebuilt as a standard swap card: You pay and You receive stacked with the amount on the left and the token on the right, your balance on both, 10/25/50/75% and Max of your balance (Max keeps a little SOL for fees), a flip button, and a live Jupiter quote that loads as you type and refreshes before it expires. One button walks through Enter an amount, Not enough balance, Follow, Confirm in your wallet and Swap confirmed.
- NecTrader 1.0.10 has its own QR scanner: tap the scan button to read a NecFlow Follow code, a NecFlow token link or any Solana token address, and Send can scan a recipient's wallet. The Follow QR on the web now says so.
- Overview adds Live trading: volume, buys, sells, buyers and sellers for 5m, 1h, 6h and 24h across the token's main pools, plus the all-time high (from candle highs, so a spike that dumped inside one candle still counts), the market cap at the high, and how far the price sits below it. The Migration Timeline coverage now reads "Sampled buys/sells traced" so it is not mistaken for total volume.

## 2026-12-10

- Follow on the web now starts with a choice: Connect wallet (only the wallet list, then the swap once connected) or Scan with NecTrader (a QR code that opens the NecTrader app on the token, ready to follow). A new /follow page hands the scan to the app on Android, or offers the download. The connected wallet stays connected for the visit.
- Community in the Migration Timeline now counts people, not dollars: every reviewed trader counts once on the map, the paths read in wallets, and a "The community view" panel lists buys and sells in the sample, how many sellers joined other tokens or parked in SOL and stablecoins, and how many still hold the payout. The plain-English reads lead with holders ("More holders are leaving X than arriving") and give money as a share. A token that shares the focal token's ticker is named in full.
- Landing page: the headline is back to a short "Tokens die. Communities move." with "When a token dies, where does its community go next?" under it and a one-line explanation, and the hero, screenshot, steps and previews animate in (skipped when reduced motion is on).
- Landing page: the "Animated artwork" label is gone, and the Migration Timeline screenshot and its caption were removed so the hero fits one screen. "See it before you open it" now shows the 30-day verdict, where sellers went next, the follow-up, payout and trend in the Timeline card. The Market read card adds what the token is, the 24h change, market cap, FDV, the supply and turnover reads, and its categories.
- Followed each reviewed seller for up to 30 days after the sale to find their first buy paid with the payout, instead of stopping after a day. Only buys made with the payout asset count.
- Added plain-English reads: an "In plain English" verdict under the Timeline map, a "Coming in or leaving?" panel in Community with a 30-day net-flow chart and token description, a one-line Flow Pressure read, and the token's price life and supply and turnover notes in Overview.
- Flow Pressure now adds up the token's three main pools and lists each pool's split.
- The 30-day read now reviews 25 buyers and 25 sellers (was 12), and "Review more wallets" runs 50 of each for one token. Paid CoinGecko lookups are spaced to about 7 a second to stay under the plan's per-minute limit.
- Opened the Migration Timeline on a 30-day view. It samples trades from every Solana pool across the last 30 days, or since launch for younger tokens, with CoinGecko range trades, and follows each reviewed wallet for 24 hours. A 24H switch keeps the latest main-pool trades; Demo keys fall back to it.
- Made the Migration Timeline the default token view. Every stage now groups into four buckets (SOL, Stablecoins, Other tokens, Unresolved), and each group opens to its tokens with logos, USD value, share of the group, and share of reviewed value.
- Added Migration Heat: the share of reviewed sell value whose sellers next bought another token with their payout, with the four-bucket split. It appears as one bar under the flow map, with Heat, sellers reviewed and sell and buy volume covered in a row below, and in the Graveyard drawer.
- Corrected the map's column labels to the 2-hour wallet window.
- Added a Life range to the price chart with Launch, Peak, Decline, and Recent markers from CoinGecko price history. The migration flow stays limited to the latest trades.
- Led the landing page with "When capital leaves a Solana token, where does it go next?" and a real flow map. Moved Token Explorer to the end of the navigation.
- Added a CoinGecko and GeckoTerminal source line under every workspace view and clearer footer credits.
- Added "How CoinGecko API is used" (with endpoints) and "How Solana is used" to the README, documented what a Demo key covers, and commented `.env.example`.

## 2026-12-09

- Replaced example-ledger data in the Timeline, migration evidence, concentration explanations, destination watchlist, Community, Graveyard drawer, landing previews, and Nec AI.
- Added CoinGecko main-pool sampling, CoinGecko-first wallet activity, later-buy USD matching, bounded wallet and holder lookups, three-minute caching, and reasoned Unavailable states.
- Added anonymous seller ranks, holder concentration from CoinGecko top balances, and conditional token-specific realized PnL coverage. Helius fills wallet-history and holder-balance gaps.
- Added CoinGecko token control flags and linked source attributions. Documented the hackathon data layer, calculation scope, and environment setup.
- Reconciled the Timeline tables and review by splitting sample volume, reviewed trades, pool payouts, and history-linked transfers. Later-buy values now use the same observed USD basis across the map and table.
- Refreshed bundled token images from CoinGecko and reused the provider logos across discovery, timelines, search, and swaps. Removed hand-drawn and ticker substitutes.
- Updated Graveyard eligibility to a recorded peak of at least $800,000. Paginated qualifying tokens 10 at a time by ascending current market cap and kept peak dates and history coverage on each record.
- Added on-chain 24-hour price change, separately labelled fully diluted value, and selectable 1-, 6-, 12-, and 24-hour Flow Pressure windows.
- Made migration shares visible on the map and added group breakdowns. Lead Community with the first later purchases found. Moved provider credits to the footer.
- Added the NecTrader entry-cohort comparison and optional exit-cost fields for Jupiter quotes.
- Moved the Nec AI conversation, launcher, reply logic, and styles into `src/agent`.
- Restored a single 15-minute window on the website’s Migration Index.
- Added NecTrader main-pool rotation alerts, anonymous portfolio overlap, and historical price-and-volume comparisons against Graveyard tokens and active listings using CoinGecko.
- Added Jupiter exit-capacity quotes, confirmed output from signed sales, and on-device Decision Replay with seven-day CoinGecko price comparisons.
- Added CoinGecko Solana stablecoin discovery for NecTrader and a holder migration picker with observed destination shares and same-wallet activity paths.

## 2026-12-08

- Improved discovery filters, wallet swapping, the movable Nec AI launcher, and the writing that explains migration and market activity (`06f2a2a`).
- Expanded Graveyard searches for low caps after million-dollar peaks and switched to the longest market-cap history available (`a3d67c1`, `dee785d`).
- Made Nec AI replies conversational, added live market pagination and meme/utility views, and expanded migration explanations (`3748873`, `cf65389`).
- Refined the landing animation, added token icons to the preview, and introduced the Nec AI name and description (`f38a288`).
- Added Buy and Sell actions and editable wallet swap pairs (`17f054a`).
- Made Migration Radar the workspace entry and exposed the public Radar feed for wallet browsers (`3fc9399`, `f276caf`).
- Added the Migration Index and reordered the workspace tabs to Index, Timeline, Community, and Overview. Sorted Graveyard current caps across pages (`9a76497`).
- Replaced the linear Migration Index display with the Flow Pressure dial and recent pool swap sampling (`c136f29`).

## 2026-12-07

- Added live landing previews and expanded the landing sections. Clarified which timeline figures were illustrative at that point (`2733231`, `ca8bba1`, `d04cde5`).
- Added startup recovery, safe local-data reads, error screens, and a media-query fallback (`237bfd7`, `5e1440e`).
- Built an experimental ledger redesign, shared design tokens, copy changes, and a motion toolkit (`63f0976`, `ad2aad3`).
- Added experimental WebGL particles, a scroll-driven landing sequence, and interactive landing previews (`837c830`, `5736d5c`).
- Added experimental workbench navigation, chart interactions, loading states, a Graveyard obituary ledger, and a responsive Nec AI orb with alerts (`517dd07`, `1d0a60a`, `58d061c`).
- Restored the earlier NecFlow design at the user's request. The experimental redesign and its presentation components were reverted (`a4d0d92`).

## 2026-12-06

- Focused Timeline on the selected Solana token, kept pathway labels in view, and added the mobile stage guide (`ab49ab8`, `bbadc2a`, `1df77c1`).
- Unified desktop and mobile token navigation and focused Overview on live prices and fundamentals (`cbbd9e4`, `609a6b7`).
- Added the Graveyard, connected Timeline tokens to their workspaces, and added the landing Graveyard action (`7bfcdde`, `105f240`).
- Added the destination watchlist and research panels, streamlined Timeline, and added Graveyard detail drawers (`6a46b20`, `5e0e01c`, `2a50962`).
- Added the context-aware workspace assistant (`b6ae31d`).

## 2026-12-05

- Initialized the repository, established the interface, and refined layout and search on smaller screens (`c5d1a62`, `35cb2c2`, `e602bb1`).
- Built the interactive migration map, scalable pathways, and Community Intelligence (`73abf8d`, `5782025`).
- Launched the workspace with live CoinGecko markets (`3cea223`).
- Fit and animated the landing artwork on phone and landscape screens, then refined the lane paths, cadence, and logo crossings (`9f69c51`, `c4528d8`, `2a77889`, `a4d6ed6`, `55eea46`).
- Added the live CoinGecko token roster for the landing artwork and Solana on-chain search beyond the market directory (`e24ddc3`, `66f85fa`).
- Added adaptive Solana pool price history, focused landing search on mint addresses, and paired the early migration preview with live prices (`7acde02`, `a489dc5`, `f506f56`).
