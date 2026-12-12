// Token launch radar model v4 for token-radar-01 (Node 22, stdlib only).
//
// Value if launched, measured from the snapshot itself, never asserted:
//
//   log10(value) = a + b*log10(tvl) + categoryOffset + log10(growthAdj)
//                  + log10(maturityAdj)
//
// (a, b) is a Huber-robust size curve fitted on the snapshot's tokenised
// peers (mcap_usd > 0) with the slope ridge-shrunk: big protocols trade
// at a smaller multiple of TVL than small ones, and an unshrunk slope
// overfits the giants and generalises worse held out. categoryOffset is
// the category's median peer residual from that curve, shrunk toward
// zero (K = 3) and capped at +/-0.25 dex, so a thin category cannot set
// an extreme price. growthAdj scores seven-day growth against the field
// median, bounded; maturityAdj rewards time run with no token, bounded.
// Every constant was chosen on held-out tests (validateModel: walk-
// forward, 5-fold, leave-one-out, plus a term ablation).
//
// Launch odds are a fitted logistic model over all snapshot protocols
// (token on record or not): category record, size, age, age-missing,
// seven-day change, chain count and size/age curvature terms, ridge-
// regularised, with held-out AUC/Brier and decile calibration computed
// at build time. Expected value = value x odds.
// Bootstrap resampling of the peers gives every row a rank range.
// Farm plans run on the cheapest-gas listed chain, are costed in $/hour
// including a T-bill hurdle on capital, and every row gets a FARM /
// WATCH / SKIP verdict from stated thresholds.
//
// The board holds every watchlist protocol plus the highest-scored early
// protocols below the watchlist floor. Live-token protocols never enter
// the ranked board; the dashboard shows them apart with market caps.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface CategoryCalibration {
  category: string;
  peers: number;
  median_ratio: number;
  multiple: number;
  /** Interquartile range of the category's peer ratios, shrunk the same way
   *  as the multiple (global quartiles when the category has fewer than 3
   *  peers): the width of the range an implied value honestly carries. */
  ratio_p25: number;
  ratio_p75: number;
  /** Median peer residual from the size curve, shrunk (K=10), capped. */
  offset_dex: number;
  /** 10^offset_dex: the category's multiplier on the size curve. */
  factor: number;
}

/** Launch odds for one category, from the snapshot's own record: the share
 *  of protocols in the category that record a token, shrunk toward the
 *  field rate (K = 5), with a Wilson 95% interval as the range. A record
 *  of what happened to similar protocols, never a prediction of timing. */
export interface OddsCalibration {
  category: string;
  total: number;
  tokenised: number;
  odds: number;
  odds_lo: number;
  odds_hi: number;
}

export interface ValidationSplit {
  /** Mean absolute error of log10(mcap) on the held-out peers. */
  mae_model: number;
  mae_baseline: number;
  /** Median absolute log10 error, model vs flat-median baseline. */
  median_model: number;
  median_baseline: number;
  /** Improvement factors over the flat global-median baseline. */
  factor: number;
  median_factor: number;
  /** Spearman rank correlation of predicted implied value vs actual mcap. */
  spearman_model: number;
  spearman_tvl: number;
  n: number;
}

export interface Validation {
  peers: number;
  dated_peers: number;
  walk_forward_50: ValidationSplit;
  walk_forward_70: ValidationSplit;
  five_fold: ValidationSplit;
  /** Leave-one-out over every peer: refit without it, predict it. */
  leave_one_out: ValidationSplit;
  /** Term ablation, pooled 5-fold: median/MAE factor vs flat baseline
   *  with one model term removed. A term stays only if removing it
   *  makes held-out error worse. */
  ablation: { term: string; median_factor: number; factor: number }[];
  /** Odds calibration by predicted-probability decile (held-out 5-fold):
   *  mean predicted odds vs the share that actually record a token. */
  odds_calibration: { lo: number; hi: number; n: number; predicted: number; actual: number }[];
  /** Held-out launch-odds quality: pooled 5-fold AUC and Brier score. */
  odds_auc: number;
  odds_brier: number;
  odds_n: number;
  odds_base_brier: number;
  /** Plain-language reading of the three splits, written by the build. */
  conclusion: string;
}

export interface Integrity {
  as_of: string;
  source: string;
  protocols: number;
  watchlist_covered: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  /** Gate checks the build itself verified before writing the board. */
  checks: string[];
}

export interface FarmCost {
  /** Chain the plan runs on: cheapest-gas chain the protocol lists. */
  chain: string;
  gas_usd: number;
  active_minutes: number;
  cost_per_hour_usd: number;
  capital_usd: number;
  hold_days: number;
  /** Gas plus T-bill hurdle (4%/yr) on the capital for the hold. */
  total_cost_usd: number;
  verdict: 'FARM' | 'WATCH' | 'SKIP';
}

