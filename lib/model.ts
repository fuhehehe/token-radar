// Token Radar: the model for token-radar-01.
//
// Reads the sealed DefiLlama snapshot, finds the protocols that record no
// token, and ranks them by what a token launch would be worth. The ranking
// is built from the snapshot's own figures, never from a list of names:
//
//   implied = TVL x multiple(category) x growth x maturity
//
// multiple(category) is the median market-cap / TVL of the live-token
// protocols in that category, computed from the snapshot at run time. A
// category multiple is used only when at least four live-token protocols in
// that category trade; with fewer comparables the median is one protocol's
// quirk (the single live Risk Curator trades at 2.975x, the single live
// Prediction Market at 400x), so the market-wide median is used instead.
// The multiple is clamped to [0.02, 1.00]. It is a circulating-market-cap
// multiple, a conservative basis: a fully-diluted basis would read higher.
//
// growth = 1 + clamp(change_7d, -60, 120) / 100 x 0.5, so a hot week lifts
// the value but cannot double it.
// maturity = 0.6 + min(age_days, 1095) / 1095 x 0.4; age unknown counts as
// 365 days. A protocol that has run for years with no token has had time to
// build the user base a launch monetises.
//
// The board is the 40-protocol house watchlist (unconditional — the
// watchlist is a floor, never a ceiling) plus every other pre-token protocol
// that passes the exclusion rule below. A protocol "records no token" when
// mcap_usd, gecko_id and symbol are all null. It is excluded as a wrapped /
// staked / bridged product of one that trades when its category is a bridge,
// staking, restaking or exchange product, its name carries a whole word
// wrapped / staked / staking, its name starts with an exchange name, or its
// name ends in a version marker. The watchlist itself is never filtered:
// one watchlist protocol (Saturn, a Stablecoin Wrapper) would fall to the
// exclusion rule, and the gate requires every watchlist slug on the board.
//
// Node 22, standard library only. Erasable TypeScript: no enums, no
// namespaces, no parameter properties.

export interface Protocol {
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
  protocols: Protocol[];
  watchlist: string[];
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  multiple: number;
  multiple_source: 'category' | 'market';
  growth_mult: number;
  maturity_mult: number;
  on_watchlist: boolean;
  above_floor: boolean;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
}

export interface MultipleRow {
  category: string;
  multiple: number;
  comparables: number;
  source: 'category' | 'market';
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  watchlist: string[];
  market_multiple: number;
  multiples: MultipleRow[];
  rows: BoardRow[];
  live: LiveRow[];
}

/** A category multiple is trusted only with this many live comparables. */
const MIN_COMPARABLES = 4;
/** The multiple never leaves this band, however the comparables read. */
const MULTIPLE_LOW = 0.02;
const MULTIPLE_HIGH = 1.0;
/** A protocol with no listed date is treated as a year old. */
const AGE_UNKNOWN_DAYS = 365;
/** Maturity stops growing after three years. */
const MATURITY_CAP_DAYS = 1095;

/** Categories that mark a protocol as a bridge, staking, restaking or exchange product. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
  'Stablecoin Wrapper',
]);

/** Names that begin with one of these are an exchange's own product. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** A whole word wrapped / staked / staking in the name. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** A version marker at the end of the name: " V2", " v3", " 2.0". */
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A protocol records no token when all three token fields are null. */
export function isPreToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why a protocol is excluded as a wrapped / staked / bridged product, or null. */
export function exclusionReason(p: Protocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (WRAPPED_WORD.test(p.name)) return 'name carries wrapped / staked / staking';
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return 'exchange-prefixed name';
  if (VERSION_SUFFIX.test(p.name)) return 'versioned name';
  return null;
}

