import { randomSeed, H, S } from './buildings.js';
import * as T from 'three';
const gray = new T.Color();
// Raw edges are generated only on surviving cells at a new fracture.
export function expose(b) {
  const random = randomSeed(14725 + b.remaining * 126);
  for (const n of b.nodes) {
    if (!n.alive) continue;
    for (const other of n.neighbors) {
      if (other.alive || n.scars?.has(other.id)) continue;
      (n.scars ??= new Set()).add(other.id);
      const { x, y, z } = n.pos;
      const dx = other.i - n.i,
        dz = other.j - n.j,
        dy = other.k - n.k;
      const add = (a, b, c, w, h, d, shade, tiltX = 0) => {
        gray.set(shade).multiplyScalar(0.69 + random() * 0.43);
        n.parts.push({
          x: x + a,
          y: y + b,
          z: z + c,
          w,
          h,
          d,
          r: gray.r,
          g: gray.g,
          b: gray.b,
          scar: true,
          tiltX,
        });
      };
      if (!dy) {
        if (!n.parts.some((p) => p.w > 3 && p.d > 3 && !p.tiltX)) continue;
        for (let i = 0; i < 5; i++) {
          const bar = random() < 0.29;
          let length = bar ? random() * 0.72 + 0.64 : random() * 0.75 + 0.15;
          let thick = bar ? 0.059 : 0.18 + random() * 0.21;
          let width = bar ? 0.06 : 0.5 + random() * 0.24;
          let u = (i - 2) * 0.665,
            off = S * 0.5 + length * 0.5 - 0.07;
          add(
            dx * off + dz * u,
            H * 0.5 - 0.18,
            dz * off - dx * u,
            dx ? length : width,
            thick,
            dx ? width : length,
            bar ? 0x493d34 : 0x9b9792,
            dz ? (random() - 0.5) * 0.51 : 0,
          );
        }
      } else {
        // A broken column may stick out of a deck or hang from the column
        // above it. Skip open bays where no column could hold the stub.
        const sign = dy > 0 ? 1 : -1;
        const owner = dy > 0 ? other : n;
        const pillar = owner.parts.find(
          (p) => p.h > H * 0.78 && p.w >= 0.25 && p.d >= 0.25 && p.w < 0.9 && p.d < 0.9 && !p.scar,
        );
        if (!pillar || n.parts[0].tiltX) continue;
        const length = 0.28 + random() * 0.92;
        const x0 = pillar.x - x,
          z0 = pillar.z - z;
        add(
          x0,
          sign * (H * 0.5 + length * 0.5 - 0.07),
          z0,
          Math.min(0.47, pillar.w * 0.9),
          length,
          Math.min(0.44, pillar.d * 0.9),
          0x90918f,
          (random() - 0.5) * 0.14,
        );
        for (let i = 0; i < 2; i++) {
          let l = length + 0.2 + random() * 0.59;
          add(
            x0 + 0.13 * (2 * i - 1),
            sign * (H * 0.5 + l * 0.5 - 0.07),
            z0,
            0.05,
            l,
            0.058,
            0x514438,
            (random() - 0.5) * 0.2,
          );
        }
      }
    }
  }
}

// Clip the rim separately from the cell graph. This allows panes to pop out
// and window frames to tear at different heights on either side of a hole.
export function chip(n, point, r, emit) {
  const kept = [n.parts[0]],
    torn = [];
  if (!kept[0]) return false;
  const seed = Math.floor((point.x * 31 + point.y * 13 + point.z * 71) * 100);
  const jitter = randomSeed(seed + n.id * 337);
  for (let i = 1; i < n.parts.length; i++) {
    const a = n.parts[i];
    const pane = a.r < 0;
    const steel = Math.min(a.w, a.d, a.h) < 0.42;
    // Leave the primary structure and whole cast sections to the support solver.
    if (a.tiltX || (!pane && !steel) || (!pane && !a.scar && Math.max(a.w, a.h, a.d) < 0.75)) {
      kept.push(a);
      continue;
    }
    const dx = Math.abs(a.x - point.x),
      dy = Math.abs(a.y - point.y),
      dz = Math.abs(a.z - point.z);
    const reach = r + (pane ? 0.22 + jitter() * 0.68 : -0.09 - jitter() * 0.37);
    let ex = Math.max(dx - 0.5 * a.w, 0),
      ey = Math.max(dy - 0.5 * a.h, 0),
      ez = Math.max(dz - 0.5 * a.d, 0);
    if (ex * ex + ey * ey + ez * ez >= reach * reach) {
      kept.push(a);
      continue;
    }
    if (pane || a.scar) {
      torn.push(a);
      continue;
    }

    // Only the strip inside the pulse is lost. Both retained strips remain
    // anchored to a sill, an adjacent mullion, or an intact deck.
    const axis = a.h >= a.w && a.h >= a.d ? 'y' : a.w >= a.d ? 'x' : 'z';
    const dim = axis === 'x' ? 'w' : axis === 'y' ? 'h' : 'd';
    const mid = point[axis],
      lo = a[axis] - a[dim] / 2,
      hi = a[axis] + a[dim] / 2;
    const across = axis === 'x' ? ey * ey + ez * ez : axis === 'y' ? ex * ex + ez * ez : ex * ex + ey * ey;
    const h = Math.sqrt(Math.max(0, reach * reach - across));
    let cutA = Math.max(lo, mid - h),
      cutB = Math.min(hi, mid + h);
    if (cutA - lo < 0.21) cutA = lo;
    if (hi - cutB < 0.21) cutB = hi;
    if (cutB - cutA < 0.04) {
      kept.push(a);
      continue;
    }
    let piece = (x, y) => ({ ...a, [axis]: (x + y) * 0.5, [dim]: y - x });
    if (lo < cutA) kept.push(piece(lo, cutA));
    if (cutB < hi) kept.push(piece(cutB, hi));
    torn.push(piece(cutA, cutB));
  }
  if (!torn.length) return false;
  n.parts = kept;
  if (n.signs) n.signs = n.signs.filter((sign) => sign.position.distanceTo(point) > r + 0.38 * sign.scale.x);
  if (emit) emit({ parts: torn }, point, r, null, null, r < 7 ? 0.73 : 0.41);
  return true;
}
