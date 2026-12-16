// Fixed-camera gameplay regressions. Run with "node scenarios.js".
import assert from 'node:assert/strict';
import * as T from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { randomSeed, G, S } from './src/buildings.js';

globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }),
};
await RAPIER.init();
let sequence = randomSeed(23451);
Math.random = () => sequence();
const { createCity } = await import('./src/structure.js');
const noop = () => {};
const city = createCity(
  new T.Scene(),
  { blast: noop, crumble: noop, reset: noop },
  { blast: noop, reset: noop },
  noop,
  429,
);

const at = (x, z) => [...city.map.values()].find((b) => b.lot.x === x && b.lot.z === z);
const intact = (b) => b.remaining === b.count;
const testCases = [];

// Use the actual crosshair ray and a size from the toolbar. All shots originate
// between adjacent lots. The neighbor must be untouched until physical contact.
function run(label, side, shots) {
  city.reset();
  sequence = randomSeed(23451);
  assert.equal(city.moving.length, 0);
  assert.equal(city.settled.length, 0);
  assert.equal(city.stats.lost, 0);
  assert([...city.map.values()].every(intact));
  const source = at(104, -52);
  const target = at(104 - side * 52, -52);
  const sourceNodes = new Set(source.nodes);
  const targetNodes = new Set(target.nodes);
  const direction = new T.Vector3(side, 0, 0);
  for (const [index, [height, offset, radius]] of shots.entries()) {
    if (index) for (let frame = 0; frame < 20; frame++) city.update(1 / 60);
    const eye = new T.Vector3(104 - side * 26, height, -52 + offset);
    const hit = city.trace(new T.Ray(eye, direction));
    assert(sourceNodes.has(hit?.node), label + ': aim must intersect the source tower');
    city.blast(hit, radius, direction);
  }
  assert(intact(target), label + ': no direct damage to the adjacent tower');
  const base = source.floors.slice(0, 4).flat();
  const baseAtRelease = base.filter((n) => n.alive).length / base.length;
  let peakTilt = 0,
    neighborMotion = 0,
    firstContact = null;
  let largestSection = 0,
    roofDetached = false;
  const roof = new Set(source.floors.at(-1));
  const axis = new T.Vector3();
  const fps = 60;
  for (let frame = 0; frame <= fps * 24; frame++) {
    if (!intact(target) && firstContact === null) firstContact = Number((frame / fps).toFixed(2));
    for (const body of city.moving) {
      assert(body.matrix.elements.every(Number.isFinite));
      const size = body.nodes.length;
      if (targetNodes.has(body.nodes[0])) neighborMotion = Math.max(neighborMotion, size);
      if (!sourceNodes.has(body.nodes[0])) continue;
      largestSection = Math.max(largestSection, size);
      if (size >= source.lot.nx * source.lot.nz) {
        if (body.nodes.some((n) => roof.has(n))) roofDetached = true;
        // Count only tilt toward the tested side and ignore tiny spinning fragments.
        const lean = axis.set(0, 1, 0).applyQuaternion(body.q);
        peakTilt = Math.max(peakTilt, (Math.atan2(-side * lean.x, Math.max(0, lean.y)) * 180) / Math.PI);
      }
    }
    if (frame > fps && !city.moving.length) break;
    city.update(1 / fps);
  }
  const neighborLoss = target.count - target.remaining;
  const retained = city.settled.reduce((max, b) => Math.max(max, b.nodes.length), 0);
  const result = {
    label,
    largestSection,
    roofDetached,
    peakTilt: Math.round(peakTilt),
    firstContact,
    neighborLoss,
    neighborMotion,
    retained,
    remaining: source.remaining,
  };
  testCases.push(result);
  return {
    ...result,
    source,
    target,
    baseAtRelease,
    baseAfter: base.filter((n) => n.alive).length / base.length,
  };
}

const nick = run('Single small pulse', 1, [[5, 0, 2.4]]);
assert(nick.source.remaining > nick.source.count * 0.9);
assert(nick.source.floors.at(-1).every((n) => n.alive));
assert.equal(nick.neighborLoss, 0);

const side = run('One-sided damage', 1, [
  [5, -6, 10],
  [5, 6, 10],
]);
const upper = run('Upper separation', 1, [[50, 0, 16]]);
const lower = run('Lower separation', 1, [[5, 0, 16]]);
const chain = run('Neighbor collapse', -1, [[4, 0, 16]]);
console.table(testCases);

assert(side.roofDetached && side.peakTilt > 15, 'Severe one-sided damage must tip a coherent section.');
assert(upper.roofDetached, 'The upper section must separate.');
assert.equal(upper.baseAtRelease, 1, 'Breaking the crown must leave the base intact at release.');
assert(upper.baseAfter > 0.75, 'The lower structure should still stand after secondary impacts.');
assert(lower.roofDetached && lower.peakTilt > 15, 'A low break must allow the tower to lean.');
assert(lower.largestSection > upper.largestSection, 'Low damage should mobilize a larger section.');
assert(lower.source.remaining < upper.source.remaining);
assert(lower.firstContact > 0 && lower.neighborLoss > 0, 'A falling tower must transfer damage.');
assert(chain.firstContact > 0 && chain.neighborMotion > 0, 'The collision must dislodge a second section.');
assert(
  [side, upper, lower, chain].some(
    (r) => r.neighborLoss > 0.78 * r.target.count && r.neighborMotion > r.target.scale,
  ),
  'At least one collision should cause the neighboring tower to collapse.',
);
assert(
  testCases.some((r) => r.retained >= 4),
  'Some large fragments should survive landing.',
);

