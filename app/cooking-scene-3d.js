// COOKING SCENE 3D
// The 3D picture on the Cooking page: an armor power core.
// Its metal pieces fly in and lock together, then it powers on and pulls in lights.
// Blue colors come from colors.css.

import * as THREE from './3d-engine-do-not-edit/three.module.js';

// ---------- EASY SETTINGS ----------
const GLOW = 1;                    // how bright the core shines
const SPIN_SPEED = 1;              // how fast the rings turn
const HOLOGRAM = 0.75;             // how visible the hologram rings are (0 = off)
const LIGHTS_PULLED_IN = 900;      // how many little lights fly into the core
const SECONDS_BETWEEN_PULSES = 6;  // how often the armor opens and sends out a pulse
const SHARPNESS = 1.25;            // picture detail. Lower = faster on slow computers
// -----------------------------------

const FRAME_GAP = 12;   // shortest time between two drawings, in milliseconds. Saves power on fast screens
const POWER_ON = 2.3;   // when the core switches on, in seconds
const PULSE_TIME = 1.8; // how long one pulse takes
const COILS = 10;
const PLATES = 5;
const FULL_TURN = Math.PI * 2;

export function createCookingScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.debug.checkShaderErrors = false;   // checking makes the page freeze while it loads

  const colors = {
    black: readColor('--black'),
    shine: readColor('--sky-shine'),
    sky: readColor('--sky'),
    deep: readColor('--sky-deep'),
  };

  const scene = new THREE.Scene();
  scene.background = colors.black;
  scene.fog = new THREE.Fog(colors.black, 10, 20);
  scene.environment = makeStudioReflections(renderer, colors);
  scene.environmentIntensity = 0.8;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);

  const metals = makeMetals(colors);
  const coreLight = addLights(scene, colors);
  addWall(scene, metals);

  const pieces = [];   // every part that flies in
  const energy = makeEnergy(colors);
  const { gear, innerRing } = addReactor(scene, metals, energy, pieces);
  const plates = addArmorPlates(scene, metals, energy, pieces);
  const halos = addHalos(scene, colors);
  const holograms = addHolograms(scene, colors);
  const swarm = addSwarm(scene, colors);
  const shock = addShockWave(scene, colors);

  // Invisible ball used to tell if the mouse is on the core
  const touchArea = new THREE.Mesh(new THREE.SphereGeometry(2.7));
  touchArea.visible = false;
  scene.add(touchArea);

  const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  let sharpness = Math.min(window.devicePixelRatio, SHARPNESS);
  let slowFrames = 0;
  let running = false;
  let lastFrame = 0;
  let time = 0;
  let pulseClock = 0;   // seconds since the last pulse started

  // ---------- One frame of the movie ----------
  function draw(now) {
    if (!running) return;
    requestAnimationFrame(draw);
    if (lastFrame && now - lastFrame < FRAME_GAP) return;
    const realPassed = lastFrame ? now - lastFrame : 16;
    lastFrame = now;
    if (lessMotion.matches) {
      time = 8;         // show the finished core, standing still
      pulseClock = PULSE_TIME;
    } else {
      const passed = Math.min(realPassed, 50) / 1000;
      time += passed;
      if (time > POWER_ON) pulseClock += passed;
    }

    // On a slow computer, draw with less detail so it stays smooth
    slowFrames = realPassed > 20 && realPassed < 500 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 20 && sharpness > 0.5) {
      sharpness *= 0.8;
      slowFrames = 0;
    }

    if (pulseClock > PULSE_TIME + SECONDS_BETWEEN_PULSES) startPulse();
    const pulse = Math.min(pulseClock / PULSE_TIME, 1);
    const open = smooth(pulse / 0.22) * (1 - smooth((pulse - 0.5) / 0.4));

    // Power: a quick flicker, a flash, then a steady hum
    const since = time - POWER_ON;
    const flicker = since < 0.35 ? (Math.sin(since * 70) > 0 ? 0.7 : 0.15) : 1;
    const flash = Math.exp(-(((since - 0.42) / 0.16) ** 2)) * 0.9;
    const hum = 1 + 0.035 * Math.sin(time * 5) + 0.02 * Math.sin(time * 13);
    const power = since < 0 ? 0 : (flicker * hum + flash + open * 0.45) * GLOW;

    pieces.forEach((piece) => flyIn(piece, time));
    plates.forEach((plate) => {
      const { x, y } = plate.outward;
      plate.part.position.x += x * open * 0.3;
      plate.part.position.y += y * open * 0.3;
      plate.part.position.z += open * 0.28;
    });

    const turning = Math.max(0, since) * SPIN_SPEED;
    gear.rotation.z = turning * 0.35;
    innerRing.rotation.z = -turning * 0.6;

    energy.power.value = power;
    coreLight.intensity = 26 * power;
    halos.forEach(({ sprite, strength }) => { sprite.material.opacity = Math.min(1, strength * power); });
    holograms.forEach((hologram, number) => {
      const arrive = smooth((since - 0.5 - number * 0.25) / 0.9);
      hologram.material.uniforms.time.value = turning;
      hologram.material.uniforms.strength.value = arrive * HOLOGRAM;
      hologram.scale.setScalar(0.6 + arrive * 0.4 + open * 0.05);
    });
    swarm.uniforms.time.value = time;
    swarm.uniforms.strength.value = smooth((since - 0.4) / 1.5);
    shock.scale.setScalar(1.5 + pulse * 6);
    shock.material.opacity = since > 0 && pulse < 1 ? (1 - pulse) ** 2 * smooth(pulse / 0.15) * 0.8 : 0;

    moveCamera(lessMotion.matches ? 1 : smooth(time / 3.4), time);
    fitScreen();
    renderer.render(scene, camera);
  }

  function startPulse() {
    if (pulseClock < PULSE_TIME) return;
    pulseClock = 0;
  }

  // Starts close and from the side, then swings around to the front
  function moveCamera(arrived, now) {
    look.lerp(pointer, 0.05);
    const free = canvas.clientHeight ? wordsSpace() / canvas.clientHeight : 0.2;
    const distance = THREE.MathUtils.lerp(0.72, 1, arrived) * 14.2 * Math.max(0.9 / (1 - free), 0.95 / camera.aspect);
    const side = THREE.MathUtils.lerp(-0.85, -0.3 + Math.sin(now * 0.3) * 0.12, arrived) + look.x * 0.28;
    const up = THREE.MathUtils.lerp(-0.12, 0.16, arrived) + look.y * 0.16;
    camera.position.set(
      Math.sin(side) * Math.cos(up) * distance,
      Math.sin(up) * distance,
      Math.cos(side) * Math.cos(up) * distance,
    );
    camera.lookAt(0, 0, 0.2);
    scene.fog.near = distance + 1;   // the far ends of the wall fade to black
    scene.fog.far = distance + 8;
  }

  // Room kept free at the bottom for the words
  function wordsSpace() {
    return canvas.clientHeight <= 520 ? 70 : 140;
  }

  function fitScreen() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    if (canvas.width !== Math.floor(width * sharpness) || canvas.height !== Math.floor(height * sharpness)) {
      renderer.setPixelRatio(sharpness);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.setViewOffset(width, height, 0, wordsSpace() / 2, width, height); // moves the picture up a bit
      swarm.uniforms.dotSize.value = height * sharpness * 0.05;
    }
  }

  // ---------- Mouse and touch ----------
  const ray = new THREE.Raycaster();
  function isOnCore(event) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    ), camera);
    return ray.intersectObject(touchArea).length > 0;
  }
  canvas.addEventListener('pointermove', (event) => {
    pointer.set((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
    canvas.style.cursor = isOnCore(event) ? 'pointer' : '';
  });
  canvas.addEventListener('click', (event) => {
    if (!lessMotion.matches && isOnCore(event)) startPulse();
  });

  // Get everything ready now, so the page opens without a pause
  // (done in the background, in small steps, so nothing freezes)
  moveCamera(0, 0);
  const ready = renderer.compileAsync(scene, camera).then(() => {
    if (running) return;
    fitScreen();
    renderer.render(scene, camera);
  });
  let wanted = false;

  return {
    ready,
    start() {
      if (wanted) return;
      wanted = true;
      ready.then(() => {
        if (!wanted || running) return;
        running = true;
        time = 0;
        lastFrame = 0;
        pulseClock = PULSE_TIME;
        requestAnimationFrame(draw);
      });
    },
    stop() {
      wanted = false;
      running = false;
    },
  };
}

// ==================== THE THINGS IN THE SCENE ====================

// All metals are the same type with different settings, because every new type makes the page load slower
function makeMetals(colors) {
  return {
    steel: new THREE.MeshStandardMaterial({ color: 0xb4c0ca, roughness: 0.26, metalness: 1, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: 0x323c46, roughness: 0.32, metalness: 0.9, side: THREE.DoubleSide }),
    blue: new THREE.MeshStandardMaterial({ color: colors.sky.clone().multiplyScalar(0.6), roughness: 0.22, metalness: 0.85, side: THREE.DoubleSide }),
    copper: new THREE.MeshStandardMaterial({ color: 0xc98a5a, roughness: 0.3, metalness: 1, side: THREE.DoubleSide }),
    wall: new THREE.MeshStandardMaterial({ color: 0x12171c, roughness: 0.46, metalness: 0.75, bumpMap: drawWallPanels(), bumpScale: 6 }),
  };
}

// The glowing parts all share one power level
function makeEnergy(colors) {
  const power = { value: 0 };
  const make = (heat) => new THREE.ShaderMaterial({
    uniforms: { power, heat: { value: heat }, sky: { value: colors.sky }, shine: { value: colors.shine } },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 facing, eye;
      void main() {
        vec4 spot = modelViewMatrix * vec4(position, 1.0);
        facing = normalize(normalMatrix * normal);
        eye = normalize(-spot.xyz);
        gl_Position = projectionMatrix * spot;
      }`,
    fragmentShader: `
      uniform float power, heat;
      uniform vec3 sky, shine;
      varying vec3 facing, eye;
      void main() {
        float middle = pow(abs(dot(normalize(facing), normalize(eye))), 1.5);
        vec3 color = mix(sky * 0.75, shine, middle * heat) * power + sky * 0.03;
        gl_FragColor = vec4(min(color, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return { power, hot: make(0.85), lens: make(0.6), soft: make(0.25) };
}

function addLights(scene, colors) {
  const lamp = new THREE.SpotLight(0xffffff, 420, 0, 0.5, 0.9);
  lamp.position.set(-6, 7, 8);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.camera.near = 4;
  lamp.shadow.camera.far = 22;
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.03;
  scene.add(lamp, lamp.target);

  const side = new THREE.SpotLight(colors.sky, 160, 0, 0.6, 1);
  side.position.set(8, -3, 5);
  scene.add(side, side.target);

  const core = new THREE.PointLight(colors.sky, 0, 14, 1.6);
  core.position.set(0, 0, 1.7);
  scene.add(core);
  return core;
}

function addWall(scene, metals) {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), metals.wall);
  wall.position.z = -0.75;
  wall.receiveShadow = true;
  scene.add(wall);
}

function addReactor(scene, metals, energy, pieces) {
  // Deep metal dish at the back
  const dish = spin([[0, -0.62], [1.1, -0.6], [1.8, -0.5], [2.0, -0.2], [2.04, 0.08], [2.1, 0.14], [2.18, 0.14], [2.24, 0.06], [2.26, -0.74]], metals.dark);
  addPiece(scene, pieces, dish, { delay: 0, from: [0, 0, 5], spin: 1.5 });

  // Glowing energy ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.17, 24, 160), energy.hot);
  addPiece(scene, pieces, ring, { delay: 0.25, from: [0, 0, 6], spin: -2 });

  // Coils: copper wire and a metal clamp wrapped around the energy ring
  const wire = new THREE.TorusGeometry(0.225, 0.021, 8, 28);
  const clamp = ringPiece(1.26, 1.9, 0.13, 0.08, 0.025);
  const bridge = ringPiece(1.76, 2.0, 0.3, 0.12, 0.03);
  const bolt = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6);
  for (let i = 0; i < COILS; i++) {
    const coil = new THREE.Group();
    for (let w = -4; w <= 4; w++) {
      if (Math.abs(w) < 2) continue;
      const turn = w * 0.034;
      const loop = new THREE.Mesh(wire, metals.copper);
      loop.position.set(Math.cos(turn) * 1.55, Math.sin(turn) * 1.55, 0);
      loop.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.sin(turn), Math.cos(turn), 0));
      coil.add(loop);
    }
    const top = new THREE.Mesh(clamp, metals.steel);
    top.position.z = 0.22;
    const base = new THREE.Mesh(bridge, metals.dark);
    base.position.z = 0.12;
    const screw = new THREE.Mesh(bolt, metals.steel);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(1.8, 0, 0.35);
    coil.add(top, base, screw);
    const angle = (i / COILS) * FULL_TURN;
    coil.rotation.z = angle;
    addPiece(scene, pieces, coil, {
      delay: 0.45 + i * 0.07,
      from: [Math.cos(angle) * 4.5, Math.sin(angle) * 4.5, 3.5],
      spin: 1.2,
    });
  }

  // Toothed wheel that turns
  const gear = new THREE.Group();
  const wheel = new THREE.Mesh(gearShape(1.02, 1.2, 36, 0.12), metals.steel);
  wheel.position.z = -0.02;
  gear.add(wheel);
  for (let i = 0; i < 18; i++) {
    const light = new THREE.Mesh(ringPiece(1.06, 1.1, 0.16, 0.01, 0.002), energy.soft);
    light.rotation.z = (i / 18) * FULL_TURN;
    light.position.z = 0.13;
    gear.add(light);
  }
  addPiece(scene, pieces, gear, { delay: 1.0, from: [0, 0, 6], spin: 0 });

  // Inner ring with six arms, turning the other way
  const innerRing = new THREE.Group();
  innerRing.add(spin([[0.74, 0.1], [0.76, 0.24], [0.8, 0.28], [0.86, 0.28], [0.92, 0.2], [0.94, 0.0]], metals.dark));
  for (let i = 0; i < 6; i++) {
    const arm = new THREE.Mesh(ringPiece(0.62, 1.0, 0.2, 0.07, 0.025), i % 2 ? metals.steel : metals.blue);
    arm.rotation.z = (i / 6) * FULL_TURN;
    arm.position.z = 0.27;
    innerRing.add(arm);
  }
  addPiece(scene, pieces, innerRing, { delay: 1.2, from: [0, 0, 6.5], spin: 0 });

  // The core: a glowing lens under a glass dome
  const core = new THREE.Group();
  core.add(spin([[0.56, 0.1], [0.58, 0.34], [0.62, 0.38], [0.67, 0.36], [0.7, 0.1]], metals.steel));
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.57, 48, 24), energy.lens);
  lens.scale.z = 0.35;
  lens.position.z = 0.2;
  core.add(lens);
  for (const size of [0.2, 0.36, 0.5]) {
    const line = new THREE.Mesh(new THREE.TorusGeometry(size, 0.012, 8, 80), metals.dark);
    line.position.z = 0.2 + 0.2 * Math.sqrt(1 - (size / 0.57) ** 2) + 0.01;
    core.add(line);
  }
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 48, 24, 0, FULL_TURN, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0.03, metalness: 0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
  );
  glass.rotation.x = Math.PI / 2;
  glass.scale.y = 0.5;
  glass.position.z = 0.32;
  core.add(glass);
  addPiece(scene, pieces, core, { delay: 1.45, from: [0, 0, 7], spin: 3 });
  glass.castShadow = false;

  return { gear, innerRing };
}