/** Whole days between the snapshot date and a listing date, or null. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const days = Math.floor(
    (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / 86_400_000,
  );
  return Math.max(0, days);
}

/** The median of a non-empty list. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** The market-cap / TVL multiple for a category, from the live-token set. */
export function categoryMultiples(protocols: Protocol[]): { market: number; byCategory: Map<string, MultipleRow> } {
  const live = protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const market = median(live.map((p) => p.mcap_usd! / p.tvl_usd));
  const perCategory = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Uncategorised';
    const list = perCategory.get(key);
    if (list === undefined) perCategory.set(key, [p.mcap_usd! / p.tvl_usd]);
    else list.push(p.mcap_usd! / p.tvl_usd);
  }
  const byCategory = new Map<string, MultipleRow>();
  for (const [category, ratios] of perCategory) {
    if (ratios.length >= MIN_COMPARABLES) {
      const multiple = Math.min(MULTIPLE_HIGH, Math.max(MULTIPLE_LOW, median(ratios)));
      byCategory.set(category, { category, multiple, comparables: ratios.length, source: 'category' });
    }
  }
  return { market, byCategory };
}

/** The multiple a protocol is valued at, and where it came from. */
function multipleFor(
  p: Protocol,
  market: number,
  byCategory: Map<string, MultipleRow>,
): { multiple: number; source: 'category' | 'market' } {
  const row = p.category === null ? undefined : byCategory.get(p.category);
  if (row !== undefined) return { multiple: row.multiple, source: 'category' };
  return { multiple: Math.min(MULTIPLE_HIGH, Math.max(MULTIPLE_LOW, market)), source: 'market' };
}

/** The growth multiplier: recent momentum, dampened. */
export function growthMultiplier(change7d: number | null): number {
  const change = change7d === null ? 0 : Math.min(120, Math.max(-60, change7d));
  return 1 + (change / 100) * 0.5;
}

/** The maturity multiplier: older with no token counts for more. */
export function maturityMultiplier(age: number | null): number {
  const days = age === null ? AGE_UNKNOWN_DAYS : age;
  return 0.6 + (Math.min(Math.max(days, 0), MATURITY_CAP_DAYS) / MATURITY_CAP_DAYS) * 0.4;
}

/** The implied value of a token launch, in whole USD. */
export function impliedValue(
  p: Protocol,
  age: number | null,
  market: number,
  byCategory: Map<string, MultipleRow>,
): { value: number; multiple: number; source: 'category' | 'market'; growth: number; maturity: number } {
  const { multiple, source } = multipleFor(p, market, byCategory);
  const growth = growthMultiplier(p.change_7d);
  const maturity = maturityMultiplier(age);
  const value = Math.max(1, Math.round(p.tvl_usd * multiple * growth * maturity));
  return { value, multiple, source, growth, maturity };
}

/** A rough gas cost for one transaction on a chain, in USD. */
function gasCost(chain: string): string {
  if (chain === 'Ethereum') return '$3';
  if (chain === 'Solana' || chain === 'Sui' || chain === 'Aptos') return '$0.01';
  if (chain === 'Bitcoin') return '$2';
  return '$0.10';
}

/** The first farm step: the category-specific action. */
function actionStep(p: Protocol, capital: string, chain: string): string {
  const cat = p.category ?? '';
  if (cat === 'Risk Curators') return `Deposit ${capital} into a curated vault on ${chain} and leave it earning the vault's yield.`;
  if (cat === 'Onchain Capital Allocator') return `Allocate ${capital} to a vault on ${chain} that routes capital to the best yield.`;
  if (cat === 'CDP' || cat === 'CDP Manager') return `Lock ${capital} of collateral on ${chain} and mint the protocol's stablecoin against it.`;
  if (cat === 'Dexs') return `Provide ${capital} of liquidity to a pool on ${chain} and hold the LP position.`;
  if (cat === 'RWA') return `Hold ${capital} of the tokenised real-world asset on ${chain} through the protocol.`;
  if (cat === 'Lending') return `Supply ${capital} as collateral to the lending market on ${chain}.`;
  if (cat === 'Yield' || cat === 'Yield Aggregator') return `Deposit ${capital} into a yield strategy on ${chain} and let it compound.`;
  if (cat === 'Basis Trading') return `Deposit ${capital} into a basis-trading strategy on ${chain}.`;
  if (cat === 'Prediction Market') return `Trade ${capital} on a live market on ${chain} and keep the position open.`;
  if (cat === 'Chain') return `Bridge ${capital} onto the chain and use one of its core apps.`;
  if (cat === 'Restaking') return `Restake ${capital} through the protocol on ${chain}.`;
  if (cat === 'Staking Pool') return `Stake ${capital} in the pool on ${chain}.`;
  if (cat === 'Insurance') return `Buy ${capital} of cover on ${chain} for a position you already hold.`;
  if (cat === 'Payments') return `Move ${capital} through the payment rail on ${chain}.`;
  if (cat === 'Derivatives') return `Open a ${capital} position on a derivatives market on ${chain}.`;
  if (cat === 'Governance Incentives') return `Lock ${capital} for governance rewards on ${chain}.`;
  if (cat === 'Stablecoin Wrapper') return `Wrap ${capital} into the protocol's stablecoin on ${chain} and hold it.`;
  return `Use the protocol on ${chain} with ${capital} and keep the position open.`;
}

