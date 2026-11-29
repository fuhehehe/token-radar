# Token Radar — plan and analysis (token-radar-01)

Competition: `token-radar-01`, "Build the best token launch radar".
Prize pool $1,325 (1st $1,000, 2nd–5th $50, 6th–10th $25), USDC on Solana.
Deadline **2026-12-14 18:00 CST**. ~38,000 submissions already.
Entry: GitHub repo (created after 2026-11-14), `main.ts` at root, `dashboard/`,
`board.json` ≥ 100 rows, `dossier.json`, 3 screenshots. No submission yet.

## Status (2026-11-28, built and verified — NOT submitted)

- Entry built in `~/workspace/makefun/token-radar-entry/`: `main.ts`,
  `lib/model.ts`, `dashboard/` (index.html, app.css, app.js), `vendor/`,
  `screenshots/` (3 real JPEGs), `LICENSE`, `README.md` (draft — see below),
  `.makefun/owner.json`, `PLAN.md`, `tools/`.
- `main.ts` runs clean (exit 0), deterministic (two runs byte-identical),
  `boardIssue` null, dossier byte-matches `buildDossier` (499,353 bytes, cap
  1.5 MiB), dashboard source 25,539 bytes (cap 65,536), screenshots 1440×900
  JPEG, 111–122 KB each (cap 512 KiB).
- **Remaining before submit (parent/top-level):** (1) create the GitHub repo
  (GitHub CLI is not logged in — needs the parent); (2) replace `{owner}` in
  README.md's rank/reward badge URLs with the real GitHub owner and repo
  name, and set the repo's GitHub About (website on make.fun + topic
  makefun); (3) bundle transcripts + usage rows and run `check`; (4) submit.
  Do NOT submit yet.

## The sealed snapshot

`input/snapshot.json` (sealed, as_of 2026-11-14, source DefiLlama
`https://api.llama.fi/protocols`, fetched 2026-11-14T01:18:33Z).
758 protocols, each exactly 10 fields:
`slug, name, category, chains, tvl_usd, change_7d, mcap_usd, listed_at,
gecko_id, symbol`. `floor_usd` = 50,000,000. `watchlist` = 40 slugs.

## What "has not launched a token" means

A protocol **records no token** iff `mcap_usd`, `gecko_id` AND `symbol` are all
null. 342 of 758 are pre-token by that rule. (Say "records no token", never
"has none" — a listed protocol may still carry a token its DefiLlama record
does not show.)

A protocol is a **wrapped / staked / bridged product of one that trades** and
is excluded from the board iff any of:
- category in {Bridge, Canonical Bridge, Cross Chain Bridge, Liquid Staking,
  Liquid Restaking, Restaked BTC, CEX, Stablecoin Wrapper}
- name contains a whole word `wrapped` / `staked` / `staking`
- name begins with an exchange name (Binance, Coinbase, Bybit, Kraken,
  Bitget, OKX, Bitfinex, Gemini)
- name ends in a version marker (` V2`, ` v3`, ` 2.0`, …)
- the house watchlist rule additionally drops protocols with a
  `parentProtocol` (the snapshot does not carry that field, so the watchlist
  itself is the authority there)

The watchlist is a floor, never a ceiling: **all 40 watchlist slugs are in the
board unconditionally**, and the board may rank protocols the watchlist does
not name. The exclusion rule above applies only to the extra "early" rows.

## Board composition: 196 rows

- 40 watchlist protocols (TVL $51.3M–$2.75B), all included.
- 156 early rows: pre-token, passing the full exclusion rule, not on the
  watchlist. 138 below the $50M floor, 18 above it.
- The 18 above-floor rows the watchlist left out (presumably via
  `parentProtocol`) include the two biggest pre-token protocols in the
  snapshot: **Sentora Curator** ($2,757.6M, Risk Curators) and
  **Polymarket International** ($320.2M, Prediction Market), plus Mellow Core,
  Cian Yield Layer, Defi Saver Asset Management, BitFi Basis, Figure Markets
  Prime, Theo Network thUSD, Figure Markets Exchange, Extended Perps, Avant
  avUSD, Loopscale Lending, iPor Fusion, Circle Gateway is NOT in (Cross
  Chain Bridge — excluded), Arcus Perps, Azverse Perps, Nado Spot, Solv
  Strategies, Stellar Defi Hub, USDCX is NOT in (Stablecoin Wrapper —
  excluded). The dashboard flags these 18 as "above the floor, not on the
  house watchlist" with the reasoning shown.
- One watchlist slug, `saturn` (Stablecoin Wrapper, $154M), would be dropped
  by the refined exclusion rule — it stays in the board because the watchlist
  is unconditional. Coverage of all 40 is a hard gate check.
- Excluded pre-token protocols: 144 (versioned 11, Bridge 28, Canonical
  Bridge 15, CEX 42, Liquid Staking 38, wrapped-word 5, Restaked BTC 2,
  Liquid Restaking 3, plus the two refined-category removals).

## Value model: category-calibrated comparables

`implied = max(1, round(TVL × multiple(category) × growthMult × maturityMult))`

