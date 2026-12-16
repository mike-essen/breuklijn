import * as T from 'three';
import { generate, build, S, H, G } from './buildings.js';
import { makeBatch } from './render.js';
import { expose, chip } from './fractures.js';
import { makeRubble } from './debris.js';

import { center, islands, weakestCut } from './support.js';
import { physics, velocityAt, STEP } from './dynamics.js';
import { strikes, transmit, fracturePlan } from './impact.js';

const v = () => new T.Vector3(),
  rand = Math.random;
const sample = v(),
  side = v(),
  scratch = v(),
  hitPoint = v(),
  bb = new T.Box3(),
  localRay = new T.Ray(),
  inverse = new T.Matrix4();
const localSlope = new T.Ray(),
  axisX = new T.Vector3(1, 0, 0);

export function createCity(scene, fx, street, signal, seed = 429) {
  const map = new Map(),
    moving = [],
    settled = [],
    dirty = new Set(),
    contacts = strikes();
  const heights = new Map();
  let rebuildPile = false;
  const cellKey = (x, z) => Math.round(x / 1.6) + Math.round(z / 1.6) * 8192;
  function largeFloor(p) {
    const h = heights.get(cellKey(p.x, p.z));
    return h && p.y > h - 1.6 ? h : 0;
  }
  function updatePile() {
    if (!rebuildPile) return;
    heights.clear();
    for (const a of settled) {
      for (const n of a.nodes) {
        sample.copy(n.pos).applyMatrix4(a.matrix);
        const y = sample.y + 1.68;
        for (let dz = -0.8; dz < 1; dz += 1.6)
          for (let dx = -0.8; dx < 1; dx += 1.6) {
            const key = cellKey(sample.x + dx, sample.z + dz);
            if (y > (heights.get(key) || 0)) heights.set(key, y);
          }
      }
    }
    rebuildPile = false;
  }
  const rubble = makeRubble(scene, fx, largeFloor);
  let engine = physics(),
    time = 0,
    lastDust = -1,
    props = 0,
    carry = 0,
    changed = true;
  const stats = { lost: 0, demolished: 0, shots: 0, collisionDamage: 0 };
  function buildAll() {
    for (const lot of generate(seed)) {
      if (!lot.f) continue;
      const b = build(lot);
      for (const n of b.nodes) n.building = b;
      b.batch = makeBatch(scene, b.nodes);
      engine.attach(b, b.nodes);
      b.scale = lot.nx * lot.nz;
      b.bounds = new T.Box3(
        v().set(lot.x - lot.w / 2 - 3, 0, lot.z - lot.d / 2 - 3),
        v().set(lot.x + lot.w / 2 + 3, lot.height + (lot.twin ? 22 : 10), lot.z + lot.d / 2 + 3),
      );
      map.set(lot.x + lot.z * 16, b);
    }
  }
  buildAll();
  function at(p) {
    if (p.y < 0) return null;
    const b = map.get(Math.round(p.x / 52) * 52 + Math.round(p.z / 52) * 832);
    if (!b || b.remaining === 0) return null;
    const l = b.lot,
      i = Math.floor((p.x - l.x + l.w / 2) / S),
      j = Math.floor((p.z - l.z + l.d / 2) / S);
    if (i < 0 || i >= l.nx || j < 0 || j >= l.nz) return null;
    const n = b.cells[i + j * l.nx + Math.floor((p.y - G) / H) * b.scale];
    return n?.alive ? { b, n } : null;
  }
  function trace(ray) {
    let best = 500,
      found = null;
    const test = (nodes, r, body) => {
      for (const n of nodes) {
        if (!body && !n.alive) continue;
        if (r.distanceSqToPoint(n.pos) > (n.signs ? 105 : 18) && n.k !== n.maxFloor) continue;
        for (const a of n.parts) {
          bb.min.set(a.x - a.w / 2, a.y - a.h / 2, a.z - a.d / 2);
          bb.max.set(a.x + a.w / 2, a.y + a.h / 2, a.z + a.d / 2);
          let cast = r;
          if (a.tiltX) {
            cast = localSlope.copy(r);
            side.set(a.x, a.y, a.z);
            cast.origin.sub(side).applyAxisAngle(axisX, -a.tiltX).add(side);
            cast.direction.applyAxisAngle(axisX, -a.tiltX);
          }
          if (!cast.intersectBox(bb, hitPoint)) continue;
          let d = hitPoint.distanceTo(cast.origin);
          if (d < best) {
            best = d;
            found = { p: ray.at(d, v()), node: n, body };
          }
        }
      }
    };
    for (const b of map.values()) if (b.remaining && ray.intersectsBox(b.bounds)) test(b.nodes, ray, null);
    for (const body of [...moving, ...settled]) {
      localRay.copy(ray).applyMatrix4(inverse.copy(body.matrix).invert());
      test(body.nodes, localRay, body);
    }
    if (ray.direction.y < -0.00001) {
      const t = (0.15 - ray.origin.y) / ray.direction.y;
      if (t > 0 && t < best) {
        let p = ray.at(t, v());
        if (
          Math.max(Math.abs(p.x), Math.abs(p.z)) < 182 ||
          (Math.abs(p.x - 26) < 52 && Math.abs(p.z - 208) < 26)
        )
          found = { p };
      }
    }
    return found;
  }
  function remove(b, n) {
    if (!n.alive) return;
    n.alive = false;
    dirty.add(b);
    b.remaining--;
    stats.lost++;
    if (!b.down && b.remaining < b.count * 0.22) {
      b.down = true;
      stats.demolished++;
    }
    changed = true;
  }

  function retire(a) {
    const list = a.settled ? settled : moving;
    const i = list.indexOf(a);
    if (i < 0) return;
    list.splice(i, 1);
    if (a.settled) rebuildPile = true;
    engine.remove(a);
    a.batch.dispose();
  }
  // Keep the transform and the point velocity of each newly separated section.
  // This also allows settled debris to be hit again without teleporting.
  function split(nodes, tilt, force, parent = null, impact = null) {
    for (const part of islands(nodes)) {
      const origin = center(part),
        p = origin.clone(),
        q = new T.Quaternion(),
        speed = v(),
        omega = v();
      if (parent) {
        p.applyMatrix4(parent.matrix);
        q.copy(parent.q);
        omega.copy(parent.omega);
        velocityAt(parent, p, speed);
        if (impact) {
          const lever = scratch.copy(p).sub(impact.p);
          const spread = Math.min(1.75, impact.speed * 0.042);
          if (lever.lengthSq() > 0.1) speed.addScaledVector(lever.normalize(), spread);
          omega.x += (rand() - 0.5) * spread * 0.27;
          omega.z += (rand() - 0.5) * spread * 0.27;
        }
      } else {
        const eccentricity = tilt.length();
        let D = tilt.clone().normalize(),
          halfHeight = 0;
        for (const n of part) halfHeight = Math.max(halfHeight, origin.y - n.pos.y + H * 0.5);
        // Start an eccentric break rolling toward the unsupported face.
        // The subsequent rotation comes from gravity, contact and friction.
        if (eccentricity > 0.32) {
          const w = force
            ? Math.min(0.33, (0.12 + 0.05 * eccentricity) * Math.sqrt(19 / Math.max(halfHeight, 9)))
            : 0.12;
          omega.set(D.z * w, 0, -D.x * w);
          speed.copy(D).multiplyScalar(Math.min(8.7, halfHeight * w));
        }
        speed.y = -0.28;
      }
      if (part.length < 2 || (moving.length >= 84 && part.length < 9)) {
        for (const n of part) rubble.fracture(n, p, 3, parent?.matrix, speed, 1.08, impact?.speed || 5);
        continue;
      }
      const a = {
        nodes: part,
        origin,
        p,
        q,
        speed,
        omega,
        age: 0,
        cooldown: impact ? 0.24 : 0,
        matrix: new T.Matrix4(),
        batch: makeBatch(scene, part),
        settled: false,
      };
      a.batch.mesh.matrixAutoUpdate = false;
      engine.attach(a, part, true);
      moving.push(a);
      changed = true;
      if (!parent && part.length > 5) {
        let foot = part[0].pos;
        for (const n of part) if (n.pos.y < foot.y) foot = n.pos;
        fx.crumble(foot, Math.min(6, 1 + Math.sqrt(part.length) * 0.25));
        signal('collapse', foot, part.length);
      }
    }
  }
  function unstable(b) {
    // Find components that no longer have a path to any foundation node.
    const reachable = new Set(b.floors[0].filter((n) => n.alive));
    for (const n of reachable) for (const p of n.neighbors) if (p.alive) reachable.add(p);
    const loose = b.nodes.filter((n) => n.alive && !reachable.has(n));
    if (loose.length) {
      for (const n of loose) remove(b, n);
      split(loose, v(), false);
    }

    const worst = weakestCut(b);
    if (worst) {
      const part = [],
        fallen = [];
      const face = worst.shift.clone().normalize();
      const section = b.nodes.filter((n) => n.alive && n.k >= worst.k);
      const mid = center(section);
      const span = Math.abs(face.x) * b.lot.w + Math.abs(face.z) * b.lot.d;
      for (const n of section) {
        remove(b, n);
        // Allow the remaining piers in the failing band to compress, so the
        // detached portion is not immediately propped up on a flat collider.
        const lateral = (n.pos.x - mid.x) * face.x + (n.pos.z - mid.z) * face.z;
        if (
          section.length > 24 &&
          n.k === worst.k &&
          (worst.shift.length() > 0.95 ? lateral > -0.075 * span : section.length > b.floors[worst.k].length)
        )
          fallen.push(n);
        else part.push(n);
      }
      for (const n of fallen) rubble.fracture(n, n.pos, 1, null, v(), 0.68, 6);
      split(part, worst.shift, true);
      return b.remaining > 0;
    }
    // Break long cantilevers, while allowing short overhangs to remain.
    for (let k = 1; k < b.lot.f; k++) {
      const span = b.floors[k].filter((n) => n.alive);
      const anchors = span.filter((n) => b.cells[n.id - b.scale]?.alive);
      if (!anchors.length) continue;
      const ledge = span.filter((n) => {
        const above = b.cells[n.id + b.scale]?.alive;
        return !anchors.some((a) => (a.i - n.i) ** 2 + (a.j - n.j) ** 2 <= (above ? 13 : 8));
      });
      if (ledge.length) {
        for (const n of ledge) remove(b, n);
        split(ledge, center(ledge).sub(center(anchors)).setY(0), false);
        return true;
      }
    }
    return false;
  }
  function check() {
    for (const b of dirty) {
      let passes = 0;
      while (unstable(b) && ++passes < 50) {}
      expose(b);
      const left = b.nodes.filter((n) => n.alive);
      const required = left.reduce((s, n) => s + n.parts.length, 0);
      if (required > b.batch.size) {
        b.batch.dispose();
        b.batch = makeBatch(scene, left);
      } else b.batch.write(left);
      engine.attach(b, left);
    }
    dirty.clear();
  }
  function blast(hit, r, dir) {
    const c = hit.p.clone().addScaledVector(dir, hit.node ? Math.min(r * 0.16, 1.7) : 0);
    stats.shots++;
    fx.blast(hit.p, r);
    signal('blast', hit.p, r);
    rubble.scatter(c, r * 1.35);
    street.blast(c, r);
    changed = true;
    const broken = [];
    for (const b of map.values()) {
      if (!b.remaining || b.bounds.distanceToPoint(c) > r + 2) continue;
      for (const n of b.nodes) {
        if (!n.alive) continue;
        const d = c.distanceTo(n.pos);
        if (n === hit.node || d < r + (rand() - 0.35) * 1.12) {
          remove(b, n);
          broken.push({ n });
        } else if (d < r + 3.4 && chip(n, c, r, rubble.fracture)) dirty.add(b);
      }
    }
    for (const a of [...moving, ...settled]) {
      const left = [];
      for (const n of a.nodes) {
        if (n === hit.node || sample.copy(n.pos).applyMatrix4(a.matrix).distanceTo(c) < r + rand() - 0.3)
          broken.push({ n, m: a.matrix });
        else left.push(n);
      }
      if (left.length !== a.nodes.length) {
        retire(a);
        if (left.length) split(left, v(), false, a);
      }
    }
    const limit = Math.min(1.7, 140 / Math.max(1, broken.length));
    for (const { n, m } of broken) rubble.fracture(n, c, r, m, null, limit);
    check();
  }

  function processContacts() {
    const hits = new Map();
    contacts.consume((c) => {
      const a = c.body,
        b = c.other;
      if (c.speed > 3.1 && time > lastDust + 0.052) {
        const radius = Math.min(8, 0.46 + c.speed * 0.24 + Math.sqrt(a.nodes.length) * 0.12);
        fx.crumble(c.p, radius);
        if (c.speed > 8 && a.nodes.length > 16) {
          // Spread a heavy impact across the contact patch.
          for (const s of c.points.slice(0, 4))
            if (s.point.distanceToSquared(c.p) > 9) fx.crumble(s.point, radius * 0.84);
        }
        signal('impact', c.p, Math.min(1, a.nodes.length / 48) * Math.min(1, c.speed / 13));
        lastDust = time;
      }
      if (!b && props < 8) {
        if (a.nodes.length > 7) {
          for (const n of a.nodes) {
            if (props >= 8) break;
            sample.copy(n.pos).applyMatrix4(a.matrix);
            if (sample.y < 3.45) {
              street.blast(sample, 4.2);
              props++;
            }
          }
        }
        for (const s of c.points) if (props++ < 8) street.blast(s.point, 3.8);
        street.blast(c.p, 4.2);
      }
      if (b?.lot && b.remaining) {
        const same = b === a.nodes[0].building;
        if (!same || c.speed > 6) {
          const lost = transmit(c, b, (n) => {
            remove(b, n);
            rubble.fracture(n, c.p, 2, null, c.relative, 0.5, c.speed);
          });
          stats.collisionDamage += lost;
          c.yielded = lost > 0;
        }
      }
      if (c.speed > (hits.get(a)?.speed || 0)) hits.set(a, c);
    });
    for (const [a, c] of hits) {
      const plan = fracturePlan(a, c);
      if (!plan) continue;
      // Fractured material absorbs energy and lets the survivor move on.
      // Blend in a limited fraction of the incoming motion if contact gave way.
      if (c.yielded || plan.broken.length) {
        const fraction = c.yielded ? 0.55 : 0.25;
        a.speed.lerp(a.beforeSpeed, fraction);
        a.omega.lerp(a.beforeSpin, fraction);
      }
      retire(a);
      const quality = Math.min(0.92, 46 / Math.max(plan.broken.length, 1));
      for (const n of plan.broken) rubble.fracture(n, c.p, 2, a.matrix, c.relative, quality, c.speed);
      for (const group of plan.groups) if (group.length) split(group, v(), false, a, c);
    }
  }
  // Window panes pop and damaged frames shed small fragments as load
  // transfers between faces. Only the affected instance buffers are changed.
  function shed(a, strain) {
    let changed = false,
      limit = Math.min(32, Math.ceil(a.nodes.length * 0.16));
    for (const n of a.nodes) {
      if (!limit) break;
      const pane = n.parts.find((p) => p.r < 0);
      if (!pane) continue;
      const tornEdge = n.neighbors.some((other) => other.alive || other.scars);
      if (rand() > (tornEdge ? 0.62 : strain)) continue;
      const scraps = [pane];
      n.parts = n.parts.filter((part, i) => {
        if (part === pane) return false;
        if (i > 0 && (part.scar || (Math.min(part.w, part.d) < 0.15 && rand() < 0.52))) {
          scraps.push(part);
          return false;
        }
        return true;
      });
      sample.copy(n.pos).applyMatrix4(a.matrix);
      rubble.fracture({ parts: scraps }, sample, 1, a.matrix, velocityAt(a, sample), 1.25, 12);
      changed = true;
      limit--;
    }
    if (changed) a.batch.write(a.nodes);
  }
  function advance() {
    if (!moving.length && !settled.length) return;
    for (const a of moving) {
      (a.beforeSpeed ??= v()).copy(a.speed);
      (a.beforeSpin ??= v()).copy(a.omega);
      a.age += STEP;
      a.cooldown -= STEP;
      if (a.nodes.length >= 15 && a.age > 0.18) {
        const stress = 1 - Math.abs(a.q.w) + a.speed.lengthSq() * 0.00033;
        const next = stress > 0.11 ? 2 : stress > 0.021 ? 1 : 0;
        if (next > (a.shed || 0)) {
          shed(a, next === 1 ? 0.12 : 0.29);
          a.shed = next;
        }
      }
    }
    engine.step(moving, contacts.record);
    for (let i = settled.length - 1; i >= 0; i--) {
      const a = settled[i];
      if (!a.rb.isSleeping()) {
        a.settled = false;
        (a.beforeSpeed ??= v()).copy(a.speed);
        (a.beforeSpin ??= v()).copy(a.omega);
        settled.splice(i, 1);
        moving.push(a);
        rebuildPile = true;
      }
    }
    if (moving.length) changed = true;
    processContacts();
    check();
    for (let i = moving.length - 1; i >= 0; i--) {
      const a = moving[i];

      if (a.rb.isSleeping()) {
        a.speed.setScalar(0);
        a.omega.setScalar(0);
        a.settled = true;
        moving.splice(i, 1);
        settled.push(a);
        rebuildPile = true;
      }
    }
  }
  function update(dt) {
    props = 0;
    carry += dt;
    while (carry >= STEP - 1e-8) {
      time += STEP;
      carry -= STEP;
      advance();
      updatePile();
      if (rubble.update(STEP, at)) changed = true;
    }
    const was = changed;
    changed = false;
    return was;
  }
  function reset() {
    for (const b of map.values()) b.batch.dispose();
    for (const a of [...moving, ...settled]) a.batch.dispose();
    engine.dispose();
    engine = physics();
    map.clear();
    moving.length = settled.length = 0;
    dirty.clear();
    heights.clear();
    rebuildPile = false;
    rubble.clear();
    fx.reset();
    street.reset();
    time = carry = props = stats.lost = stats.shots = stats.demolished = stats.collisionDamage = 0;
    lastDust = -1;
    buildAll();
    changed = true;
  }
  return { trace, blast, update, reset, stats, map, moving, settled };
}
