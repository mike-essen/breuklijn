import * as T from 'three';
export const S = 3.45,
  H = 3.65,
  G = 0.16;
export function randomSeed(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function generate(seed) {
  const rand = randomSeed(seed),
    lots = [];
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      let type = rand() < 0.13 ? 'garage' : rand() < 0.14 ? 'mall' : 'tower',
        f = 5 + Math.floor(rand() ** 1.4 * 18),
        a = 6 + Math.floor(rand() * 3),
        b = 6 + Math.floor(rand() * 3),
        style = (rand() * 6) | 0;
      if (['0,1', '-1,-2', '2,0', '-2,2'].includes([i, j].join())) type = 'park';
      if (i === 0 && j === 0) {
        type = 'tower';
        a = 7;
        b = 6;
        f = 14;
        style = 0;
      }
      if (i === -1 && j === 0) type = 'garage';
      if (i === 1 && j === 0) type = 'mall';
      if (i === -1 && j === -1) {
        type = 'tower';
        style = 2;
        f = 23;
      }
      if (i === 1 && j === -1) {
        type = 'tower';
        style = 3;
        f = 19;
      }
      if (i === 0 && j === -1) {
        type = 'tower';
        style = 1;
        f = 10;
      }
      if (i === -2 && j === -1) {
        type = 'tower';
        style = 1;
        f = 14;
      }
      if (i === -1 && j === 1) {
        type = 'tower';
        style = 4;
        f = 9;
      }
      if (i === 1 && j === 1) {
        type = 'garage';
      }
      if (i === 2 && j === -1) {
        type = 'tower';
        style = 5;
        f = 24;
      }
      if (type === 'garage') {
        a = 10;
        b = 9;
        f = 5;
      }
      if (type === 'mall') {
        a = 10;
        b = 10;
        f = 4;
      }
      if (type === 'park') {
        a = b = f = 0;
      }
      lots.push({
        x: i * 52,
        z: j * 52,
        nx: a,
        nz: b,
        w: a * S,
        d: b * S,
        f,
        height: f * H,
        type,
        style,
        seed: Math.floor(rand() * 999999),
      });
    }
  // A pair of independently simulated towers on the south quay.
  for (let i = 0; i < 2; i++) {
    lots.push({
      x: i * 52,
      z: 208,
      nx: 9,
      nz: 9,
      w: S * 9,
      d: S * 9,
      f: 38,
      height: 38 * H,
      type: 'tower',
      style: 2,
      twin: i + 1,
      seed: seed * 13 + 127 * i,
    });
  }
  return lots;
}
const palettes = [
  // frames, accent, glass, opaque skirt, mullions
  [0xe8e5d8, 0xff6827, 0x337894, 0x233d52, 0xaec5cb],
  [0xc37a55, 0x783c36, 0x366581, 0x6a4440, 0x473e3b],
  [0xdad7ca, 0x2d494e, 0x247685, 0x314858, 0xc0cfcb],
  [0x536273, 0xf6c059, 0x507294, 0x233344, 0x242e37],
  [0xeae3d8, 0x07acb0, 0x456479, 0x456070, 0xb7bdbe],
  [0xcab5a3, 0xdd4a26, 0x48677f, 0x373c4a, 0x5c5148],
];
const carPaint = [0xe9e6d9, 0x475873, 0xc04236, 0xffac20, 0xa4b4c6, 0x2a3644, 0x2d7a8a];
const deckColors = [0xf7a02f, 0x1ab5b4, 0x4c8bee, 0xf26744, 0x8aac4b];
const shops = [
  ['PAPIER', '#12777b'],
  ['STUDIO', '#ce4f2c'],
  ['BLOEI', '#48805a'],
  ['BOEKEN', '#295786'],
  ['KOFFIE', '#b95d38'],
  ['SPORT', '#147c98'],
  ['SMAAK', '#bf3f36'],
  ['MODE', '#704b82'],
];
const labels = new Map();
function makeLabel(name, sub, w, h, bg, fg) {
  const key = [name, sub, bg, fg, w, h].join();
  if (labels.has(key)) return labels.get(key);
  const cv = document.createElement('canvas'),
    ctx = cv.getContext('2d');
  cv.width = Math.round((200 * w) / h);
  cv.height = 200;
  const W = cv.width;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, 200);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 ' + (sub ? 107 : 160) + 'px Arial, sans-serif';
  ctx.fillText(name, W * 0.5, sub ? 82 : 108, 0.88 * W);
  if (sub) {
    ctx.font = 'bold 34px Arial';
    ctx.fillText(sub, W * 0.5, 160, 0.8 * W);
  }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new T.MeshBasicMaterial({ map: tex });
  labels.set(key, mat);
  return mat;
}
const plane = new T.PlaneGeometry(1, 1);
function sign(n, x, y, z, w, h, ang, ...label) {
  const panel = new T.Mesh(plane, makeLabel(...label.slice(0, 2), w, h, ...label.slice(2)));
  panel.position.set(x, y, z);
  panel.scale.set(w, h, 1);
  panel.rotation.y = ang;
  (n.signs ??= []).push(panel);
}
const color = new T.Color();
export function build(lot) {
  const { nx, nz, x: cx, z: cz, type, f: count, style, seed } = lot;
  const rand = randomSeed(seed),
    pick = (a) => a[Math.floor(rand() * a.length)];
  const inside = randomSeed(seed ^ 0xb1c252);
  const main = cx === 0 && cz === 0,
    garage = type === 'garage',
    mall = type === 'mall';
  const [trim, accent, windowColor, spandrel, frames] = palettes[style];
  const cells = [],
    floors = [];
  const index = (i, k, j) => i + nx * (j + nz * k);
  const small = type === 'tower' && count >= 13 && nx > 5 && nz > 5;
  const cut = (k) => (k < 0 || k >= count ? 99 : small && k >= count - 2 && style !== 2 ? 1 : 0);
  const name = main ? 'NOVA' : pick(['KADE', 'VOLT', 'OOST', 'A X I S', 'S T A D', 'VERTEX']);
  for (let k = 0; k < count; k++) {
    const m = cut(k),
      top = k === count - 1;
    floors.push([]);
    for (let i = m; i < nx - m; i++)
      for (let j = m; j < nz - m; j++) {
        // The atrium is open through every level, including the roof. There is
        // no structural cell here for a disconnected floor to rest on.
        const col = Math.min(i, nx - 1 - i),
          row = Math.min(j, nz - 1 - j);
        if (mall && col >= 3 && row >= 3) continue;
        const x = cx + S * (i - (nx - 1) / 2),
          z = cz + S * (j - (nz - 1) / 2),
          y = G + k * H;
        const roof = i < cut(k + 1) || j < cut(k + 1) || i >= nx - cut(k + 1) || j >= nz - cut(k + 1);
        const id = index(i, k, j);
        const n = {
          i,
          j,
          k,
          id,
          maxFloor: count - 1,
          pos: new T.Vector3(x, y + H * 0.5, z),
          parts: [],
          neighbors: [],
          alive: true,
        };
        cells[id] = n;
        floors[k].push(n);
        function box(X, Y, Z, w, h, d, c, v = 1, glass = false) {
          color.set(c).multiplyScalar(v);
          n.parts.push({
            x: x + X,
            y: y + Y,
            z: z + Z,
            w,
            h,
            d,
            r: glass ? -color.r : color.r,
            g: color.g,
            b: color.b,
          });
        }
        const edge = i === m || j === m || i === nx - m - 1 || j === nz - m - 1;
        // Break a slope into one section per cell. Vertical offsets here are
        // measured along the surface normal, so the two ends of the top surface
        // meet the adjacent floors at y and y+H exactly.
        function incline(run, direction) {
          const a = Math.atan((direction * H) / run),
            sn = Math.sin(a),
            cs = Math.cos(a);
          const center = H * 0.5 - ((z - cz) * direction * H) / run;
          return (X, Y, w, h, c) => {
            box(X, center + Y * cs, Y * sn, w, h, S / cs, c);
            n.parts[n.parts.length - 1].tiltX = a;
          };
        }
        const slope = garage && col === 4 && row >= 2;
        if (slope) {
          const ramp = incline(5 * S, 1),
            out = i < 5 ? -1 : 1;
          ramp(0, -0.15, S, 0.3, 0x90999f);
          ramp(out * (S * 0.5 - 0.11), 0.105, 0.22, 0.21, 0xf9aa33);
          ramp(-out * (S * 0.5 - 0.105), 0.009, 0.095, 0.018, 0xfaf1d6);
        } else if (garage || mall) {
          box(0, H - 0.16, 0, S, 0.32, S, mall ? 0xe2ddd1 : 0x90999f, roof ? 0.94 : mall ? 1.26 : 0.85);
        } else {
          // Tower deck and supporting column belong to one structural cell.
          box(0, H - 0.16, 0, S - 0.006, 0.32, S - 0.006, 0xb0b1aa, roof ? 1 : 0.73);
          if (!edge) box(0.96, H / 2 - 0.16, 0.95, 0.48, H - 0.32, 0.48, 0x9ca6a5);
        }
        const core = !garage && i === Math.floor(nx / 2) && j === Math.floor(nz / 2);
        if (core) {
          box(0, H / 2 - 0.16, 0, S - 0.03, H - 0.32, S - 0.03, 0x787e81);
          if (top) box(0, H + 1, 0, S + 1, 2, S + 1, 0xb3b4ad);
        }
        if (roof) {
          if (top && !edge && !core && !garage && (i + j) % 3 === 1 && rand() < 0.42) {
            box(0, H + 0.39, 0, 2, 0.78, 1.42, 0x8c979d);
            box(0, H + 0.78, 0, 1.73, 0.1, 1.2, 0x485561);
            for (let f = -2; f <= 2; f++) box(f * 0.31, H + 0.86, 0, 0.1, 0.07, 1.15, 0xb7bec0);
          }
          if (top && core && lot.twin) {
            box(0, H + 2.32, 0, 4, 0.65, 4, 0x535f68);
            if (lot.twin === 1) {
              box(0, H + 4.2, 0, 1.35, 3.3, 1.35, 0x8e969c);
              box(0, H + 8.65, 0, 0.68, 5.7, 0.68, 0xe5e2d6);
              for (let a = 0; a < 5; a++)
                box(0, H + 12.3 + a * 1.6, 0, 0.37, 1.6, 0.37, a % 2 ? 0xc56348 : 0xe8ecef);
              box(0, H + 19.85, 0, 0.14, 1.55, 0.14, 0xc0c8cc);
              box(0, H + 20.65, 0, 0.31, 0.25, 0.31, 0xff4820, 2);
              for (let j = 0; j < 3; j++) box(0, H + 6 + j * 2.7, 0, 1.36, 0.15, 1.36, 0x65727c);
            } else {
              box(0.5, H + 2.83, 0, 1.3, 0.39, 3, 0x919ba2);
              box(-1, H + 3.06, 0, 0.65, 0.87, 2.77, 0x979fa2);
            }
          } else if (top && core && !mall && !garage && count >= 12) {
            box(-1, H + 3, -1, 0.49, 2, 0.49, 0x73767a);
            box(-1, H + 5.9, -1, 0.14, 5.7, 0.14, 0xb3b4ae);
            box(-1, H + 8.8, -1, 0.26, 0.28, 0.26, 0xff5544);
            box(0.66, H + 3.3, 0.51, 0.15, 3.8, 0.15, 0x68737d);
          }
        }
        if (garage) {
          const out = i < 5 ? -1 : 1,
            back = j < 4 ? -1 : 1;
          if (k === 0) box(0, -0.015, 0, S, 0.06, S, 0x888e91);
          // Keep the side circulation aisles and both ends of the ramp clear.
          if (col === 3 && row >= 2) {
            box(-out * (S * 0.5 - 0.105), H + 0.25, 0, 0.21, 0.5, S, 0xd3cfc6);
            box(-out * (S * 0.5 - 0.105), H + 0.53, 0, 0.22, 0.086, S, 0xffa524);
          }
          if (((col === 1 || col === 3) && row === 1) || (col === 2 && j === 4)) {
            const dx = col === 1 ? out * 1.46 : -out * 1.45,
              dz = j === 4 ? 0 : back * 1.37;
            box(dx, H * 0.5 - 0.16, dz, 0.46, H - 0.32, 0.46, 0xc6cbcf);
            box(dx, 1.43, dz, 0.49, 0.59, 0.49, deckColors[k]);
          }
          if ((col === 2 && row === 2) || (col === 4 && row === 1)) {
            box(0, H - 0.39, 0, 2.58, 0.116, 0.24, 0xfff8d7, 5);
          }
          if (row === 1 && col > 0 && col < 4) {
            // Markings and cars are attached to the deck that actually carries them.
            function bay(level) {
              const cy = level + 0.019;
              box((-out * S) / 2, cy, back * 0.66, 0.105, 0.032, 5.08, 0xfff5cc, 1.8);
              if (col === 1) box((out * S) / 2, cy, back * 0.66, 0.105, 0.032, 5.08, 0xfff5cc, 1.8);
              if (inside() > 0.49) return;
              const paint = carPaint[Math.floor(inside() * carPaint.length)],
                dz = back * 0.59;
              box(0, cy + 0.6, dz, 1.82, 0.69, 4.03, paint);
              box(0, cy + 1.15, dz + back * 0.19, 1.59, 0.54, 2.46, 0x223947);
              box(0, cy + 1.46, dz + back * 0.19, 1.61, 0.12, 2.49, paint);
              for (const s of [-1, 1]) {
                box(0, cy + 0.28, dz + s * 1.27, 1.95, 0.55, 0.57, 0x25303a);
                box(s * 0.61, cy + 0.75, dz - back * 2.02, 0.41, 0.154, 0.03, 0xffefbf, 2);
              }
            }
            if (!k) bay(0);
            bay(H);
          }
        }
        if (mall) {
          const sx = i < 5 ? -1 : 1,
            sz = j < 5 ? -1 : 1;
          // Two inclined walkways span the atrium, linked to the adjacent gallery.
          if (col === 2 && row >= 3 && !top) {
            const belt = incline(4 * S, sx),
              mx = -sx * (S * 0.5 + 1.02);
            belt(mx, -0.115, 1.78, 0.23, 0x415767);
            for (const side of [-0.84, 0.84]) {
              belt(mx + side, 0.36, 0.1, 0.72, 0x92b5ba);
              belt(mx + side, 0.764, 0.15, 0.088, 0x233440);
            }
          }
          if ((col === 2 && row >= 3) || (row === 2 && col >= 3)) {
            const alongZ = col === 2,
              d = (alongZ ? -sx : -sz) * (S * 0.5 - 0.08);
            function ledge(Y, W, h, D, c, v = 1) {
              box(alongZ ? d : 0, Y, alongZ ? 0 : d, alongZ ? D : W, h, alongZ ? W : D, c, v);
            }
            ledge(H - 0.15, S, 0.29, 0.26, 0xf19b55);
            const landing = col === 3 && !top && (k < count - 2 || sx !== sz);
            if (!landing) {
              ledge(H + 0.22, S, 0.44, 0.17, 0xe9e5d7);
              ledge(H + 0.72, 0.11, 0.61, 0.12, 0x394d57);
              ledge(H + 1.04, S, 0.108, 0.13, 0x283e51);
            }
            if (!top) box(0, H - 0.36, 0, alongZ ? 0.17 : 2.32, 0.08, alongZ ? 2.32 : 0.17, 0xffffd9, 4.3);
          }
          if (row === 2 && col === 2) {
            box(-sx * 1.47, H * 0.5 - 0.16, -sz * 1.47, 0.52, H - 0.32, 0.52, 0xe4dcca);
            box(-sx * 1.47, H - 1, -sz * 1.47, 0.57, 0.17, 0.57, 0xec985d);
            function seating(level) {
              box(0, level + 0.23, 0, 2.56, 0.46, 0.64, 0xa56944);
              box(0.83 * sx, level + 0.45, 0.94 * sz, 0.81, 0.9, 0.81, 0xd1c7b6);
              box(0.83 * sx, level + 1.19, 0.94 * sz, 0.9, 0.63, 0.9, 0x589366);
            }
            if (!k) seating(0);
            if (!top) seating(H);
          }
          // Storefronts line the inside of the ring. Leave a cross-shaped
          // passage between the four entrances and the central court.
          if ((col === 1 && row >= 2) || (row === 1 && col >= 2)) {
            const alongZ = col === 1,
              axis = alongZ ? j : i,
              wing = alongZ ? 0 : 1;
            const face = alongZ ? -sx : -sz;
            const label = (axis < 5 ? 0 : 1) + wing * 2 + (face < 0 ? 4 : 0) + k * 3;
            const [shop, hue] = shops[label % shops.length];
            const inward = (u, v, r, W, h, D, c, tone = 1) => {
              const depth = face * (S * 0.5 + r);
              box(alongZ ? depth : u, v, alongZ ? u : depth, alongZ ? D : W, h, alongZ ? W : D, c, tone);
            };
            if (axis !== 4 && axis !== 5) {
              inward(0, 2.91, 0, S, 0.79, 0.34, hue, 1.41);
              inward(0, 2.49, 0.03, S, 0.075, 0.39, 0xfff1cc, 4);
              if (axis === 2 || axis === 7) {
                inward(0, 1.23, -0.145, S, 2.46, 0.17, 0x304956);
                inward(0, 0.37, 0.09, 2.73, 0.74, 0.36, 0xc3b19a);
                for (let q = -1; q <= 1; q++) {
                  const h = 0.37 + inside() * 0.82;
                  inward(q * 0.74, 0.74 + h / 2, 0.095, 0.58, h, 0.24, q === 0 ? hue : 0xe4c598, 1.5);
                }
              } else {
                inward(0, 1.23, -1.28, S, 2.46, 0.2, 0x273b4d);
                for (const a of [-1, 1]) inward(a * 1.41, 1.23, 0, 0.62, 2.46, 0.19, 0x648997);
                if (!alongZ && axis === (k % 2 ? 6 : 3)) {
                  const offset = axis === 3 ? -S * 0.5 : S * 0.5;
                  sign(
                    n,
                    x + offset,
                    y + 2.92,
                    z + face * (S * 0.5 + 0.188),
                    4.12,
                    0.64,
                    face > 0 ? 0 : Math.PI,
                    shop,
                    '',
                    hue,
                    '#fff6e2',
                  );
                }
              }
            }
          }
        }
        function side(dx, dz, t, N) {
          const ang = Math.atan2(dx, dz);
          function wall(u, v, r, w, h, d, c, tone, glass) {
            box(
              dz * u + dx * (S / 2 + r),
              v,
              dx * -u + dz * (S / 2 + r),
              dx ? d : w,
              h,
              dx ? w : d,
              c,
              tone,
              glass,
            );
          }
          function ad(u, v, r, w, h, ...args) {
            sign(n, x + dz * u + dx * (S / 2 + r), y + v, z - dx * u + dz * (S / 2 + r), w, h, ang, ...args);
          }
          const mid = t === Math.floor(N / 2);
          const center = t - (N - 1) / 2;
          const corner = t === 0 || t === N - 1;
          const tone = 0.95 + rand() * 0.1;
          if (lot.twin) {
            // Silver vertical fins, recessed curtain wall and two darker
            // mechanical floors. Each strip is attached to one storey.
            const lobby = k < 3,
              mechanical = k === 12 || k === 25 || k === count - 2;
            const entrance = k === 0 && Math.abs(center) < 1.2;
            const metal = 0xe0ded3;
            const tone = 0.9 + 0.12 * rand();
            if (!entrance) {
              wall(
                0,
                H * 0.5 - 0.16,
                -0.18,
                S - 0.014,
                H - 0.31,
                0.18,
                mechanical ? 0x263e50 : rand() < 0.055 ? 0x91a6b0 : 0x274962,
                mechanical ? 0.8 : 0.61 + 0.56 * rand(),
                !mechanical,
              );
              wall(0, H - 0.158, -0.04, S, 0.33, 0.31, 0x273b4a);
            } else {
              wall(0, H - 0.33, -0.03, S, 0.7, 0.35, 0x243b4b);
              wall(0, H - 0.66, 1.1, S, 0.27, 2.9, 0x394550);
              wall(0, H - 0.5, 2.48, S, 0.09, 0.08, 0xffedb5, 2.1);
              if (mid)
                ad(
                  0,
                  H - 0.29,
                  0.245,
                  3.41,
                  0.7,
                  lot.twin === 1 ? 'K A D E   0 1' : 'K A D E   0 2',
                  '',
                  '#193346',
                  '#f1f0e2',
                );
            }
            if (mechanical)
              for (let l = 0; l < 5; l++) wall(0, 0.3 + l * 0.64, 0.034, S, 0.115, 0.25, 0x73828b, 0.91);
            const ribs = lobby ? 1 : 3;
            for (let f = 0; f < ribs; f++) {
              const cornerPillar = t === 0 && f === 0;
              wall(
                -S * 0.5 + (S * f) / ribs,
                H * 0.5,
                0.135,
                cornerPillar ? 0.68 : lobby ? 0.65 : mechanical ? 0.21 : 0.35,
                H,
                cornerPillar ? 0.74 : lobby ? 0.92 : 0.55,
                metal,
                tone,
              );
            }
            if (k === 2 || top || k === 11 || k === 24) wall(0, H - 0.14, 0.13, S, 0.32, 0.71, 0xe6e1d6);
            if (top) {
              wall(0, H + 0.39, 0.08, S, 0.79, 0.51, 0xc8ccca);
              wall(0, H + 0.83, 0.09, S, 0.12, 0.57, 0xf5f1df);
              if (t === 0)
                box(
                  dx * S * 0.5 - dz * S * 0.5,
                  H + 1.18,
                  dz * S * 0.5 + dx * S * 0.5,
                  0.23,
                  0.55,
                  0.23,
                  0xed512e,
                  1.7,
                );
            }
            return;
          }
          if (garage) {
            const portal = k === 0 && Math.abs(center) <= 1;
            if (!portal) wall(0, H / 2 - 0.08, -0.29, 0.62, H - 0.16, 0.61, 0xbfc4c1, tone);
            else if (center !== 0) {
              const jamb = Math.sign(center) * (S * 0.5 - 0.22);
              wall(jamb, 1.46, -0.25, 0.44, 2.92, 0.56, 0x536571);
              wall(jamb, 1.55, -0.25, 0.48, 0.42, 0.6, 0xffab2b);
            }
            wall(0, H - 0.35, 0.05, S + 0.02, 0.72, 0.36, 0xddd9c9, tone);
            wall(0, H - 0.72, 0.11, S + 0.02, 0.14, 0.27, k === 0 || top ? 0xff8024 : 0x4c5d66);
            if (k > 0 || Math.abs(center) > 1) {
              wall(0, 0.55, -0.08, S - 0.012, 0.89, 0.24, 0xb7bcba, tone);
              wall(0, 1.11, -0.06, S, 0.09, 0.13, 0x465964);
            }
            if (top) wall(0, H + 0.43, -0.07, S - 0.01, 0.85, 0.23, 0xcbcabe, tone);
            if (t === 1) {
              wall(0, H / 2, 0.31, S - 0.1, H, 0.46, 0x1e5c92);
              if (k === count - 2) ad(0, H / 2, 0.55, 3.28, 3.45, 'P', '', '#1465ac', '#ffffff');
              if (k === 1) ad(0, H / 2, 0.55, 3.28, 2.2, '→', '', '#155ca1', '#ffffff');
            }
            if (k === 0 && mid)
              ad(-S / 2, H - 0.33, 0.25, 6.65, 0.69, 'P A R K E R E N   ↓', '', '#20394d', '#ffffff');
            return;
          }
          const shade = rand();
          const glazing = mall ? 0x357486 : windowColor;
          const win = shade < 0.13 ? 0x203649 : shade < 0.18 ? 0x97b1b8 : glazing;
          if (mall) {
            const portal = k === 0 && Math.abs(center) < 1;
            const tint = 0.72 + rand() * 0.46;
            if (!portal) wall(0, H / 2, -0.18, S - 0.018, H - 0.18, 0.16, win, tint, true);
            else {
              wall(Math.sign(center) * (S * 0.5 - 0.46), 1.44, -0.18, 0.92, 2.88, 0.16, win, tint, true);
              wall(0, 3.13, -0.09, S, 0.49, 0.32, 0x243b48);
              wall(0, 2.893, 0.05, S, 0.065, 0.37, 0xffd692, 3.3);
            }
            wall(0, H - 0.18, 0, S + 0.014, 0.42, 0.49, 0xdedacc, tone);
            if (!portal || center < 0) wall(-S * 0.5, H / 2, 0, 0.19, H, 0.35, 0x243b48);
            if (k >= 2) {
              if (Math.abs(center) > 1.1) {
                wall(0, H / 2, 0.05, S - 0.01, H, 0.3, 0x84462c);
                for (let l = -2; l <= 2; l++)
                  wall(l * 0.69, H / 2, 0.39, 0.39, H, 0.46, 0xda7940, 0.8 + rand() * 0.28);
              }
              if (top) wall(0, H - 0.12, 0.33, S + 0.01, 0.78, 0.85, 0xf2eee3);
            } else {
              wall(0, H - 0.2, 0.5, S + 0.01, 0.24, 1.42, 0x303f49);
              if (k === 0 && Math.abs(center) > 1.1) {
                wall(0, 2.85, 0.44, S - 0.06, 0.58, 1.34, t % 3 === 0 ? 0xffae26 : 0xf0e9ce);
                wall(0, 1.35, -0.056, 1.75, 1.93, 0.11, [0xce4a35, 0xe29d3c, 0x388983][t % 3], 0.65);
              }
              if (k === 1) {
                wall(0, H - 0.05, 0.5, S + 0.01, 0.46, 1.75, 0xf0ece0);
                if (Math.abs(center) < 2.1) wall(0, 1.84, 0.46, S + 0.01, H - 0.14, 0.75, 0x203644);
                if (mid)
                  ad(
                    -S / 2,
                    1.84,
                    0.855,
                    12.6,
                    3.26,
                    'F O R U M',
                    'W I N K E L C E N T R U M',
                    '#1b3242',
                    '#ffffff',
                  );
              }
            }
            return;
          }
          const base = k === 0,
            atrium = main && k < 2;
          let band = style === 2 || style === 3 ? 0.34 : style === 1 ? 0.93 : style === 5 ? 0.77 : 0.59;
          if (base || top || k === 1 || roof) band = 0.76;
          let trimColor = style === 0 && k > 1 && !roof ? 0xd4d8d3 : trim;
          let thick = style === 2 ? 0.35 : style === 1 ? 0.59 : style === 3 ? 0.19 : 0.25;
          if (main) thick = corner ? 0.56 : 0.19;
          if (base) thick = 0.59;
          const sill = !atrium && k > 0 && style !== 2 && style !== 3 ? 0.33 : 0;
          wall(
            0,
            (H - band + sill) * 0.5,
            -0.13,
            S - 0.012,
            H - band - sill + 0.02,
            0.17,
            win,
            (0.74 + rand() * 0.47) * (base ? 0.63 : 1),
            true,
          );
          if (sill) wall(0, sill * 0.5, -0.1, S - 0.012, sill, 0.2, spandrel);
          wall(
            0,
            H - band / 2,
            0.045,
            S + 0.005,
            band,
            0.38,
            (style === 2 || style === 3) && k % 4 && !roof ? spandrel : trimColor,
            tone,
          );
          const fin = (main && (t === 1 || t === N - 1)) || (style === 2 && t % 3 === 0);
          wall(
            -S / 2,
            H / 2,
            fin ? 0.21 : 0.07,
            fin ? 0.49 : thick,
            H,
            fin ? 0.78 : 0.4,
            fin && main ? 0xf9f4e3 : trim,
            tone,
          );
          if (t === N - 1) wall(S / 2, H / 2, 0.07, thick, H, 0.4, trim, tone);
          if (!base && (style !== 1 || count <= 10))
            wall(0, (H - band) / 2, 0.002, 0.078, H - band, 0.16, frames, 0.83);
          if ((main && t === 0) || (style === 4 && t === 1)) {
            wall(-S / 2 + 0.24, H / 2, 0.22, 0.52, H, 0.66, accent, tone);
          }
          if (main && (k === 1 || k === count - 3)) wall(0, H - 0.09, 0.37, S + 0.004, 0.25, 0.6, accent);
          if (k === 0 && Math.abs(center) < 1.6) {
            wall(0, H - 0.47, 1.05, S + 0.01, 0.26, 2.4, spandrel);
            wall(0, H - 0.31, 2.21, S + 0.01, 0.25, 0.18, accent);
          }
          if ((main || style === 3 || style === 5) && top && Math.abs(center) < 1.6) {
            wall(0, 2.11, 0.32, S + 0.012, 2.46, 0.49, spandrel);
            if (mid)
              ad(N % 2 ? 0 : -S / 2, 2.11, 0.58, N % 2 ? 8.7 : 6.84, 2.42, name, '', '#193046', '#f4f4ef');
          }
          if (roof) wall(0, H + 0.25, 0, S, 0.5, 0.24, trim);
        }
        if (j === nz - m - 1) side(0, 1, i - m, nx - 2 * m);
        if (i === nx - m - 1) side(1, 0, nz - m - 1 - j, nz - 2 * m);
        if (j === m) side(0, -1, nx - m - 1 - i, nx - 2 * m);
        if (i === m) side(-1, 0, j - m, nz - 2 * m);
      }
  }
  for (const n of cells)
    if (n) {
      const { i, k, j } = n;
      for (let id of [
        i > 0 ? n.id - 1 : -1,
        i < nx - 1 ? n.id + 1 : -1,
        j > 0 ? n.id - nx : -1,
        j < nz - 1 ? n.id + nx : -1,
        n.id + nx * nz,
        n.id - nx * nz,
      ]) {
        const other = cells[id];
        if (other) n.neighbors.push(other);
      }
    }
  const nodes = cells.filter(Boolean);
  return { lot, cells, floors, nodes, count: nodes.length, remaining: nodes.length };
}
