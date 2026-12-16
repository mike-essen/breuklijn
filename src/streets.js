import * as THREE from 'three';

const STEP = 52,
  CURB = 20.7,
  TILE = 2 * CURB;
const SIDEWALK_Y = 0.15;
const TWOPI = 2 * Math.PI;

// Painting all lane detail onto a single repeatable surface avoids z-fighting
// between separate narrow pieces of geometry at the other end of the city.
function surface(size, width, paint, random, grain = 10) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.translate(size / 2, size / 2);
  g.scale(size / width, size / width);
  const rect = (x, z, w, d, c) => {
    g.fillStyle = c;
    g.fillRect(x - w / 2, z - d / 2, w, d);
  };
  paint(g, rect);
  if (grain) {
    const data = g.getImageData(0, 0, size, size);
    const pixels = data.data;
    let state = (random() * 0x7fffffff) | 0;
    for (let i = 0; i < pixels.length; i += 4) {
      state = (Math.imul(state, 1664525) + 1013904223) | 0;
      const n = ((state >> 23) * grain) / 256;
      pixels[i] += n;
      pixels[i + 1] += n;
      pixels[i + 2] += n;
    }
    g.putImageData(data, 0, 0);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function asphalt(random) {
  const N = 1536;
  return surface(
    N,
    STEP,
    (g, rect) => {
      rect(0, 0, STEP, STEP, '#545e6b');
      for (let i = 0; i < 4; i++) {
        const white = '#e3e1cf';
        // Curbs, parking bays and subtle wear under the tyres.
        rect(20.8, 0, 0.72, 37, '#38434f');
        rect(21.1, 0, 0.16, 37, '#80848a');
        rect(21.06, 0, 0.05, 37, '#444a51');
        for (let j = 0; j < 46; j++) {
          const a = random() < 0.5 ? 0.02 : 0.05;
          const x = (random() < 0.5 ? 23.7 : 25.2) + (random() - 0.5) * 0.59;
          rect(x, 0, 0.12, 38 + random() * 14, 'rgba(24,38,53,' + a + ')');
        }
        for (const z of [-14.4, 14.4]) {
          rect(20.91, z, 0.33, 0.71, '#242d35');
          for (let k = -3; k <= 3; k++) rect(20.91, z + 0.08 * k, 0.31, 0.038, '#5e6970');
        }
        for (let j = -2; j <= 2; j++) {
          rect(22.84, 5.85 * j, 0.11, 1.35, '#a6aeb2');
          rect(22.44, 5.85 * j, 0.86, 0.11, '#a6aeb2');
        }
        // A twin amber median, arrow, stop line and one zebra crossing.
        rect(25.855, 0, 0.107, 31.9, '#eab05b');
        rect(24.34, 15.92, 3.08, 0.29, white);
        rect(24.34, 12.62, 0.2, 1.95, white);
        g.beginPath();
        g.moveTo(23.78, 13.23);
        g.lineTo(24.34, 14.46);
        g.lineTo(24.9, 13.23);
        g.closePath();
        g.fill();
        for (let k = 0; k < 6; k++) {
          const row = 26 - (k + 0.5) * 0.89;
          rect(17.99, row, 2.45, 0.47, white);
          rect(17.99, -row, 2.45, 0.47, white);
        }
        g.beginPath();
        g.arc(22.06, -13.1, 0.34, 0, TWOPI);
        g.fillStyle = '#36414d';
        g.fill();
        g.strokeStyle = '#78828a';
        g.lineWidth = 0.045;
        g.stroke();
        g.rotate(Math.PI / 2);
      }
    },
    random,
    12,
  );
}

function paving(random) {
  return surface(
    1024,
    TILE,
    (g, rect) => {
      rect(0, 0, TILE, TILE, '#95928d');
      for (let i = -11; i <= 11; i++)
        for (let j = -11; j <= 11; j++) {
          const value = 195 + Math.floor(12 * random());
          rect(i * 1.8, j * 1.8, 1.766, 1.766, 'rgb(' + value + ',' + (value - 2) + ',' + (value - 9) + ')');
        }
      for (let i = 0; i < 4; i++) {
        rect(20.53, 0, 0.34, TILE, '#9c9993');
        for (let k = -11; k <= 11; k++) rect(20.55, k * 1.8, 0.26, 1.765, '#e2ded1');
        for (const z of [-17.62, 17.62]) {
          rect(20.04, z, 0.51, 1.93, '#e7b863');
          for (let j = -5; j <= 5; j++) rect(20.04, z + j * 0.16, 0.46, 0.06, '#be8f47');
        }
        g.rotate(Math.PI / 2);
      }
    },
    random,
    9,
  );
}

// Flat-shaded prism from a clockwise x/z outline, with texture coordinates
// measured on the upper surface. Lower vertices may flare outwards.
function prism(ring, outset = 1, uvSize = TILE) {
  const vertices = [],
    uv = [];
  function v([x, z], top) {
    vertices.push(x * (top ? 1 : outset), top ? 1 : 0, z * (top ? 1 : outset));
    uv.push(x / uvSize + 0.5, 0.5 - z / uvSize);
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    if (i > 0 && i < ring.length - 1) {
      v(ring[0], true);
      v(b, true);
      v(a, true);
    }
    v(a, false);
    v(a, true);
    v(b, true);
    v(b, true);
    v(b, false);
    v(a, false);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function pavement() {
  const ring = [],
    r = 2.15;
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? 1 : -1) * (CURB - r);
    const z = (i < 2 ? 1 : -1) * (CURB - r);
    for (let j = 0; j <= 4; j++) {
      const angle = ((i + j / 4) * Math.PI) / 2;
      ring.push([x + r * Math.cos(angle), z + r * Math.sin(angle)]);
    }
  }
  return prism(ring);
}

export function addStreets(scene, lots, seed = 1401) {
  let state = seed | 0;
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  }
  const choose = (list) => list[Math.floor(rand() * list.length)];
  const group = new THREE.Group();
  scene.add(group);
  group.name = 'Straten en pleinen';
  const map = asphalt(rand);
  if (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(7, 7);
  }
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(7 * STEP, 7 * STEP).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: map ? 0xffffff : 0x545e6b, map }),
  );
  ground.receiveShadow = true;
  group.add(ground);

  const extensionMap = map?.clone();
  if (extensionMap) extensionMap.repeat.set(2, 1);
  const pier = new THREE.Mesh(
    new THREE.PlaneGeometry(104, 52).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0xffffff, map: extensionMap }),
  );
  pier.position.set(26, 0, 208);
  pier.receiveShadow = true;
  group.add(pier);
  const stoneMap = paving(rand);
  const stone = new THREE.MeshLambertMaterial({ map: stoneMap, color: stoneMap ? 0xffffff : 0xcac6b9 });
  const matte = new THREE.MeshLambertMaterial();
  const bright = new THREE.MeshBasicMaterial();
  const contactMap = surface(
    64,
    1,
    (g, rect) => {
      const grad = g.createRadialGradient(0, 0, 0.04, 0, 0, 0.5);
      grad.addColorStop(0, 'rgba(11,26,38,.51)');
      grad.addColorStop(0.64, 'rgba(11,26,38,.28)');
      grad.addColorStop(1, 'rgba(11,26,38,0)');
      rect(0, 0, 1, 1, grad);
    },
    rand,
    0,
  );
  const contact = new THREE.MeshBasicMaterial({
    map: contactMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  // One render batch per geometry. A destructible prop keeps references to
  // its instances, so a blast only touches the affected matrices.
  const batches = [],
    props = [],
    fountains = [];
  const blocks = new Map(),
    flying = [];
  function batch(geometry, material = matte, cast = true, receive = true) {
    const b = { geometry, material, cast, receive, objects: [] };
    batches.push(b);
    return b;
  }
  const pavingBatch = batch(pavement(), stone, false);
  const unitCube = new THREE.BoxGeometry(1, 1, 1);
  const cube = batch(unitCube);
  const details = batch(unitCube, matte, false);
  const glow = batch(unitCube, bright, false, false);
  const shadow = batch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), contact, false, false);
  const dome = batch(new THREE.IcosahedronGeometry(0.5));
  const leaf = batch(new THREE.DodecahedronGeometry(0.5));
  const wheel = batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(Math.PI / 2), matte, false);
  const cab = batch(
    prism(
      [
        [-0.4, -0.35],
        [0.4, -0.35],
        [0.4, 0.35],
        [-0.4, 0.35],
      ],
      1.34,
    ),
  );
  const lawn = batch(
    prism([
      [2.15, 7.4],
      [4.75, 5.95],
      [5.95, 4.75],
      [7.4, 2.15],
      [16.4, 2.15],
      [16.4, 16.4],
      [2.15, 16.4],
    ]),
    matte,
    false,
  );
  const drum = batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 28));
  const hoop = batch(new THREE.TorusGeometry(1, 0.13, 5, 14));
  const m = new THREE.Object3D();
  const frame = new THREE.Matrix4();
  let active, block;
  function part(b, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(sx, sy, sz);
    m.updateMatrix();
    const matrix = m.matrix.clone().premultiply(frame);
    const id = b.objects.length;
    b.objects.push({ matrix, color });
    if (active) active.indices.push([b, id]);
  }
  function prop(x, y, z, padding, kind = '') {
    const position = new THREE.Vector3(x, y, z).applyMatrix4(frame);
    active = { position, padding, indices: [], gone: false, kind };
    props.push(active);
    block.push(active);
    return active;
  }
  function box(...args) {
    part(cube, ...args);
  }
  function trim(...args) {
    part(details, ...args);
  }
  function footprint(x, y, z, w, d) {
    part(shadow, x, y + 0.011, z, w, 1, d, 0xffffff);
  }

  function tree(x, z, size, narrow = false) {
    const y = active ? SIDEWALK_Y : 0.24,
      h = size * (0.92 + 0.16 * rand());
    const w = h * (narrow ? 0.32 : 0.68);
    const c = choose([
      [0x367556, 0x569051, 0x80ae5b],
      [0x357855, 0x4e985e, 0x7bb660],
      [0x3f7546, 0x669442, 0x98b64a],
      [0x246e60, 0x439567, 0x6ab26d],
    ]);
    if (!active) prop(x, y + h * 0.32, z, h * 0.34);
    else {
      active.position.y = y + h * 0.32;
      active.padding = h * 0.35;
    }
    footprint(x, y, z, w * 1.36, w * 1.34);
    box(x, y + 0.3 * h, z, 0.045 * h, 0.6 * h, 0.045 * h, 0x705038);
    const twist = TWOPI * rand();
    if (narrow) {
      part(leaf, x, y + h * 0.56, z, w, h * 0.69, w, c[0], 0.04, twist);
      part(dome, x, y + h * 0.78, z, w * 0.84, h * 0.54, w * 0.81, c[1], -0.04, twist);
    } else {
      part(leaf, x, y + 0.61 * h, z, w, h * 0.51, w * 0.93, c[0], 0.12, twist, -0.12);
      part(
        dome,
        x - 0.09 * w,
        y + 0.78 * h,
        z - 0.07 * w,
        0.91 * w,
        h * 0.53,
        0.88 * w,
        c[1],
        0.1,
        twist,
        0.24,
      );
      part(
        dome,
        x + 0.17 * w,
        y + 0.84 * h,
        z + 0.17 * w,
        0.69 * w,
        h * 0.41,
        0.67 * w,
        c[2],
        0.31,
        twist,
        0.1,
      );
    }
    active = null;
  }

  function streetTree(lot, half, z) {
    const gap = CURB - half;
    const narrow = gap < 2.9;
    const depth = Math.min(1.95, gap * 0.57);
    const x = CURB - 0.27 - depth * 0.5;
    const len = lot.type === 'park' ? 2.5 : 3.7 + rand() * 1.7;
    prop(x, 0.43, z, 1.35);
    box(x, 0.285, z, depth, 0.27, len, 0xb8b4a4);
    trim(x, 0.433, z, depth - 0.16, 0.047, len - 0.16, 0x56693e);
    if (!narrow) {
      for (const s of [-1, 1]) {
        part(
          dome,
          x,
          0.58,
          z + s * len * 0.29,
          depth * 0.83,
          0.86,
          len * 0.48,
          choose([0x608742, 0x74953e, 0x44784e]),
          0,
          rand() * 0.45,
          0,
        );
      }
    }
    tree(x, z, 5.2 + rand() * 2.65, narrow);
  }

  function bench(x, z) {
    prop(x, 0.54, z, 1, 'bench');
    footprint(x, 0.152, z, 1.55, 2.85);
    for (const dz of [-0.77, 0.77]) box(x, 0.36, z + dz, 0.47, 0.39, 0.11, 0x36404b);
    box(x, 0.57, z, 0.58, 0.1, 2.12, 0xac6c3a);
    box(x + 0.25, 0.82, z, 0.09, 0.43, 2.12, 0xb57b46, 0, 0, -0.08);
    active = null;
  }

  function streetLight(x, z) {
    prop(x, 3.15, z, 3.1, 'post');
    box(x, 3.45, z, 0.125, 6.6, 0.125, 0x3b4e5e);
    trim(x, 0.51, z, 0.25, 0.72, 0.25, 0x3b4651);
    box(x + 0.91, 6.75, z, 1.93, 0.115, 0.115, 0x405063, 0, 0, 0.065);
    box(x + 1.94, 6.802, z, 0.91, 0.145, 0.38, 0x354956);
    part(glow, x + 1.98, 6.72, z, 0.7, 0.038, 0.34, 0xffefbf);
    active = null;
  }
  function trafficLight(x, z, green) {
    prop(x, 1.9, z, 1.8, 'post');
    box(x, 1.84, z, 0.113, 3.38, 0.113, 0x364252);
    box(x, 3.21, z - 0.12, 0.41, 1.13, 0.28, 0x243240);
    trim(x, 3.21, z + 0.035, 0.31, 1, 0.04, 0x45535d);
    part(
      glow,
      x,
      3.21 + (green ? -0.335 : 0.335),
      z - 0.265,
      0.245,
      0.242,
      0.025,
      green ? 0x42eca0 : 0xff5436,
    );
    trim(x, 0.98, z, 0.15, 0.3, 0.15, 0xe9b343);
    active = null;
  }
  function car(z) {
    const x = 21.97 + 0.09 * (rand() - 0.5);
    const style = rand(),
      van = style < 0.12,
      taxi = style > 0.9;
    const color = taxi
      ? 0xffb637
      : choose([
          0xd3543c, 0xe7eae8, 0xeff1ed, 0xd8d6cf, 0x347396, 0x637687, 0x275360, 0x8e9ba7, 0x354555, 0x222e40,
          0x9d4537,
        ]);
    const length = van ? 4.86 : 4.12 + 0.37 * rand();
    const h = van ? 0.88 : 0.56 + rand() * 0.24;
    const w = van ? 1.95 : 1.78;
    const d = van ? length * 0.82 : length * 0.655;
    prop(x, 0.92, z, 1.6, 'car');
    footprint(x, 0, z, w * 1.76, length * 1.39);
    box(x, 0.668, z, w, 0.73, length, color);
    part(cab, x, 1.025, z - 0.18, w * 0.91, h, d, 0x284456);
    box(x, h + 1.02, z - 0.18, w * 0.75, 0.107, d * 0.73, color);
    trim(x, 1.023 + h * 0.46, z - 0.18, w * 0.89, h * 0.91, 0.106, 0x24303a);
    for (const s of [-1, 1]) {
      const rear = z + length * 0.308 * s;
      part(wheel, x, 0.33, rear, w + 0.073, 0.66, 0.66, 0x1e2833);
      part(wheel, x, 0.33, rear, w + 0.087, 0.324, 0.324, 0xa7adb0);
      part(glow, x + s * w * 0.339, 0.81, z + length * 0.5, 0.442, 0.17, 0.041, 0xfff0cc);
      part(glow, x + s * w * 0.36, 0.8, z - length * 0.5, 0.388, 0.16, 0.048, 0xe23a28);
    }
    trim(x, 0.58, z + length * 0.5, 0.94, 0.198, 0.038, 0x273440);
    trim(x, 0.604, z - length * 0.5, 0.427, 0.126, 0.038, 0xe5dfcf);
    if (taxi) box(x, h + 1.194, z, 0.69, 0.189, 0.23, 0xffd975);
    if (van) box(x, 1.47, z - 0.9, w * 0.97, 0.921, length * 0.577, color);
    active = null;
  }

  function plaza(lot) {
    // Open radial water basin with a linked, enameled sculpture.
    const fountain = prop(0, 1, 0, 4.7);
    fountains.push(fountain);
    part(drum, 0, 0.37, 0, 10.6, 0.44, 10.6, 0xc0bda8);
    part(drum, 0, 0.61, 0, 10.95, 0.22, 10.95, 0xe6e1d3);
    part(drum, 0, 0.731, 0, 10.18, 0.026, 10.18, 0x459fa8);
    part(drum, 0, 0.748, 0, 9.82, 0.024, 9.82, 0x5bc3c6);
    part(drum, 0, 1.02, 0, 2.4, 0.62, 2.4, 0xe8e3d3);
    const hue = lot.z === 52 ? 0xf57c30 : choose([0xe6512b, 0x16a8a2, 0xf5ab33]);
    part(hoop, 0, 2.69, 0, 1.43, 1.57, 1.43, hue, 0, 0.57, 0.13);
    part(hoop, 0, 4.59, 0, 1.37, 1.51, 1.37, hue, 0, 2.13, -0.13);
    active = null;
  }

  for (const lot of lots) {
    const { x, z, type } = lot;
    block = [];
    blocks.set((x + 7 * z) / STEP, block);
    frame.makeTranslation(x, 0, z);
    part(pavingBatch, 0, 0, 0, 1, SIDEWALK_Y, 1, 0xffffff);
    if (type === 'park') plaza(lot);
    for (let side = 0; side < 4; side++) {
      // Local x is the outward direction. Local +z follows the nearest lane.
      frame.makeRotationY((-side * Math.PI) / 2);
      frame.setPosition(x, 0, z);
      if (type === 'park') {
        part(lawn, 0, 0.145, 0, 1, 0.095, 1, 0x80a958);
        tree(12.3, 11.4, 7.7 + rand() * 2.2);
        tree(7.7, 13.4, 5.4 + rand() * 2.2);
        tree(12.7, 6.1, 5.3 + rand());
        bench(1.76, 10);
        bench(1.76, 13.8);
        for (let i = 0; i < 6; i++) {
          const px = 4 + 2.03 * i;
          prop(px, 0.6, 15.2, 0.95);
          part(
            dome,
            px,
            0.62,
            15.2,
            2.46,
            1.23,
            1.69,
            choose([0x4c8244, 0x558e43, 0x619956]),
            0,
            rand() * 0.45,
            0,
          );
          active = null;
        }
      }
      const half = 0.5 * (side % 2 ? lot.d : lot.w);
      const entrance = type === 'mall' || type === 'garage';
      const center = x === 0 && z === 0;
      const street = x === 0 && z === 52;
      if (!entrance && type !== 'park' && half < 15.9 && rand() < 0.72) {
        bench(half + 1.53, 5);
        bench(half + 1.53, -5);
      }
      for (const sign of [-1, 1]) {
        if (type !== 'park' || sign === -1) streetTree(lot, half, sign * (9.3 + rand() * 1.7));
      }
      streetLight(20.24, entrance ? -5.7 : -3.94);
      trafficLight(20.19, 15.36, side % 2 === 0);
      for (const bay of [-1.5, -0.5, 0.5, 1.5]) {
        if (entrance && Math.abs(bay) < 1) continue;
        if (
          rand() < 0.235 ||
          (center && side === 1 && bay === -1.5) ||
          (street && side === 3 && bay === 1.5)
        ) {
          car(5.85 * bay + rand() * 0.23 - 0.115);
        }
      }
    }
  }

  // The concrete coping follows the waterline, including the two new lots.
  function quayEdge(x, z, length, yaw) {
    frame.makeRotationY(yaw);
    frame.setPosition(x, 0, z);
    trim(0, 0.1, 0, length, 0.28, 0.84, 0xb7b5af);
    trim(0, -0.52, 0.46, length, 1.02, 0.08, 0x535f64);
    for (let i = 0; i < length / 6.5; i++) {
      const xx = -length * 0.5 + (i + 0.5) * 6.5;
      trim(xx, -0.55, 0.55, 0.72, 1.44, 0.32, 0x27333a);
      trim(xx, 0.52, 0, 0.28, 0.77, 0.28, 0x27333a);
      trim(xx, 0.78, 0, 0.3, 0.16, 0.3, 0xffb534);
      trim(xx, 0.91, 0, 0.43, 0.09, 0.43, 0x293741);
    }
  }
  active = null;
  quayEdge(26, 233.55, 104, 0);
  quayEdge(-25.55, 208, 52, -Math.PI / 2);
  quayEdge(77.55, 208, 52, Math.PI / 2);
  quayEdge(-104, 181.55, 156, 0);
  quayEdge(130, 181.55, 104, 0);
  quayEdge(-181.55, 0, 364, -Math.PI / 2);
  quayEdge(181.55, 0, 364, Math.PI / 2);
  quayEdge(0, -181.55, 364, Math.PI);
  const color = new THREE.Color();
  for (const b of batches) {
    if (!b.objects.length) continue;
    const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.objects.length);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    b.mesh = mesh;
    for (let i = 0; i < b.objects.length; i++) {
      const o = b.objects[i];
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, color.setHex(o.color));
    }
    mesh.computeBoundingSphere();
    b.original = mesh.instanceMatrix.array.slice();
    group.add(mesh);
    // Geometry is immutable. Release the per-instance construction objects.
    b.objects.length = 0;
  }
  const jets = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.076),
    new THREE.MeshBasicMaterial({ color: 0xd9ffff }),
    fountains.length * 8 * 14,
  );
  jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jets.frustumCulled = false;
  group.add(jets);
  const empty = new THREE.Matrix4().makeScale(0, 0, 0);
  const turn = new THREE.Matrix4(),
    local = new THREE.Matrix4(),
    transform = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const dirty = new Set();
  // Keep the entire prop rigid during its short flight, rotating around
  // the object's own centre. Only the surviving outer edge of a blast flies.
  function toss(p, center, strength) {
    const dx = p.position.x - center.x,
      dz = p.position.z - center.z;
    const angle = Math.atan2(dz, dx) + rand() * 0.6 - 0.3;
    const vx = Math.cos(angle),
      vz = Math.sin(angle);
    const post = p.kind === 'post';
    const speed = 3 + strength * 8 + rand() * 1.8;
    const up = 5 + strength * 8 + rand() * 1.8;
    const duration = up / 10;
    const axis = new THREE.Vector3(vz, rand() * 0.45 - 0.225, -vx).normalize();
    const spin = post ? 1.68 : 3.9 + rand() * 4.2;
    flying.push({ p, vx: vx * speed, vz: vz * speed, up, duration, axis, spin, age: 0 });
  }
  function animateProps(dt) {
    for (let j = flying.length - 1; j >= 0; j--) {
      const f = flying[j];
      f.age += dt;
      const a = f.age,
        u = a / f.duration;
      const { x, y, z } = f.p.position;
      if (u >= 1) flying.splice(j, 1);
      else {
        turn.makeRotationAxis(f.axis, u * f.spin);
        turn.scale(scale.setScalar(Math.min(1, (1 - u) * 4)));
        turn.setPosition(x + f.vx * a, y + a * (f.up - 10 * a), z + f.vz * a);
        turn.multiply(local.makeTranslation(-x, -y, -z));
      }
      for (const [b, i] of f.p.indices) {
        if (b === shadow) continue;
        if (u < 1) transform.multiplyMatrices(turn, local.fromArray(b.original, i * 16));
        b.mesh.setMatrixAt(i, u < 1 ? transform : empty);
        dirty.add(b.mesh);
      }
    }
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
    dirty.clear();
  }
  let t = 0;
  function update(dt) {
    if (flying.length) animateProps(dt);
    if (!fountains.length) return;
    t += dt;
    let n = 0;
    for (const f of fountains) {
      if (f.gone) continue;
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        const v = Math.cos(a),
          w = Math.sin(a);
        for (let k = 0; k < 14; k++) {
          const u = (t + (k + j * 0.384) / 14) % 1;
          const d = 4.45 - u * 2.98;
          const h = 0.78 + 5.67 * u * (1 - u);
          m.position.set(f.position.x + d * v, h, f.position.z + d * w);
          m.rotation.set(0, -a, Math.atan2(-5.67 * (1 - 2 * u), 2.98), 'YXZ');
          m.scale.set(1.77 + 3.08 * Math.abs(u - 0.5), 0.78, 0.78);
          m.updateMatrix();
          jets.setMatrixAt(n++, m.matrix);
        }
      }
    }
    jets.count = n;
    jets.instanceMatrix.needsUpdate = true;
  }
  update.blast = (center, radius) => {
    if (center.y > radius + 8) return;
    const first = (c) => Math.max(-3, Math.round((c - radius) / STEP));
    const last = (c) => Math.min(4, Math.round((c + radius) / STEP));
    for (let x = first(center.x); x <= Math.min(3, last(center.x)); x++) {
      for (let z = first(center.z); z <= last(center.z); z++) {
        const nearby = blocks.get(x + z * 7);
        if (!nearby) continue;
        for (const p of nearby) {
          if (p.gone) continue;
          const d2 = p.position.distanceToSquared(center);
          if (d2 > (radius + p.padding) ** 2) continue;
          p.gone = true;
          const animate = p.kind && flying.length < 20 && d2 > radius * radius * 0.0484;
          if (animate) toss(p, center, 1 - Math.sqrt(d2) / (radius + p.padding));
          for (const [b, i] of p.indices) {
            if (animate && b !== shadow) continue;
            b.mesh.setMatrixAt(i, empty);
            dirty.add(b.mesh);
          }
        }
      }
    }
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
    dirty.clear();
  };
  update.reset = () => {
    flying.length = 0;
    for (const p of props) p.gone = false;
    for (const b of batches) {
      if (!b.mesh) continue;
      b.mesh.instanceMatrix.array.set(b.original);
      b.mesh.instanceMatrix.needsUpdate = true;
    }
    t = 0;
    update(0);
  };
  update(0);
  return update;
}
