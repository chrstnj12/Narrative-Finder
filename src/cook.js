import { collect, getJson } from './sources.js';
import { groupItems, scoreNarrative, ageHours } from './score.js';
import { judge as claudeJudge } from './judge.js';

const SHORTLIST = 40;
const SHOWN = 60;
const ORDER = { pass: 0, lead: 1, fail: 2 };

/** Looks for coins that already use the name. */
async function findCoins(fetchFn, name) {
  const body = await getJson(fetchFn, `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(name)}`);
  const plain = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const wanted = plain(name);
  const matches = (body.pairs ?? []).filter(
    (p) => plain(p.baseToken?.name) === wanted || plain(p.baseToken?.symbol) === wanted,
  );
  const top = matches.reduce((best, p) => ((p.liquidity?.usd ?? 0) > (best?.liquidity?.usd ?? -1) ? p : best), null);
  return { count: matches.length, topLiquidity: top?.liquidity?.usd ?? 0, topUrl: top?.url ?? null };
}

async function eachLimited(items, limit, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: limit }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

/** The whole pipeline: search, group, shortlist, AI judge, coin check, final score. */
export async function cook({ formula, env = process.env, fetchFn = fetch, judge = claudeJudge, onEvent = () => {}, now = Date.now() }) {
  const step = (message) => onEvent({ type: 'step', message });
  const source = (status) => onEvent({ type: 'source', ...status });

  step('Searching the internet');
  const items = await collect({ fetchFn, env, formula, onStatus: source });

  step(`Grouping ${items.length} posts`);
  const narratives = groupItems(items);
  const rank = (n) => {
    const r = scoreNarrative(n, formula, now);
    // Hard-rule failures cannot pass whatever the later checks say, so they go last.
    const blocked = r.reasons.some((x) => x.startsWith('Contains') || x.startsWith('Older'));
    return r.score - (blocked ? 1000 : 0);
  };
  const shortlist = narratives.map((n) => [rank(n), n]).sort((a, b) => b[0] - a[0]).slice(0, SHORTLIST).map(([, n]) => n);

  const wantsAi = formula.criteria.some((c) => c.signal === 'ai');
  let ai = 'not used';
  if (wantsAi && !env.ANTHROPIC_API_KEY) {
    ai = 'off';
    source({ name: 'AI judge', state: 'off', detail: 'needs ANTHROPIC_API_KEY' });
  } else if (wantsAi && shortlist.length) {
    step(`AI judge is tasting ${shortlist.length} narratives`);
    try {
      const verdicts = await judge(shortlist, formula);
      for (const n of shortlist) {
        n.ai = verdicts.get(n.id);
        if (n.ai?.coinName) n.coinName = n.ai.coinName;
      }
      ai = 'on';
      source({ name: 'AI judge', state: 'ok', count: verdicts.size });
    } catch (err) {
      ai = 'error';
      source({ name: 'AI judge', state: 'error', detail: err.message });
    }
  }

  const named = shortlist.filter((n) => n.coinName);
  if (formula.criteria.some((c) => c.signal === 'unclaimed') && named.length) {
    step('Checking which coins already exist');
    let failed = 0;
    let lastError;
    await eachLimited(named, 5, async (n) => {
      try {
        n.coins = await findCoins(fetchFn, n.coinName);
      } catch (err) {
        failed++;
        lastError = err.cause?.code || err.message;
      }
    });
    source(
      failed
        ? { name: 'DexScreener', state: 'error', detail: `${failed} of ${named.length} checks failed: ${lastError}` }
        : { name: 'DexScreener', state: 'ok', count: named.length },
    );
  }

  const checked = new Set(shortlist);
  const results = narratives
    .map((n) => {
      const result = scoreNarrative(n, formula, now);
      if (!checked.has(n)) {
        result.verdict = 'fail';
        result.reasons.push('Did not make the shortlist');
      }
      return {
        id: n.id,
        title: n.title,
        coinName: n.coinName,
        ticker: n.ai?.ticker || (n.coinName?.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 8).toUpperCase() ?? null),
        why: n.ai?.why ?? null,
        ageHours: ageHours(n, now),
        platforms: [...new Set(n.items.map((i) => i.platform))],
        links: n.items.slice(0, 5).map(({ platform, title, url }) => ({ platform, title, url })),
        coins: n.coins ?? null,
        ...result,
      };
    })
    .sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || b.score - a.score);

  return {
    ai,
    postCount: items.length,
    narrativeCount: results.length,
    passedCount: results.filter((r) => r.verdict === 'pass').length,
    leadCount: results.filter((r) => r.verdict === 'lead').length,
    results: results.slice(0, SHOWN),
  };
}
