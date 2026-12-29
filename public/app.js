const $ = (id) => document.getElementById(id);

/** Builds elements with textContent only: titles come from strangers on the internet. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null));
  return node;
}
function link(url, text) {
  const safe = /^https?:\/\//i.test(url ?? '');
  return safe ? el('a', { href: url, target: '_blank', rel: 'noreferrer', textContent: text }) : el('span', { textContent: text });
}

// Tabs
for (const name of ['cook', 'formula']) {
  $(`tab-${name}`).onclick = () => {
    for (const other of ['cook', 'formula']) {
      $(`view-${other}`).hidden = other !== name;
      $(`tab-${other}`).setAttribute('aria-pressed', other === name);
    }
  };
}

// Cook
let last = null;

function showSource({ name, state, count, detail }) {
  const text = state === 'ok' ? `${name}: ${count}` : `${name}: ${state === 'off' ? 'off' : 'failed'} (${detail})`;
  $('sources').append(el('li', { className: state, textContent: text }));
}

function card(r) {
  const age = r.ageHours === null ? null : r.ageHours < 1 ? 'under 1h old' : `${Math.round(r.ageHours)}h old`;
  const coins = r.coins && (r.coins.count
    ? `${r.coins.count} matching pairs, biggest $${Math.round(r.coins.topLiquidity).toLocaleString('en-US')} liquidity`
    : 'no coin found with this name');
  const facts = el('p', { className: 'facts', textContent: [r.platforms.join(', '), age, coins].filter(Boolean).join(' · ') });
  if (r.coins?.topUrl) facts.append(' ', link(r.coins.topUrl, 'View coin'));

  const bars = r.breakdown.map((b) => {
    const meter = el('span', { className: 'meter' }, el('span'));
    meter.firstChild.style.width = `${(b.score ?? 0) * 10}%`;
    return el('li', {}, el('span', { textContent: b.name }), meter, el('b', { textContent: b.score ?? 'n/a' }));
  });

  return el('li', { className: `card ${r.verdict}` },
    el('div', { className: 'score' },
      el('strong', { textContent: r.score }),
      el('span', { textContent: { pass: 'Pass', lead: 'Lead', fail: 'Fail' }[r.verdict] })),
    el('div', { className: 'body' },
      el('h3', {}, r.title, ' ', r.ticker ? el('code', { textContent: `$${r.ticker}` }) : ''),
      r.why ? el('p', { textContent: r.why }) : null,
      facts,
      r.reasons.length ? el('p', { className: 'reasons', textContent: r.reasons.join('. ') }) : null,
      el('details', {},
        el('summary', { textContent: `Score breakdown and posts (${r.coverage}% of formula checked)` }),
        el('ul', { className: 'bars' }, ...bars),
        el('ul', { className: 'links' }, ...r.links.map((l) => el('li', {}, `${l.platform}: `, link(l.url, l.title)))))));
}

function render() {
  if (!last) return;
  $('output').hidden = false;
  $('summary').textContent = `${last.passedCount} passed${last.leadCount ? `, ${last.leadCount} possible leads` : ''}, out of ${last.narrativeCount} narratives`;
  const notices = {
    off: 'The AI judge is off, so meme potential and team taste were not scored and nothing can fully pass. Add ANTHROPIC_API_KEY to .env to turn it on.',
    error: 'The AI judge failed this time, so meme potential and team taste were not scored and nothing can fully pass.',
  };
  $('notice').hidden = !notices[last.ai];
  $('notice').textContent = notices[last.ai] ?? '';
  const shown = last.results.filter((r) => r.verdict !== 'fail' || $('show-failed').checked);
  $('results').replaceChildren(...shown.map(card));
  if (!shown.length) {
    $('results').append(el('li', {
      className: 'empty',
      textContent: last.postCount ? 'Nothing passed. Show the failed ones to see how close they got.' : 'No source answered. Check your internet connection and the errors above.',
    }));
  }
}
$('show-failed').onchange = render;

$('cook').onclick = async () => {
  $('cook').disabled = true;
  $('cook').textContent = 'Cooking…';
  $('sources').replaceChildren();
  $('output').hidden = true;
  last = null;
  try {
    const res = await fetch('/api/cook', { method: 'POST' });
    if (!res.ok) throw new Error((await res.json()).error);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.type === 'step') $('step').textContent = `${event.message}…`;
        if (event.type === 'source') showSource(event);
        if (event.type === 'failed') throw new Error(event.error);
        if (event.type === 'done') last = event;
      }
    }
    if (!last) throw new Error('The server stopped before finishing');
    $('step').textContent = `Done. Read ${last.postCount} posts.`;
    render();
  } catch (err) {
    $('step').textContent = `Cook failed: ${err.message}`;
  } finally {
    $('cook').disabled = false;
    $('cook').textContent = 'Full cook now';
  }
};

// Formula
const TYPES = {
  ai: 'AI judge',
  hype: 'Hype (likes, views, replies)',
  spread: 'Number of platforms',
  freshness: 'How new it is',
  unclaimed: 'No big coin yet',
  ticker: 'Short, clean ticker',
  keywords: 'Contains keywords',
};
const split = (text) => text.split(',').map((w) => w.trim()).filter(Boolean);

function criterionRow(c) {
  const field = (label, input) => el('label', {}, label, input);
  const name = el('input', { value: c.name, required: true });
  const type = el('select', {}, ...Object.entries(TYPES).map(([value, text]) => el('option', { value, textContent: text })));
  type.value = c.signal;
  const weight = el('input', { type: 'number', min: 0, max: 100, step: 'any', value: c.weight, required: true });
  const min = el('input', { type: 'number', min: 0, max: 10, step: 'any', value: c.min, required: true });
  const extra = el('input', { value: c.signal === 'keywords' ? c.keywords.join(', ') : c.description ?? '' });
  const extraLabel = el('span');
  const extraField = el('label', { className: 'extra' }, extraLabel, extra);
  const sync = () => {
    extraField.hidden = !['ai', 'keywords'].includes(type.value);
    extraLabel.textContent = type.value === 'ai' ? 'What should the AI look for?' : 'Keywords, separated by commas';
  };
  type.onchange = () => { extra.value = ''; sync(); };
  sync();
  const row = el('fieldset', {}, field('Name', name), field('Type', type), field('Weight', weight), field('Minimum', min),
    el('button', { type: 'button', textContent: 'Remove', onclick: () => row.remove() }), extraField);
  row.read = () => ({
    id: c.id, name: name.value, signal: type.value, weight: Number(weight.value), min: Number(min.value),
    ...(type.value === 'ai' && { description: extra.value }),
    ...(type.value === 'keywords' && { keywords: split(extra.value) }),
  });
  return row;
}

function fillFormula(f) {
  for (const key of ['taste', 'passScore', 'maxAgeHours']) $(key).value = f[key];
  for (const key of ['banWords', 'subreddits']) $(key).value = f[key].join(', ');
  $('criteria').replaceChildren(...f.criteria.map(criterionRow));
}

$('add').onclick = () => {
  const row = criterionRow({ id: crypto.randomUUID(), name: '', signal: 'ai', weight: 10, min: 0 });
  $('criteria').append(row);
  row.querySelector('input').focus();
};

$('formula').oninput = () => { $('saved').textContent = 'Not saved yet'; };
$('formula').onsubmit = async (event) => {
  event.preventDefault();
  const body = {
    taste: $('taste').value,
    passScore: Number($('passScore').value),
    maxAgeHours: Number($('maxAgeHours').value),
    banWords: split($('banWords').value),
    subreddits: split($('subreddits').value),
    criteria: [...$('criteria').children].map((row) => row.read()),
  };
  try {
    const res = await fetch('/api/formula', { method: 'PUT', body: JSON.stringify(body) });
    const answer = await res.json();
    if (!res.ok) throw new Error(answer.error);
    fillFormula(answer);
    $('saved').textContent = 'Saved. The next cook uses it.';
  } catch (err) {
    $('saved').textContent = `Not saved: ${err.message}`;
  }
};

try {
  const res = await fetch('/api/formula');
  const answer = await res.json();
  if (!res.ok) throw new Error(answer.error);
  fillFormula(answer);
} catch (err) {
  $('saved').textContent = `Could not load the formula: ${err.message}`;
}
