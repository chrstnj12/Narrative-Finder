// Canned answers from every site, so tests never touch the network.
export const NOW = Date.parse('2026-01-10T12:00:00Z');
const hoursAgo = (h) => (NOW - h * 3_600_000) / 1000;
const rss = (items) => `<?xml version="1.0"?><rss xmlns:ht="x"><channel>${items}</channel></rss>`;
const post = (title, score, h, extra = {}) => ({ data: { title, score, num_comments: 10, created_utc: hoursAgo(h), permalink: '/r/x/1', ...extra } });

const ANSWERS = [
  ['www.reddit.com/r/', { data: { children: [
    post('Baby hippo Bubba steals a chef hat and refuses to give it back', 90000, 3),
    post('My sourdough finally worked', 50, 5),
    post('Zoo owner killed in accident', 70000, 2),
    post('Ancient meme from last month', 60000, 700),
    post('hidden', 99999, 1, { over_18: true }),
  ] } }],
  ['trends.google.com', rss('<item><title>bubba hippo</title><ht:approx_traffic>200K+</ht:approx_traffic><pubDate>Sat, 10 Jan 2026 10:00:00 GMT</pubDate></item><item><title>rates &amp; bonds</title><ht:approx_traffic>500+</ht:approx_traffic><pubDate>Sat, 10 Jan 2026 09:00:00 GMT</pubDate></item>')],
  ['news.google.com', rss('<item><title>Chef hat hippo Bubba is the internet&apos;s new star - Daily News</title><link>https://example.com/a</link><pubDate>Sat, 10 Jan 2026 11:00:00 GMT</pubDate><source url="https://example.com">Daily News</source></item>')],
  ['topstories.json', [1]],
  ['/v0/item/1.json', { id: 1, title: 'Show HN: A faster parser', score: 100, descendants: 5, time: hoursAgo(4) }],
  ['a.4cdn.org', [{ threads: [{ no: 5, com: 'why is <b>everything</b> dumping<br>&gt;be me', replies: 12, time: hoursAgo(1) }] }]],
  ['public.api.bsky.app', { topics: [{ topic: 'Bubba Hippo', link: '/profile/x/feed/1' }] }],
  ['api.dexscreener.com', { pairs: [{ baseToken: { name: 'Rates Bonds', symbol: 'RB' }, liquidity: { usd: 900000 }, url: 'https://dexscreener.com/solana/x' }] }],
];

export async function fakeFetch(url) {
  if (url.includes('mastodon.social')) return new Response('down', { status: 503 });
  const hit = ANSWERS.find(([part]) => url.includes(part));
  if (!hit) throw new Error(`Unexpected request: ${url}`);
  return new Response(typeof hit[1] === 'string' ? hit[1] : JSON.stringify(hit[1]));
}

export async function fakeJudge(narratives) {
  return new Map(narratives.map((n) => {
    const good = /hippo/i.test(n.title);
    const s = good ? 9 : 2;
    return [n.id, { coinName: good ? 'Bubba' : n.coinName, ticker: good ? 'BUBBA' : 'MEH', why: good ? 'A hippo in a chef hat needs no explanation.' : 'Nothing to meme here.', scores: { meme: s, taste: s } }];
  }));
}
