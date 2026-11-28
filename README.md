# Token Launch Radar — peer-calibrated implied value

Entry for make.fun bounty `token-radar-01` ("Build the best token launch
radar"). Version 2: the v1 model (peer-calibrated implied value, 198 rows)
plus held-out validation, launch odds, value ranges, farm plans priced in
$/hour, and a data-integrity strip.

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Baekdegil/token-radar-01-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A dashboard and ranked board of pre-token protocols from the sealed
DefiLlama snapshot (as of 2026-11-14). The board covers every protocol on
the snapshot watchlist (40 of 40) plus the strongest early protocols below
the $50M floor: 198 rows in all, each with a seven-step farm plan.

Implied value is measured from the snapshot itself, never asserted:

- **Peer multiple.** Each category's median market-cap-over-TVL among its
  tokenised peers (128 peers), shrunk toward the global median (0.2138x)
  with weight 5 and clamped to [0.03, 1.20], so a category with one peer
  cannot set an extreme price. The dashboard prints the full calibration
  table with peer counts.
- **Relative growth.** Seven-day TVL change scored against the field
  median (-8.23% in the snapshot week), clamped to [-40, +60] points.
- **Maturity.** Time run with no token on record, capped at four years;
  unknown ages use 365 days and are flagged.

What v2 adds over v1:

- **Held-out validation.** The model is fitted and tested on the
  snapshot's tokenised peers, which the board never ranks: walk-forward
  (fit the older half and oldest 70% by listing date, predict the newer
  rest) and leave-one-out over all 128 peers. The dashboard shows the
  numbers: leave-one-out factor 0.97x, Spearman 0.38 vs 0.44 for TVL
  alone — the terms do not beat the flat median outside noise, because
  peer ratios are too dispersed for any multiple to predict one token.
  The terms are kept bounded so they adjust, never dominate, the TVL
  order. Nothing here is claimed that the test does not support.
- **Launch odds.** Each category's share of protocols that record a
  token, shrunk toward the field rate (55%), with a Wilson 95% range.
  Risk Curators: 18% (6%-27%). Lending: 77% (68%-86%). A record of
  what happened to similar protocols, not a prediction of timing.
- **Value ranges.** Every implied value carries the range from its
  category's peer quartiles (global quartiles when a category has
  fewer than 3 peers), shrunk the same way as the multiple.
- **Expected value.** Implied value x launch odds, sortable in the
  board and shown in every detail view.
- **Farm plans priced in $/hour.** Gas summed over the plan's steps at
  each chain's midpoint, over the active minutes; capital and hold days
  shown beside the $/h, never inside it.
- **Integrity strip.** Snapshot date and source, protocol counts,
  watchlist coverage, and the checks the build verified, on every view.

Live-token protocols are set aside in their own view with their market
caps shown. The page recomputes every row's implied value from the
snapshot figures with the same arithmetic that writes `board.json`.

Run it (Node 22, standard library only):

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

Two runs on the same snapshot bytes write the same bytes.

More about the competition: https://make.fun/bounty/token-radar-01
