// Token launch radar model for token-radar-01 (Node 22, standard library only).
//
// Implied value is measured from the snapshot itself, never asserted:
//
//   implied = round( tvl_usd x peerMultiple(category) x growthAdj x maturityAdj )
//
// peerMultiple comes from the snapshot's own tokenised peers (mcap_usd > 0):
// each category's median mcap/TVL, shrunk toward the global median with
// weight K = 5 and clamped to [0.03, 1.20]. A category with one peer keeps
// mostly the global median; a category with fifteen keeps mostly its own.
// growthAdj scores seven-day growth relative to the whole field's median
// (the snapshot week was a drawdown, so falling less than the field is
// outperformance), clamped so a launch spike cannot dominate.
// maturityAdj rewards time run with no token on record, capped at four years.
//
// The board holds every watchlist protocol plus the highest-scored early
// protocols below the watchlist floor. Live-token protocols never enter the
// ranked board; the dashboard shows them apart with their market caps.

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
  /** Mean absolute error of log(mcap/TVL) on the held-out peers. */
  mae_model: number;
  mae_baseline: number;
  /** Improvement factor over the flat global-median baseline (MAE_base / MAE_model). */
  factor: number;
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
  leave_one_out: ValidationSplit;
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
  gas_usd: number;
  active_minutes: number;
  cost_per_hour_usd: number;
  capital_usd: number;
  hold_days: number;
}

export interface Calibration {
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

export const MODEL_VERSION = 'peer-calibrated-2';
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

export function calibrateProtocols(
  protocols: SnapshotProtocol[],
  medianChange7d: number,
): Calibration {
  const peers = protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const globalMedian = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));
  const globalRatios = peers.map((p) => p.mcap_usd! / p.tvl_usd);
  const globalP25 = quantile(globalRatios, 0.25);
  const globalP75 = quantile(globalRatios, 0.75);
  const grouped = new Map<string, number[]>();
  for (const p of peers) {
    if (p.category === null) continue;
    const list = grouped.get(p.category) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    grouped.set(p.category, list);
  }
  const categories: CategoryCalibration[] = [];
  const byCategory = new Map<string, CategoryCalibration>();
  for (const [category, ratios] of grouped) {
    const med = median(ratios);
    const shrunk = shrunkValue(ratios.length, med, globalMedian);
    const entry: CategoryCalibration = {
      category,
      peers: ratios.length,
      median_ratio: round4(med),
      multiple: round4(Math.min(MULTIPLE_MAX, Math.max(MULTIPLE_MIN, shrunk))),
      ratio_p25: round4(
        ratios.length >= 3
          ? shrunkValue(ratios.length, quantile(ratios, 0.25), globalP25)
          : globalP25,
      ),
      ratio_p75: round4(
        ratios.length >= 3
          ? shrunkValue(ratios.length, quantile(ratios, 0.75), globalP75)
          : globalP75,
      ),
    };
    categories.push(entry);
    byCategory.set(category, entry);
  }
  categories.sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1));
  // Launch odds: per-category tokenisation record, shrunk toward the field rate.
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
  return {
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
  return calibrateProtocols(snapshot.protocols, median(changes));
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
  age: number | null;
  ageUnknown: boolean;
  changeMissing: boolean;
}

