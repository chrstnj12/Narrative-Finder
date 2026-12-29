import { XMLParser } from 'fast-xml-parser';

/**
 * A source returns items shaped like:
 *   { platform, title, url, engagement, createdAt, isTrend }
 * engagement: any number that is bigger for hotter posts (only compared inside one platform).
 * createdAt: epoch milliseconds, or null when the platform does not say.
 * isTrend: true when the title is a short trend name instead of a full sentence.
 */

const UA = 'narrative-finder/0.1';
const TIMEOUT_MS = 15_000;
const xml = new XMLParser({ ignoreAttributes: false });

async function request(fetchFn, url, options = {}) {
  const res = await fetchFn(url, {
    ...options,
    headers: { 'user-agent': UA, ...options.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}
export const getJson = async (fetchFn, url, options) => (await request(fetchFn, url, options)).json();
const getText = async (fetchFn, url, options) => (await request(fetchFn, url, options)).text();

const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const time = (x) => {
  const t = Date.parse(x);
  return Number.isNaN(t) ? null : t;
};
export function plainText(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function reddit({ fetchFn, env, formula }) {
  if (!formula.subreddits.length) return [];
  let base = 'https://www.reddit.com';
  const headers = {};
  if (env.REDDIT_CLIENT_ID && env.REDDIT_CLIENT_SECRET) {
    const basic = Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString('base64');
    const token = await getJson(fetchFn, 'https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    base = 'https://oauth.reddit.com';
    headers.authorization = `Bearer ${token.access_token}`;
  }
  const url = `${base}/r/${formula.subreddits.join('+')}/hot.json?limit=100&raw_json=1`;
  const body = await getJson(fetchFn, url, { headers });
  return body.data.children
    .map((c) => c.data)
    .filter((p) => !p.stickied && !p.over_18)
    .map((p) => ({
      title: p.title,
      url: `https://www.reddit.com${p.permalink}`,
      engagement: p.score + 2 * p.num_comments,
      createdAt: p.created_utc * 1000,
    }));
}

async function googleTrends({ fetchFn }) {
  const feed = xml.parse(await getText(fetchFn, 'https://trends.google.com/trending/rss?geo=US'));
  return list(feed.rss?.channel?.item).map((i) => ({
    title: plainText(i.title),
    url: `https://www.google.com/search?q=${encodeURIComponent(plainText(i.title))}`,
    engagement: parseInt(String(i['ht:approx_traffic'] ?? '0').replace(/\D/g, ''), 10) || 0,
    createdAt: time(i.pubDate),
    isTrend: true,
  }));
}

/** News about things going viral. This is also how TikTok and Instagram moments show up. */
async function googleNews({ fetchFn }) {
  const queries = ['viral tiktok when:2d', 'viral meme when:2d', 'viral animal when:2d', 'internet obsessed instagram when:2d'];
  const feeds = await Promise.all(
    queries.map((q) =>
      getText(fetchFn, `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`),
    ),
  );
  const seen = new Map();
  for (const feed of feeds) {
    const items = list(xml.parse(feed).rss?.channel?.item);
    items.slice(0, 40).forEach((i, rank) => {
      const publisher = plainText(i.source?.['#text'] ?? i.source);
      let title = plainText(i.title);
      if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -publisher.length - 3);
      // Google gives no view counts, so search rank stands in for engagement.
      if (!seen.has(title)) seen.set(title, { title, url: i.link, engagement: 40 - rank, createdAt: time(i.pubDate) });
    });
  }
  return [...seen.values()];
}

async function hackerNews({ fetchFn }) {
  const ids = await getJson(fetchFn, 'https://hacker-news.firebaseio.com/v0/topstories.json');
  const stories = await Promise.all(
    ids.slice(0, 30).map((id) =>
      getJson(fetchFn, `https://hacker-news.firebaseio.com/v0/item/${id}.json`).catch(() => null),
    ),
  );
  return stories.filter((s) => s?.title).map((s) => ({
    title: s.title,
    url: `https://news.ycombinator.com/item?id=${s.id}`,
    engagement: s.score + 2 * (s.descendants ?? 0),
    createdAt: s.time * 1000,
  }));
}

async function fourChan({ fetchFn }) {
  const pages = await getJson(fetchFn, 'https://a.4cdn.org/biz/catalog.json');
  return pages.flatMap((p) => p.threads).filter((t) => !t.sticky).map((t) => ({
    title: plainText(t.sub || t.com).slice(0, 140),
    url: `https://boards.4chan.org/biz/thread/${t.no}`,
    engagement: t.replies,
    createdAt: t.time * 1000,
  }));
}

async function bluesky({ fetchFn }) {
  const body = await getJson(fetchFn, 'https://public.api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=25');
  return body.topics.map((t, rank) => ({
    title: t.displayName || t.topic,
    url: new URL(t.link, 'https://bsky.app').href,
    engagement: 25 - rank,
    createdAt: null,
    isTrend: true,
  }));
}

async function mastodon({ fetchFn }) {
  const tags = await getJson(fetchFn, 'https://mastodon.social/api/v1/trends/tags?limit=20');
  return tags.map((t) => ({
    title: t.name,
    url: t.url,
    engagement: Number(t.history?.[0]?.uses ?? 0) + Number(t.history?.[1]?.uses ?? 0),
    createdAt: null,
    isTrend: true,
  }));
}

async function x({ fetchFn, env }) {
  const body = await getJson(
    fetchFn,
    'https://api.x.com/2/trends/by/woeid/23424977?max_trends=50&trend.fields=trend_name,tweet_count',
    { headers: { authorization: `Bearer ${env.X_BEARER_TOKEN}` } },
  );
  return list(body.data).map((t) => ({
    title: t.trend_name,
    url: `https://x.com/search?q=${encodeURIComponent(t.trend_name)}`,
    engagement: t.tweet_count ?? 0,
    createdAt: null,
    isTrend: true,
  }));
}

async function youtube({ fetchFn, env }) {
  const body = await getJson(
    fetchFn,
    'https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=US&maxResults=50',
    { headers: { 'x-goog-api-key': env.YOUTUBE_API_KEY } },
  );
  return body.items.map((v) => ({
    title: v.snippet.title,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    engagement: Number(v.statistics.viewCount ?? 0),
    createdAt: time(v.snippet.publishedAt),
  }));
}

export const SOURCES = [
  { name: 'Reddit', run: reddit },
  { name: 'Google Trends', run: googleTrends },
  { name: 'Google News', run: googleNews },
  { name: 'Bluesky', run: bluesky },
  { name: 'Mastodon', run: mastodon },
  { name: '4chan /biz/', run: fourChan },
  { name: 'Hacker News', run: hackerNews },
  { name: 'X', run: x, needs: 'X_BEARER_TOKEN' },
  { name: 'YouTube', run: youtube, needs: 'YOUTUBE_API_KEY' },
];

/** Runs every source. One broken source never stops the others; its error is reported instead. */
export async function collect({ fetchFn, env, formula, onStatus }) {
  const results = await Promise.all(
    SOURCES.map(async (source) => {
      if (source.needs && !env[source.needs]) {
        onStatus({ name: source.name, state: 'off', detail: `needs ${source.needs}` });
        return [];
      }
      try {
        const items = (await source.run({ fetchFn, env, formula }))
          .filter((i) => i.title)
          .map((i) => ({ isTrend: false, ...i, platform: source.name }));
        onStatus({ name: source.name, state: 'ok', count: items.length });
        return items;
      } catch (err) {
        onStatus({ name: source.name, state: 'error', detail: err.cause?.code || err.message });
        return [];
      }
    }),
  );
  return results.flat();
}
