// Token Radar — the radar-2 scoring model.
//
// What this file does, in one sentence: it turns one sealed snapshot of the
// protocol universe into one ranked board of pre-token protocols, each row
// carrying the reasons for its score and a farm plan a reader can follow.
//
// The board is built in two layers. The watchlist is the floor, never the
// ceiling: every slug the snapshot names on its watchlist is ranked, whether
// or not it clears the snapshot's TVL floor. On top of that the early radar
// adds pre-token protocols below the floor, taken by TVL, up to EARLY_ROWS.
// A protocol counts as pre-token when its record carries no token at all —
// no market cap, no CoinGecko id, no symbol. Protocols that already trade
// are kept apart: they are shown with their market caps, never mixed into
// the ranked board, because the board ranks implied value, not price.
//
// Implied value is one deterministic function of the snapshot's own figures.
// It runs in five steps, and the dashboard states the same five steps, so a
// reader can check any row by hand:
//
//   base         = tvl_usd x base_multiple
//   growth       = clamp(change_7d, growth_floor, growth_cap), in per cent
//   growthMult   = 1 + (growth / 100) x growth_weight_up    (growth >= 0)
//                = 1 + (growth / 100) x growth_weight_down  (growth < 0)
//                  Falls bite 1.5x harder than rises: a shrinking TVL base
//                  is worth less than a growing one of the same size.
//   maturityMult = maturity_floor
//                  + min(age_days, maturity_days) / maturity_days
//                    x maturity_range
//                  (age_days unknown: unknown_age_days)
//   chainMult    = min(chain_cap, 1 + chain_weight x ln(chains))
//                  One chain scores 1.00; more chains reach more users.
//   stability    = 1 - min(volatility_discount_max,
//                          (|change_7d| - volatility_threshold) / 500)
//                  Only when |change_7d| > volatility_threshold: a violent
//                  one-week swing may be a single deposit, so it is
//                  discounted.
//   implied      = max(1, round(base x growthMult x maturityMult
//                               x chainMult x stability))
//
// No protocol name is ever special-cased. The same function scores every
// row, and the same constants are what the dashboard's model sandbox varies.

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

// ---------------------------------------------------------------------------
// Model constants
// ---------------------------------------------------------------------------

/** Every number the scoring function takes as a parameter, in one place. */
export interface ModelConstants {
  base_multiple: number;
  growth_weight_up: number;
  growth_weight_down: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_weight: number;
  chain_cap: number;
  volatility_threshold: number;
  volatility_discount_max: number;
}

/** The submitted constants. The dashboard states them; the sandbox may vary them. */
export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight_up: 0.5,
  growth_weight_down: 0.75,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  chain_weight: 0.04,
  chain_cap: 1.12,
  volatility_threshold: 50,
  volatility_discount_max: 0.1,
};

// ---------------------------------------------------------------------------
// Snapshot shapes
// ---------------------------------------------------------------------------

/** One protocol entry in the sealed snapshot: exactly its ten fields. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

// ---------------------------------------------------------------------------
// Board shapes
// ---------------------------------------------------------------------------

/** One step of a farm plan: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: a ranked board row, with its model and its plan. */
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
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    stability_multiplier: number;
    age_days: number | null;
  };
  drivers: string[];
  farm_steps: string[];
}

/** The dashboard's compact view of one row; the page generates farm plans itself. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  stability_multiplier: number;
  drivers: string[];
  on_watchlist: boolean;
}

/** A protocol that already trades: the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** The headline figures of a board: watchlist, rows, early rows, live set. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

// ---------------------------------------------------------------------------
// Small numeric helpers
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. Missing figures never crash the scorer. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Clamp `n` into [low, high]. */
function clampNum(n: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, n));
}