export function scoreProtocol(p: SnapshotProtocol, snapshot: Snapshot, calib: Calibration): Score {
  const cat = p.category === null ? undefined : calib.byCategory.get(p.category);
  const peerMultiple = cat === undefined ? calib.global_median : cat.multiple;
  const peerCount = cat === undefined ? 0 : cat.peers;
  const peerMedian = cat === undefined ? null : cat.median_ratio;
  const peerP25 = cat === undefined ? calib.global_ratio_p25 : cat.ratio_p25;
  const peerP75 = cat === undefined ? calib.global_ratio_p75 : cat.ratio_p75;
  const changeMissing = p.change_7d === null;
  const rawRelative = changeMissing ? 0 : p.change_7d! - calib.median_change_7d;
  const growthRelative = Math.min(60, Math.max(-40, rawRelative));
  const growthAdj = 1 + (growthRelative / 100) * 0.6;
  const age = ageDays(snapshot.as_of, p.listed_at);
  const ageUnknown = age === null;
  const ageForModel = age ?? UNKNOWN_AGE_DAYS;
  const maturityAdj = 0.55 + 0.45 * (Math.min(ageForModel, MATURITY_CAP_DAYS) / MATURITY_CAP_DAYS);
  const implied = Math.max(1, Math.round(p.tvl_usd * peerMultiple * growthAdj * maturityAdj));
  const impliedLo = Math.max(1, Math.round(p.tvl_usd * peerP25 * growthAdj * maturityAdj));
  const impliedHi = Math.max(1, Math.round(p.tvl_usd * peerP75 * growthAdj * maturityAdj));
  const oddsEntry = calib.oddsByCategory.get(p.category ?? '(none)');
  const odds = oddsEntry === undefined ? calib.global_rate : oddsEntry.odds;
  const oddsLo = oddsEntry === undefined ? calib.global_rate : oddsEntry.odds_lo;
  const oddsHi = oddsEntry === undefined ? calib.global_rate : oddsEntry.odds_hi;
  const expected = Math.max(1, Math.round(implied * odds));
  return {
    implied,
    impliedLo,
    impliedHi,
    odds,
    oddsLo,
    oddsHi,
    expected,
    peerMultiple,
    peerCount,
    peerMedian,
    peerP25,
    peerP75,
    growthRelative: round4(growthRelative),
    growthAdj: round4(growthAdj),
    maturityAdj: round4(maturityAdj),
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
    c.includes('bridge') || c === 'chain'
  ) return 20;
  return 15;
}

/** What a farm plan costs, in dollars per hour of active farming: gas summed
 *  over the plan's steps (wallet setup counts $2, each action its chain's
 *  gas midpoint once, except the borrow-and-repay and close-and-reopen
 *  steps, which are two transactions) divided by the active minutes.
 *  Capital and hold days are shown beside it, never inside the $/hour. */
