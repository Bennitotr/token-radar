# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Bennitotr/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Bennitotr/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token-launch radar for [make.fun](https://make.fun) competition
[`token-radar-01`](https://make.fun/bounty/token-radar-01).

It reads a sealed DefiLlama snapshot of every protocol at or above $5M TVL, keeps the
pre-token ones (no market cap, no CoinGecko id, no ticker), and ranks them by **implied
value** — what a token would be worth if the protocol's record stayed as it is — then
gives each one a six-step plan to farm it before or after a launch.

## What it does

- `main.ts` (Node 22, standard library only) reads `/input/snapshot.json`, scores every
  pre-token protocol with the model in `lib/model.ts`, and writes:
  - `/output/board.json` — the ranked board (every watchlist slug + the strongest early
    sub-floor finds),
  - `/output/data.js` — the dashboard's dataset, written beside the page,
  - `/output/dashboard/` + `/output/screenshots/` — the static page and three views,
  - `/output/dossier.json` — the summary the judge reads, built with the vendored
    `vendor/makefun-board.ts`.
- `dashboard/` is a static page — no framework, no network. It renders the ranked board,
  a per-protocol detail drawer with the model's own inputs and farm plan, a filter, and a
  Live-token view showing protocols that already trade at the market's own value.

## The model

```
base       = tvl_usd × 0.25
growth     = clamp(change_7d, -60, 120) %
growthMult = 1 + (growth / 100) × 0.5
maturity   = 0.6 + min(age_days, 1095) / 1095 × 0.4      (age unknown → 365)
implied    = max(1, round(base × growthMult × maturity))
```

No protocol is special-cased by name: the same function scores every row. The dashboard
recomputes the number from the snapshot figures, so the page and `board.json` visibly
share one arithmetic.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Outside the grader's container, point `--input` at the kit's `input/snapshot.json` and set
`MAKEFUN_OUTPUT_DIR` to a writable directory.

## License

MIT — see [LICENSE](LICENSE).