import { readFile, writeFile, mkdir } from 'node:fs/promises';

const DEFAULT_FILE = new URL('../formula.default.json', import.meta.url);
const DATA_DIR = new URL('../data/', import.meta.url);
const SAVED_FILE = new URL('formula.json', DATA_DIR);

export const SIGNALS = ['ai', 'hype', 'spread', 'freshness', 'unclaimed', 'ticker', 'keywords'];

function number(value, label, low, high) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) {
    throw new Error(`${label} must be a number from ${low} to ${high}`);
  }
  return value;
}

function words(value, label) {
  if (!Array.isArray(value) || value.some((w) => typeof w !== 'string')) {
    throw new Error(`${label} must be a list of words`);
  }
  return value.map((w) => w.trim()).filter(Boolean);
}

/** Checks a formula and returns a clean copy. Throws an Error with a readable message. */
export function validateFormula(input) {
  if (!input || typeof input !== 'object') throw new Error('Formula is missing');
  if (!Array.isArray(input.criteria) || input.criteria.length === 0) {
    throw new Error('Add at least one criterion');
  }
  const ids = new Set();
  const criteria = input.criteria.map((c, i) => {
    const name = String(c?.name ?? '').trim();
    if (!name) throw new Error(`Criterion ${i + 1} needs a name`);
    if (!SIGNALS.includes(c.signal)) throw new Error(`"${name}" has an unknown type`);
    const id = String(c.id || `c${i}`);
    if (ids.has(id)) throw new Error(`Two criteria share the id "${id}"`);
    ids.add(id);
    const clean = {
      id,
      name,
      signal: c.signal,
      weight: number(c.weight, `Weight of "${name}"`, 0, 100),
      min: number(c.min ?? 0, `Minimum of "${name}"`, 0, 10),
    };
    if (c.signal === 'ai') {
      clean.description = String(c.description ?? '').trim();
      if (!clean.description) throw new Error(`"${name}" needs a description for the AI judge`);
    }
    if (c.signal === 'keywords') {
      clean.keywords = words(c.keywords ?? [], `Keywords of "${name}"`);
      if (!clean.keywords.length) throw new Error(`"${name}" needs at least one keyword`);
    }
    return clean;
  });
  if (!criteria.some((c) => c.weight > 0)) throw new Error('At least one weight must be above 0');

  const subreddits = words(input.subreddits ?? [], 'Subreddits').map((s) => s.replace(/^\/?r\//i, ''));
  const bad = subreddits.find((s) => !/^\w{2,21}$/.test(s));
  if (bad) throw new Error(`"${bad}" is not a valid subreddit name`);

  return {
    passScore: number(input.passScore, 'Pass score', 0, 100),
    maxAgeHours: number(input.maxAgeHours, 'Max age', 1, 720),
    taste: String(input.taste ?? '').trim(),
    banWords: words(input.banWords ?? [], 'Banned words'),
    subreddits,
    criteria,
  };
}

export async function loadFormula() {
  let text;
  try {
    text = await readFile(SAVED_FILE, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    text = await readFile(DEFAULT_FILE, 'utf8');
  }
  return validateFormula(JSON.parse(text));
}

export async function saveFormula(input) {
  const formula = validateFormula(input);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(SAVED_FILE, JSON.stringify(formula, null, 2) + '\n');
  return formula;
}