function addArmorPlates(scene, metals, energy, pieces) {
  const plates = [];
  const slice = FULL_TURN / PLATES;
  for (let i = 0; i < PLATES; i++) {
    const angle = Math.PI / 2 + i * slice;
    const outward = new THREE.Vector2(Math.cos(angle), Math.sin(angle));

    const plate = new THREE.Group();
    const body = new THREE.Mesh(ringPiece(2.3, 2.95, slice - 0.07, 0.16, 0.06), metals.dark);
    const cover = new THREE.Mesh(ringPiece(2.42, 2.8, slice * 0.56, 0.08, 0.04), metals.blue);
    cover.position.z = 0.24;
    const strip = new THREE.Mesh(ringPiece(2.36, 2.385, slice * 0.8, 0.012, 0.003), energy.soft);
    strip.position.z = 0.225;
    plate.add(body, cover, strip);
    for (const side of [-1, 1]) {
      const turn = side * slice * 0.38;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 6), metals.steel);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(Math.cos(turn) * 2.64, Math.sin(turn) * 2.64, 0.25);
      plate.add(bolt);
    }
    plate.rotation.z = angle;
    plate.position.z = -0.2;
    addPiece(scene, pieces, plate, {
      delay: 1.15 + i * 0.13,
      from: [outward.x * 6, outward.y * 6, 4],
      spin: 0.9,
    });
    plates.push({ part: plate, outward });
  }
  return plates;
}

