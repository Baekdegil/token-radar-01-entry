# Token Launch Radar v4 — shrunk size-curve value x curvature launch odds

Entry for make.fun bounty `token-radar-01` ("Build the best token launch
radar"). Version 4: evidence-first cover with a FARM shortlist, a
ridge-shrunk Huber size-curve value model, curvature launch odds with
decile calibration, term ablation, bootstrap rank ranges and farm plans
costed on the cheapest-gas listed chain. Every number is computed from
the sealed snapshot at build time; nothing is asserted.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**758 protocols accounted, 198 ranked** (40/40 watchlist + 158 early
below the $50M floor), from the sealed DefiLlama snapshot as of
2026-11-14. 416 protocols already record a token and are set aside; of
the 342 that record none, 144 wrapped/bridged/CEX products are excluded
by the watchlist rule (42 CEX, 43 bridges, 43 staking products, 16
name-rule) and the board ranks the other 198.

- **Value if launched.** `log10(value) = 4.22 + 0.37 x log10(TVL) +
  category offset`, a Huber-robust size curve fitted on the 128
  tokenised peers with the slope ridge-shrunk (an unshrunk slope
  overfits the giants), plus each category's median peer residual
  shrunk (K=3) and capped at +/-0.25 dex, bounded growth-vs-field and
  maturity terms. Held out vs a flat median multiple: walk-forward
  median error **x1.74** better (MAE x1.20), oldest-70% x1.69, 5-fold
  median x1.46, leave-one-out x1.26. A term ablation shows the category
  offset and maturity term earn their place and the growth term is
  near-neutral, so it is kept deliberately small.
- **Launch odds.** Ridge logistic model fitted on all 758 protocols
  (category record, size, age, age-missing, 7d change, chain count, and
  size/age curvature terms). Held out 5-fold: **AUC 0.771, Brier
  0.194** vs 0.248 base rate, with a decile calibration table.
  Expected value = value x odds.
- **Uncertainty shown.** Every row carries a residual-quartile value
  range and a bootstrap rank range (p10-p90, 240 peer resamples
  refitting curve and offsets).
- **Costed farm verdicts.** 35 FARM / 111 WATCH / 52 SKIP by stated
  thresholds (FARM: odds >= 30%, EV >= $5M, cost <= $12/h). Each plan
  runs on the cheapest-gas chain the protocol lists; cost is gas over
  the plan's 7 steps at chain midpoints plus a 4%/yr T-bill hurdle on
  capital, per active hour, with capital and hold days beside it. A
  giant can rank first on value and still be a SKIP to farm.

Live-token protocols sit in their own tab with market caps. The page
recomputes every row from the snapshot figures with the same arithmetic
that writes `board.json`, and renders with no network.

Run it (Node 22, standard library only):

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

Two runs on the same snapshot bytes write the same bytes.

More about the competition: https://make.fun/bounty/token-radar-01
