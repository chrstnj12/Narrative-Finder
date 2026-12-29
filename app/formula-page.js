// FORMULA PAGE
// Opens and closes the Formula page, and saves what you write in the boxes.

import { FORMULA_BOXES } from './formula-boxes.js';

const SAVE_AFTER = 700; // saves this long after you stop typing (1000 = 1 second)

const homePage = document.getElementById('home-page');
const formulaPage = document.getElementById('formula-page');
const formulaButton = document.getElementById('formula-button');
const doneButton = document.getElementById('formula-done-button');
const boxArea = document.getElementById('formula-boxes');
const filledText = document.getElementById('formula-filled');
const saveText = document.getElementById('formula-save-text');

const writingAreas = new Map(); // box id -> the place you type in
let loaded = false;
let unsaved = false;
let saving = null;
let saveTimer;

// ---------- Build the boxes ----------
FORMULA_BOXES.forEach(({ id, title, help, wide }) => {
  const box = document.createElement('div');
  box.className = wide ? 'metal-box formula-box is-wide' : 'metal-box formula-box';

  const name = document.createElement('label');
  name.className = 'formula-box-title';
  name.htmlFor = `box-${id}`;
  name.textContent = title;

  const helpText = document.createElement('p');
  helpText.className = 'formula-box-help';
  helpText.id = `help-${id}`;
  helpText.textContent = help;

  const area = document.createElement('textarea');
  area.className = 'formula-box-writing';
  area.id = `box-${id}`;
  area.setAttribute('aria-describedby', helpText.id);
  area.disabled = true; // until the saved formula has been loaded
  area.addEventListener('input', () => {
    unsaved = true;
    showFilled();
    showSaveText('Saving...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, SAVE_AFTER);
  });

  box.append(name, helpText, area);
  boxArea.append(box);
  writingAreas.set(id, area);
});

// The light on a box turns on when something is written in it
function showFilled() {
  let filled = 0;
  writingAreas.forEach((area) => {
    const hasText = area.value.trim() !== '';
    area.parentElement.classList.toggle('is-filled', hasText);
    if (hasText) filled += 1;
  });
  filledText.textContent = `${filled} of ${writingAreas.size} filled in`;
}

function showSaveText(text, isProblem = false) {
  saveText.textContent = text;
  saveText.classList.toggle('is-problem', isProblem);
}

// ---------- Load and save ----------
async function load() {
  showSaveText('Loading...');
  try {
    const answer = await fetch('/saved-formula');
    if (!answer.ok) throw new Error(await answer.text());
    const formula = await answer.json();
    writingAreas.forEach((area, id) => {
      area.value = formula[id] ?? '';
      area.disabled = false;
    });
    loaded = true;
    showSaveText('Saves by itself');
  } catch (error) {
    console.error('The formula could not be loaded:', error);
    showSaveText('Could not load your formula. Check that the app is running, then open this page again.', true);
  }
  showFilled();
}

// Returns true when everything is safely saved
async function save() {
  clearTimeout(saveTimer);
  if (saving) await saving; // one save at a time, so an old one can never replace a new one
  if (!unsaved) return true;
  unsaved = false;
  const formula = Object.fromEntries([...writingAreas].map(([id, area]) => [id, area.value]));
  saving = fetch('/saved-formula', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(formula),
  }).then(async (answer) => {
    if (!answer.ok) throw new Error(await answer.text());
    if (!unsaved) showSaveText('Saved');
    return true;
  }).catch((error) => {
    console.error('The formula could not be saved:', error);
    unsaved = true;
    showSaveText('Not saved. Check that the app is running, then press Save and go back.', true);
    return false;
  });
  const worked = await saving;
  saving = null;
  return worked;
}

// ---------- Open and close ----------
export function openFormulaPage() {
  if (document.body.classList.contains('is-cooking') || document.body.classList.contains('is-results')) return;
  document.body.classList.add('is-formula');
  homePage.inert = true;
  formulaPage.inert = false;
  formulaPage.scrollTop = 0;
  doneButton.focus({ preventScroll: true });
  if (!loaded) load();
}

async function closeFormulaPage() {
  if (!document.body.classList.contains('is-formula')) return;
  if (!(await save())) return; // stay here, so nothing you wrote gets lost
  document.body.classList.remove('is-formula');
  homePage.inert = false;
  formulaPage.inert = true;
  formulaButton.focus({ preventScroll: true });
}

formulaButton.addEventListener('click', openFormulaPage);
doneButton.addEventListener('click', closeFormulaPage);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeFormulaPage();
});

// Warn before closing the tab if something is not saved yet
window.addEventListener('beforeunload', (event) => {
  if (unsaved || saving) event.preventDefault();
});