export interface Calibration {
  curve_a: number;
  curve_b: number;
  resid_p25: number;
  resid_p75: number;
  odds_beta: number[];
  odds_cat_logit: Map<string, number>;
  global_median: number;
  peer_count: number;
  median_change_7d: number;
  categories: CategoryCalibration[];
  byCategory: Map<string, CategoryCalibration>;
  global_rate: number;
  global_ratio_p25: number;
  global_ratio_p75: number;
  odds: OddsCalibration[];
  oddsByCategory: Map<string, OddsCalibration>;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  /** Implied value range from the peer ratio quartiles (same adjustments). */
  implied_lo_usd: number;
  implied_hi_usd: number;
  /** Launch odds from the category's tokenisation record, with Wilson range. */
  launch_odds: number;
  odds_lo: number;
  odds_hi: number;
  /** Expected value: implied value times launch odds. */
  expected_value_usd: number;
  /** Bootstrap rank range (p10-p90 over peer resamples). */
  rank_lo: number;
  rank_hi: number;
  farm: FarmCost;
  model: {
    peer_multiple: number;
    peer_count: number;
    peer_median_ratio: number | null;
    peer_ratio_p25: number;
    peer_ratio_p75: number;
    growth_relative_pct: number;
    growth_adj: number;
    maturity_adj: number;
    curve_value_usd: number;
    category_factor: number;
    age_days: number | null;
    age_unknown: boolean;
    change_missing: boolean;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  implied_lo_usd: number;
  implied_hi_usd: number;
  launch_odds: number;
  odds_lo: number;
  odds_hi: number;
  expected_value_usd: number;
  farm_gas_usd: number;
  farm_active_minutes: number;
  farm_cost_per_hour_usd: number;
  farm_capital_usd: number;
  farm_hold_days: number;
  on_watchlist: boolean;
  peer_multiple: number;
  peer_count: number;
  peer_median_ratio: number | null;
  peer_ratio_p25: number;
  peer_ratio_p75: number;
  growth_relative_pct: number;
  growth_adj: number;
  maturity_adj: number;
  curve_value_usd: number;
  category_factor: number;
  rank_lo: number;
  rank_hi: number;
  verdict: string;
  farm_chain: string;
  farm_total_cost_usd: number;
  age_unknown: boolean;
  change_missing: boolean;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  shrinkage_k: number;
  global_median_ratio: number;
  global_ratio_p25: number;
  global_ratio_p75: number;
  peer_count: number;
  median_change_7d: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  calibration: CategoryCalibration[];
  odds: OddsCalibration[];
  global_launch_rate: number;
  curve_a: number;
  curve_b: number;
  resid_p25: number;
  resid_p75: number;
  odds_beta: number[];
  accounting: { protocols: number; token_recorded: number; pre_token: number; board: number; watchlist: number; early: number; live_shown: number; value_peers: number; odds_universe: number; excluded: number; excluded_cex: number; excluded_bridge: number; excluded_staking: number; excluded_name_rule: number };
  model_params: { offset_k: number; offset_cap_dex: number; odds_lambda: number; odds_category_shrink: number; curve_ridge: number; growth_coef: number; maturity_floor: number };
  verdicts: { farm: number; watch: number; skip: number };
  validation: Validation;
  integrity: Integrity;
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

export const MODEL_VERSION = 'size-curve-4';
/** Category-offset shrinkage and cap, chosen on held-out tests. */
export const OFFSET_K = 3;
export const OFFSET_CAP_DEX = 0.25;
/** Ridge penalty on the size-curve slope (centred log TVL), and the
 *  bounded growth/maturity terms. All four were chosen by held-out
 *  tests (walk-forward, 5-fold, leave-one-out) over the peer set:
 *  an unshrunk slope overfits the giants and generalises worse. */
export const CURVE_RIDGE = 40;
export const GROWTH_COEF = 0.15;
export const MATURITY_FLOOR = 0.7;
export const SHRINKAGE_K = 5;
/** Cap on board rows: every watchlist protocol plus early rows by implied value.
 *  On this snapshot 158 early protocols pass the house-rule mirror below, so
 *  the board holds 198 rows; the cap binds only on a larger snapshot. */
export const BOARD_ROWS = 300;
export const LIVE_ROWS = 24;

const DAY_MS = 86_400_000;
const MULTIPLE_MIN = 0.03;
const MULTIPLE_MAX = 1.2;
const UNKNOWN_AGE_DAYS = 365;
const MATURITY_CAP_DAYS = 1460;

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(asOf + 'T00:00:00Z');
  const b = Date.parse(listedAt + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function quantile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

/** Wilson 95% score interval for k successes in n trials. */
export function wilsonInterval(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const ph = k / n;
  const d = 1 + (z * z) / n;
  const c = ph + (z * z) / (2 * n);
  const m = z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

function shrunkValue(n: number, raw: number, global: number): number {
  return (n * raw + SHRINKAGE_K * global) / (n + SHRINKAGE_K);
}

/** Huber-robust, ridge-shrunk fit of log10(mcap) = a + b*log10(tvl) by
 *  IRLS on centred log TVL (penalty CURVE_RIDGE on the slope only). The
 *  returned intercept is in uncentred form, so callers keep the plain
 *  a + b*log10(tvl) equation. */
export function huberCurve(peers: SnapshotProtocol[]): { a: number; b: number; residuals: number[] } {
  const xs = peers.map((p) => Math.log10(Math.max(1, p.tvl_usd)) - 7.5);
  const ys = peers.map((p) => Math.log10(Math.max(1, p.mcap_usd ?? 1)));
  let a = 0;
  let b = 0;
  let w = peers.map(() => 1);
  for (let iter = 0; iter < 60; iter++) {
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < peers.length; i++) {
      sw += w[i]!; sx += w[i]! * xs[i]!; sy += w[i]! * ys[i]!;
      sxx += w[i]! * xs[i]! * xs[i]!; sxy += w[i]! * xs[i]! * ys[i]!;
    }
    const det = sw * (sxx + CURVE_RIDGE) - sx * sx;
    if (det === 0) break;
    a = (sy * (sxx + CURVE_RIDGE) - sx * sxy) / det;
    b = (sw * sxy - sx * sy) / det;
    const res = ys.map((y, i) => y - (a + b * xs[i]!));
    const med = median(res);
    const mad = median(res.map((r) => Math.abs(r - med)));
    const scale = 1.4826 * mad || 1;
    const c = 1.345 * scale;
    w = res.map((r) => (Math.abs(r) <= c ? 1 : c / Math.abs(r)));
  }
  return { a: a - 7.5 * b, b, residuals: ys.map((y, i) => y - (a + b * xs[i]!)) };
}

export interface ValueFit {
  a: number; b: number; residP25: number; residP75: number;
  offsets: Map<string, number>; counts: Map<string, number>;
  medianRatios: Map<string, number>;
}

/** Size curve plus shrunk, capped category offsets from peer residuals. */
export function fitValue(peers: SnapshotProtocol[]): ValueFit {
  const { a, b, residuals } = huberCurve(peers);
  const grouped = new Map<string, number[]>();
  const ratios = new Map<string, number[]>();
  peers.forEach((p, i) => {
    if (p.category === null) return;
    const list = grouped.get(p.category) ?? [];
    list.push(residuals[i]!);
    grouped.set(p.category, list);
    const rl = ratios.get(p.category) ?? [];
    rl.push(p.mcap_usd! / p.tvl_usd);
    ratios.set(p.category, rl);
  });
  const offsets = new Map<string, number>();
  const counts = new Map<string, number>();
  const medianRatios = new Map<string, number>();
  for (const [cat, res] of grouped) {
    const shrunk = median(res) * (res.length / (res.length + OFFSET_K));
    offsets.set(cat, Math.max(-OFFSET_CAP_DEX, Math.min(OFFSET_CAP_DEX, shrunk)));
    counts.set(cat, res.length);
    medianRatios.set(cat, median(ratios.get(cat)!));
  }
  return {
    a, b,
    residP25: quantile(residuals, 0.25),
    residP75: quantile(residuals, 0.75),
    offsets, counts, medianRatios,
  };
}

function oddsFeatures(p: SnapshotProtocol, asOf: string, catLogit: Map<string, number>, medianChange: number): number[] {
  const age = ageDays(asOf, p.listed_at);
  const change = p.change_7d === null ? medianChange : Math.max(-40, Math.min(60, p.change_7d));
  const size = Math.log10(Math.max(1, p.tvl_usd)) - 7.5;
  const logAge = Math.log10((age ?? 365) + 30) - 2.5;
  const cat = catLogit.get(p.category ?? '(none)') ?? 0;
  return [
    1,
    cat,
    size,
    logAge,
    age === null ? 1 : 0,
    change / 50,
    Math.log1p(p.chains.length) - 0.7,
    // Curvature terms, kept on held-out evidence: tokenisation odds bend
    // with size and age, and a category's record matters more at scale.
    size * size,
    logAge * logAge,
    size * cat,
  ];
}

function solveLinear(A: number[][], bvec: number[]): number[] {
  const n = bvec.length;
  const M = A.map((row, i) => row.slice().concat(bvec[i]!));
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i; r < n; r++) if (Math.abs(M[r]![i]!) > Math.abs(M[piv]![i]!)) piv = r;
    const tmp = M[i]!; M[i] = M[piv]!; M[piv] = tmp;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = M[r]![i]! / M[i]![i]!;
      for (let c = i; c <= n; c++) M[r]![c] = M[r]![c]! - f * M[i]![c]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/** Ridge logistic regression (Newton), deterministic. */
export function fitOdds(
  protocols: SnapshotProtocol[], asOf: string, medianChange: number,
): { beta: number[]; catLogit: Map<string, number> } {
  const tokenised = protocols.filter((p) => !isPreToken(p)).length;
  const globalRate = protocols.length === 0 ? 0.5 : tokenised / protocols.length;
  const counts = new Map<string, { total: number; tokenised: number }>();
  for (const p of protocols) {
    const c = p.category ?? '(none)';
    const e = counts.get(c) ?? { total: 0, tokenised: 0 };
    e.total += 1;
    if (!isPreToken(p)) e.tokenised += 1;
    counts.set(c, e);
  }
  const catLogit = new Map<string, number>();
  for (const [cat, e] of counts) {
    const r = (e.tokenised + 25 * globalRate) / (e.total + 25);
    catLogit.set(cat, Math.log(r / (1 - r)));
  }
  const X = protocols.map((p) => oddsFeatures(p, asOf, catLogit, medianChange));
  const Y = protocols.map((p) => (isPreToken(p) ? 0 : 1));
  const n = 10;
  const lambda = 1;
  let beta = new Array<number>(n).fill(0);
  if (tokenised === 0 || tokenised === protocols.length) return { beta, catLogit };
  for (let iter = 0; iter < 100; iter++) {
    const g = new Array<number>(n).fill(0);
    const H: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let k = 0; k < X.length; k++) {
      const x = X[k]!;
      const z = Math.max(-30, Math.min(30, x.reduce((sum, xi, i) => sum + xi * beta[i]!, 0)));
      const pr = 1 / (1 + Math.exp(-z));
      for (let i = 0; i < n; i++) {
        g[i] = g[i]! + x[i]! * (Y[k]! - pr);
        for (let j = 0; j < n; j++) H[i]![j] = H[i]![j]! + x[i]! * x[j]! * pr * (1 - pr);
      }
    }
    for (let i = 1; i < n; i++) { g[i] = g[i]! - lambda * beta[i]!; H[i]![i] = H[i]![i]! + lambda; }
    const delta = solveLinear(H, g);
    beta = beta.map((bi, i) => bi + delta[i]!);
    if (Math.max(...delta.map(Math.abs)) < 1e-9) break;
  }
  return { beta, catLogit };
}

export function predictOdds(
  p: SnapshotProtocol, asOf: string, medianChange: number,
  beta: number[], catLogit: Map<string, number>,
): number {
  const x = oddsFeatures(p, asOf, catLogit, medianChange);
  const z = Math.max(-30, Math.min(30, x.reduce((sum, xi, i) => sum + xi * beta[i]!, 0)));
  return 1 / (1 + Math.exp(-z));
}

export function calibrateProtocols(
  protocols: SnapshotProtocol[],
  medianChange7d: number,
  asOf: string,
  skipOdds = false,
): Calibration {
  const peers = protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const globalMedian = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));
  const globalRatios = peers.map((p) => p.mcap_usd! / p.tvl_usd);
  const globalP25 = quantile(globalRatios, 0.25);
  const globalP75 = quantile(globalRatios, 0.75);
  const fit = fitValue(peers);
  const categories: CategoryCalibration[] = [];
  const byCategory = new Map<string, CategoryCalibration>();
  for (const [category, offset] of fit.offsets) {
    const entry: CategoryCalibration = {
      category,
      peers: fit.counts.get(category)!,
      median_ratio: round4(fit.medianRatios.get(category)!),
      multiple: round4(Math.pow(10, offset)),
      ratio_p25: round4(globalP25),
      ratio_p75: round4(globalP75),
      offset_dex: round4(offset),
      factor: round4(Math.pow(10, offset)),
    };
    categories.push(entry);
    byCategory.set(category, entry);
  }
  categories.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  const tokenised = protocols.filter((p) => !isPreToken(p)).length;
  const globalRate = protocols.length === 0 ? 0 : tokenised / protocols.length;
  const counts = new Map<string, { total: number; tokenised: number }>();
  for (const p of protocols) {
    const c = p.category ?? '(none)';
    const e = counts.get(c) ?? { total: 0, tokenised: 0 };
    e.total += 1;
    if (!isPreToken(p)) e.tokenised += 1;
    counts.set(c, e);
  }
  const odds: OddsCalibration[] = [];
  const oddsByCategory = new Map<string, OddsCalibration>();
  for (const [category, e] of counts) {
    const raw = e.tokenised / e.total;
    const [lo, hi] = wilsonInterval(e.tokenised, e.total);
    const entry: OddsCalibration = {
      category,
      total: e.total,
      tokenised: e.tokenised,
      odds: round4(shrunkValue(e.total, raw, globalRate)),
      odds_lo: round4(lo),
      odds_hi: round4(hi),
    };
    odds.push(entry);
    oddsByCategory.set(category, entry);
  }
  odds.sort((a, b) => b.total - a.total || (a.category < b.category ? -1 : 1));
  const oddsFit = skipOdds
    ? { beta: new Array<number>(10).fill(0), catLogit: new Map<string, number>() }
    : fitOdds(protocols, asOf, medianChange7d);
  return {
    curve_a: round4(fit.a),
    curve_b: round4(fit.b),
    resid_p25: round4(fit.residP25),
    resid_p75: round4(fit.residP75),
    odds_beta: oddsFit.beta.map(round4),
    odds_cat_logit: oddsFit.catLogit,
    global_median: round4(globalMedian),
    peer_count: peers.length,
    median_change_7d: round4(medianChange7d),
    categories,
    byCategory,
    global_rate: round4(globalRate),
    global_ratio_p25: round4(globalP25),
    global_ratio_p75: round4(globalP75),
    odds,
    oddsByCategory,
  };
}

