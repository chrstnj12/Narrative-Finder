// RESULTS PAGE
// Shows the narratives that were found, with the answers to your questions.
// The questions are listed in result-questions.js

import { RESULT_QUESTIONS } from './result-questions.js';

const homePage = document.getElementById('home-page');
const resultsPage = document.getElementById('results-page');
const list = document.getElementById('results-list');
const countText = document.getElementById('results-count');
const statusText = document.getElementById('results-status');
const dots = document.getElementById('results-dots');
const backButton = document.getElementById('results-back-button');
const lastResultsButton = document.getElementById('last-results-button');

let shown = 0;
let stopCooking = null; // set while a cook is still running

function make(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// ---------- One narrative ----------
function makeNarrative(narrative) {
  const card = make('article', 'metal-box narrative');

  const top = make('header', 'narrative-top');
  const dial = make('div', 'rating-dial');
  dial.style.setProperty('--rating', narrative.rating);
  dial.setAttribute('role', 'img');
  dial.setAttribute('aria-label', `Rating: ${narrative.rating} out of 10`);
  dial.append(make('span', 'rating-number', narrative.rating), make('span', 'rating-out-of', 'out of 10'));
  const heading = make('div', 'narrative-heading');
  heading.append(make('h3', 'narrative-name', narrative.name), make('p', 'narrative-reason', narrative.rating_reason));
  top.append(dial, heading);

  const answers = make('div', 'answers');
  RESULT_QUESTIONS.forEach(({ id, title, wide }) => {
    const answer = make('section', wide ? 'answer is-wide' : 'answer');
    answer.append(make('h4', 'answer-title', title));
    if (narrative[`${id}_choice`]) answer.append(make('p', 'answer-choice', narrative[`${id}_choice`]));
    answer.append(make('p', 'answer-text', narrative[id] || 'No answer.'));
    answers.append(answer);
  });

  const links = make('section', 'answer is-wide');
  const linkList = make('ul', 'answer-links');
  narrative.links.forEach(({ title, url }) => {
    if (!/^https?:\/\//i.test(url)) return;
    const link = make('a', 'answer-link', title || url);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const row = make('li', '');
    row.append(link, make('span', 'answer-link-site', new URL(url).hostname.replace(/^www\./, '')));
    linkList.append(row);
  });
  links.append(make('h4', 'answer-title', 'Links'), linkList);
  answers.append(links);

  card.append(top, answers);
  return card;
}

// ---------- The page ----------
function showCount() {
  countText.textContent = shown === 1 ? '1 narrative found' : `${shown} narratives found`;
}

function open() {
  document.body.classList.add('is-results');
  homePage.inert = true;
  resultsPage.inert = false;
  resultsPage.scrollTop = 0;
  backButton.focus({ preventScroll: true });
}

function setCooking(stop) {
  stopCooking = stop;
  dots.hidden = !stop;
  backButton.textContent = stop ? 'Stop' : 'Go back';
}

export function clearResults() {
  list.replaceChildren();
  statusText.textContent = '';
  shown = 0;
}

// A narrative came in while cooking. The first one opens this page.
export function addFoundNarrative(narrative, stop) {
  shown += 1;
  list.append(makeNarrative(narrative));
  showCount();
  setCooking(stop);
  if (shown === 1) open();
}

export function showFinishedResults(results) {
  clearResults();
  results.narratives.forEach((narrative) => list.append(makeNarrative(narrative)));
  shown = results.narratives.length;
  showCount();
  setCooking(null);

  const facts = [`Cooked ${new Date(results.cookedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`];
  if (results.cost !== null) facts.push(`cost about $${results.cost.toFixed(2)}`);
  statusText.textContent = facts.join(', ');

  const isEmpty = shown === 0;
  if (isEmpty || results.closing || results.stoppedEarly) {
    const note = make('section', 'metal-box closing-note');
    note.append(make('h3', 'narrative-name', isEmpty ? 'Nothing passed your formula this time' : 'What it turned down'));
    if (results.closing) note.append(make('p', 'answer-text', results.closing));
    if (results.stoppedEarly) note.append(make('p', 'answer-text', 'This cook stopped before Claude was finished, so there may be more to find.'));
    list.append(note);
  }
  lastResultsButton.hidden = false;
  if (!document.body.classList.contains('is-results')) open();
}

export function showProblemOnResults(message) {
  setCooking(null);
  statusText.textContent = message;
}

function goBack() {
  if (stopCooking) {
    stopCooking();
    setCooking(null);
    statusText.textContent = 'Stopped';
    lastResultsButton.hidden = false;
    return; // stay here, so you can read what was found
  }
  document.body.classList.remove('is-results');
  homePage.inert = false;
  resultsPage.inert = true;
  document.getElementById('cook-button').focus({ preventScroll: true });
}

backButton.addEventListener('click', goBack);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('is-results') && !stopCooking) goBack();
});

// ---------- Last results button on the home page ----------
async function readLastResults() {
  const answer = await fetch('/last-results');
  return answer.ok ? answer.json() : null;
}

lastResultsButton.addEventListener('click', async () => {
  const results = await readLastResults().catch(() => null);
  if (results) showFinishedResults(results);
});

readLastResults().then((results) => { lastResultsButton.hidden = !results; }).catch(() => {});
