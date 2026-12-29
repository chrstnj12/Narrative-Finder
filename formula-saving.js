// FORMULA SAVING
// Keeps your formula in a file on this computer: data/formula.json
// That folder is private: it is never uploaded with the code.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const FOLDER = new URL('./data/', import.meta.url);
const FILE = new URL('formula.json', FOLDER);
const NEW_FILE = new URL('formula-new.json', FOLDER);
const BIGGEST_SIZE = 1_000_000; // letters

export async function readFormula() {
  try {
    return JSON.parse(await readFile(FILE, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {}; // nothing saved yet
    throw error;
  }
}

export async function saveFormula(request) {
  request.setEncoding('utf8');
  let text = '';
  for await (const part of request) {
    text += part;
    if (text.length > BIGGEST_SIZE) throw new Error('The formula is too long');
  }
  const formula = JSON.parse(text);
  const isGood = formula && typeof formula === 'object' && !Array.isArray(formula)
    && Object.values(formula).every((value) => typeof value === 'string');
  if (!isGood) throw new Error('This is not a formula');

  // Write a new file first, then swap it in, so a crash can never leave half a formula
  await mkdir(FOLDER, { recursive: true });
  await writeFile(NEW_FILE, JSON.stringify(formula, null, 2));
  await rename(NEW_FILE, FILE);
}