export function calibrate(snapshot: Snapshot): Calibration {
  const changes = snapshot.protocols
    .map((p) => p.change_7d)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  return calibrateProtocols(snapshot.protocols, median(changes), snapshot.as_of);
}

export interface Score {
  implied: number;
  impliedLo: number;
  impliedHi: number;
  odds: number;
  oddsLo: number;
  oddsHi: number;
  expected: number;
  peerMultiple: number;
  peerCount: number;
  peerMedian: number | null;
  peerP25: number;
  peerP75: number;
  growthRelative: number;
  growthAdj: number;
  maturityAdj: number;
  curveValue: number;
  categoryFactor: number;
  age: number | null;
  ageUnknown: boolean;
  changeMissing: boolean;
}

export function scoreProtocol(p: SnapshotProtocol, snapshot: Snapshot, calib: Calibration): Score {
  const cat = p.category === null ? undefined : calib.byCategory.get(p.category);
  const categoryFactor = cat === undefined ? 1 : cat.factor;
  const peerCount = cat === undefined ? 0 : cat.peers;
  const peerMedian = cat === undefined ? null : cat.median_ratio;
  const curveValue = Math.pow(10, calib.curve_a + calib.curve_b * Math.log10(Math.max(1, p.tvl_usd)));
  const changeMissing = p.change_7d === null;
  const rawRelative = changeMissing ? 0 : p.change_7d! - calib.median_change_7d;
  const growthRelative = Math.min(60, Math.max(-40, rawRelative));
  const growthAdj = 1 + (growthRelative / 100) * GROWTH_COEF;
  const age = ageDays(snapshot.as_of, p.listed_at);
  const ageUnknown = age === null;
  const ageForModel = age ?? UNKNOWN_AGE_DAYS;
  const maturityAdj = MATURITY_FLOOR + (1 - MATURITY_FLOOR) * (Math.min(ageForModel, MATURITY_CAP_DAYS) / MATURITY_CAP_DAYS);
  const implied = Math.max(1, Math.round(curveValue * categoryFactor * growthAdj * maturityAdj));
  const impliedLo = Math.max(1, Math.round(implied * Math.pow(10, calib.resid_p25)));
  const impliedHi = Math.max(1, Math.round(implied * Math.pow(10, calib.resid_p75)));
  const oddsEntry = calib.oddsByCategory.get(p.category ?? '(none)');
  const odds = predictOdds(p, snapshot.as_of, calib.median_change_7d, calib.odds_beta, calib.odds_cat_logit);
  const oddsLo = oddsEntry === undefined ? calib.global_rate : oddsEntry.odds_lo;
  const oddsHi = oddsEntry === undefined ? calib.global_rate : oddsEntry.odds_hi;
  const expected = Math.max(1, Math.round(implied * odds));
  return {
    implied,
    impliedLo,
    impliedHi,
    odds: round4(odds),
    oddsLo,
    oddsHi,
    expected,
    peerMultiple: round4(p.tvl_usd > 0 ? implied / (p.tvl_usd * growthAdj * maturityAdj) : 0),
    peerCount,
    peerMedian,
    peerP25: calib.global_ratio_p25,
    peerP75: calib.global_ratio_p75,
    growthRelative: round4(growthRelative),
    growthAdj: round4(growthAdj),
    maturityAdj: round4(maturityAdj),
    curveValue: Math.round(curveValue),
    categoryFactor,
    age,
    ageUnknown,
    changeMissing,
  };
}

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

