const STOP = new Set(
  `a about after all also am an and any are as at be been before being but by can could did do does for from get got had has have he her here him his how i if in into is it its just like me more most my new no not now of off on one only or our out over people says she so some than that the their them then there these they this to today two up us very was we were what when where which who why will with would you your viral video meme memes trending internet tiktok watch week year day first last gets goes going make makes made really still while via reddit instagram`.split(/\s+/),
);

export function tokens(text) {
  // Split #CamelCase tags, then keep words of any script.
  const spaced = text.replace(/#(\w+)/g, (_, t) => t.replace(/([a-z])([A-Z])/g, '$1 $2'));
  return [...new Set(spaced.toLowerCase().replace(/['’]s\b/g, '').match(/[\p{L}\p{N}]+/gu) ?? [])].filter(
    (w) => w.length > 1 && !STOP.has(w),
  );
}

function sameStory(a, b) {
  const [small, big] = a.tokens.length <= b.tokens.length ? [a, b] : [b, a];
  const other = new Set(big.tokens);
  const shared = small.tokens.filter((t) => other.has(t)).length;
  if (shared === 0) return false;
  // A short trend name ("moo deng") matches when a longer title contains all of it.
  if (small.isTrend && shared === small.tokens.length) {
    return shared >= 2 || small.tokens[0].length >= 5;
  }
  return shared >= 3 && shared / small.tokens.length >= 0.5;
}

/** Groups items about the same thing. Each item is compared with the group's lead item only,
 *  so unrelated stories cannot chain together into one big group. */
export function groupItems(items) {
  const byPlatform = Map.groupBy(items, (i) => i.platform);
  const ranked = [];
  for (const group of byPlatform.values()) {
    const sorted = group.map((i) => i.engagement).sort((a, b) => a - b);
    for (const item of group) {
      const below = sorted.findIndex((e) => e >= item.engagement);
      const heat = sorted.length > 1 ? below / (sorted.length - 1) : 0.5;
      ranked.push({ ...item, heat, tokens: tokens(item.title) });
    }
  }
  // Trends lead groups, because their names are the cleanest.
  ranked.sort((a, b) => b.isTrend - a.isTrend || b.heat - a.heat);
  const groups = [];
  for (const item of ranked) {
    if (!item.tokens.length) continue;
    const home = groups.find((g) => sameStory(g.items[0], item));
    if (home) home.items.push(item);
    else groups.push({ items: [item] });
  }
  return groups.map((g, i) => ({
    id: `n${i}`,
    title: g.items[0].title,
    // A trend is already a name. For full sentences only the AI judge can name the coin.
    coinName: g.items[0].isTrend ? g.items[0].tokens.slice(0, 3).join(' ') : null,
    items: g.items,
  }));
}

const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function hasWord(text, word) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escape(word)}(?![\\p{L}\\p{N}])`, 'iu').test(text);
}

const hasPlural = (text, word) => hasWord(text, word) || hasWord(text, `${word}s`);

/** Each returns 0-10, or null when the thing could not be measured. */
const MEASURES = {
  hype: (n) => 10 * Math.max(...n.items.map((i) => i.heat)),
  spread: (n) => [0, 3, 7][new Set(n.items.map((i) => i.platform)).size] ?? 10,
  freshness: (n, _c, f, now) => {
    const age = ageHours(n, now);
    return age === null ? null : Math.max(0, 10 * (1 - age / f.maxAgeHours));
  },
  ticker: (n) => {
    if (!n.coinName) return null;
    const parts = n.coinName.split(/\s+/);
    const length = parts.join('').length;
    if (length < 3 || length > 16) return 2;
    return Math.max(2, 10 - 2 * (parts.length - 1) - Math.max(0, length - 8));
  },
  unclaimed: (n) => {
    if (!n.coins) return null;
    const liquidity = n.coins.topLiquidity;
    if (liquidity < 5_000) return 10;
    if (liquidity < 50_000) return 7;
    if (liquidity < 250_000) return 3;
    return 0;
  },
  keywords: (n, c) => {
    const text = n.items.map((i) => i.title).join(' ');
    const hits = c.keywords.filter((k) => hasPlural(text, k)).length;
    return [0, 7][hits] ?? 10;
  },
  ai: (n, c) => n.ai?.scores[c.id] ?? null,
};

export function ageHours(n, now) {
  const times = n.items.map((i) => i.createdAt).filter((t) => t !== null);
  return times.length ? Math.max(0, (now - Math.min(...times)) / 3_600_000) : null;
}

/** Below this share of the formula (by weight), a good score is only a lead, not a pass. */
const MIN_COVERAGE = 70;

/** Applies the formula. Unmeasured criteria are left out of the average, never guessed.
 *  verdict: 'pass', 'fail', or 'lead' (would pass, but too little of the formula was checked). */
export function scoreNarrative(n, formula, now = Date.now()) {
  const breakdown = formula.criteria.map((c) => {
    const raw = MEASURES[c.signal](n, c, formula, now);
    return { id: c.id, name: c.name, weight: c.weight, min: c.min, score: raw === null ? null : Math.round(raw * 10) / 10 };
  });
  const measured = breakdown.filter((b) => b.score !== null);
  const weight = measured.reduce((s, b) => s + b.weight, 0);
  const totalWeight = breakdown.reduce((s, b) => s + b.weight, 0);
  const score = weight ? Math.round((10 * measured.reduce((s, b) => s + b.score * b.weight, 0)) / weight) : 0;

  const reasons = [];
  const text = n.items.map((i) => i.title).join(' ');
  const banned = formula.banWords.find((w) => hasWord(text, w));
  if (banned) reasons.push(`Contains banned word "${banned}"`);
  const age = ageHours(n, now);
  if (age !== null && age > formula.maxAgeHours) reasons.push(`Older than ${formula.maxAgeHours}h`);
  for (const b of breakdown) {
    if (b.min > 0 && b.score === null) reasons.push(`${b.name} could not be checked`);
    else if (b.score !== null && b.score < b.min) reasons.push(`${b.name} is ${b.score}, needs ${b.min}`);
  }
  if (score < formula.passScore) reasons.push(`Score ${score}, needs ${formula.passScore}`);

  const coverage = Math.round((100 * weight) / totalWeight);
  let verdict = 'fail';
  if (!reasons.length) {
    verdict = coverage >= MIN_COVERAGE ? 'pass' : 'lead';
    if (verdict === 'lead') reasons.push(`Only ${coverage}% of the formula could be checked`);
  }
  return { score, verdict, reasons, breakdown, coverage };
}