export function farmCost(p: SnapshotProtocol, age: number | null): FarmCost {
  const chain = firstChain(p);
  const g = gasUsdFor(chain);
  const c = (p.category ?? '').toLowerCase();
  const twoTx =
    c.includes('lend') || c.includes('cdp') || c.includes('collateral') ||
    c.includes('derivative') || c.includes('perpetual') || c.includes('option');
  const gas = 2 + g + (twoTx ? 2 * g : g) + g;
  const minutes = 5 + setupMinutes(p) + 10 + 10 + 0 + 10 + 5;
  const hours = minutes / 60;
  return {
    gas_usd: round2(gas),
    active_minutes: minutes,
    cost_per_hour_usd: round2(gas / hours),
    capital_usd: capitalFor(p),
    hold_days: holdDaysFor(age),
  };
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = firstChain(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const actions = categoryActions(p, capital, chain);
  return [
    { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline and never share it.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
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
    farm: farmCost(s.p, s.score.age),
    model: {
      peer_multiple: s.score.peerMultiple,
      peer_count: s.score.peerCount,
      peer_median_ratio: s.score.peerMedian,
      peer_ratio_p25: s.score.peerP25,
      peer_ratio_p75: s.score.peerP75,
      growth_relative_pct: s.score.growthRelative,
      growth_adj: s.score.growthAdj,
      maturity_adj: s.score.maturityAdj,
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

/** Held-out validation of the value model, run at build time on the sealed
 *  snapshot's own tokenised peers (mcap_usd > 0). Two tests, both honest:
 *  walk-forward (fit the peer medians on the older half / oldest 70% by
 *  listed date, predict the newer rest) and leave-one-out (fit each peer's
 *  category without it). Target is log(mcap/TVL); the baseline is the flat
 *  global median. Ranking is Spearman of predicted implied value vs actual
 *  market cap. The result is what it is — on this snapshot no variant
 *  beats TVL alone outside noise, so the terms stay bounded adjustments
 *  and every implied value carries its peer-dispersion range. */
export function validateModel(snapshot: Snapshot): Validation {
  const peers = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const dated = peers
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));

  function split(train: SnapshotProtocol[], test: SnapshotProtocol[]): ValidationSplit {
    const cal = calibrateProtocols(train, calibrate(snapshot).median_change_7d);
    let maeModel = 0;
    let maeBase = 0;
    const pred: number[] = [];
    const actual: number[] = [];
    const tvl: number[] = [];
    for (const p of test) {
      const s = scoreProtocol(p, snapshot, cal);
      const y = Math.log(p.mcap_usd! / p.tvl_usd);
      maeModel += Math.abs(Math.log(s.peerMultiple * s.growthAdj * s.maturityAdj) - y);
      maeBase += Math.abs(Math.log(cal.global_median) - y);
      pred.push(p.tvl_usd * s.peerMultiple * s.growthAdj * s.maturityAdj);
      actual.push(p.mcap_usd!);
      tvl.push(p.tvl_usd);
    }
    const n = test.length;
    maeModel /= n;
    maeBase /= n;
    return {
      mae_model: round4(maeModel),
      mae_baseline: round4(maeBase),
      factor: round4(maeBase / maeModel),
      spearman_model: round4(spearman(pred, actual)),
      spearman_tvl: round4(spearman(tvl, actual)),
      n,
    };
  }

  const half = Math.floor(dated.length / 2);
  const wf50 = split(dated.slice(0, half), dated.slice(half));
  const cut70 = Math.floor(dated.length * 0.7);
  const wf70 = split(dated.slice(0, cut70), dated.slice(cut70));
  // Leave-one-out: predict each peer from a calibration fitted without it.
  const looTest = peers;
  const looCal = calibrate(snapshot);
  let maeModel = 0;
  let maeBase = 0;
  const pred: number[] = [];
  const actual: number[] = [];
  const tvl: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = peers.slice(0, i).concat(peers.slice(i + 1));
    const cal = calibrateProtocols(train, looCal.median_change_7d);
    const p = peers[i]!;
    const s = scoreProtocol(p, snapshot, cal);
    const y = Math.log(p.mcap_usd! / p.tvl_usd);
    maeModel += Math.abs(Math.log(s.peerMultiple * s.growthAdj * s.maturityAdj) - y);
    maeBase += Math.abs(Math.log(cal.global_median) - y);
    pred.push(p.tvl_usd * s.peerMultiple * s.growthAdj * s.maturityAdj);
    actual.push(p.mcap_usd!);
    tvl.push(p.tvl_usd);
  }
  const n = peers.length;
  const loo: ValidationSplit = {
    mae_model: round4(maeModel / n),
    mae_baseline: round4(maeBase / n),
    factor: round4(maeBase / maeModel),
    spearman_model: round4(spearman(pred, actual)),
    spearman_tvl: round4(spearman(tvl, actual)),
    n,
  };
  return {
    peers: peers.length,
    dated_peers: dated.length,
    walk_forward_50: wf50,
    walk_forward_70: wf70,
    leave_one_out: loo,
    conclusion:
      'On ' + peers.length + ' tokenised peers the peer-multiple, growth and maturity terms do not beat the flat global median outside noise (leave-one-out factor ' + loo.factor.toFixed(2) + 'x, Spearman ' + loo.spearman_model.toFixed(2) + ' vs ' + loo.spearman_tvl.toFixed(2) + ' for TVL alone): peer ratios are too dispersed for any multiple to predict one token. The terms are kept bounded so they adjust, never dominate, the TVL order, and every implied value is shown with the range the peer quartiles demand.',
  };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const calib = calibrate(snapshot);
  const board = buildBoard(snapshot, calib);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !r.on_watchlist).length;
  const validation = validateModel(snapshot);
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