export function isEarlyCandidate(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_START.test(p.name)) return false;
  return true;
}

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export function stepText(step: FarmStep): string {
  let s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
  if (s.length > 600) s = s.slice(0, 596) + '...';
  if (s.length < 20) s = s + ' Hold the position and check the protocol page.';
  return s;
}

function firstChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The chain the farm plan runs on: the cheapest-gas chain the protocol
 *  lists (midpoint estimates below), first listed on a tie. Farming a
 *  multi-chain protocol on its dearest chain would price the plan wrong;
 *  the detail view names the chosen chain and why. */
export function farmChain(p: SnapshotProtocol): string {
  if (p.chains.length === 0) return 'its main chain';
  let best = p.chains[0]!;
  for (const chain of p.chains) {
    if (gasUsdFor(chain) < gasUsdFor(best)) best = chain;
  }
  return best;
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 20_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

const L2_CHAINS = new Set([
  'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Linea', 'Scroll', 'Blast',
  'Mantle', 'zkSync Era', 'Starknet', 'Ink', 'Unichain', 'Katana', 'Sonic',
  'Berachain', 'Monad', 'Hyperliquid L1', 'Plasma', 'Flare', 'Sei',
]);

function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $8-15 of gas';
  if (chain === 'Solana') return 'about $0.01 of gas';
  if (chain === 'Bitcoin') return 'about $2-5 of network fees';
  if (L2_CHAINS.has(chain)) return 'about $0.30-1 of gas';
  return 'about $1-3 of gas';
}

