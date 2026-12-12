# Token Launch Radar v3 — size-curve value x fitted launch odds

Entry for make.fun bounty `token-radar-01` ("Build the best token launch
radar"). Version 3: evidence-first cover, Huber size-curve value model,
fitted logistic launch odds, bootstrap rank ranges and costed farm
verdicts. Every number is computed from the sealed snapshot at build
time; nothing is asserted.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**758 protocols accounted, 198 ranked** (40/40 watchlist + 158 early
below the $50M floor), from the sealed DefiLlama snapshot as of
2026-11-14. 416 protocols already record a token and are set aside;
342 record none.

- **Value if launched.** `log10(value) = 2.81 + 0.55 x log10(TVL) +
  category offset`, a Huber-robust size curve fitted on the 128
  tokenised peers, plus each category's median peer residual shrunk
  (K=10) and capped at +/-0.35 dex, bounded growth-vs-field and
  maturity terms. Held out: walk-forward median error **x1.48** better
  than a flat median multiple (MAE x1.14), 5-fold median x1.33.
- **Launch odds.** Ridge logistic model fitted on all 758 protocols
  (category record, size, age, age-missing, 7d change, chain count).
  Held out 5-fold: **AUC 0.749, Brier 0.202** vs 0.248 base rate.
  Expected value = value x odds.
- **Uncertainty shown.** Every row carries a residual-quartile value
  range and a bootstrap rank range (p10-p90, 240 peer resamples
  refitting curve and offsets).
- **Costed farm verdicts.** 27 FARM / 121 WATCH / 50 SKIP by stated
  thresholds (FARM: odds >= 30%, EV >= $5M, cost <= $12/h). Cost is
  gas over the plan's 7 steps at chain midpoints plus a 4%/yr T-bill
  hurdle on capital, per active hour; capital and hold days beside it.

Live-token protocols sit in their own tab with market caps. The page
recomputes every row from the snapshot figures with the same arithmetic
that writes `board.json`, and renders with no network.

Run it (Node 22, standard library only):

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

Two runs on the same snapshot bytes write the same bytes.

More about the competition: https://make.fun/bounty/token-radar-01
