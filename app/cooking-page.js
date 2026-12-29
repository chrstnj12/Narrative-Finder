// COOKING PAGE
// Opens and closes the Cooking page, and starts the research.

import { startCook } from './cooking-news.js';
import { createCookingScene } from './cooking-scene-3d.js';
import { addFoundNarrative, clearResults, showFinishedResults, showProblemOnResults } from './results-page.js';

const homePage = document.getElementById('home-page');
const cookingPage = document.getElementById('cooking-page');
const stopButton = document.getElementById('stop-button');
const cookButton = document.getElementById('cook-button');
const message = document.getElementById('message');

const FADE_TIME = 700; // same as the fade in cooking-page-design.css (1000 = 1 second)

let scene;
let fadeTimer;
let stopCook = null; // set while a cook is running

// Builds the 3D scene. If this computer cannot show 3D, the page still works without it.
function prepareScene() {
  if (scene !== undefined) return;
  try {
    scene = createCookingScene(document.getElementById('cooking-scene'));
  } catch (error) {
    console.warn('The 3D cooking scene could not start:', error);
    scene = null;
  }
}

export function openCookingPage() {
  if (document.body.className) return; // another page is already open
  clearTimeout(fadeTimer);
  prepareScene();
  scene?.start();
  document.body.classList.add('is-cooking');
  homePage.inert = true;
  cookingPage.inert = false;
  stopButton.focus({ preventScroll: true });
  setMessage('Press to find the next meme coin narrative.');
  clearResults();

  stopCook = startCook({
    // The first narrative opens the Results page. The rest are added there.
    onFound(narrative) {
      hideCookingPage();
      addFoundNarrative(narrative, stopCook);
    },
    onDone(results) {
      stopCook = null;
      hideCookingPage();
      showFinishedResults(results);
    },
    onProblem(problem) {
      stopCook = null;
      if (document.body.classList.contains('is-results')) {
        showProblemOnResults(problem);
      } else {
        hideCookingPage();
        goHome(problem, true);
      }
    },
  });
}

function setMessage(text, isProblem = false) {
  message.textContent = text;
  message.classList.toggle('is-problem', isProblem);
}

function hideCookingPage() {
  if (!document.body.classList.contains('is-cooking')) return;
  document.body.classList.remove('is-cooking');
  cookingPage.inert = true;
  fadeTimer = setTimeout(() => scene?.stop(), FADE_TIME);
}

function goHome(text, isProblem) {
  homePage.inert = false;
  setMessage(text, isProblem);
  cookButton.focus({ preventScroll: true });
}

export function closeCookingPage() {
  if (!document.body.classList.contains('is-cooking')) return;
  stopCook?.();
  stopCook = null;
  hideCookingPage();
  goHome('Stopped. Press to cook again.');
}

stopButton.addEventListener('click', closeCookingPage);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeCookingPage();
});

// Get the 3D scene ready as soon as the home page has appeared.
// The liquid background waits for this, so nothing moving can freeze.
export const sceneIsReady = new Promise((done) => {
  requestAnimationFrame(() => setTimeout(() => {
    prepareScene();
    Promise.resolve(scene?.ready).catch(() => {}).then(done);
  }));
});
