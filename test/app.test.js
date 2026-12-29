import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cook } from '../src/cook.js';
import { judge } from '../src/judge.js';
import { validateFormula } from '../src/formula.js';
import { groupItems, hasWord, scoreNarrative } from '../src/score.js';
import { createApp } from '../src/server.js';
import { NOW, fakeFetch, fakeJudge } from './fake.js';

const formula = validateFormula(JSON.parse(await readFile(new URL('../formula.default.json', import.meta.url), 'utf8')));
const base = { formula, fetchFn: fakeFetch, now: NOW };

test('a full cook merges platforms, passes the banger and fails the rest', async () => {
  const events = [];
  const out = await cook({ ...base, env: { ANTHROPIC_API_KEY: 'x' }, judge: fakeJudge, onEvent: (e) => events.push(e) });
  assert.equal(out.passedCount, 1);
  const [top] = out.results;
  assert.equal(top.ticker, 'BUBBA');
  assert.deepEqual(top.platforms.toSorted(), ['Bluesky', 'Google News', 'Google Trends', 'Reddit']);
  assert.equal(top.coverage, 100);
  const find = (t) => out.results.find((r) => r.title.includes(t));
  assert.match(find('killed').reasons.join(), /banned word "killed"/);
  assert.match(find('Ancient').reasons.join(), /Older than 48h/);
  assert.equal(find('hidden'), undefined, 'adult posts are dropped');
  const status = Object.fromEntries(events.filter((e) => e.type === 'source').map((e) => [e.name, e.state]));
  assert.equal(status.Mastodon, 'error');
  assert.equal(status.X, 'off');
  assert.equal(status.Reddit, 'ok');
});

test('without an AI key the AI criteria are left out, not guessed', async () => {
  const out = await cook({ ...base, env: {}, judge: () => assert.fail('judge must not run') });
  assert.equal(out.ai, 'off');
  assert.equal(out.passedCount, 0, 'half a formula cannot give a pass');
  assert.equal(out.results[0].verdict, 'lead');
  assert.equal(out.results[0].coverage, 55);
  assert.equal(out.results.find((r) => r.title.includes('sourdough')).ticker, null);
  assert.equal(out.results[0].breakdown.find((b) => b.id === 'meme').score, null);
});

test('a failing AI judge does not lose the cook', async () => {
  const out = await cook({ ...base, env: { ANTHROPIC_API_KEY: 'x' }, judge: async () => { throw new Error('boom'); } });
  assert.equal(out.ai, 'error');
  assert.ok(out.results.length);
});

test('a minimum is a hard rule, also when it could not be checked', () => {
  const f = validateFormula({ passScore: 0, maxAgeHours: 48, criteria: [
    { id: 'a', name: 'AI', signal: 'ai', weight: 1, min: 5, description: 'x' },
    { id: 'h', name: 'Hype', signal: 'hype', weight: 1 },
  ] });
  const n = { coinName: 'bubba', items: [{ platform: 'X', title: 'bubba', heat: 1, createdAt: null }] };
  assert.deepEqual(scoreNarrative(n, f, NOW).reasons, ['AI could not be checked']);
  assert.deepEqual(scoreNarrative({ ...n, ai: { scores: { a: 4 } } }, f, NOW).reasons, ['AI is 4, needs 5']);
  assert.equal(scoreNarrative({ ...n, ai: { scores: { a: 5 } } }, f, NOW).verdict, 'pass');
});

test('words match whole words only, and unrelated posts stay apart', () => {
  assert.equal(hasWord('Warsaw warms up', 'war'), false);
  assert.equal(hasWord('the WAR ends', 'war'), true);
  const item = (title) => ({ platform: 'Reddit', title, engagement: 1, createdAt: null, isTrend: false });
  assert.equal(groupItems([item('My cat hates Mondays'), item('My cat loves boxes')]).length, 2);
});

test('bad formulas are refused with a readable message', () => {
  assert.throws(() => validateFormula({ ...formula, passScore: 'high' }), /Pass score must be a number/);
  assert.throws(() => validateFormula({ ...formula, subreddits: ['../x'] }), /not a valid subreddit/);
});

test('the judge request and answer have the right shape', async () => {
  let sent;
  const client = { beta: { messages: { parse: async (body) => {
    sent = body;
    return { stop_reason: 'end_turn', parsed_output: { narratives: [
      { id: 'n0', coin_name: 'Bubba', ticker: '$bubba', why: 'w', scores: [{ criterion_id: 'meme', score: 14 }, { criterion_id: 'fake', score: 9 }] },
    ] } };
  } } } };
  const out = await judge([{ id: 'n0', items: [{ platform: 'X', title: 't' }] }], formula, client);
  assert.deepEqual(out.get('n0'), { coinName: 'Bubba', ticker: 'BUBBA', why: 'w', scores: { meme: 10 } });
  assert.equal(sent.output_config.format.type, 'json_schema');
  client.beta.messages.parse = async () => ({ stop_reason: 'refusal', parsed_output: null });
  await assert.rejects(judge([], formula, client), /refusal/);
});

test('the server refuses requests from other websites', async (t) => {
  const app = createApp({ fetchFn: fakeFetch, env: {} }).listen(0, '127.0.0.1');
  t.after(() => app.close());
  await new Promise((r) => app.once('listening', r));
  const url = `http://127.0.0.1:${app.address().port}`;
  assert.equal((await fetch(`${url}/api/cook`, { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403);
  const lines = (await (await fetch(`${url}/api/cook`, { method: 'POST' })).text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.at(-1).type, 'done');
});