// Change only the initial downward speed of an identical detached piece.
// The broad intact wall faces the park, so it cannot topple a second time.
function drop(speed) {
  city.reset();
  sequence = randomSeed(23451);
  const direction = new T.Vector3(1, 0, 0);
  const ray = new T.Ray(new T.Vector3(78, 50, -52), direction);
  city.blast(city.trace(ray), 16, direction);
  const piece = city.moving.reduce((a, b) => (a.nodes.length > b.nodes.length ? a : b));
  const original = new Set(piece.nodes);
  const reach = Math.max(...piece.nodes.map((n) => n.pos.x)) + S / 2 - piece.origin.x;
  piece.rb.setTranslation(piece.p.set(0, G + reach + 0.9, 52), true);
  piece.rb.setRotation(piece.q.setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2), true);
  piece.rb.setLinvel(piece.speed.set(0, -speed, 0), true);
  piece.rb.setAngvel(piece.omega.set(0, 0, 0), true);
  for (let frame = 0; frame < 1440 && city.moving.length; frame++) city.update(1 / 60);
  const pieces = city.settled.filter((a) => original.has(a.nodes[0]));
  const largest = Math.max(0, ...pieces.map((a) => a.nodes.length));
  const retained = pieces.reduce((count, b) => count + b.nodes.length, 0);
  console.log('Drop', { speed, original: original.size, retained, largest });
  return { ids: [...original].map((n) => n.id).sort((a, b) => a - b), retained, largest };
}
const gentle = drop(0),
  fast = drop(24);
assert.deepEqual(gentle.ids, fast.ids);
assert.equal(gentle.largest, gentle.ids.length, 'A low-speed landing should preserve this entire section.');
assert(
  fast.retained < gentle.retained && fast.largest < gentle.largest,
  'At speed it should break into smaller pieces.',
);

city.reset();
for (let frame = 0; frame < 120; frame++) city.update(1 / 60);
assert([...city.map.values()].every(intact), 'No old contacts should survive reset.');
assert.equal(city.moving.length + city.settled.length, 0);
assert.equal(city.stats.lost + city.stats.demolished + city.stats.shots, 0);

// Drop the same roof section onto an empty park, flat face first. The only
// independent variable is its initial vertical velocity.
function dropRoof(speed) {
  sequence = randomSeed(997);
  city.reset();
  const direction = new T.Vector3(1, 0, 0);
  const ray = new T.Ray(new T.Vector3(78, 50, -52), direction);
  city.blast(city.trace(ray), 16, direction);
  const section = city.moving.reduce((a, b) => (a.nodes.length > b.nodes.length ? a : b));
  const members = new Set(section.nodes);
  const rise = Math.max(...section.nodes.map((n) => n.pos.y)) - section.origin.y + 1.825;
  section.p.set(104, rise + 0.4, 0);
  section.q.setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI);
  section.speed.set(0, -speed, 0);
  section.omega.set(0, 0, 0);
  section.rb.setTranslation(section.p, true);
  section.rb.setRotation(section.q, true);
  section.rb.setLinvel(section.speed, true);
  section.rb.setAngvel(section.omega, true);
  for (let i = 0; i < 60 * 15; i++) city.update(1 / 60);
  const survivors = city.settled.filter((a) => members.has(a.nodes[0]));
  const largest = Math.max(0, ...survivors.map((a) => a.nodes.length));
  const retained = survivors.reduce((sum, a) => sum + a.nodes.length, 0);
  console.log('drop', speed, 'initial', members.size, 'largest', largest, 'retained', retained);
  if (speed === 0) {
    // Settled geometry has to remain present, targetable and destructible.
    const resting = survivors.find((a) => a.nodes.length === largest);
    assert(resting);
    const ray = new T.Ray(new T.Vector3(104, 100, 0), new T.Vector3(0, -1, 0));
    const hit = city.trace(ray);
    assert(hit?.body === resting);
    city.blast(hit, 5.6, ray.direction);
    assert(!city.settled.includes(resting));
    const remaining = [...city.moving, ...city.settled].reduce(
      (sum, a) => sum + a.nodes.filter((n) => members.has(n)).length,
      0,
    );
    assert(remaining < retained && remaining > 0);
  }
  return { largest, retained, initial: members.size };
}
const slowRoof = dropRoof(0),
  fastRoof = dropRoof(27);
assert.equal(slowRoof.initial, fastRoof.initial);
assert.equal(slowRoof.largest, slowRoof.initial);
assert(fastRoof.largest < slowRoof.largest * 0.5);
assert(fastRoof.retained < slowRoof.retained);