/**
 * Six farm steps for a protocol, derived from its category, chains, TVL and
 * age — never from its name. Every step states what it costs and how long
 * it takes, and every step is 20–600 characters.
 */
export function farmSteps(p: Protocol, age: number | null): string[] {
  const chain = p.chains[0] ?? 'Ethereum';
  const otherChains = p.chains.slice(1, 3);
  const gas = gasCost(chain);
  const capital = p.tvl_usd >= 1_000_000_000 ? '$250' : p.tvl_usd >= 250_000_000 ? '$150' : p.tvl_usd >= 50_000_000 ? '$100' : '$50';
  const holdDays = age === null || age < 180 ? 60 : age < 365 ? 45 : 30;
  const steps = [
    `${actionStep(p, capital, chain)} Cost: ${gas} in gas. Time: 15 minutes.`,
    `Leave the position untouched for ${holdDays} days so the protocol records a real, lasting user rather than a one-day visitor. Cost: $0. Time: ${holdDays} days.`,
    `Check the points or rewards page once a week and claim anything that has accrued. Cost: ${gas} in gas per claim. Time: 5 minutes a week.`,
  ];
  if (otherChains.length > 0) {
    steps.push(
      `Repeat the same action once on ${otherChains.join(' and ')} so the farm covers more than one chain. Cost: ${gas} in gas per chain. Time: 10 minutes per chain.`,
    );
  } else {
    steps.push(
      `Make a second, smaller interaction on ${chain} — a swap, a vote or a deposit — so the wallet shows more than a single transaction. Cost: ${gas} in gas. Time: 10 minutes.`,
    );
  }
  steps.push(
    `Write the wallet address, transaction hashes, dates and amounts in a farm log, and keep it until the token launches. Cost: $0. Time: 10 minutes.`,
    `Follow the protocol's announcements and check eligibility as soon as a token or airdrop is mentioned, before the claim window closes. Cost: $0. Time: 5 minutes a week.`,
  );
  return steps;
}

/** Parse and validate the snapshot JSON. */
export function parseSnapshot(text: string): Snapshot {
  const data = JSON.parse(text) as Record<string, unknown>;
  if (typeof data !== 'object' || data === null) throw new Error('snapshot is not an object');
  if (!Array.isArray(data.protocols)) throw new Error('snapshot has no protocols array');
  if (!Array.isArray(data.watchlist)) throw new Error('snapshot has no watchlist array');
  if (typeof data.as_of !== 'string') throw new Error('snapshot has no as_of date');
  if (typeof data.floor_usd !== 'number') throw new Error('snapshot has no floor_usd');
  const protocols = (data.protocols as Protocol[]).map((p) => ({
    slug: p.slug,
    name: p.name,
    category: p.category ?? null,
    chains: Array.isArray(p.chains) ? p.chains : [],
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d ?? null,
    mcap_usd: p.mcap_usd ?? null,
    listed_at: p.listed_at ?? null,
    gecko_id: p.gecko_id ?? null,
    symbol: p.symbol ?? null,
  }));
  return {
    as_of: data.as_of,
    source: typeof data.source === 'string' ? data.source : '',
    floor_usd: data.floor_usd,
    protocols,
    watchlist: data.watchlist as string[],
  };
}

