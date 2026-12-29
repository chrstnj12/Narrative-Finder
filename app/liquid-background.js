// LIQUID BACKGROUND
// The black 3D liquid behind the button. It moves slowly, catches sky blue light,
// and makes a wave when "Full Cook Now" is pressed.
// Its colors come from colors.css.

import { sceneIsReady } from './cooking-page.js';

// ---------- EASY SETTINGS ----------
const SPEED = 0.16;       // how fast the liquid moves (0 = still)
const BRIGHTNESS = 1.0;   // how strong the blue light is
const DEPTH = 0.62;       // how deep the folds look
const PRESS_WAVE = 0.07;  // how big the wave is when the button is pressed
const SHARPNESS = 0.75;   // picture detail. The liquid is soft, so less still looks good
// -----------------------------------

const FRAME_GAP = 12;     // shortest time between two drawings, in milliseconds. Saves power on fast screens
const canvas = document.getElementById('liquid-background');
const machine = document.getElementById('cook-machine');
const button = document.getElementById('cook-button');
const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// This part runs on the graphics card, once for every dot on the screen.
const LIQUID = `
precision highp float;
uniform vec2 screen, center, light;
uniform float radius, time, sincePress, brightness, depth, wave;
uniform vec3 black, sky, skyDeep, shine;

// How high the liquid is at one spot
float height(vec2 p) {
  vec2 q = p * 0.8 + vec2(1.7, 0.4);
  for (float i = 1.0; i < 5.0; i++) {
    q += 0.62 / i * vec2(sin(i * 1.15 * q.y + time + i * 1.7), cos(i * 1.05 * q.x - time * 0.8 + i * 2.3));
  }
  float h = sin(q.x * 1.2 + q.y * 0.7) + 0.5 * sin(q.y * 1.6 - q.x * 0.5);

  // The wave that spreads out from the button
  float gap = length(p) - 0.8 - sincePress * 2.6;
  h += wave * 5.0 * sin(gap * 8.0) * exp(-gap * gap * 3.0) * exp(-sincePress * 0.9);
  return h * depth;
}

// A soft-edged studio lamp
float lamp(float where, float middle, float width) {
  float x = (where - middle) / width;
  return exp(-x * x);
}

void main() {
  vec2 p = (gl_FragCoord.xy - center) / radius;

  // Find which way the surface is facing
  float e = 0.012;
  float h = height(p);
  vec3 normal = normalize(vec3(h - height(p + vec2(e, 0.0)), h - height(p + vec2(0.0, e)), e));
  vec3 bounce = reflect(vec3(0.0, 0.0, -1.0), normal);
  bounce.xy += light * 0.16;

  // Reflect the lamps
  float slope = 1.0 - normal.z;
  float wide = lamp(bounce.y, 0.7, 0.3);
  float side = lamp(bounce.x, -0.85, 0.2);
  float edge = lamp(bounce.x, 0.9, 0.12);
  float thin = lamp(bounce.y, 0.88, 0.07) + 0.6 * lamp(bounce.x, -0.93, 0.05);

  vec3 color = black + skyDeep * 0.1 * slope;
  color += skyDeep * (wide * 0.6 + side * 0.4) * (0.2 + slope) * brightness;
  color += sky * (edge * 0.3 + thin * 0.35) * brightness;
  color += shine * thin * thin * 0.4 * brightness;

  // Shadow around the button, and darker corners
  float shadow = smoothstep(0.95, 1.7, length(p * vec2(1.0, 0.92) + vec2(0.0, 0.16)));
  vec2 corner = gl_FragCoord.xy / screen - 0.5;
  color *= mix(0.12, 1.0, shadow) * (1.0 - dot(corner, corner) * 1.1);

  // Dimmer behind the app name and the message, so the words stay readable
  color *= mix(0.4, 1.0, smoothstep(0.35, 1.15, abs(p.x)));

  // Tiny grain so the dark areas stay smooth
  color += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - 0.5) / 200.0;
  gl_FragColor = vec4(color, 1.0);
}`;

const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
// Without 3D support the page keeps its plain black background.
if (gl) sceneIsReady.then(startLiquid);
else canvas.remove();

