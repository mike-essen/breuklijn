import RAPIER from '@dimforge/rapier3d-compat';
import * as T from 'three';
import { generate } from './buildings.js';
import { world } from './render.js';
import { createCity } from './structure.js';
import { makeEffects } from './effects.js';
import { makeTool } from './tool.js';
import { addStreets } from './streets.js';

const $ = (id) => document.getElementById(id);
const v = () => new T.Vector3(),
  clamp = T.MathUtils.clamp;
const view = $('view'),
  R = [2.4, 5.6, 10, 16];
function icon(index) {
  // Concentric shock lines and fragments scaled to match the four pulse settings.
  let inner = '<circle r="3.5" fill="currentColor"/>';
  for (let i = 0; i <= index; i++) {
    let a = 7 + i * 3.35;
    inner +=
      '<circle r="' +
      a +
      '" fill="none" stroke="currentColor" stroke-width="' +
      (i === 0 ? 2.1 : 1.55) +
      '" ' +
      (i >= 2 ? 'stroke-dasharray="' + a * 0.57 + ' ' + a * 0.215 + '" transform="rotate(12)"' : '') +
      '/>';
  }
  for (let i = 0; i < 8; i++) {
    let start = 10.4 + 3.45 * index,
      tip = start + (i % 2 ? 2.4 : 3.95);
    inner +=
      '<path d="M0 -' +
      start +
      ' V-' +
      tip +
      '" transform="rotate(' +
      45 * i +
      ')" stroke-linecap="round" stroke="currentColor" stroke-width="1.85"/>';
  }
  return '<svg viewBox="-25 -25 50 50">' + inner + '</svg>';
}
function start() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 1, 0.095, 920);
  camera.rotation.order = 'YXZ';
  const renderer = new T.WebGLRenderer({
    canvas: view,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const focus = world(scene),
    hand = makeTool(),
    fx = makeEffects(scene, camera);
  const street = addStreets(scene, generate(429), 314);
  let paused = false,
    level = 1,
    slow = false,
    muted = false,
    quality = 1,
    vibration = true;
  let pitch = 0,
    yaw = 0,
    shake = 0,
    frameTime = 0,
    toastTimer,
    delay = 0,
    elapsed = 0;
  let shadow = true,
    lastShadow = 0,
    redraw = true,
    sensitivity = 1,
    look = null;
  const touchScreen = matchMedia('(pointer: coarse)').matches;
  let mode;
  function setMode(next) {
    mode = next;
    view.dataset.lookMode = next;
    const aiming = ['request', 'locked', 'fallback'].includes(mode);
    document.body.classList.toggle('aiming', aiming);
    $('hud').inert = paused || aiming;
    $('start').hidden = mode !== 'start';
  }
  setMode(touchScreen ? 'touch' : 'start');
  const edge = new T.Vector2();
  const pos = v(),
    velocity = v(),
    keys = new Set(),
    pad = new T.Vector2(),
    move = v(),
    right = v();
  const target = $('target'),
    gain = $('gain'),
    buttons = [];
  function toast(s) {
    $('toast').textContent = s;
    $('toast').style.opacity = 1;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').style.opacity = 0), 1700);
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    camera.aspect = w / h;
    camera.fov = 65 + Math.max(0, 1 - camera.aspect) * 26;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      quality
        ? Math.min(window.devicePixelRatio, 1.66, Math.sqrt(3276800 / (w * h)))
        : Math.min(1, Math.sqrt(1260000 / (w * h))),
    );
    renderer.setSize(w, h, false);
    shadow = redraw = true;
  }
  function home(park = false) {
    const narrow = camera.aspect < 0.7;
    if (park) pos.set(18, 20, 63);
    else if (narrow) pos.set(-60, 60, 381);
    else pos.set(-30, 60, 359);
    velocity.set(0, 0, 0);
    camera.position.copy(pos);
    if (park) camera.lookAt(1, 22.4, 0);
    else camera.lookAt(narrow ? 13 : 6, 70, 208);
    pitch = camera.rotation.x;
    yaw = camera.rotation.y;
    shake = 0;
    shadow = true;
  }
  resize();
  home();
  addEventListener('resize', resize);
  const flash = new T.PointLight(0xff9a51, 0, 40, 1.75);
  scene.add(flash);
  function signal(event, p, value) {
    let d = camera.position.distanceTo(p);
    if (event === 'blast') {
      shake = Math.max(shake, Math.min(0.33, (value * 0.014 * 67) / (27 + d)));
      flash.position.copy(p).lerp(camera.position, Math.min(0.5, 2 / (d + 0.01)));
      flash.intensity = 55 * value;
      flash.distance = 7 + value * 2.7;
    } else if (event === 'impact') shake = Math.max(shake, Math.min(0.125, (value * 0.076 * 50) / (25 + d)));
    else if (event === 'collapse' && value > 50) shake = Math.max(shake, (0.065 * 55) / (20 + d));
  }
  const city = createCity(scene, fx, street, signal);
  function choose(i) {
    level = (i + 4) % 4;
    hand.setLevel(level);
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', j === level));
    [...$('menuLevels').children].forEach((b, j) => b.setAttribute('aria-pressed', j === level));
  }
  ['Klein', 'Middel', 'Groot', 'Mega'].forEach((s, i) => {
    const b = document.createElement('button');
    b.title = s + ' (' + (i + 1) + ')';
    b.innerHTML = '<b>' + (i + 1) + '</b>' + icon(i) + '<span>' + s + '</span>';
    b.onclick = () => {
      choose(i);
      b.blur();
    };
    $('levels').appendChild(b);
    buttons.push(b);
    const option = document.createElement('button');
    option.textContent = s;
    option.onclick = () => choose(i);
    $('menuLevels').appendChild(option);
  });
  choose(level);
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 96;
  const g = glowCanvas.getContext('2d'),
    grad = g.createRadialGradient(48, 48, 1, 48, 48, 48);
  for (let [s, c] of [
    [0, '#fff'],
    [0.15, '#edffff'],
    [0.34, '#43e4ffb9'],
    [1, '#08c0ff00'],
  ])
    grad.addColorStop(s, c);
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  const sprite = new T.SpriteMaterial({
    map: new T.CanvasTexture(glowCanvas),
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const pulse = new T.Group();
  for (let i = 0; i < 10; i++) pulse.add(new T.Sprite(sprite));
  pulse.visible = false;
  scene.add(pulse);
  const ray = new T.Raycaster(),
    ndc = new T.Vector2();
  let shot = null;
  function fire() {
    if (paused || delay > 0) return;
    fx.unlock();
    if (shot) arrive();
    camera.updateMatrixWorld();
    // Every input uses the exact center of the camera's projection.
    ray.setFromCamera(ndc, camera);
    const hit = city.trace(ray.ray);
    let distance = hit ? ray.ray.origin.distanceTo(hit.p) : 250;
    const startPos = v()
      .set(0.39, -0.39, 0.1)
      .unproject(camera)
      .sub(camera.position)
      .normalize()
      .multiplyScalar(1.33)
      .add(camera.position);
    const end = hit ? hit.p : ray.ray.at(distance, v());
    shot = {
      from: startPos,
      to: end,
      dir: ray.ray.direction.clone(),
      hit,
      r: R[level],
      age: 0,
      duration: clamp(distance * 0.0015, 0.04, 0.16),
    };
    delay = 0.185 + level * 0.045;
    hand.fire();
    pulse.visible = true;
    target.classList.remove('shot');
    void target.offsetWidth;
    target.classList.add('shot');
  }
  function arrive() {
    if (shot.hit) {
      const was = city.stats.lost;
      city.blast(shot.hit, shot.r, shot.dir);
      const lost = city.stats.lost - was;
      if (lost > 0) {
        gain.innerHTML =
          '<svg viewBox="0 0 20 20" fill="#ffad63"><path d="m1 5 9-5 9 5-9 5Z M1 7l8 5v8l-8-5Z M19 7l-8 5v8l8-5Z"/></svg>+' +
          lost;
        gain.getAnimations().forEach((a) => a.cancel());
        gain.animate(
          [
            { opacity: 0, translate: '0px 4px' },
            { opacity: 1, translate: '0px -2px', offset: 0.12 },
            { opacity: 1, translate: '0px -7px', offset: 0.55 },
            { opacity: 0, translate: '0px -22px' },
          ],
          { duration: 900 },
        );
      }
    }
    shot = null;
    pulse.visible = false;
  }
  function runningPulse(dt) {
    if (!shot) return;
    shot.age += dt;
    const f = shot.age / shot.duration;
    if (f >= 1) {
      arrive();
      return;
    }
    for (let i = 0; i < 10; i++) {
      let t = Math.max(0, f - i * 0.009);
      let s = (0.23 + shot.r * 0.032 + t * 1.1) * (1 - i * 0.085);
      pulse.children[i].position.lerpVectors(shot.from, shot.to, t);
      pulse.children[i].scale.setScalar(s);
    }
  }
  function toggleSlow() {
    slow = !slow;
    $('slow').setAttribute('aria-pressed', slow);
    $('slow').querySelector('span').textContent = slow ? '0,2×' : '1×';
    $('slow').title = slow ? 'Normale snelheid (T)' : 'Vertraag de tijd (T)';
    settings();
  }
  function toggleMute() {
    muted = !muted;
    fx.mute(muted);
    $('sound').setAttribute('aria-pressed', !muted);
    settings();
  }
  function clearKeys() {
    keys.clear();
    edge.set(0, 0);
    look = null;
    pad.set(0, 0);
    $('pad').firstElementChild.style.transform = '';
    velocity.setScalar(0);
  }
  function settings() {
    $('menuSound').textContent = 'Geluid ' + (muted ? 'uit' : 'aan');
    $('menuSound').setAttribute('aria-pressed', !muted);
    $('menuSlow').textContent = 'Tijd ' + (slow ? '0,2×' : '1×');
    $('menuSlow').setAttribute('aria-pressed', slow);
    $('menuFull').textContent = document.fullscreenElement ? 'Klein scherm' : 'Volledig scherm';
    $('shake').innerText = 'Trilling ' + (vibration ? 'aan' : 'uit');
    $('shake').setAttribute('aria-pressed', vibration);
    $('quality').innerText = quality ? 'Beeld · Hoog' : 'Beeld · Licht';
  }
  function pause(value) {
    paused = value;
    clearKeys();
    if (value) {
      setMode('paused');
      if (document.pointerLockElement === view) document.exitPointerLock();
    }
    $('overlay').hidden = !value;
    $('score').innerText =
      city.stats.lost.toLocaleString('nl-NL') +
      (city.stats.lost === 1 ? ' blok los  ·  ' : ' blokken los  ·  ') +
      city.stats.demolished +
      ' van ' +
      city.map.size +
      ' gebouwen verwoest';
    settings();
    if (value) {
      $('resume').focus({ preventScroll: true });
      $('toast').style.opacity = 0;
    } else {
      frameTime = performance.now();
      $('resume').blur();
      if (touchScreen) setMode('touch');
      else captureMouse();
    }
  }
  function restore() {
    pulse.visible = false;
    shot = null;
    flash.intensity = delay = 0;
    gain.getAnimations().forEach((a) => a.cancel());
    gain.textContent = '';
    clearKeys();
    city.reset();
    home();
    pause(false);
    toast('Havenstad is hersteld');
  }
  $('slow').onclick = $('menuSlow').onclick = toggleSlow;
  $('sensitivity').oninput = (e) => {
    sensitivity = +e.target.value / 100;
    $('sensValue').textContent = e.target.value + '%';
  };
  $('sound').onclick = $('menuSound').onclick = toggleMute;
  $('pause').onclick = () => pause(true);
  $('resume').onclick = () => pause(false);
  $('reset').onclick = restore;
  $('goQuay').onclick = () => {
    home();
    pause(false);
  };
  $('goPark').onclick = () => {
    home(true);
    pause(false);
  };
  $('shake').onclick = () => {
    vibration = !vibration;
    settings();
  };
  $('quality').onclick = () => {
    quality = 1 - quality;
    settings();
    resize();
  };
  if (!document.fullscreenEnabled) $('full').hidden = $('menuFull').hidden = true;
  document.addEventListener('fullscreenchange', settings);
  $('full').onclick = $('menuFull').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('Volledig scherm is niet beschikbaar');
    }
  };
  // A browser requires a user gesture before mouse capture. The initiating
  // click only starts play. Leaving pointer lock always returns to the menu.
  function captureMouse() {
    if (paused || mode === 'request' || mode === 'locked') return;
    fx.unlock();
    setMode('request');
    if (document.pointerLockElement === view) {
      setMode('locked');
      return;
    }
    try {
      if (!view.requestPointerLock) return fallbackMouse();
      view.requestPointerLock()?.catch(fallbackMouse);
    } catch {
      fallbackMouse();
    }
  }
  function fallbackMouse() {
    if (mode !== 'request' || paused) return;
    setMode('fallback');
    toast('Beweeg je muis naar de rand om verder te draaien');
  }
  $('start').onclick = captureMouse;
  document.addEventListener('pointerlockerror', fallbackMouse);
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === view) {
      if (paused) return document.exitPointerLock();
      setMode('locked');
      edge.set(0, 0);
    } else if (mode === 'locked') pause(true);
  });
  function rotate(dx, dy) {
    const nextPitch = clamp(pitch - dy, -1.55, 1.55);
    // Apply input immediately so a click between frames still uses the
    // latest aim. Preserve any vibration from the currently displayed frame.
    camera.rotation.x += nextPitch - pitch;
    camera.rotation.y -= dx;
    yaw -= dx;
    pitch = nextPitch;
  }
  function moveCamera(dt) {
    const key = (s) => Number(keys.has(s));
    const a = key('ArrowRight') - key('ArrowLeft'),
      b = key('ArrowDown') - key('ArrowUp');
    if (a || b) rotate(dt * a * 1.35, dt * b * 1.35);
    if (mode === 'fallback') rotate(dt * edge.x * 1.55 * sensitivity, dt * edge.y * 1.55 * sensitivity);
    let f = key('KeyW') - key('KeyS') - pad.y,
      h = key('KeyD') - key('KeyA') + pad.x;
    const up = key('KeyE') - key('KeyQ');
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    move
      .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(f)
      .addScaledVector(right, h);
    move.y += up;
    if (move.lengthSq() > 1) move.normalize();
    move.multiplyScalar(key('ShiftLeft') || key('ShiftRight') ? 39 : 14.5);
    velocity.lerp(move, 1 - Math.exp(-dt * 12));
    pos.addScaledVector(velocity, dt);
    pos.x = clamp(pos.x, -244, 244);
    pos.z = clamp(pos.z, -244, 389);
    pos.y = clamp(pos.y, 1.65, 176);
    shake *= Math.exp(-dt * 7);
    const j = vibration ? shake : 0;
    const jitter = () => j * (Math.random() - 0.5);
    camera.position.set(pos.x + jitter(), pos.y + jitter(), pos.z + jitter());
    camera.rotation.set(pitch + jitter() * 0.14, yaw + jitter() * 0.14, jitter() * 0.072, 'YXZ');
    camera.updateMatrixWorld();
  }
  view.oncontextmenu = (e) => e.preventDefault();
  // Use mousemove rather than pointermove to support browsers that emit only
  // mouse events while locked. Never derive aim from the cursor position.
  view.addEventListener('mousemove', (e) => {
    if (paused || (mode !== 'locked' && mode !== 'fallback')) return;
    const gain = 0.00235 * sensitivity;
    rotate(e.movementX * gain, e.movementY * gain);
    if (mode === 'fallback') {
      // Continue turning at the edge for embedded browsers without pointer lock.
      const turn = (p, n) => clamp((p - n + 32) / 32, 0, 1) - clamp((32 - p) / 32, 0, 1);
      edge.set(turn(e.clientX, innerWidth), turn(e.clientY, innerHeight));
    }
  });
  view.addEventListener('mouseleave', () => edge.set(0, 0));
  view.addEventListener('mousedown', (e) => {
    if (paused || e.button !== 0) return;
    if (mode === 'start' || mode === 'touch') captureMouse();
    else if (mode === 'locked' || mode === 'fallback') fire();
  });
  view.addEventListener('pointerdown', (e) => {
    if (paused || look || e.pointerType === 'mouse') return;
    fx.unlock();
    view.setPointerCapture(e.pointerId);
    look = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0 };
    // Suppress touch-generated mouse events on hybrid devices.
    e.preventDefault();
  });
  view.addEventListener('pointermove', (e) => {
    if (paused || look?.id !== e.pointerId) return;
    const dx = e.clientX - look.x,
      dy = e.clientY - look.y;
    look.x = e.clientX;
    look.y = e.clientY;
    if ((look.d += Math.abs(dx) + Math.abs(dy)) > 9) {
      const gain = (2.55 * sensitivity) / Math.min(innerHeight, innerWidth);
      rotate(dx * gain, dy * gain);
    }
  });
  view.addEventListener('pointerup', (e) => {
    if (look?.id !== e.pointerId) return;
    if (look.d <= 9) fire();
    look = null;
  });
  view.onpointercancel = () => (look = null);
  let lastWheel = 0;
  view.addEventListener(
    'wheel',
    (e) => {
      if (paused) return;
      e.preventDefault();
      const t = performance.now();
      if (t - lastWheel > 145 && Math.abs(e.deltaY) > 1) {
        choose(level + Math.sign(e.deltaY));
        lastWheel = t;
      }
    },
    { passive: false },
  );
  const padEl = $('pad');
  function joystick(e) {
    const rec = padEl.getBoundingClientRect();
    pad.set((e.clientX - rec.left - 48) / 40, (e.clientY - rec.top - 48) / 40).clampLength(0, 1);
    padEl.firstElementChild.style.transform = 'translate(' + pad.x * 28 + 'px,' + pad.y * 28 + 'px)';
  }
  padEl.onpointerdown = (e) => {
    padEl.setPointerCapture(e.pointerId);
    joystick(e);
  };
  padEl.onpointermove = (e) => {
    if (padEl.hasPointerCapture(e.pointerId)) joystick(e);
  };
  padEl.onlostpointercapture = () => {
    pad.setScalar(0);
    padEl.firstElementChild.style.transform = '';
  };
  for (const [id, key] of [
    ['rise', 'KeyE'],
    ['fall', 'KeyQ'],
  ]) {
    $(id).onpointerdown = (e) => {
      $(id).setPointerCapture(e.pointerId);
      keys.add(key);
    };
    $(id).onlostpointercapture = () => keys.delete(key);
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (!e.repeat && (!paused || c === 'KeyP')) pause(!paused);
      return;
    }
    if (paused) return;
    if (c.startsWith('Arrow') || c === 'Space') e.preventDefault();
    keys.add(c);
    if (e.repeat) return;
    if (/^Digit[1-4]$/.test(c)) choose(+c.slice(-1) - 1);
    if (c === 'KeyT') toggleSlow();
    if (c === 'KeyM') toggleMute();
    if (c === 'KeyF') $('full').click();
    if (c === 'KeyV' || c === 'Home') {
      home();
      toast('De Kadetorens');
    }
    if (c === 'KeyC') {
      home(true);
      toast('Terug bij het park');
    }
    if (c === 'Space') {
      if (mode === 'start') captureMouse();
      else if (mode !== 'request') fire();
    }
    if (c === 'KeyR') pause(true);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => {
    if (!paused && (mode === 'locked' || mode === 'fallback')) pause(true);
    else clearKeys();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused && (mode === 'locked' || mode === 'fallback' || city.stats.shots > 0))
      pause(true);
  });
  let simTime = 0;
  function draw(time) {
    let dt = frameTime ? clamp((time - frameTime) * 0.001, 0, 0.066) : 1 / 60;
    frameTime = time;
    if (!paused) {
      elapsed += dt;
      delay = Math.max(0, delay - dt);
      const sim = dt * (slow ? 0.2 : 1);
      simTime += sim;
      moveCamera(dt);
      flash.intensity *= Math.exp(-sim * 14);
      runningPulse(sim);
      if (city.update(sim)) shadow = true;
      fx.update(sim);
      street(sim);
    }
    if (!paused || redraw) {
      const moved = focus(camera, simTime);
      if (moved || redraw || (shadow && time - lastShadow > 70)) {
        renderer.shadowMap.needsUpdate = true;
        lastShadow = time;
        shadow = false;
      }
      renderer.render(scene, camera);
      hand.render(renderer, paused ? 0 : dt, elapsed, velocity.lengthSq() > 1);
      redraw = false;
    }
    requestAnimationFrame(draw);
  }
  draw(performance.now());
  $('loading').hidden = true;
  view.addEventListener('webglcontextlost', () => {
    $('loading').hidden = false;
    $('loading').querySelector('p').textContent = 'De grafische weergave is onderbroken. Herlaad het spel.';
  });
}
async function bootstrap() {
  try {
    await RAPIER.init();
    start();
  } catch (err) {
    $('loading').querySelector('p').textContent =
      'De 3D-weergave kon niet starten. Open dit bestand in een recente browser met WebGL 2 en grafische versnelling.';
    console.error(err);
  }
}
bootstrap();