/** The live-token view: every protocol with a market cap, by market cap. */
function liveRows(protocols: Protocol[]): LiveRow[] {
  return protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorised',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd as number,
      ratio: p.tvl_usd > 0 ? (p.mcap_usd as number) / p.tvl_usd : 0,
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd || (a.slug < b.slug ? -1 : 1));
}

/**
 * Build the board and the radar data. The board is the watchlist (all of it,
 * unconditionally) plus every other pre-token protocol that passes the
 * exclusion rule, ranked by implied value.
 */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: Radar } {
  const { market, byCategory } = categoryMultiples(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);
  const boardProtocols = snapshot.protocols.filter((p) => {
    if (!isPreToken(p)) return false;
    if (watchlist.has(p.slug)) return true;
    return exclusionReason(p) === null;
  });
  const scored = boardProtocols.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const { value, multiple, source, growth, maturity } = impliedValue(p, age, market, byCategory);
    return { p, age, value, multiple, source, growth, maturity };
  });
  scored.sort((a, b) => b.value - a.value || (a.p.slug < b.p.slug ? -1 : 1));
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category ?? 'Uncategorised',
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.age,
    implied_value_usd: s.value,
    multiple: s.multiple,
    multiple_source: s.source,
    growth_mult: s.growth,
    maturity_mult: s.maturity,
    on_watchlist: watchlist.has(s.p.slug),
    above_floor: s.p.tvl_usd >= snapshot.floor_usd && !watchlist.has(s.p.slug),
    farm_steps: farmSteps(s.p, s.age),
  }));
  const multiples: MultipleRow[] = [...byCategory.values()]
    .sort((a, b) => b.multiple - a.multiple || (a.category < b.category ? -1 : 1));
  const radar: Radar = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    watchlist: snapshot.watchlist,
    market_multiple: market,
    multiples,
    rows: board,
    live: liveRows(snapshot.protocols),
  };
  return { board, radar };
}

/** The dashboard's data file: window.RADAR, written to /output/data.js. */
export function dataScript(radar: Radar): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}

/**
 * The gate's own board checks, run before anything is written. Returns the
 * first problem found, or null when the board is clean.
 */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `board has ${board.length} rows, the gate wants 100-4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seenRanks = new Set<number>();
  const seenValues = new Set<number>();
  for (const row of board) {
    if (!slugs.has(row.slug)) return `row ${row.slug} is not in the snapshot`;
    if (typeof row.name !== 'string' || row.name.length === 0) return `row ${row.slug} has no name`;
    if (!Number.isInteger(row.rank) || row.rank <= 0) return `row ${row.slug} has a bad rank`;
    if (seenRanks.has(row.rank)) return `rank ${row.rank} appears twice`;
    seenRanks.add(row.rank);
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 100_000_000_000_000) {
      return `row ${row.slug} has a bad implied value`;
    }
    seenValues.add(row.implied_value_usd);
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      return `row ${row.slug} has ${row.farm_steps.length} farm steps, the gate wants 3-12`;
    }
    for (const step of row.farm_steps) {
      if (typeof step !== 'string' || step.length < 20 || step.length > 600) {
        return `row ${row.slug} has a farm step of ${step.length} characters, the gate wants 20-600`;
      }
    }
  }
  for (let i = 1; i <= board.length; i++) {
    if (!seenRanks.has(i)) return `rank ${i} is missing`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `row ${board[i]!.slug} is out of order`;
    }
  }
  if (seenValues.size === 1) return 'every row has the same implied value';
  for (const slug of snapshot.watchlist) {
    if (!board.some((row) => row.slug === slug)) return `watchlist protocol ${slug} is missing from the board`;
  }
  return null;
}
