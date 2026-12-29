// FULL COOK BUTTON CLICK
// What happens when "Full Cook Now" is pressed.

import { openCookingPage } from './cooking-page.js';

const button = document.getElementById('cook-button');
const machine = document.getElementById('cook-machine');

const PRESS_TIME = 160;   // how long the button stays down (1000 = 1 second)
const LIGHTS_TIME = 1400; // how long the lights run
const OPEN_TIME = 900;    // how long until the Cooking page opens

let pressTimer;
let lightsTimer;
let openTimer;

button.addEventListener('click', () => {
  // Push the button down, then let it pop back up
  button.classList.add('is-pressed');
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => button.classList.remove('is-pressed'), PRESS_TIME);

  // Run the lights around the ring
  machine.classList.add('lights-running');
  clearTimeout(lightsTimer);
  lightsTimer = setTimeout(() => machine.classList.remove('lights-running'), LIGHTS_TIME);

  // Let the wave spread out, then open the Cooking page
  clearTimeout(openTimer);
  openTimer = setTimeout(openCookingPage, OPEN_TIME);
});
