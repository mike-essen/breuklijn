import * as T from 'three';
const rand = Math.random;
const clamp = T.MathUtils.clamp;
const p = new T.Vector3(),
  v = () => new T.Vector3();

// Gather solver contacts before changing any bodies. The velocity is measured
// perpendicular to the actual colliding faces, including their angular motion.
export function strikes() {
  const pairs = new Map();
  function record(body, other, normal, samples, impulse) {
    let tables = pairs.get(body);
    if (!tables) pairs.set(body, (tables = new Map()));
    let contact = tables.get(other);
    if (!contact) tables.set(other, (contact = { body, other, points: [], impulse: 0, peak: 0 }));
    contact.impulse += impulse;
    for (const s of samples)
      if (s.speed > contact.peak) {
        contact.peak = s.speed;
        contact.normal = normal;
        contact.relative = s.relative;
      }
    if (contact.peak < 2) return;
    contact.points.push(...samples);
  }
  function consume(onImpact) {
    for (const tables of pairs.values())
      for (const c of tables.values()) {
        if (!c.points.length) continue;
        // Small glancing contacts cannot transfer the full kinetic energy.
        const effectiveMass = Math.min(c.body.nodes.length, c.other?.speed ? c.other.nodes.length : Infinity);
        c.speed = c.peak * Math.sqrt(Math.min(1, c.impulse / Math.max(0.05, c.peak * effectiveMass * 0.045)));
        // A collision with a small loose block should not split a whole tower.
        if (c.other?.speed) c.speed *= Math.min(1, Math.sqrt((2 * effectiveMass) / c.body.nodes.length));
        if (c.speed < 2.1) continue;
        c.points.sort((a, b) => b.speed - a.speed);
        const mean = v();
        let weight = 0;
        for (const s of c.points) {
          const w = s.speed * s.impulse;
          mean.addScaledVector(s.point, w);
          weight += w;
        }
        c.p = mean.divideScalar(weight || 1);
        c.points = c.points.slice(0, 8);
        onImpact(c);
      }
    pairs.clear();
  }
  return { record, consume };
}

// Transfer pressure into the receiving building, not just into the incoming
// section. A wide strike creates several overlapping local fractures.
export function transmit(c, b, breakCell) {
  const mass = c.body.nodes.length;
  const energy = Math.pow(c.speed / 12, 2) * Math.min(1, Math.sqrt(mass / 58));
  if (energy < 0.14) return 0;
  const foreign = b !== c.body.nodes[0].building;
  const bulk = foreign ? Math.min(1, mass / 210) : 0;
  const radius = clamp(2 + (5.25 + 2.35 * bulk) * Math.sqrt(energy), 2.6, 14.4 + 3.1 * bulk);
  const reach = radius * radius;
  const center = c.p.clone().addScaledVector(c.normal, (0.13 + bulk * 0.11) * radius);
  let broken = 0;
  for (const n of b.nodes) {
    if (!n.alive) continue;
    let d = n.pos.distanceToSquared(center);
    for (const s of c.points) d = Math.min(d, n.pos.distanceToSquared(s.point) * 1.58);
    if (d > reach * 1.14) continue;
    if (d < reach * (0.85 + rand() * 0.28)) {
      breakCell(n);
      broken++;
    }
  }
  return broken;
}

// Individual cells close to the contact pulverise; the remaining material
// can tear along several independent seams. Voronoi pieces are restricted
// to their original adjacency by the caller so disconnected cells never fly
// together. Gentle landings have no fracture energy at all.
export function fracturePlan(a, c) {
  const speed = c.speed;
  if (speed < 5.6) return null;
  const energy = Math.max(0, (speed * speed - 31.36) / 200);
  const radius = clamp(2.62 + Math.sqrt(energy) * 4.3, 2.2, 12.5);
  const intact = [],
    broken = [];
  for (const n of a.nodes) {
    p.copy(n.pos).applyMatrix4(a.matrix);
    // The whole footprint of the landing side is loaded when it hits flat.
    let distance = p.distanceToSquared(c.p);
    if (!c.other) distance = Math.min(distance, (p.y - 0.14) ** 2 * 1.65);
    for (const s of c.points) distance = Math.min(distance, s.point.distanceToSquared(p));
    const crush = energy * (1 - distance / (radius * radius));
    if (crush > 0 && rand() < crush * 1.18) broken.push(n);
    else intact.push(n);
  }
  const count = intact.length;
  const shards = Math.min(24, Math.ceil(count / Math.max(7, 43 / (energy + 0.001))));
  const split = speed > 9.6 && count >= 8 && a.cooldown <= 0;
  if (!split && !broken.length) return null;
  if (!split) return { groups: [intact], broken };
  const seeds = [],
    groups = [];
  // Farthest point sampling maintains a mixture of large and small sections.
  const nearest = new Float32Array(count).fill(Infinity);
  let seed = intact[Math.floor(rand() * count)].pos;
  for (let i = 0; i < Math.max(2, shards); i++) {
    groups.push([]);
    seeds.push(seed);
    let high = -1,
      index = 0;
    for (let j = 0; j < count; j++) {
      nearest[j] = Math.min(nearest[j], seed.distanceToSquared(intact[j].pos));
      const d = nearest[j] * (0.6 + rand() * 0.8);
      if (d > high) {
        high = d;
        index = j;
      }
    }
    seed = intact[index].pos;
  }
  for (const n of intact) {
    let best = 0,
      dist = Infinity;
    for (let i = 0; i < seeds.length; i++) {
      const d = n.pos.distanceToSquared(seeds[i]);
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    groups[best].push(n);
  }
  return { groups, broken };
}