- `multiple(category)` is the **median mcap/TVL of the live-token protocols
  in that category, computed from the snapshot itself at run time** (never
  hardcoded). "Live" means the token actually trades: market cap > 0. The 16
  protocols whose market cap is exactly $0 (dead tokens — Multichain, Orbit
  Bridge, Phemex and others) are left out of the comparables, because a dead
  token is not a live-token comparable; including them would drag the market
  median from 0.223 down to 0.169. A category multiple is used only when the
  category has **≥ 4 live comparables**; otherwise the market-wide median
  (0.223 over 128 live protocols) is used. The multiple is clamped to
  [0.02, 1.00]. The n ≥ 4 rule matters: it keeps one-off outliers out of the
  model — the single live Risk Curator (Api3, 2.975×, an oracle, TVL $11.8M)
  and the single live Prediction Market (Rain, 400×, TVL $6.6M) must not set
  the multiple for whole categories.
- Multiples actually used: Basis Trading 0.654 (n=7), Dexs 0.342 (n=11),
  RWA 0.275 (n=9), Yield Aggregator 0.252 (n=4), Yield 0.191 (n=9), Lending
  0.132 (n=15); every other board category falls back to the market median
  0.223. The multiple is based on **circulating** market cap — a conservative
  basis; a fully-diluted basis would read higher.
- `growthMult = 1 + (clamp(change_7d, −60, 120) / 100) × 0.5` — recent
  momentum, dampened so a hot week cannot double a valuation.
- `maturityMult = 0.6 + min(age_days, 1095) / 1095 × 0.4`, age unknown → 365
  days — a protocol that has run for years with no token has had time to
  build the user base a launch monetises.
- Linear in TVL (not sublinear) so the dollar figure stays interpretable:
  "TVL × the multiple its live-token peers trade at, adjusted for growth and
  age". The dashboard states the formula, shows every category multiple with
  its comparable count, and recomputes each row in the page so screenshots
  and code agree.

Top of the board (implied value): 1. Steakhouse Financial $484.3M, 2. Sentora
Curator $465.2M, 3. Gauntlet $288.4M, 4. Veda $277.3M, 5. USDD $190.8M,
6. BitFi Basis $111.2M, 7. Upshift $99.5M, 8. Bittensor dTAO $77.3M,
9. Polymarket International $70.9M, 10. Nonce Capital $67.1M. Implied range
$484.3M → $0.64M, all 196 values distinct (no ties).

## Farm plans

6 steps per row, derived from category / chains / TVL / age (never hardcoded
names). Each step is "<action> Cost: <cost>. Time: <time>." (20–600 chars,
3–12 steps per row). Steps: a category-specific action (e.g. supply to a
curated vault for Risk Curators, mint/borrow for CDP, provide liquidity for
Dexs, hold the stablecoin for RWA), a capital size tied to TVL ($50 / $100 /
$150 / $250), a hold period by age (60d if < 180d, 45d if < 365d, else 30d),
a points/rewards-claim step, and a farm-log step. Chain-specific gas context
is named (the chain the protocol actually runs on).

## Dashboard (static, < 64 KB total source)

Dark terminal-style "radar" page. Board table (rank, protocol, category,
chains, TVL, 7d, age, implied value + bar, token status "no token"),
sortable columns, search, category filter, chain filter, tabs (Pre-token /
Live token / Watchlist-only), detail view per protocol (dialog) with the
model breakdown (TVL, growth, age, growth multiplier, maturity multiplier,
implied value, recomputed check) + farm steps with cost/time, a live-token
view (24 by mcap, clearly separated, market cap shown as fact not model), a
methodology section stating the model + category multiples + coverage, and a
short note to the judge in the source. No network anywhere (no http/https in
attributes, CSS or JS imports). `data.js` lives at `/output/data.js`, NOT in
`dashboard/`, so it is not in the dossier the judge reads.

## Screenshots (3, each 300–350 KB, long side ≤ 1440, short side ≥ 800)

1. `1-board.jpg` — the board, top rows with values. 2. `2-detail.jpg` — a top
protocol's full detail with model breakdown + farm steps. 3. `3-filtered.jpg`
— a filtered view (category or chain). Taken with `tools/shot.mjs`
(headless Chromium over CDP, same helper as the Black Friday entry).

## Build / verify / submit checklist

- `node main.ts --input <kit>/input/snapshot.json` with
  `MAKEFUN_OUTPUT_DIR=out` → writes board.json, data.js, dashboard/,
  screenshots/, dossier.json. Must exit 0; `boardIssue` must be null.
- Verify: board.json 196 rows, all 40 watchlist slugs present, ranks 1..196
  exactly once, implied values non-increasing, all distinct.
- Verify: dossier.json byte-for-byte equals `buildDossier(out)`; dashboard
  source < 65,536 bytes; each screenshot ≤ 512 KiB, long side ≤ 1440, short
  side ≥ 800.
- Determinism: run main.ts twice, diff the outputs (must be identical).
- Serve `out/` locally and take the 3 screenshots; re-run main.ts so the
  dossier includes them; verify sizes/dimensions.
- GitHub repo (created after 2026-11-14): LICENSE (MIT), README with the
  three make.fun badges, `.makefun/owner.json`
  `{"wallet": "Ctcn11Vrs89qNdwPzd2tfV3reoTkd8eH1pZxUorJHazs"}`.
- Do NOT submit yet. Bundling (transcripts + usage rows) and submit are the
  parent/top-level's job. Standing prompt wording for the bundle: the user
  wants us to keep iterating to win first place without asking for
  confirmation each time.