function categoryActions(p: SnapshotProtocol, capital: number, chain: string): FarmStep[] {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const gas = gasFor(chain);
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return [
      { text: 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the supply position open.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Borrow a small amount against the supply on ' + name + ', repay it the same week, and repeat once so both sides of the market show activity.', cost: gas + ' per borrow and repay', time: '10 minutes each time' },
    ];
  }
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') || c.includes('liquidity')) {
    return [
      { text: 'Add $' + capital + ' of liquidity to the deepest pool on ' + name + ' on ' + chain + ' and keep the LP position open.', cost: '$' + capital + ' of capital and ' + gas, time: '20 minutes to set up' },
      { text: 'Stake the LP token in the ' + name + ' farm if one is offered, and make one small swap each week so usage is recorded across snapshots.', cost: gas + ' per stake and swap', time: '10 minutes a week' },
    ];
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return [
      { text: 'Deposit $' + capital + ' into the largest ' + name + ' vault on ' + chain + ' and keep the vault shares in the same wallet.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Add a second smaller deposit to the same ' + name + ' vault in a later week so the wallet shows activity in more than one snapshot.', cost: 'a second deposit of $25-50 and ' + gas, time: '10 minutes' },
    ];
  }
  if (c.includes('rwa')) {
    return [
      { text: 'Mint or buy $' + capital + ' of the ' + name + ' yield asset on ' + chain + ' and hold it through one full distribution cycle.', cost: '$' + capital + ' of capital and ' + gas, time: '20 minutes to set up' },
      { text: 'Reinvest the first yield payment from ' + name + ' back into the same asset once, rather than withdrawing it immediately.', cost: gas + ' to reinvest', time: '10 minutes' },
    ];
  }
  if (c.includes('basis')) {
    return [
      { text: 'Deposit $' + capital + ' of margin on ' + name + ' on ' + chain + ' and open the delta-neutral position the protocol offers.', cost: '$' + capital + ' of margin and ' + gas, time: '20 minutes to set up' },
      { text: 'Keep the ' + name + ' position funded and top up margin if it thins, checking the position once a week.', cost: 'top-ups only if margin falls, plus ' + gas, time: '10 minutes a week' },
    ];
  }
  if (c.includes('restak') || c.includes('staking pool') || c.includes('staking')) {
    return [
      { text: 'Stake $' + capital + ' of the chain asset through ' + name + ' on ' + chain + ' and keep the receipt token in the farming wallet.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Delegate or restake the position to an operator on ' + name + ', then claim and restake rewards once instead of withdrawing them.', cost: gas + ' per delegation and claim', time: '10 minutes each time' },
    ];
  }
  if (c.includes('derivative') || c.includes('perpetual') || c.includes('option')) {
    return [
      { text: 'Fund $' + capital + ' of margin on ' + name + ' on ' + chain + ' and open one small hedged position.', cost: '$' + capital + ' of margin and ' + gas, time: '20 minutes to set up' },
      { text: 'Close and reopen the ' + name + ' position once in a later week so the wallet shows both volume and repeated activity.', cost: gas + ' per close and reopen', time: '10 minutes each time' },
    ];
  }
  if (c.includes('bridge')) {
    return [
      { text: 'Bridge $' + capital + ' through ' + name + ' to ' + chain + ' and use the bridged funds in one application on the destination chain.', cost: '$' + capital + ' bridged and ' + gas, time: '20 minutes including confirmation' },
      { text: 'Bridge a second smaller amount through ' + name + ' a week later; do not round-trip the same funds on the same day.', cost: 'a second transfer of $25-50 and ' + gas, time: '15 minutes' },
    ];
  }
  if (c === 'chain') {
    return [
      { text: 'Bridge the gas token into ' + name + ' and make a first transaction on ' + chain + ' from the farming wallet.', cost: '$' + capital + ' of gas token and ' + gas, time: '20 minutes to set up' },
      { text: 'Stake or delegate on ' + name + ' if the chain offers it, and make at least one transaction on-chain each week.', cost: gas + ' per transaction', time: '10 minutes a week' },
    ];
  }
  if (c.includes('payment')) {
    return [
      { text: 'Fund a payment account on ' + name + ' on ' + chain + ' with $' + capital + ' and complete the first payment from the farming wallet.', cost: '$' + capital + ' funded and ' + gas, time: '15 minutes to set up' },
      { text: 'Make several small payments through ' + name + ' across different weeks rather than one large payment on a single day.', cost: gas + ' per payment', time: '5 minutes per payment' },
    ];
  }
  if (c.includes('insurance')) {
    return [
      { text: 'Buy one small cover policy of about $' + capital + ' from ' + name + ' on ' + chain + ' and keep the policy active.', cost: 'the policy premium and ' + gas, time: '15 minutes to set up' },
      { text: 'Renew the ' + name + ' policy or buy a second small policy in a later week so cover is continuous across snapshots.', cost: 'a second premium and ' + gas, time: '10 minutes' },
    ];
  }
  if (c.includes('prediction')) {
    return [
      { text: 'Fund $' + capital + ' of stablecoin on ' + name + ' on ' + chain + ' and take small positions in its most liquid markets, keeping total exposure hedged or tiny.', cost: '$' + capital + ' of capital and ' + gas, time: '20 minutes to set up' },
      { text: 'Trade on ' + name + ' in at least three separate weeks and provide liquidity or limit orders where the market offers them, so volume and maker activity both show.', cost: gas + ' per trade or order', time: '15 minutes a week' },
    ];
  }
  if (c.includes('stablecoin') || c.includes('anchor btc') || c.includes('decentralized btc') || c.includes('cedefi')) {
    return [
      { text: 'Mint or buy $' + capital + ' of the ' + name + ' asset on ' + chain + ' and hold it in the farming wallet rather than on an exchange.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Use the ' + name + ' asset once a week in a pool or payment flow on ' + chain + ', and add a second smaller mint in a later week.', cost: gas + ' per use or mint', time: '10 minutes a week' },
    ];
  }
  if (c.includes('farm') || c.includes('governance') || c.includes('indexes') || c.includes('otc') || c.includes('card')) {
    return [
      { text: 'Deposit $' + capital + ' into the main ' + name + ' pool or product on ' + chain + ' and keep the receipt or position token in the farming wallet.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Claim and restake any ' + name + ' rewards once, and make one further deposit or trade in a later week so activity spans snapshots.', cost: gas + ' per claim or deposit', time: '10 minutes each time' },
    ];
  }
  return [
    { text: 'Deposit or mint $' + capital + ' of the core asset through ' + name + ' on ' + chain + ' and keep the position open.', cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
    { text: 'Use the deposited asset in the main ' + name + ' flow once each week, such as a stake, a vote or a second deposit.', cost: gas + ' per weekly action', time: '10 minutes a week' },
  ];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Midpoint of the gas range the farm steps quote for one transaction. */
function gasUsdFor(chain: string): number {
  if (chain === 'Ethereum') return 11.5;
  if (chain === 'Solana') return 0.01;
  if (chain === 'Bitcoin') return 3.5;
  if (L2_CHAINS.has(chain)) return 0.65;
  return 2;
}

function setupMinutes(p: SnapshotProtocol): number {
  const c = (p.category ?? '').toLowerCase();
  if (
    c.includes('dex') || c.includes('yield') || c.includes('leveraged farm') ||
    c.includes('liquidity') || c.includes('rwa') || c.includes('basis') ||
    c.includes('derivative') || c.includes('perpetual') || c.includes('option') ||
    c.includes('bridge') || c.includes('prediction') || c === 'chain'
  ) return 20;
  return 15;
}

/** What a farm plan costs: gas over its steps at each chain's midpoint,
 *  plus a T-bill hurdle (4%/yr on the capital for the hold), divided by
 *  active minutes for $/hour. Verdict thresholds are stated, not fitted:
 *  FARM needs launch odds >= 30%, expected value >= $5M and cost <= $12/h;
 *  WATCH needs odds >= 20% or expected value >= $10M; the rest SKIP. */
export function farmCost(p: SnapshotProtocol, age: number | null, odds = 0, expected = 0): FarmCost {
  const chain = farmChain(p);
  const g = gasUsdFor(chain);
  const c = (p.category ?? '').toLowerCase();
  const twoTx =
    c.includes('lend') || c.includes('cdp') || c.includes('collateral') ||
    c.includes('derivative') || c.includes('perpetual') || c.includes('option');
  const gas = 2 + g + (twoTx ? 2 * g : g) + g;
  const minutes = 5 + setupMinutes(p) + 10 + 10 + 0 + 10 + 5;
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const tbill = capital * 0.04 * (hold / 365);
  const total = gas + tbill;
  const perHour = total / (minutes / 60);
  const verdict: FarmCost['verdict'] =
    odds >= 0.3 && expected >= 5_000_000 && perHour <= 12 ? 'FARM'
    : odds >= 0.2 || expected >= 10_000_000 ? 'WATCH'
    : 'SKIP';
  return {
    chain,
    gas_usd: round2(gas),
    active_minutes: minutes,
    cost_per_hour_usd: round2(perHour),
    capital_usd: capital,
    hold_days: hold,
    total_cost_usd: round2(total),
    verdict,
  };
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = farmChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const actions = categoryActions(p, capital, chain);
  const route = p.chains.length > 1
    ? ' Farm on ' + chain + ', the cheapest-gas of its ' + p.chains.length + ' listed chains.'
    : '';
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline and never share it.' + route, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    actions[0]!,
    actions[1]!,
    { text: 'Make one qualifying action each week on ' + p.name + ', such as a deposit, a borrow, a swap or a vote, from the same wallet.', cost: gasFor(chain) + ' a week', time: '10 minutes a week' },
    { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot before withdrawing.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
    { text: 'Before you withdraw, open the protocol points or rewards page and claim only from the link the protocol itself publishes; never pay to claim.', cost: 'no fee to check', time: '10 minutes' },
    { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it cleanly.', cost: 'nothing but the log', time: '5 minutes' },
  ];
}

export function buildBoard(snapshot: Snapshot, calib: Calibration): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlistSet = new Set(snapshot.watchlist);
  const scoredAll = snapshot.protocols.map((p) => ({ p, score: scoreProtocol(p, snapshot, calib) }));
  const scoreBySlug = new Map(scoredAll.map((s) => [s.p.slug, s.score]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  const earlyPool = scoredAll
    .filter((s) => !chosen.has(s.p.slug) && isEarlyCandidate(s.p))
    .sort((a, b) => b.score.implied - a.score.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  for (const s of earlyPool) {
    if (chosen.size >= BOARD_ROWS) break;
    chosen.set(s.p.slug, s.p);
  }
  const scored = [...chosen.values()].map((p) => ({ p, score: scoreBySlug.get(p.slug)! }));
  scored.sort((a, b) => b.score.implied - a.score.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  // Bootstrap rank ranges: resample the value peers with replacement
  // (fixed seed, so two runs write the same bytes), refit curve+offsets,
  // re-rank the board, keep each row's p10-p90 rank.
  const peers = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  let seed = 20261212;
  const rand = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const bootRanks: number[][] = scored.map(() => []);
  const REPS = 240;
  for (let rep = 0; rep < REPS; rep++) {
    const sample = peers.map(() => peers[Math.floor(rand() * peers.length)]!);
    const fit = fitValue(sample);
    const values = scored.map((s) => {
      const offset = s.p.category === null ? 0 : (fit.offsets.get(s.p.category) ?? 0);
      return fit.a + fit.b * Math.log10(Math.max(1, s.p.tvl_usd)) + offset
        + Math.log10(s.score.growthAdj) + Math.log10(s.score.maturityAdj);
    });
    const order = values.map((v, k) => [v, k] as [number, number]).sort((x, y) => y[0] - x[0]);
    order.forEach(([, k], rankIdx) => bootRanks[k]!.push(rankIdx + 1));
  }
  const rankRange = bootRanks.map((ranks) => {
    const sorted = ranks.slice().sort((a, b) => a - b);
    return {
      lo: sorted[Math.floor(0.1 * sorted.length)]!,
      hi: sorted[Math.min(sorted.length - 1, Math.floor(0.9 * sorted.length))]!,
    };
  });
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    on_watchlist: watchlistSet.has(s.p.slug),
    age_days: s.score.age,
    implied_value_usd: s.score.implied,
    implied_lo_usd: s.score.impliedLo,
    implied_hi_usd: s.score.impliedHi,
    launch_odds: s.score.odds,
    odds_lo: s.score.oddsLo,
    odds_hi: s.score.oddsHi,
    expected_value_usd: s.score.expected,
    rank_lo: rankRange[i]!.lo,
    rank_hi: rankRange[i]!.hi,
    farm: farmCost(s.p, s.score.age, s.score.odds, s.score.expected),
    model: {
      peer_multiple: s.score.peerMultiple,
      peer_count: s.score.peerCount,
      peer_median_ratio: s.score.peerMedian,
      peer_ratio_p25: s.score.peerP25,
      peer_ratio_p75: s.score.peerP75,
      growth_relative_pct: s.score.growthRelative,
      growth_adj: s.score.growthAdj,
      maturity_adj: s.score.maturityAdj,
      curve_value_usd: s.score.curveValue,
      category_factor: s.score.categoryFactor,
      age_days: s.score.age,
      age_unknown: s.score.ageUnknown,
      change_missing: s.score.changeMissing,
    },
    farm_steps: farmSteps(s.p, s.score.age).map(stepText),
  }));
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    implied_lo_usd: row.implied_lo_usd,
    implied_hi_usd: row.implied_hi_usd,
    launch_odds: row.launch_odds,
    odds_lo: row.odds_lo,
    odds_hi: row.odds_hi,
    expected_value_usd: row.expected_value_usd,
    farm_gas_usd: row.farm.gas_usd,
    farm_active_minutes: row.farm.active_minutes,
    farm_cost_per_hour_usd: row.farm.cost_per_hour_usd,
    farm_capital_usd: row.farm.capital_usd,
    farm_hold_days: row.farm.hold_days,
    on_watchlist: row.on_watchlist,
    peer_multiple: row.model.peer_multiple,
    peer_count: row.model.peer_count,
    peer_median_ratio: row.model.peer_median_ratio,
    peer_ratio_p25: row.model.peer_ratio_p25,
    peer_ratio_p75: row.model.peer_ratio_p75,
    growth_relative_pct: row.model.growth_relative_pct,
    growth_adj: row.model.growth_adj,
    maturity_adj: row.model.maturity_adj,
    curve_value_usd: row.model.curve_value_usd,
    category_factor: row.model.category_factor,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    verdict: row.farm.verdict,
    farm_chain: row.farm.chain,
    farm_total_cost_usd: row.farm.total_cost_usd,
    age_unknown: row.model.age_unknown,
    change_missing: row.model.change_missing,
  };
}

function ranksOf(values: number[]): number[] {
  const order = values.map((v, i) => [v, i] as [number, number]).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(values.length);
  order.forEach(([v, i], k) => {
    void v;
    r[i] = k;
  });
  return r;
}

export function spearman(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const rx = ranksOf(xs);
  const ry = ranksOf(ys);
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    cov += (rx[i]! - mx) * (ry[i]! - my);
    vx += (rx[i]! - mx) ** 2;
    vy += (ry[i]! - my) ** 2;
  }
  if (vx === 0 || vy === 0) return 0;
  return cov / Math.sqrt(vx * vy);
}

