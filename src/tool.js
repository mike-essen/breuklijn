import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Separate camera keeps the induction rings legible at any world FOV.
export function makeTool() {
  const view = new THREE.Scene(),
    lens = new THREE.PerspectiveCamera(45, 1, 0.1, 25);
  const object = new THREE.Group(),
    coil = new THREE.Group();
  view.add(object);
  object.add(coil);
  const shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.21 });
  const rubber = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.67, metalness: 0.06 });
  const led = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const orange = 0xff6415,
    ivory = 0xe3e2d9,
    seam = 0x101a22,
    metal = 0x65727c,
    steel = 0x9ca6a8,
    black = 0x24303c,
    blue = 0x00dffa,
    white = 0xe0ffff;
  const tau = Math.PI * 2;
  const stacks = new Map();
  let active = object;
  function add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, material = shell) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    g.deleteAttribute('uv');
    const arr = new Float32Array(g.attributes.position.count * 3),
      c = new THREE.Color(color);

    const pos = g.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      let shade = 1;
      if (material !== led) {
        const x = pos[i],
          y = pos[i + 1],
          z = pos[i + 2];
        if (active === object) {
          shade = 0.96 + Math.min(0.15, 0.26 * y);
          // Painted contact shadows along seams and beneath the dial.
          if (z > 1.17) {
            shade *= 0.64 + 0.35 * Math.min(1, Math.abs(z - 2.139) / 0.139);
            shade *= 0.43 + 0.57 * Math.min(1, Math.abs(z - 2.795) / 0.21);
            shade *= 0.56 + 0.44 * Math.min(1, Math.abs(z - 1.355) / 0.16);
            shade *= 0.68 + 0.32 * Math.min(1, Math.hypot(z - 2.6, y - 0.585, x + 0.2) / 0.67);
          }
        }
        shade *= 0.99 + 0.07 * Math.max(0.2, x);
      }
      arr[i] = c.r * shade;
      arr[i + 1] = c.g * shade;
      arr[i + 2] = c.b * shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (!stacks.has(active)) stacks.set(active, new Map());
    const bunch = stacks.get(active);
    if (!bunch.has(material)) bunch.set(material, []);
    bunch.get(material).push(g);
  }
  function block(c, x, y, z, w, h, d, r = 0, rx = 0, ry = 0, rz = 0, m = shell) {
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      rx,
      ry,
      rz,
      m,
    );
  }
  function disc(c, x, y, z, r, d, n = 36, mat = shell) {
    add(new THREE.CylinderGeometry(r, r, d, n), c, x, y, z, Math.PI / 2, 0, 0, mat);
  }
  function ring(c, z, r, t, material = shell, start = 0, len = tau) {
    add(new THREE.TorusGeometry(r, t, 8, Math.ceil(len * 9), len), c, 0, 0, z, 0, 0, start, material);
  }
  function bolt(x, y, z, r = 0.03) {
    disc(seam, x, y, z, r, 0.014, 12);
    disc(steel, x, y, z + 0.006, r * 0.76, 0.012, 8);
    disc(black, x, y, z + 0.011, r * 0.4, 0.009, 6);
  }
  // Bevelled segmented housings around each open ring.
  function rim(c, z, inner, outer, depth, start = 0, len = tau, b = 0.017, mat = shell) {
    const fr = -depth / 2,
      bk = depth / 2;
    const profile = [
      [inner, fr + b],
      [inner + b, fr],
      [outer - b, fr],
      [outer, fr + b],
      [outer, bk - b],
      [outer - b, bk],
      [inner + b, bk],
      [inner, bk - b],
      [inner, fr + b],
    ].map(([r, v]) => new THREE.Vector2(r, v));
    const g = new THREE.LatheGeometry(profile, Math.ceil(len * 10), start, len);
    g.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    add(g, c, 0, 0, z, 0, 0, 0, mat);
    if (len !== tau)
      for (const a of [start, start + len]) {
        block(
          c,
          (Math.cos(a) * (inner + outer)) / 2,
          (Math.sin(a) * (inner + outer)) / 2,
          z,
          outer - inner - 0.012,
          0.009,
          depth - 0.01,
          0,
          0,
          0,
          a,
          mat,
        );
      }
  }
  active = coil;
  rim(black, 0.0, 0.49, 0.665, 0.125);
  rim(steel, 0.0, 0.487, 0.511, 0.095, 0, tau, 0.007);
  rim(blue, 0.003, 0.48, 0.495, 0.061, 0, tau, 0.005, led);
  ring(white, 0.047, 0.489, 0.011, led);
  ring(blue, 0.066, 0.551, 0.016, led);
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6 + 0.19;
    rim(i % 3 === 0 ? ivory : orange, 0, 0.595, 0.701, 0.164, a + 0.03, tau / 6 - 0.06);
    const mid = a + tau / 12;
    bolt(0.648 * Math.cos(mid), 0.648 * Math.sin(mid), 0.085, 0.024);
  }
  ring(blue, 0.23, 0.523, 0.036, led);
  ring(white, 0.246, 0.541, 0.012, led);
  active = object;
  rim(black, 0.45, 0.399, 0.59, 0.19);
  ring(steel, 0.36, 0.596, 0.021);
  ring(blue, 0.447, 0.586, 0.018, led);
  ring(white, 0.539, 0.436, 0.014, led);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3 + 0.88;
    rim(ivory, 0.45, 0.527, 0.635, 0.252, a, 0.81);
    rim(orange, 0.452, 0.604, 0.642, 0.258, a + 0.43, 0.115, 0.008);
  }
  // Pulse chamber.
  disc(black, 0, 0, 0.963, 0.385, 0.74);
  ring(blue, 0.77, 0.407, 0.049, led);
  ring(white, 0.788, 0.44, 0.02, led);
  ring(metal, 0.9, 0.42, 0.055);
  ring(blue, 1.047, 0.475, 0.06, led);
  ring(white, 1.042, 0.522, 0.023, led);
  for (const s of [-1, 1]) {
    block(black, s * 0.454, -0.298, 0.944, 0.155, 0.2, 1.1, 0.045, 0, 0, s * 0.65);
    block(orange, s * 0.484, -0.314, 0.83, 0.117, 0.2, 0.64, 0.035, 0, 0, s * 0.65);
  }
  // Enclosure with chamfered trapezoidal shoulder.
  function panel(c, z, w, h, d, bevel, offset = -0.11, trim = 0.34, material = shell) {
    const x = w / 2 - bevel,
      y = h / 2 - bevel,
      t = x * trim;
    const points = [
      [-x, -y + t],
      [-x, y - t],
      [-x + t, y],
      [x - t, y],
      [x, y - t],
      [x, -y + t],
      [x - t, -y],
      [-x + t, -y],
    ];
    const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d - bevel * 2,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
    });
    add(g, c, 0, offset, z - d / 2 + bevel, 0, 0, 0, material);
  }
  panel(seam, 1.26, 1.19, 1.26, 0.26, 0.042, -0.059, 0.44, rubber);
  panel(metal, 1.37, 1.24, 1.29, 0.108, 0.022, -0.07, 0.42);
  panel(orange, 1.77, 1.405, 1.4, 0.716, 0.058, -0.121, 0.47);
  panel(seam, 2.139, 1.36, 1.37, 0.11, 0.015, -0.125, 0.43, rubber);
  panel(ivory, 2.452, 1.469, 1.47, 0.582, 0.062, -0.134, 0.4);
  panel(black, 2.96, 1.3, 1.26, 0.5, 0.065, -0.145, 0.33, rubber);
  panel(seam, 3.35, 1.2, 1.05, 0.46, 0.046, -0.25, 0.42, rubber);
  for (let i = 0; i < 3; i++) {
    block(seam, 0, 0.584, 1.62 + i * 0.142, 0.56, 0.035, 0.086, 0.016, 0, 0, 0, rubber);
    block(black, 0, 0.601, 1.64 + i * 0.142, 0.496, 0.014, 0.025);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      block(black, s * 0.704, -0.102, 1.58 + 0.135 * i, 0.036, 0.424, 0.081, 0.017, -0.29);
      block(seam, s * 0.722, -0.104, 1.58 + 0.135 * i, 0.017, 0.376, 0.052, 0.008, -0.29);
    }
    block(seam, s * 0.734, -0.132, 2.47, 0.043, 0.544, 0.273, 0.041);
    block(orange, s * 0.749, -0.132, 2.47, 0.052, 0.442, 0.166, 0.024);
  }

  // Fine markings printed on the slanted orange panel.
  const mark = new THREE.Group();
  mark.position.set(-0.537, 0.412, 1.767);
  mark.rotation.set(0, -Math.PI / 2, -Math.PI / 4, 'ZYX');
  object.add(mark);
  active = mark;
  for (let i = 0; i < 3; i++) block(0x263040, -0.096 + 0.094 * i, 0, 0, 0.063, 0.172, 0.003, 0, 0, 0, -0.37);
  for (const s of [-1, 1]) bolt(s * 0.236, s * 0.139, 0, 0.022);
  active = object;
  block(seam, -0.147, 0.443, 2.75, 0.908, 0.165, 0.374, 0.042, -0.13, -0.224);
  block(black, -0.106, 0.408, 2.875, 0.849, 0.084, 0.341, 0.036, -0.125);
  block(seam, -0.06, 0.169, 3.126, 0.767, 0.357, 0.256, 0.052, -0.188);
  for (let i = 0; i < 4; i++)
    block(black, -0.284 + i * 0.15, 0.182, 3.25, 0.092, 0.218, 0.048, 0.019, -0.088);
  for (let i = 0; i < 2; i++) {
    block(black, -0.593, 0.157, 2.899 + i * 0.119, 0.197, 0.159, 0.059, 0.014, 0, 0, 0.758);
    block(metal, -0.598, 0.171, 2.899 + i * 0.119, 0.187, 0.134, 0.023, 0.009, 0, 0, 0.758);
  }
  // Attached status dial
  const display = new THREE.Group();
  display.rotation.set(-0.65, -0.29, 0, 'YXZ');
  display.position.set(-0.185, 0.655, 2.659);
  display.scale.setScalar(0.825);
  object.add(display);
  active = display;
  block(seam, 0, 0, -0.077, 1.03, 0.582, 0.251, 0.084, 0, 0, 0, rubber);
  block(black, 0, 0, 0.021, 0.928, 0.477, 0.128, 0.053);
  block(metal, 0, 0, 0.079, 0.799, 0.372, 0.042, 0.022);
  block(seam, 0, 0, 0.092, 0.777, 0.35, 0.032, 0.01);
  for (const s of [-1, 1]) for (const p of [-1, 1]) bolt(0.428 * s, 0.175 * p, 0.084, 0.023);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 212;
  const ctx = canvas.getContext('2d'),
    texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.714, 0.301),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  screen.position.z = 0.11;
  display.add(screen);
  let level = -1;
  function setLevel(index) {
    if (index === level) return;
    level = index;
    ctx.fillStyle = '#061521';
    ctx.fillRect(0, 0, 512, 212);
    ctx.fillStyle = '#16434c';
    ctx.fillRect(189, 25, 5, 162);
    ctx.fillStyle = '#e3ffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 110px Arial';
    ctx.fillText(['I', 'II', 'III', 'IV'][level], 94, 117);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i <= level ? '#2bfaff' : '#1f3a46';
      const h = 57 + i * 25;
      ctx.fillRect(225 + i * 66, 173 - h, 49, h);
    }

    const sheen = ctx.createLinearGradient(0, 0, 105, 171);
    sheen.addColorStop(0, 'rgba(87,190,228,.32)');
    sheen.addColorStop(0.59, 'rgba(141,227,255,.084)');
    sheen.addColorStop(0.6, 'rgba(141,227,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 212);
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    for (let i = 0; i < 212; i += 5) ctx.fillRect(0, i, 512, 1);
    texture.needsUpdate = true;
  }
  setLevel(0);
  for (const [parent, groups] of stacks)
    for (const [mat, parts] of groups) {
      const g = mergeGeometries(parts, false);
      parent.add(new THREE.Mesh(g, mat));
      for (const p of parts) p.dispose();
    }
  stacks.clear();
  const sky = new THREE.HemisphereLight(0xfffdfd, 0xb0dcff, 1.54);
  view.add(sky);
  function source(color, x, y, z, power) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    view.add(light);
  }
  source(0xfff3d9, -4, 9, -3, 2.31);
  source(0x9fdfff, 4, 0, 1, 1.25);
  source(0xecf9ff, -4, 2, 6, 0.75);
  const glow = new THREE.PointLight(0x05ddff, 0.36, 2);
  glow.position.set(-0.54, 0.5, 0.678);
  object.add(glow);

  const haze = document.createElement('canvas');
  haze.width = haze.height = 96;
  const painter = haze.getContext('2d');
  const bloom = painter.createRadialGradient(48, 48, 1, 48, 48, 48);
  bloom.addColorStop(0, 'rgba(90,250,255,.625)');
  bloom.addColorStop(0.34, 'rgba(0,204,255,.39)');
  bloom.addColorStop(0.68, 'rgba(0,168,250,.135)');
  bloom.addColorStop(1, 'rgba(0,148,255,0)');
  painter.fillStyle = bloom;
  painter.fillRect(0, 0, 96, 96);
  const scatter = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(haze),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  for (const [x, y, z, s] of [
    [-0.397, 0.41, 0.511, 0.9],
    [-0.456, 0.242, 0.904, 0.744],
  ]) {
    const light = new THREE.Sprite(scatter);
    light.position.set(x, y, z);
    light.scale.set(s, s, s);
    object.add(light);
  }
  const f = 1 / (2 * Math.tan(Math.PI / 8));
  let impulse = 0,
    kick = 0,
    walk = 0,
    phase = 0,
    spin = 0;
  function fire() {
    impulse = 1;
    spin = 2.8 + level * 1.41;
  }
  function render(renderer, dt, time, moving) {
    const a = renderer.domElement.width / renderer.domElement.height;
    if (lens.aspect !== a) {
      lens.aspect = a;
      lens.updateProjectionMatrix();
    }
    dt = Math.min(0.05, dt);
    impulse *= Math.exp(-dt * 12);
    kick += (impulse - kick) * (1 - Math.exp(-dt * 25));
    spin *= Math.exp(-dt * 4);
    walk += (Number(!!moving) - walk) * (1 - Math.exp(-dt * 6));
    phase += dt * 8.6;
    const bob = Math.sin(time * 1.66) * 0.012 + Math.cos(phase * 2) * walk * 0.027;
    const sway = Math.cos(time * 1.17) * 0.011 + Math.sin(phase) * walk * 0.047;
    const size = Math.min(1, Math.pow(a / 1.76, 0.63));
    object.scale.setScalar(size);
    object.position.set(
      (6.58 * (0.214 + (1 - size) * 0.145) * a) / f + sway,
      (-6.58 * (0.241 + (1 - size) * 0.212)) / f + bob,
      -6.58 + kick * 0.18,
    );
    object.rotation.set(0.127 + kick * 0.077, 0.116, -0.081 + sway * 0.31, 'YXZ');
    coil.rotation.z += dt * (0.201 + spin);
    coil.position.z = -kick * 0.35;
    scatter.opacity = 0.365 + 0.082 * Math.sin(time * 3.1) + impulse * 0.69;
    glow.intensity = 0.41 + Math.sin(time * 3) * 0.039 + 2 * impulse;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(view, lens);
    renderer.autoClear = auto;
  }
  return { render, fire, setLevel };
}
