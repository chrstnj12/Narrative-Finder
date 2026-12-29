// COOK
// Runs one cook from start to finish: reads your formula and key, starts the research,
// sends each narrative to the page, and saves the results in data/last-results.json

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { explainProblem, hasFormula, research } from './claude-research.js';
import { readFormula } from './formula-saving.js';

const FOLDER = new URL('./data/', import.meta.url);
const KEY_FILE = new URL('claude-key.txt', FOLDER);
const RESULTS_FILE = new URL('last-results.json', FOLDER);
const NEW_RESULTS_FILE = new URL('last-results-new.json', FOLDER);

let cooking = false;

// Makes an empty key file the first time, so there is a place to paste the key
export async function prepareKeyFile() {
  await mkdir(FOLDER, { recursive: true });
  await writeFile(KEY_FILE, 'Paste your Claude API key on the line below, then save this file. Never share it.\n\n', { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
}

async function readKey() {
  const file = await readFile(KEY_FILE, 'utf8').catch(() => '');
  return file.match(/sk-ant-[\w-]+/)?.[0] ?? process.env.ANTHROPIC_API_KEY;
}

export async function readLastResults() {
  try {
    return JSON.parse(await readFile(RESULTS_FILE, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function saveResults(results) {
  await mkdir(FOLDER, { recursive: true });
  await writeFile(NEW_RESULTS_FILE, JSON.stringify(results, null, 2));
  await rename(NEW_RESULTS_FILE, RESULTS_FILE);
}

// Sends one line to the page for every piece of news
export async function answerCook(response) {
  response.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
  const tell = (news) => { if (!response.destroyed) response.write(`${JSON.stringify(news)}\n`); };

  if (cooking) {
    tell({ type: 'problem', message: 'Something is already cooking. Wait a moment, then try again.' });
    response.end();
    return;
  }
  cooking = true;

  // Pressing Stop or closing the page also stops Claude, so it does not keep spending
  const stop = new AbortController();
  response.on('close', () => stop.abort());

  try {
    const formula = await readFormula();
    if (!hasFormula(formula)) throw new Error('Your formula is empty. Press Formula and write it first.');
    const key = await readKey();
    if (!key) throw new Error('Add your Claude key first: paste it into data/claude-key.txt and save.');

    const results = { cookedAt: new Date().toISOString(), narratives: [], closing: '', cost: null, stoppedEarly: true };
    const { closing, cost, stoppedEarly } = await research({
      formula,
      key,
      signal: stop.signal,
      onFound: (narrative) => {
        results.narratives.push(narrative);
        saveResults(results).catch((error) => console.error('Results could not be saved:', error.message));
        tell({ type: 'found', narrative });
      },
    });
    Object.assign(results, { closing, cost, stoppedEarly });
    await saveResults(results);
    tell({ type: 'done', results });
  } catch (error) {
    if (!stop.signal.aborted) {
      console.error('Cook problem:', error.message);
      tell({ type: 'problem', message: explainProblem(error) });
    }
  } finally {
    cooking = false;
    response.end();
  }
}
