import * as T from 'three';
import { S } from './buildings.js';

const axes = Array.from(
  { length: 16 },
  (_, i) => new T.Vector3(Math.cos((i * Math.PI) / 8), 0, Math.sin((i * Math.PI) / 8)),
);
export function center(nodes) {
  const p = new T.Vector3();
  for (const n of nodes) p.add(n.pos);
  return p.divideScalar(nodes.length);
}
export function islands(nodes) {
  const todo = new Set(nodes),
    parts = [];
  for (const a of todo) {
    const queue = [a];
    todo.delete(a);
    for (const n of queue) for (const p of n.neighbors) if (todo.delete(p)) queue.push(p);
    parts.push(queue);
  }
  return parts;
}

// Each cut is evaluated against the mass still carried ABOVE it. A damaged
// level can fail before the centre passes outside the support polygon: a
// severely overloaded outer row first yields on the compressed side.
export function weakestCut(b) {
  let mass = 0,
    best = null;
  const weighted = new T.Vector3(),
    { lot } = b;
  const tower = lot.type === 'tower';
  for (let k = lot.f - 1; k >= 0; k--) {
    const floor = b.floors[k],
      supports = [];
    for (const n of floor) {
      if (!n.alive) continue;
      weighted.add(n.pos);
      mass++;
      if (!k || b.cells[n.id - b.scale]?.alive) supports.push(n);
    }
    if (!mass || supports.length === floor.length) continue;
    const com = weighted.clone().divideScalar(mass);
    const shift = supports.length ? com.clone().sub(center(supports)).setY(0) : new T.Vector3();
    let minMargin = Infinity,
      tip = null;
    for (const axis of axes) {
      let max = -Infinity;
      for (const n of supports) max = Math.max(max, n.pos.dot(axis));
      const margin = max + S * 0.48 - com.dot(axis);
      if (margin < minMargin) {
        minMargin = margin;
        tip = axis;
      }
    }
    // A narrow remaining roof does not require the entire original footprint.
    const load = Math.min(1, mass / (floor.length * Math.max(1, lot.f - k)));
    const lost = Math.max(0, 1 - supports.length / (floor.length * (0.7 + 0.3 * load)));
    const ecc = 2 * Math.hypot(shift.x / lot.w, shift.z / lot.d);
    let sideLoss = 0;
    const full = new Set(supports);
    for (const [key, value] of [
      ['i', 0],
      ['i', lot.nx - 1],
      ['j', 0],
      ['j', lot.nz - 1],
    ]) {
      let all = 0,
        broken = 0;
      for (const n of floor)
        if (n[key] === value) {
          all++;
          if (!full.has(n)) broken++;
        }
      if (all) sideLoss = Math.max(sideLoss, (broken / all) ** 2);
    }
    const heightFactor = Math.min(1, mass / (floor.length * 9));
    const score = lost + ecc * 0.69 + (tower ? 0.35 : 0.18) * sideLoss + 0.065 * heightFactor;
    const threshold = tower ? 0.625 : 0.68;
    if (minMargin < -0.01 || score > threshold) {
      // Favor the base of a damaged band so that a break high in the tower
      // does not detach the intact levels below it.
      const severity = score + 0.04 * Math.min(3, Math.max(0, -minMargin)) + 0.015 * (lot.f - k);
      if (minMargin < 0 && supports.length) shift.lerp(tip.clone().multiplyScalar(-minMargin + 1), 0.29);
      if (!best || severity > best.severity) best = { k, shift, severity };
    }
  }
  return best;
}