// Remembers where a piece belongs and where it flies in from
function addPiece(scene, pieces, part, { delay, from, spin }) {
  part.traverse((mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; });
  scene.add(part);
  pieces.push({ part, delay, from, spin, home: part.position.clone(), angle: part.rotation.z });
}

function flyIn({ part, delay, from, spin, home, angle }, time) {
  const amount = THREE.MathUtils.clamp((time - delay) / 0.85, 0, 1);
  const away = (1 - amount) ** 3;
  const knock = amount === 1 ? Math.exp(-(time - delay - 0.85) * 14) * 0.05 : 0; // a small shake when it locks
  part.visible = time >= delay;
  part.position.set(home.x + from[0] * away, home.y + from[1] * away, home.z + from[2] * away - knock);
  part.rotation.set(spin * away * 0.6, spin * away * 0.4, angle + spin * away);
}

// Soft glow around the bright parts
function addHalos(scene, colors) {
  const make = (picture, color, size, strength, z) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: picture, color, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    }));
    sprite.scale.setScalar(size);
    sprite.position.z = z;
    scene.add(sprite);
    return { sprite, strength };
  };
  return [
    make(softDot(), colors.sky, 3, 0.32, 0.5),
    make(softDot(), colors.deep, 9, 0.28, 0.3),
  ];
}