/** Round to four decimals, for the multipliers the board records. */
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** Whole days from `from` to `to`, clamped at zero; null when a date is bad or absent. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Short money: $543.6M, $12.4K, $900. Used in drivers and farm plans. */
export function shortUsd(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

// ---------------------------------------------------------------------------
// Scoring: one protocol, one implied value
// ---------------------------------------------------------------------------

/** The five multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; chainMult: number; stabilityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  // Growth is clamped before it is weighted, so one wild week cannot
  // dominate the score; a missing figure reads as flat.
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clampNum(rawGrowth, model.growth_floor, model.growth_cap);
  const weight = growthPct >= 0 ? model.growth_weight_up : model.growth_weight_down;
  const growthMult = 1 + (growthPct / 100) * weight;
  // Maturity grows with listed age up to maturity_days, from maturity_floor.
  const ageForModel = age ?? model.unknown_age_days;
  const cappedAge = clampNum(ageForModel, 0, model.maturity_days);
  const maturityMult = model.maturity_floor + (cappedAge / model.maturity_days) * model.maturity_range;
  // Breadth: more chains reach more users, capped so breadth alone cannot win.
  const chainCount = Math.max(1, protocol.chains.length);
  const chainMult = Math.min(model.chain_cap, 1 + model.chain_weight * Math.log(chainCount));
  // Stability: only a swing past the threshold is discounted, at most the cap.
  const swing = Math.abs(rawGrowth);
  const stabilityMult =
    swing > model.volatility_threshold
      ? 1 - Math.min(model.volatility_discount_max, (swing - model.volatility_threshold) / 500)
      : 1;
  // The product order below is the model's definition; keep it as written.
  const base = protocol.tvl_usd * model.base_multiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * chainMult * stabilityMult));
  return { implied, growthPct, growthMult, maturityMult, chainMult, stabilityMult, age };
}

// ---------------------------------------------------------------------------
// Drivers: the plain-language reasons behind one row's score
// ---------------------------------------------------------------------------

/** The growth driver: rising, falling, or flat, each naming its multiplier. */
function growthDriver(
  v: { growthPct: number; growthMult: number },
): string {
  if (v.growthPct > 0) return `Seven-day growth +${v.growthPct.toFixed(2)}% lifts the value by x${v.growthMult.toFixed(2)}.`;
  if (v.growthPct < 0) return `Seven-day fall ${v.growthPct.toFixed(2)}% cuts the value by x${v.growthMult.toFixed(2)}; falls bite harder than rises.`;
  return `Seven-day growth is flat, so the growth multiplier is x1.00.`;
}

/** The maturity driver: listed age, or the assumed age when no date is on record. */
function maturityDriver(
  v: { maturityMult: number; age: number | null },
  model: ModelConstants,
): string {
  if (v.age !== null) return `${v.age} days listed with no token gives a maturity multiplier of x${v.maturityMult.toFixed(2)}.`;
  return `No listing date on record, so the model assumes ${model.unknown_age_days} days of maturity (x${v.maturityMult.toFixed(2)}).`;
}

/** The plain-language drivers of one row's score, each naming the figure behind it. */
export function drivers(
  p: SnapshotProtocol,
  v: { implied: number; growthPct: number; growthMult: number; maturityMult: number; chainMult: number; stabilityMult: number; age: number | null },
  model: ModelConstants,
): string[] {
  const out: string[] = [];
  out.push(`TVL ${shortUsd(p.tvl_usd)} x ${model.base_multiple} sets the base at ${shortUsd(p.tvl_usd * model.base_multiple)}.`);
  out.push(growthDriver(v));
  out.push(maturityDriver(v, model));
  if (p.chains.length > 1) out.push(`Live on ${p.chains.length} chains, worth x${v.chainMult.toFixed(2)} for broader reach.`);
  if (v.stabilityMult < 1) out.push(`A ${Math.abs(finite(p.change_7d, 0)).toFixed(1)}% one-week swing is discounted by x${v.stabilityMult.toFixed(2)}: it may be a single deposit.`);
  return out;
}

// ---------------------------------------------------------------------------
// Which protocols may be ranked
// ---------------------------------------------------------------------------

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocols indexed by slug, for the watchlist lookup. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Tie-break for equal scores: slug order, so the ranking is deterministic. */
function slugOrder(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ---------------------------------------------------------------------------
// Building the board
// ---------------------------------------------------------------------------

/** Score one chosen protocol and shape its board row, with rank filled in later. */
function scoreRow(
  p: SnapshotProtocol,
  snapshot: Snapshot,
  model: ModelConstants,
): Omit<BoardRow, 'rank'> {
  const v = impliedValue(p, snapshot.as_of, model);
  return {
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    age_days: v.age,
    implied_value_usd: v.implied,
    model: {
      base_multiple: model.base_multiple,
      growth_pct: v.growthPct,
      growth_multiplier: round4(v.growthMult),
      maturity_multiplier: round4(v.maturityMult),
      chain_multiplier: round4(v.chainMult),
      stability_multiplier: round4(v.stabilityMult),
      age_days: v.age,
    },
    drivers: drivers(p, v, model),
    farm_steps: farmSteps(p, v.age, v.implied).map(stepText),
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer
  // carries (it cannot, but the board's coverage is the gate's row and is
  // never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL,
  // capped. Never a replacement for a watchlist row: a chosen protocol
  // stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || slugOrder(a.slug, b.slug))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => scoreRow(p, snapshot, model));
  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || slugOrder(a.slug, b.slug));
  return scored.map((row, i) => ({ rank: i + 1, ...row }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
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

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, onWatchlist: boolean): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    stability_multiplier: row.model.stability_multiplier,
    drivers: row.drivers,
    on_watchlist: onWatchlist,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, snapshot.watchlist.includes(r.slug))),
    live,
  };
  return { board, radar };
}

// ---------------------------------------------------------------------------
// Farm plans: one plan per protocol, derived from its own record
// ---------------------------------------------------------------------------

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The gas a setup costs, from the capital at stake. */
function setupGas(capital: number): number {
  return capital >= 150 ? 8 : 4;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age, implied value), never from a hand-written list of names. The first
 * step states what the model thinks the protocol is worth, so the reader
 * knows the size of the opportunity before spending anything.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, implied: number): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `The model puts ${p.name}'s implied value at about ${shortUsd(implied)} on ${shortUsd(p.tvl_usd)} of TVL: farm it only if that size is worth $${capital} of capital to you.`,
      cost: 'nothing to read, and never pay anyone for a farm list',
      time: '2 minutes',
    },
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${setupGas(capital)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

// ---------------------------------------------------------------------------
// Reading the snapshot
// ---------------------------------------------------------------------------

/** One protocol entry out of a raw JSON value, refused unless it is the shape the model scores. */
function parseProtocol(v: unknown, i: number): SnapshotProtocol {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
  const p = v as Record<string, unknown>;
  if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
    throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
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
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols: o.protocols.map((v, i) => parseProtocol(v, i)),
    watchlist: o.watchlist as string[],
  };
}

// ---------------------------------------------------------------------------
// The gate: is this board one the scorer will take?
// ---------------------------------------------------------------------------

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