function startLiquid() {
  const program = gl.createProgram();
  addShader(program, gl.VERTEX_SHADER, 'attribute vec2 spot; void main() { gl_Position = vec4(spot, 0.0, 1.0); }');
  addShader(program, gl.FRAGMENT_SHADER, LIQUID);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Liquid background could not start:', gl.getProgramInfoLog(program));
    canvas.remove();
    return;
  }
  gl.useProgram(program);

  // One big triangle that covers the screen
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'spot'), 2, gl.FLOAT, false, 0, 0);

  const setting = (name) => gl.getUniformLocation(program, name);
  const spots = Object.fromEntries(
    ['screen', 'center', 'light', 'radius', 'time', 'sincePress'].map((name) => [name, setting(name)]),
  );
  gl.uniform1f(setting('brightness'), BRIGHTNESS);
  gl.uniform1f(setting('depth'), DEPTH);
  gl.uniform1f(setting('wave'), PRESS_WAVE);
  gl.uniform3fv(setting('black'), readColor('--black'));
  gl.uniform3fv(setting('sky'), readColor('--sky'));
  gl.uniform3fv(setting('skyDeep'), readColor('--sky-deep'));
  gl.uniform3fv(setting('shine'), readColor('--sky-shine'));

  let sharpness = Math.min(window.devicePixelRatio, 1.25) * SHARPNESS;
  let time = 20;
  let sincePress = 100;
  let lastFrame = 0;
  let slowFrames = 0;
  let waiting = 0;
  const mouse = { x: 0, y: 0 };
  const light = { x: 0, y: 0 };

  function draw(now) {
    waiting = 0;
    // Rest while the Cooking page covers everything
    if (document.body.classList.contains('is-cooking')) {
      lastFrame = 0;
      nextFrame();
      return;
    }
    if (lastFrame && now - lastFrame < FRAME_GAP && !lessMotion.matches) {
      nextFrame();
      return;
    }
    const realPassed = lastFrame ? now - lastFrame : 16;
    const passed = Math.min(realPassed, 50) / 1000;
    lastFrame = now;

    if (!lessMotion.matches) {
      time += passed * SPEED;
      sincePress += passed;
      light.x += (mouse.x - light.x) * 0.05;
      light.y += (mouse.y - light.y) * 0.05;

      // On a slow computer, draw with less detail so it stays smooth
      slowFrames = realPassed > 20 && realPassed < 500 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 20 && sharpness > 0.4) {
        sharpness *= 0.75;
        slowFrames = 0;
      }
    }

    const width = Math.round(window.innerWidth * sharpness);
    const height = Math.round(window.innerHeight * sharpness);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    const place = machine.getBoundingClientRect();
    gl.uniform2f(spots.screen, width, height);
    gl.uniform2f(spots.center,
      (place.left + place.width / 2) * sharpness,
      (window.innerHeight - place.top - place.height / 2) * sharpness);
    gl.uniform1f(spots.radius, (place.width / 2) * sharpness);
    gl.uniform2f(spots.light, light.x, light.y);
    gl.uniform1f(spots.time, time);
    gl.uniform1f(spots.sincePress, sincePress);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('is-visible');

    if (!lessMotion.matches) nextFrame();
  }

  function nextFrame() {
    if (!waiting) waiting = requestAnimationFrame(draw);
  }

  // The light follows the mouse a little
  window.addEventListener('pointermove', (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = 1 - (event.clientY / window.innerHeight) * 2;
  });

  button.addEventListener('click', () => { sincePress = lessMotion.matches ? 100 : 0; });
  window.addEventListener('resize', nextFrame);
  window.addEventListener('scroll', nextFrame);
  lessMotion.addEventListener('change', nextFrame);
  canvas.addEventListener('webglcontextlost', () => canvas.remove());

  nextFrame();
}

function addShader(program, type, code) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, code);
  gl.compileShader(shader);
  gl.attachShader(program, shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
}

// Reads a color from colors.css as three numbers from 0 to 1
function readColor(name) {
  const paint = document.createElement('canvas').getContext('2d');
  paint.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  paint.fillRect(0, 0, 1, 1);
  return [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3).map((part) => part / 255);
}