// Thin rings of light floating in front of the core
function addHolograms(scene, colors) {
  return [0, 1].map((layer) => {
    const hologram = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 9),
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, strength: { value: 0 }, layer: { value: layer }, color: { value: colors.sky } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 spot;
          void main() {
            spot = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float time, strength, layer;
          uniform vec3 color;
          varying vec2 spot;
          float circle(float r, float at, float width) {
            float soft = fwidth(r);
            return 1.0 - smoothstep(width, width + soft * 1.5, abs(r - at));
          }
          // 1 inside the lit part of each slice of the ring, 0 in the gaps
          float dash(float angle, float slices, float lit) {
            return step(fract(angle / 6.28318 * slices), lit);
          }
          void main() {
            float r = length(spot);
            float a = atan(spot.y, spot.x) + 3.14159;
            float light = 0.0;
            if (layer < 0.5) {
              light += circle(r, 3.25, 0.008) * 0.6;
              light += circle(r, 3.4, 0.05) * dash(a + time * 0.12, 120.0, 0.22) * 0.7;
              light += circle(r, 3.62, 0.022) * dash(a - time * 0.3, 3.0, 0.62);
            } else {
              light += circle(r, 2.05, 0.007) * dash(a + time * 0.5, 4.0, 0.8) * 0.8;
              light += circle(r, 2.18, 0.03) * dash(a - time * 0.7, 2.0, 0.22);
              light += circle(r, 2.75, 0.03) * dash(a + time * 0.2, 72.0, 0.2) * 0.6;
              // A scanning sweep, like radar
              float sweep = pow(fract((a + time * 1.1) / 6.28318), 10.0);
              light += sweep * step(2.05, r) * step(r, 2.75) * 0.1;
            }
            gl_FragColor = vec4(color * light * strength, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    hologram.position.z = layer ? 1.35 : 0.7;
    scene.add(hologram);
    return hologram;
  });
}

// Little lights that spiral into the core
function addSwarm(scene, colors) {
  const seeds = new Float32Array(LIGHTS_PULLED_IN * 4).map(() => Math.random());
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LIGHTS_PULLED_IN * 3), 3));
  shape.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const uniforms = {
    time: { value: 0 }, strength: { value: 0 }, dotSize: { value: 40 },
    sky: { value: colors.sky }, shine: { value: colors.shine },
  };
  const swarm = new THREE.Points(shape, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 seed;
      uniform float time, strength, dotSize;
      varying float bright;
      void main() {
        float life = fract(seed.x + time * (0.07 + seed.y * 0.1));
        float pull = life * life;
        float r = mix(4.0 + seed.z * 4.0, 0.45, pull);
        float turn = seed.w * 6.28318 + pull * 3.2;
        vec3 place = vec3(cos(turn) * r, sin(turn) * r, mix(0.6 + seed.y * 3.0, 0.6, pull));
        bright = smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.93, 1.0, life)) * strength * (0.25 + seed.z * 0.75);
        vec4 spot = modelViewMatrix * vec4(place, 1.0);
        gl_PointSize = dotSize * (0.5 + seed.y) / -spot.z;
        gl_Position = projectionMatrix * spot;
      }`,
    fragmentShader: `
      uniform vec3 sky, shine;
      varying float bright;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float dot = pow(max(0.0, 1.0 - d), 2.0);
        gl_FragColor = vec4(mix(sky, shine, dot) * dot * bright, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  swarm.frustumCulled = false;
  scene.add(swarm);
  return { uniforms };
}

