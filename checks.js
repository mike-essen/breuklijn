import assert from 'node:assert/strict';

import * as T from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
import { generate, randomSeed } from './src/buildings.js';
globalThis.document = {
  createElement() {
    return {
      getContext() {
        return { fillRect() {}, fillText() {} };
      },
    };
  },
};
Math.random = randomSeed(45678);
const { createCity } = await import('./src/structure.js');
const scene = new T.Scene(),
  v = (...a) => new T.Vector3(...a);
const noop = () => {};
const city = createCity(
  scene,
  { blast: noop, crumble: noop, reset: noop },
  { blast: noop, reset: noop },
  noop,
);
const lots = generate(429).filter((x) => x.type !== 'park');
assert.equal(city.map.size, 47);
const pair = [...city.map.values()].filter((b) => b.lot.twin);
assert.equal(pair.length, 2);
assert.notEqual(pair[0].rb, pair[1].rb);
assert.equal(pair[0].lot.z, pair[1].lot.z);
for (const tower of pair) {
  assert.equal(tower.floors.length, 38);
  assert(lots.filter((l) => !l.twin).every((l) => l.height < tower.lot.height));
  assert(tower.nodes.every((n) => n.neighbors.every((m) => m.building === tower)));
  const eye = v(-30, 60, 359);
  const aim = v(tower.lot.x, 70, tower.lot.z).sub(eye).normalize();
  assert.equal(city.trace(new T.Ray(eye, aim))?.node?.building, tower);
}
function hit(a, p, r) {
  let d = p.clone().sub(a).normalize(),
    h = city.trace(new T.Ray(a, d));
  if (h) city.blast(h, r, d);
  return h;
}
function validate() {
  let lost = 0;
  for (const b of city.map.values()) {
    const active = b.nodes.filter((n) => n.alive);
    lost += b.nodes.length - active.length;
    assert.equal(active.length, b.remaining);
    const reach = new Set(b.floors[0].filter((n) => n.alive));
    for (const n of reach) for (const other of n.neighbors) if (other.alive) reach.add(other);
    assert.equal(reach.size, b.remaining);
    assert.equal(
      b.batch.mesh.count,
      active.reduce((a, n) => a + n.parts.length, 0),
    );
    assert(b.batch.mesh.count <= b.batch.size);
  }
  for (const a of [...city.moving, ...city.settled]) {
    assert(a.matrix.elements.every(Number.isFinite));
    assert(a.batch.mesh.count <= a.batch.size);
  }
  assert.equal(city.stats.lost, lost);
}
let n = 0;
for (const r of [2.4, 5.6, 10, 16]) {
  let h = hit(v(18, 20, 63), v(1, 8, 10), r);
  assert(h);
  const total = city.stats.lost;
  assert(total > n);
  n = total;
  const trajectory = [];
  for (let i = 0; i < 2500 && city.moving.length; i++) {
    if (i % 100 === 0 && city.moving.length) {
      const big = city.moving.reduce((a, b) => (a.nodes.length > b.nodes.length ? a : b));
      trajectory.push([
        i / 50,
        big.nodes.length,
        Math.round((big.q.angleTo(new T.Quaternion()) * 180) / Math.PI),
      ]);
    }
    city.update(0.02);
  }
  console.log('r', r, 'dislodged', total, 'collapse progression', JSON.stringify(trajectory));
  validate();
  assert.equal(city.moving.length, 0);
  city.reset();
  assert.equal(city.stats.lost, 0);
}
let strikes = 0;
for (let i = 0; i < 260; i++) {
  let l = lots[Math.floor(Math.random() * lots.length)];
  const ox = Math.cos(i),
    oz = Math.sin(i);
  if (
    hit(
      v(l.x + ox * 24, l.height * Math.random(), l.z + oz * 24),
      v(l.x, l.height * Math.random(), l.z),
      [2.4, 5.6, 10, 16][i % 4],
    )
  )
    strikes++;
  for (let j = 0; j < 4; j++) city.update(0.02);
  if (i % 12 === 0) validate();
}
for (let i = 0; i < 3000 && city.moving.length; i++) city.update(0.02);
validate();
assert.equal(city.moving.length, 0);
console.log('Verified', strikes, 'randomized hits,', city.stats);
city.reset();
validate();
assert.equal(city.stats.lost, 0);
