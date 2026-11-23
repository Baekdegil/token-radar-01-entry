# Token Launch Radar — peer-calibrated implied value

Entry for make.fun bounty `token-radar-01` ("Build the best token launch
radar").

![token-radar-01](https://make.fun/badge/token-radar-01.svg)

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

Live-token protocols are set aside in their own view with their market
caps shown. The page recomputes every row's implied value from the
snapshot figures with the same arithmetic that writes `board.json`.

Run it (Node 22, standard library only):

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

More about the competition: https://make.fun/bounty/token-radar-01
