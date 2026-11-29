<!--
  Owner filled in 2026-11-29: fuhehehe / token-radar (repo still to be
  created on GitHub). The make.fun gate refuses a README that still holds
  a template placeholder, so this was done before submitting.
-->
# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/fuhehehe/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/fuhehehe/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks every protocol in a sealed DefiLlama snapshot that records no token, by what a token launch would be worth — and gives each one a concrete farm plan. The board covers all 40 protocols on the house watchlist plus 156 more pre-token protocols the watchlist does not name, including the two largest pre-token protocols in the snapshot: Sentora Curator ($2.76B TVL) and Polymarket International ($320M).

The value model is calibrated on the snapshot itself, never on a list of names: implied value = TVL × the median market-cap / TVL of the live-token protocols in the category (used only when at least four live-token protocols in that category trade; otherwise the market-wide median of 0.223×), adjusted for 7-day growth and for how long the protocol has run with no token. The dashboard is a static page — a sortable, filterable board, a detail view per protocol with the model arithmetic shown and recomputed, a live-token view of the comparables, and six farm steps per protocol with cost and time.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

`main.ts` reads the sealed snapshot, writes `out/board.json` (196 rows), `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Node 22, standard library only, no build step, no network.

---

<sub>Entered on [make.fun](https://make.fun/?ref=8v4k9m39&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