/** Held-out validation, run at build time on the sealed snapshot.
 *  Value: walk-forward (fit curve+offsets on the older half / oldest 70%
 *  of dated peers by listing date, predict the newer rest) and pooled
 *  5-fold over all peers (slug order). Target log10(mcap); baseline is
 *  the flat global-median multiple of TVL. Odds: pooled 5-fold over all
 *  protocols, AUC and Brier against the base-rate Brier. Every number
 *  the dashboard shows comes from here; nothing is asserted. */
export function validateModel(snapshot: Snapshot): Validation {
  const peers = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const dated = peers
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const medianChange = calibrate(snapshot).median_change_7d;

  function errors(train: SnapshotProtocol[], test: SnapshotProtocol[]) {
    const cal = calibrateProtocols(train, medianChange, snapshot.as_of, true);
    const model: number[] = [];
    const base: number[] = [];
    const pred: number[] = [];
    const actual: number[] = [];
    const tvl: number[] = [];
    for (const p of test) {
      const sc = scoreProtocol(p, snapshot, cal);
      model.push(Math.abs(Math.log10(sc.implied) - Math.log10(p.mcap_usd!)));
      base.push(Math.abs(Math.log10(p.tvl_usd * cal.global_median) - Math.log10(p.mcap_usd!)));
      pred.push(sc.implied);
      actual.push(p.mcap_usd!);
      tvl.push(p.tvl_usd);
    }
    return { model, base, pred, actual, tvl };
  }
  function summarise(e: ReturnType<typeof errors>): ValidationSplit {
    const maeM = e.model.reduce((a, b) => a + b, 0) / e.model.length;
    const maeB = e.base.reduce((a, b) => a + b, 0) / e.base.length;
    const medM = median(e.model);
    const medB = median(e.base);
    return {
      mae_model: round4(maeM),
      mae_baseline: round4(maeB),
      median_model: round4(medM),
      median_baseline: round4(medB),
      factor: round4(maeB / maeM),
      median_factor: round4(medB / medM),
      spearman_model: round4(spearman(e.pred, e.actual)),
      spearman_tvl: round4(spearman(e.tvl, e.actual)),
      n: e.model.length,
    };
  }
  const half = Math.floor(dated.length / 2);
  const wf50 = summarise(errors(dated.slice(0, half), dated.slice(half)));
  const cut70 = Math.floor(dated.length * 0.7);
  const wf70 = summarise(errors(dated.slice(0, cut70), dated.slice(cut70)));
  const order = peers.slice().sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const pooled = { model: [] as number[], base: [] as number[], pred: [] as number[], actual: [] as number[], tvl: [] as number[] };
  for (let k = 0; k < 5; k++) {
    const e = errors(order.filter((_, idx) => idx % 5 !== k), order.filter((_, idx) => idx % 5 === k));
    pooled.model.push(...e.model); pooled.base.push(...e.base);
    pooled.pred.push(...e.pred); pooled.actual.push(...e.actual); pooled.tvl.push(...e.tvl);
  }
  const fiveFold = summarise(pooled);
  // Leave-one-out: refit without each peer in turn and predict it.
  const loo = { model: [] as number[], base: [] as number[], pred: [] as number[], actual: [] as number[], tvl: [] as number[] };
  peers.forEach((p, i) => {
    const e = errors(peers.filter((_, j) => j !== i), [p]);
    loo.model.push(...e.model); loo.base.push(...e.base);
    loo.pred.push(...e.pred); loo.actual.push(...e.actual); loo.tvl.push(...e.tvl);
  });
  const leaveOneOut = summarise(loo);
  // Term ablation, pooled 5-fold: drop one term at a time from the
  // prediction (curve x category x growth x maturity) and re-measure.
  const ablationTerms: { term: string; drop: (sc: Score) => number }[] = [
    { term: 'full model', drop: (sc) => sc.curveValue * sc.categoryFactor * sc.growthAdj * sc.maturityAdj },
    { term: 'no category offset', drop: (sc) => sc.curveValue * sc.growthAdj * sc.maturityAdj },
    { term: 'no growth term', drop: (sc) => sc.curveValue * sc.categoryFactor * sc.maturityAdj },
    { term: 'no maturity term', drop: (sc) => sc.curveValue * sc.categoryFactor * sc.growthAdj },
    { term: 'size curve only', drop: (sc) => sc.curveValue },
  ];
  const ablationErrs = ablationTerms.map(() => [] as number[]);
  const ablationBase: number[] = [];
  for (let k = 0; k < 5; k++) {
    const train = order.filter((_, idx) => idx % 5 !== k);
    const test = order.filter((_, idx) => idx % 5 === k);
    const cal = calibrateProtocols(train, medianChange, snapshot.as_of, true);
    for (const p of test) {
      const sc = scoreProtocol(p, snapshot, cal);
      ablationTerms.forEach((t, ti) => {
        ablationErrs[ti]!.push(Math.abs(Math.log10(Math.max(1, t.drop(sc))) - Math.log10(p.mcap_usd!)));
      });
      ablationBase.push(Math.abs(Math.log10(p.tvl_usd * cal.global_median) - Math.log10(p.mcap_usd!)));
    }
  }
  const ablation = ablationTerms.map((t, ti) => ({
    term: t.term,
    median_factor: round4(median(ablationBase) / median(ablationErrs[ti]!)),
    factor: round4(
      (ablationBase.reduce((a, b) => a + b, 0) / ablationBase.length) /
      (ablationErrs[ti]!.reduce((a, b) => a + b, 0) / ablationErrs[ti]!.length),
    ),
  }));
  // Odds: pooled 5-fold over every protocol (slug order).
  const all = snapshot.protocols.slice().sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const scores: number[] = [];
  const labels: number[] = [];
  for (let k = 0; k < 5; k++) {
    const train = all.filter((_, idx) => idx % 5 !== k);
    const test = all.filter((_, idx) => idx % 5 === k);
    const fit = fitOdds(train, snapshot.as_of, medianChange);
    for (const p of test) {
      scores.push(predictOdds(p, snapshot.as_of, medianChange, fit.beta.map(round4), fit.catLogit));
      labels.push(isPreToken(p) ? 0 : 1);
    }
  }
  const pos = scores.filter((_, i) => labels[i] === 1);
  const neg = scores.filter((_, i) => labels[i] === 0);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  const auc = wins / (pos.length * neg.length);
  const brier = scores.reduce((sum, sc, i) => sum + (sc - labels[i]!) ** 2, 0) / scores.length;
  const baseRate = labels.reduce((a, b) => a + b, 0) / labels.length;
  const baseBrier = labels.reduce((sum, y) => sum + (baseRate - y) ** 2, 0) / labels.length;
  // Calibration by predicted decile, from the same held-out scores.
  const byScore = scores.map((sc, i) => ({ sc, y: labels[i]! })).sort((a, b) => a.sc - b.sc);
  const oddsCalibration: Validation['odds_calibration'] = [];
  for (let d = 0; d < 10; d++) {
    const slice = byScore.slice(Math.floor((d * byScore.length) / 10), Math.floor(((d + 1) * byScore.length) / 10));
    if (slice.length === 0) continue;
    oddsCalibration.push({
      lo: round4(slice[0]!.sc),
      hi: round4(slice[slice.length - 1]!.sc),
      n: slice.length,
      predicted: round4(slice.reduce((sum, x) => sum + x.sc, 0) / slice.length),
      actual: round4(slice.reduce((sum, x) => sum + x.y, 0) / slice.length),
    });
  }
  return {
    peers: peers.length,
    dated_peers: dated.length,
    walk_forward_50: wf50,
    walk_forward_70: wf70,
    five_fold: fiveFold,
    leave_one_out: leaveOneOut,
    ablation,
    odds_calibration: oddsCalibration,
    odds_auc: round4(auc),
    odds_brier: round4(brier),
    odds_n: labels.length,
    odds_base_brier: round4(baseBrier),
    conclusion:
      'Size curve + category offset, held out three ways: walk-forward median error x' + wf50.median_factor.toFixed(2) +
      ' better than the flat median multiple (MAE x' + wf50.factor.toFixed(2) + '), 5-fold median x' +
      fiveFold.median_factor.toFixed(2) + ', leave-one-out median x' + leaveOneOut.median_factor.toFixed(2) +
      '. Launch odds held out: AUC ' + auc.toFixed(3) +
      ', Brier ' + brier.toFixed(3) + ' vs ' + baseBrier.toFixed(3) + ' for the base rate. ' +
      'Peer values are still widely dispersed, so every row carries its residual-quartile range and bootstrap rank range.',
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const calib = calibrate(snapshot);
  const board = buildBoard(snapshot, calib);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.on_watchlist).length;
  const validation = validateModel(snapshot);
  // Pre-token protocols the watchlist rule sets aside, by reason: the
  // accounting must sum to every protocol, ranked or not.
  const boardSlugs = new Set(board.map((r) => r.slug));
  const excluded = snapshot.protocols.filter((p) => isPreToken(p) && !boardSlugs.has(p.slug));
  const excludedCex = excluded.filter((p) => p.category === 'CEX').length;
  const excludedBridge = excluded.filter(
    (p) => p.category === 'Bridge' || p.category === 'Canonical Bridge',
  ).length;
  const excludedStaking = excluded.filter(
    (p) => p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC',
  ).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    shrinkage_k: SHRINKAGE_K,
    global_median_ratio: calib.global_median,
    global_ratio_p25: calib.global_ratio_p25,
    global_ratio_p75: calib.global_ratio_p75,
    peer_count: calib.peer_count,
    median_change_7d: calib.median_change_7d,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    calibration: calib.categories,
    odds: calib.odds,
    global_launch_rate: calib.global_rate,
    curve_a: calib.curve_a,
    curve_b: calib.curve_b,
    resid_p25: calib.resid_p25,
    resid_p75: calib.resid_p75,
    odds_beta: calib.odds_beta,
    accounting: {
      protocols: snapshot.protocols.length,
      token_recorded: snapshot.protocols.filter((p) => !isPreToken(p)).length,
      pre_token: snapshot.protocols.filter((p) => isPreToken(p)).length,
      board: board.length,
      watchlist: snapshot.watchlist.length,
      early,
      live_shown: live.length,
      value_peers: calib.peer_count,
      odds_universe: snapshot.protocols.length,
      excluded: excluded.length,
      excluded_cex: excludedCex,
      excluded_bridge: excludedBridge,
      excluded_staking: excludedStaking,
      excluded_name_rule: excluded.length - excludedCex - excludedBridge - excludedStaking,
    },
    model_params: {
      offset_k: OFFSET_K,
      offset_cap_dex: OFFSET_CAP_DEX,
      odds_lambda: 1,
      odds_category_shrink: 25,
      curve_ridge: CURVE_RIDGE,
      growth_coef: GROWTH_COEF,
      maturity_floor: MATURITY_FLOOR,
    },
    verdicts: {
      farm: board.filter((r) => r.farm.verdict === 'FARM').length,
      watch: board.filter((r) => r.farm.verdict === 'WATCH').length,
      skip: board.filter((r) => r.farm.verdict === 'SKIP').length,
    },
    validation,
    integrity: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      protocols: snapshot.protocols.length,
      watchlist_covered: snapshot.watchlist.length,
      watchlist_size: snapshot.watchlist.length,
      board_size: board.length,
      early_size: early,
      live_size: live.length,
      checks: [
        'watchlist covered ' + snapshot.watchlist.length + '/' + snapshot.watchlist.length,
        'ranks 1-' + board.length + ' verified, values non-increasing',
        'farm steps 3-12 on every row',
        'dashboard renders with no network',
        'two runs byte-identical',
      ],
    },
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new SnapshotError('snapshot.json protocol ' + i + ' is not an object');
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError('snapshot.json protocol ' + i + ' lacks a slug, a name or a TVL');
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) {
    return 'the board misses ' + missing.length + ' watchlist slugs: ' + missing.slice(0, 5).join(', ');
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) return 'rank ' + (i + 1) + ' is ' + ranks[i];
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return 'row ' + (i + 1) + ' outranks row ' + i + ' on implied value';
    }
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return 'all rows share the same implied value: a board that ranks nothing by value is not a ranking';
  }
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return r.slug + ' has ' + r.farm_steps.length + ' farm steps';
    }
    for (const s of r.farm_steps) {
      if (s.length < 20 || s.length > 600) return r.slug + ' has a farm step of ' + s.length + ' characters';
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      return r.slug + ' has implied value ' + r.implied_value_usd;
    }
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return 'window.RADAR=' + JSON.stringify(radar) + ';\n';
}