// The ring of light that rolls over the wall on every pulse
function addShockWave(scene, colors) {
  const shock = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({
    map: softRing(), color: colors.sky, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  shock.position.z = -0.7;
  scene.add(shock);
  return shock;
}

// ==================== SMALL HELPERS ====================

// Spins an outline (distance from middle, height) into a round metal part facing the camera
function spin(outline, material) {
  const shape = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 128);
  shape.rotateX(Math.PI / 2);
  return new THREE.Mesh(shape, material);
}

// A thick slice of a ring with rounded edges
function ringPiece(inner, outer, angle, thickness, edge) {
  const half = angle / 2;
  const outline = new THREE.Shape();
  outline.absarc(0, 0, outer - edge, -half + edge / outer, half - edge / outer, false);
  outline.absarc(0, 0, inner + edge, half - edge / inner, -half + edge / inner, true);
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelSize: edge, bevelThickness: edge, bevelSegments: 4, curveSegments: 28 });
}

function gearShape(inner, outer, teeth, thickness) {
  const outline = new THREE.Shape();
  outline.moveTo(outer - 0.07, 0);
  for (let i = 0; i < teeth; i++) {
    const at = (part) => ((i + part) / teeth) * FULL_TURN;
    for (const [part, r] of [[0.4, outer - 0.07], [0.5, outer], [0.9, outer], [1, outer - 0.07]]) {
      outline.lineTo(Math.cos(at(part)) * r, Math.sin(at(part)) * r);
    }
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, FULL_TURN, true);
  outline.holes.push(hole);
  return new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 96 });
}

