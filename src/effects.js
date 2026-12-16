import * as THREE from 'three';

const rand = (a, b) => a + (b - a) * Math.random();
const clamp = THREE.MathUtils.clamp;

// Bake a softly lit, irregular puff once. Each channel stores a different
// property so the material can erode its edges and cool it while it expands.
function makePuffMap() {
  const N = 128,
    pixels = new Uint8Array(N * N * 4);
  const noise = new Float32Array(64 * 64);
  let state = 12953;
  for (let i = 0; i < noise.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) | 0;
    noise[i] = state / 2147483648;
  }
  const at = (x, y) => noise[(x & 63) + ((y & 63) << 6)];
  function field(x, y) {
    const i = Math.floor(x),
      j = Math.floor(y);
    let a = x - i,
      b = y - j;
    a *= a * (3 - 2 * a);
    b *= b * (3 - 2 * b);
    return (
      (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    );
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = ((x + 0.5) / N) * 2 - 1,
        v = ((y + 0.5) / N) * 2 - 1;
      let n = 0;
      for (let f = 3; f <= 48; f *= 2) n += (1.65 / f) * field(u * f + 23, v * f + 37);
      const r = Math.hypot(u, v);
      const offset = (y * N + x) * 4;
      pixels[offset] = 255 * clamp(1 - r * 1.19 + n * 0.53, 0, 1);
      pixels[offset + 1] = 255 * clamp(0.5 + 0.66 * n, 0, 1);
      pixels[offset + 2] = 255 * clamp((1 - r) * 7, 0, 1);
      pixels[offset + 3] = 255;
    }
  const tex = new THREE.DataTexture(pixels, N, N);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const billboard = `
  attribute vec4 sphere;
  attribute vec4 style;
  attribute vec3 trail;
  varying vec2 coord;
  varying vec3 props;
  varying float altitude;
  void main() {
    coord = position.xy;
    vec3 p = (viewMatrix * vec4(sphere.xyz, 1.)).xyz;
    props = style.xyz;
    float r = sphere.w;
    // Soften the transition as the player flies through a cloud.
    props.x *= smoothstep(.18, .8 + .9 * r, -p.z);
    #ifdef LIGHT
      if (props.z > 1.5) {
        vec3 axis = mat3(viewMatrix) * trail;
        vec2 side = normalize(vec2(axis.y, -axis.x) + 1e-6);
        p -= (.5 - .5 * coord.y) * axis;
        p.xy += max(r, -.0009 * p.z) * coord.x * side;
      } else {
        p.xy += coord * r;
      }
    #else
      float c = cos(style.w), s = sin(style.w);
      vec2 offset = mat2(c, s, -s, c) * coord;
      altitude = .42 * offset.y - .23 * offset.x;
      p.xy += offset * r;
    #endif
    gl_Position = projectionMatrix * vec4(p,1.);
  }
`;

const shade = `
  uniform sampler2D puff;
  varying vec2 coord;
  varying vec3 props;
  varying float altitude;
  void main() {
    float a = props.x;
    float heat = props.y;
    float kind = props.z;
    vec3 rgb;
    #ifdef LIGHT
      if (kind > 1.5) {
        // Each streak gets a tapered amber wake and a white-hot tip.
        float u = coord.y * .5 + .5;
        float f = max(0., 1. - abs(coord.x) / (.30 + .7 * u));
        a *= f * f * u * (1. - smoothstep(.91, 1., u));
        rgb = mix(vec3(1.,.018,.001), vec3(1.,.68,.22), heat * u);
      } else {
        float d = length(coord);
        if (kind > .5) {
          float rim = 1. - smoothstep(.002, .025, abs(d - .94));
          a *= rim + .22 * smoothstep(.63, .94, d) * (1. - smoothstep(.94, .96, d));
          rgb = vec3(1.,.47,.16);
        } else {
          float f = max(0., 1. - d);
          a *= f * f * (1. + f);
          rgb = mix(vec3(1.,.103,.003), vec3(1.,.72,.24), f * f * f);
        }
      }
    #else
      vec3 noise = texture2D(puff, coord * .5 + .5).rgb;
      float coverage = smoothstep(.0, .56, noise.r) * noise.b;
      float light = clamp(.35 + altitude + .72 * (noise.g - .5) + .28 * noise.r, 0., 1.);
      vec3 ash = mix(vec3(.091,.073,.064), vec3(.83,.78,.70), light);
      float flame = smoothstep(.0, .74, heat + .5 * noise.g - .43 + .19 * noise.r) * smoothstep(.0,.21,heat);
      vec3 fire = mix(vec3(.94,.025,.001), vec3(1.48,.46,.014), flame);
      fire = mix(fire, vec3(2.,1.61,.87), smoothstep(.78, 1., flame));
      rgb = mix(ash, fire, smoothstep(.01,.46,flame));
      a *= coverage;
    #endif
    gl_FragColor = vec4(rgb, clamp(a, 0., 1.));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeBatch(scene, n, glow) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  function add(name, size) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, attr);
    return attr;
  }
  const sphere = add('sphere', 4),
    style = add('style', 4),
    trail = add('trail', 3);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: billboard,
    fragmentShader: shade,
    defines: glow ? { LIGHT: 1 } : {},
    uniforms: { puff: { value: glow ? null : makePuffMap() } },
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = glow ? 22 : 21;
  mesh.visible = false;
  scene.add(mesh);
  return {
    put(i, p, r, a, heat, angle = 0) {
      sphere.setXYZW(i, p.pos.x, p.pos.y, p.pos.z, r);
      style.setXYZW(i, a, heat, p.kind, angle);
      if (glow && p.kind === 2) {
        trail.setXYZ(i, p.vel.x * p.span, p.vel.y * p.span, p.vel.z * p.span);
      }
    },
    display(count) {
      mesh.visible = count > 0;
      geo.instanceCount = count;
      if (!count) return;
      sphere.needsUpdate = style.needsUpdate = true;
      if (glow) trail.needsUpdate = true;
    },
  };
}

// Recycling the oldest particles keeps even sustained volleys bounded.
function pool(n) {
  const items = Array.from({ length: n }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    life: 0,
  }));
  let cursor = 0;
  return {
    items,
    spawn(origin, kind, size, life) {
      const p = items[cursor];
      cursor = (cursor + 1) % n;
      p.pos.copy(origin);
      p.vel.set(0, 0, 0);
      p.kind = kind;
      p.life = life;
      p.age = 0;
      p.size = size;
      return p;
    },
  };
}

export function makeEffects(scene, camera) {
  const smoke = pool(192),
    embers = pool(400),
    debris = pool(320);
  const puffs = makeBatch(scene, smoke.items.length, false);
  const lights = makeBatch(scene, embers.items.length, true);
  const chips = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    debris.items.length,
  );
  chips.frustumCulled = false;
  chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chips.count = 0;
  scene.add(chips);
  const palette = [0x514b47, 0x69615a, 0xb9a894, 0x827a6f, 0xe7d9bc, 0x496570].map((v) => new THREE.Color(v));
  const dummy = new THREE.Object3D(),
    toEye = new THREE.Vector3(),
    sorted = [];
  const audio = makeAudio(camera);
  let credit = 5,
    soundDelay = 0;

  function scatter(p, offset, speed, bias) {
    p.vel.randomDirection().addScaledVector(toEye, bias).normalize();
    p.pos.addScaledVector(p.vel, offset);
    p.vel.multiplyScalar(speed);
  }

  function spray(center, radius, minor) {
    const r = radius;
    toEye.subVectors(camera.position, center).normalize();
    const count = minor ? 3 + 0.7 * r : 9 + 0.85 * r;
    for (let i = 0; i < count; i++) {
      const life = minor ? rand(0.78, 1.62) : rand(1.24, 2.45) + 0.04 * r;
      const p = smoke.spawn(center, 0, r * rand(0.39, 0.83), life);
      scatter(p, r * rand(0.01, 0.42), r * rand(1.24, 4.1), minor ? 0.08 : 0.58);
      p.vel.y += rand(0.2, 1.7);
      p.angle = rand(0, Math.PI * 2);
      p.spin = rand(-0.6, 0.6);
      p.strength = minor ? rand(0.34, 0.68) : rand(0.58, 0.93);
      p.lift = rand(0.1, 0.7);
      p.cool = minor ? 0 : rand(0.2, 0.58);
      p.pos.y = Math.max(0.15, p.pos.y);
    }
    const chipsCount = minor ? 2 + r : 18 + 2.5 * r;
    for (let i = 0; i < chipsCount; i++) {
      const s = rand(0.028, 0.088) * Math.sqrt(r);
      const p = debris.spawn(center, 0, s, rand(0.68, 2.75));
      scatter(p, r * rand(0.05, 0.42), rand(2.2, 8.6) * Math.sqrt(r), minor ? 0.08 : 0.44);
      p.vel.y += minor ? 1.6 : 3.2;
      p.spin = rand(-11, 11);
      p.color = palette[Math.floor(Math.random() * palette.length)];
    }
  }

  function blast(center, radius) {
    const r = clamp(radius, 0.5, 24);
    spray(center, r, false);
    const flash = embers.spawn(center, 0, 1.75 * r, 0.225);
    flash.pos.addScaledVector(toEye, 0.26 * r);
    const rim = embers.spawn(center, 1, 2.1 * r, 0.39);
    rim.pos.addScaledVector(toEye, 0.16 * r);
    for (let i = 0; i < 27 + 3.5 * r; i++) {
      const p = embers.spawn(center, 2, rand(0.028, 0.065) * Math.sqrt(r), rand(0.22, 0.8));
      scatter(p, r * rand(0.0, 0.6), rand(7, 17) * Math.sqrt(r), 0.38);
      p.vel.y += 1.4;
      p.span = rand(0.021, 0.085);
    }
    audio.play(center, r, false);
  }

  function crumble(center, radius) {
    if (credit < 1) return;
    credit--;
    const r = clamp(radius, 0.54, 7.6);
    spray(center, r, true);
    if (soundDelay <= 0) {
      audio.play(center, r, true);
      soundDelay = rand(0.09, 0.15);
    }
  }

  function update(dt) {
    credit = Math.min(5, credit + dt * 13);
    soundDelay -= dt;
    sorted.length = 0;
    for (const p of smoke.items) {
      if (!p.life || (p.age += dt) >= p.life) continue;
      p.vel.multiplyScalar(Math.exp(-4.2 * dt));
      p.pos.addScaledVector(p.vel, dt);
      p.pos.y = Math.max(0.09 * p.size, p.pos.y + dt * p.lift);
      p.pos.x += dt * 0.34;
      p.depth = camera.position.distanceToSquared(p.pos);
      sorted.push(p);
    }
    sorted.sort((a, b) => b.depth - a.depth);
    sorted.forEach((p, i) => {
      const t = p.age / p.life;
      const r = p.size * (0.26 + 0.56 * (1 - Math.exp(-7 * p.age)) + 0.58 * t);
      const heat = p.cool ? Math.max(0, 1 - p.age / p.cool) : 0;
      const a = p.strength * (1 - t * t * (3 - 2 * t));
      puffs.put(i, p, r, a, heat, p.angle + p.spin * p.age);
    });
    puffs.display(sorted.length);
    let n = 0;
    for (const p of embers.items) {
      if (!p.life || (p.age += dt) >= p.life) continue;
      const t = p.age / p.life;
      if (p.kind === 0) lights.put(n++, p, p.size * (0.57 + t), 2 * (1 - t) ** 2, 1);
      else if (p.kind === 1) lights.put(n++, p, p.size * (0.13 + 0.87 * (2 - t) * t), 0.42 * (1 - t) ** 2, 1);
      else {
        p.vel.multiplyScalar(Math.exp(-1.7 * dt));
        p.vel.y -= 14 * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y > 0.01) lights.put(n++, p, p.size, 2.2 * (1 - t), 1 - t);
      }
    }
    lights.display(n);
    n = 0;
    for (const p of debris.items) {
      if (!p.life || (p.age += dt) >= p.life) continue;
      p.vel.multiplyScalar(Math.exp(-0.66 * dt));
      p.vel.y -= 15 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < p.size * 0.6) {
        p.vel.y = Math.abs(p.vel.y) * 0.44;
        p.vel.x *= 0.75;
        p.vel.z *= 0.75;
        p.pos.y = p.size * 0.6;
        p.spin *= 0.8;
      }
      const s = p.size * Math.min(1, (p.life - p.age) * 3);
      const angle = p.spin * p.age;
      dummy.position.copy(p.pos);
      dummy.rotation.set(angle, angle * 0.79, angle * 0.54);
      dummy.scale.set(s, s * 0.54, s * 1.33);
      dummy.updateMatrix();
      chips.setMatrixAt(n, dummy.matrix);
      chips.setColorAt(n++, p.color);
    }
    chips.count = n;
    if (n) chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
  }

  function reset() {
    for (const stock of [smoke, debris, embers]) for (const p of stock.items) p.life = 0;
    puffs.display(0);
    lights.display(0);
    chips.count = soundDelay = 0;
    credit = 5;
    audio.stop();
  }
  return { update, blast, crumble, reset, unlock: audio.unlock, mute: audio.mute };
}

// Synthesize a short transient, a falling bass note and scattered reflections.
// The reusable sample buffers keep the number of live audio nodes small.
function makeSample(context, minor) {
  const rate = 32000;
  const buffer = context.createBuffer(1, rate * (minor ? 0.83 : 2.4), rate);
  const wave = buffer.getChannelData(0);
  let bass = 0,
    mid = 0,
    dc = 0,
    phase = 0,
    gravel = 0;
  for (let i = 0; i < wave.length; i++) {
    const t = i / rate,
      f = minor ? t * 3 : t;
    const white = rand(-1, 1);
    mid += 0.21 * (white - mid);
    bass += 0.017 * (white - bass);
    dc += 0.0031 * (bass - dc);
    const snap = (0.41 * white + 0.75 * mid) * Math.exp(-21 * f);
    const rumble = 5.3 * (bass - dc) * Math.exp(-2.24 * f);
    phase += ((minor ? 1.7 : 1) * (48 + 109 * Math.exp(-22 * f)) * Math.PI * 2) / rate;
    const punch = (0.46 * Math.sin(phase) + 0.21 * Math.sin(phase * 2.03)) * Math.exp(-6 * f);
    if (Math.random() < 0.0016) gravel = rand(0.15, 0.95);
    gravel *= 0.995;
    const crunch = (1.75 * (mid - bass) + gravel * white) * Math.exp(-4.5 * f);
    const echo = (i >= 2720 ? 0.27 * wave[i - 2720] : 0) + (i >= 6170 ? 0.16 * wave[i - 6170] : 0);
    const dry = minor
      ? rumble + 0.38 * punch + 0.42 * snap + 1.5 * crunch
      : rumble + punch + snap + 0.59 * crunch;
    wave[i] = Math.tanh(dry + echo) * Math.min(1, i / 40, (wave.length - i) / 1400);
  }
  return buffer;
}

function makeAudio(camera) {
  const sources = new Set(),
    delta = new THREE.Vector3(),
    right = new THREE.Vector3();
  let ctx,
    bus,
    pulse,
    impact,
    muted = false;
  function unlock() {
    if (muted || typeof window === 'undefined') return;
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        ctx = new Audio();
      } catch {
        return;
      }
      bus = ctx.createGain();
      bus.gain.value = 0.74;
      bus.connect(ctx.destination);
      pulse = makeSample(ctx, false);
      impact = makeSample(ctx, true);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function mute(value) {
    muted = !!value;
    if (!muted) unlock();
    if (bus) bus.gain.setTargetAtTime(muted ? 0 : 0.74, ctx.currentTime, 0.012);
  }
  function play(position, r, minor) {
    if (!ctx || muted || sources.size > 18) return;
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    const dist = delta.subVectors(position, camera.position).length();
    const space = 1 / (1 + dist / (minor ? 65 : 155));
    src.buffer = minor ? impact : pulse;
    src.playbackRate.value = minor ? rand(0.72, 1.33) : rand(0.94, 1.07) * clamp(1.48 - 0.049 * r, 0.7, 1.46);
    gain.gain.value = space * (minor ? 0.16 + 0.035 * r : Math.min(0.95, 0.53 + 0.034 * r));
    src.connect(gain);
    if (ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      stereo.pan.value = clamp(right.dot(delta.normalize()) * 0.77, -0.8, 0.8);
      gain.connect(stereo);
      stereo.connect(bus);
    } else gain.connect(bus);
    sources.add(src);
    src.onended = () => sources.delete(src);
    src.start();
  }
  function stop() {
    for (const src of sources) src.stop();
    sources.clear();
  }
  return { play, unlock, mute, stop };
}
