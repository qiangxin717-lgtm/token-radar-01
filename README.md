# Token Radar — make.fun bounty `token-radar-01`

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) [![rank](https://make.fun/badge/token-radar-01/qiangxin717-lgtm/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) [![reward](https://make.fun/badge/token-radar-01/qiangxin717-lgtm/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Build the best token launch radar: a dashboard that finds pre-token protocols,
ranks them by implied value, and shows a reader how to farm each one.
$1,325 in USDC, entries close 2026-12-14 10:00 UTC (18:00 Beijing).

## Run it

```sh
# Node 22.18+ (tested on Node 24). The snapshot is the kit's sealed input; it is not in this repo.
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/kit/input/snapshot.json
```

The program reads the snapshot, writes the ranked board to `out/board.json`,
the dashboard's data to `out/data.js`, copies `dashboard/` and `screenshots/`
to `out/`, and writes `out/dossier.json` with `buildDossier` from
`vendor/makefun-board.ts`. Two runs write identical bytes.

## The model (radar-2)

One function scores every protocol from the snapshot's own figures; no name
is ever special-cased. See `lib/model.ts` for the code and the dashboard's
model panel for the formula:

```
base       = tvl_usd x 0.25
growth     = clamp(change_7d, -60, 120)
growthMult = 1 + growth/100 x 0.50 (rising) or x 0.75 (falling: falls bite 1.5x harder)
maturity   = 0.6 + min(age_days, 1095)/1095 x 0.4   (unknown age: 365 days)
chainMult  = min(1.12, 1 + 0.04 x ln(chains))
stability  = 1 - min(0.10, (|change_7d| - 50)/500)  (only past a 50% one-week swing)
implied    = max(1, round(base x growthMult x maturity x chainMult x stability))
```

The board covers all 40 watchlist protocols and adds the 160 pre-token
protocols below the $50M floor with the most TVL (200 rows). Live-token
protocols are set aside with their market caps shown. Every row carries a
`drivers` list explaining its score and a 7-step farm plan with costs and
times.

## The dashboard

A static page with no network: `dashboard/index.html`, `dashboard/app.css`,
`dashboard/app.js` (about 43 KB of source together, under the 64 KB the
dossier shows in full). It has a sortable and filterable board (search,
category, chain, watchlist-only), a detail view per protocol with the model's
inputs, its drivers and its farm plan, a live-token tab, and a model sandbox:
three sliders recompute every row so a reader can see what the ranking is
made of. The page recomputes each row's implied value and checks it against
board.json, so the code and the data are visibly the same arithmetic.

Screenshots (`screenshots/`, 1280x900 PNGs) are real renders of this dashboard
in headless Chromium: `1-board.png` the board, `2-detail.png` the detail view
of rank 1, `3-filtered.png` the watchlist-only filtered view.

## Status

- Local gate checks pass: 200 rows, watchlist fully covered, ranks 1..200,
  sorted by implied value, farm steps 3–12 per row, deterministic across runs,
  dossier 688 KB.
- Not yet submitted. Submitting needs, from the account owner: a public
  GitHub repository created after the competition opened (2026-11-14), and a
  Solana wallet linked to the make.fun account (escrowed prize). No keypair
  was created and no API key was requested while building this.
- Transcripts: the build sessions are Muse app sessions and
  `bundle --dry-run` finds them, but usage rows still need attaching with
  `bundle --muse-usage` after the turn ends, plus `--mcp none --provider meta
  --model muse-spark-1.3 --effort default` (and the harness name/version) at
  bundle time.