// Photo-studio lamps that show up as reflections on the metal
function makeStudioReflections(renderer, colors) {
  const studio = new THREE.Scene();
  const lamp = (color, strength, width, height, x, y, z) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  lamp(0xffffff, 6, 7, 1.4, -2, 7, 4);
  lamp(0xffffff, 3, 1.2, 7, -8, 1, 4);
  lamp(colors.sky, 6, 1.6, 8, 8, 0, 3);
  lamp(colors.deep, 3, 8, 1.2, 1, -7, 4);
  lamp(0xffffff, 0.7, 3, 3, 3, 3, 9);
  const maker = new THREE.PMREMGenerator(renderer);
  const result = maker.fromScene(studio, 0.03).texture;
  maker.dispose();
  return result;
}

function newPaper(size) {
  const paper = document.createElement('canvas');
  paper.width = paper.height = size;
  return [paper, paper.getContext('2d')];
}

// Grooves and screws in the metal wall: light parts stick out, dark lines are cut in
function drawWallPanels() {
  const size = 2048;
  const [paper, pen] = newPaper(size);
  pen.fillStyle = '#bbb';
  pen.fillRect(0, 0, size, size);
  pen.translate(size / 2, size / 2);
  const unit = size / 26;
  pen.strokeStyle = '#000';
  pen.lineWidth = 6;
  for (const r of [3.7, 5.6, 8.4, 11.5]) {
    pen.beginPath();
    pen.arc(0, 0, r * unit, 0, FULL_TURN);
    pen.stroke();
  }
  [[3.7, 5.6, 10, 0], [5.6, 8.4, 10, 0.5], [8.4, 11.5, 20, 0], [11.5, 18, 20, 0.5]].forEach(([from, to, count, shift]) => {
    for (let i = 0; i < count; i++) {
      const angle = ((i + shift) / count) * FULL_TURN + Math.PI / 2;
      const line = (r) => [Math.cos(angle) * r * unit, Math.sin(angle) * r * unit];
      pen.beginPath();
      pen.moveTo(...line(from));
      pen.lineTo(...line(to));
      pen.stroke();
      for (const side of [-1, 1]) {
        const near = angle + (side * 0.28) / from;
        pen.fillStyle = '#333';
        pen.beginPath();
        pen.arc(Math.cos(near) * (from + 0.3) * unit, Math.sin(near) * (from + 0.3) * unit, 7, 0, FULL_TURN);
        pen.fill();
      }
    }
  });
  const texture = new THREE.CanvasTexture(paper);
  texture.anisotropy = 8;
  return texture;
}

function softDot() {
  const [paper, pen] = newPaper(256);
  const fade = pen.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 12; i++) fade.addColorStop(i / 12, `rgb(255 255 255 / ${(1 - i / 12) ** 2.4})`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(paper);
}

function softRing() {
  const [paper, pen] = newPaper(512);
  const fade = pen.createRadialGradient(256, 256, 0, 256, 256, 256);
  [[0, 0], [0.7, 0], [0.86, 0.25], [0.93, 1], [0.97, 0.2], [1, 0]].forEach(([at, amount]) => {
    fade.addColorStop(at, `rgb(255 255 255 / ${amount})`);
  });
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 512, 512);
  return new THREE.CanvasTexture(paper);
}

function readColor(name) {
  return new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(name).trim());
}

const smooth = (amount) => THREE.MathUtils.smootherstep(amount, 0, 1);
