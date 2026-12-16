import * as T from 'three';
import { cube } from './render.js';

const v = () => new T.Vector3(),
  rand = Math.random;
const rot = new T.Quaternion(),
  m = new T.Matrix4(),
  col = new T.Color(),
  up = new T.Vector3(0, 1, 0),
  point = v(),
  probe = v(),
  source = v(),
  sz = v(),
  vel = v();
const clamp = T.MathUtils.clamp;
const glassTint = new T.Color(0xbfecff);
const tiltAxis = new T.Vector3(1, 0, 0);

// Tapered cross sections create broken faces without transparent overdraw.
function fragment(polygon) {
  const vertices = [];
  const bottom = polygon.map(([x, z]) => [x, -0.5, z]);
  const top = polygon.map(([x, z], i) => [x * 0.86 + 0.04, 0.5 - (i % 3) * 0.07, z * 0.88 - 0.04]);
  for (let i = 0; i < polygon.length; i++) {
    const j = (i + 1) % polygon.length;
    vertices.push(...bottom[i], ...top[i], ...top[j], ...bottom[i], ...top[j], ...bottom[j]);
    if (i > 0 && j !== 0)
      vertices.push(...bottom[0], ...bottom[i], ...bottom[j], ...top[0], ...top[j], ...top[i]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}
function key(x, z) {
  return Math.floor(x / 0.95) + Math.floor(z / 0.95) * 8192;
}
function layerKey(p, base) {
  // Keep debris on a roof independent of any rubble directly below it.
  return key(p.x, p.z) + (base > 0.15 ? Math.ceil(base * 2) * 16777216 : 0);
}
function terrain(p) {
  if (Math.max(Math.abs(p.x), Math.abs(p.z)) >= 182 && !(Math.abs(p.x - 26) < 52 && Math.abs(p.z - 208) < 26))
    return -1.32;
  return Math.abs(p.x - Math.round(p.x / 52) * 52) > 20.7 || Math.abs(p.z - Math.round(p.z / 52) * 52) > 20.7
    ? 0
    : 0.15;
}
export function makeRubble(scene, fx, largeFloor = null) {
  // Separate rings keep light glass fallout from displacing all older masonry.
  function pool(geometry, material, capacity, shadow) {
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, capacity, items: [], slot: 0, colors: false, dirty: false };
  }
  const masonry = pool(
    fragment([
      [-0.5, -0.22],
      [-0.17, -0.5],
      [0.49, -0.39],
      [0.41, 0.4],
      [-0.33, 0.5],
    ]),
    new T.MeshLambertMaterial(),
    2550,
    true,
  );
  const frames = pool(cube, new T.MeshLambertMaterial(), 650, true);
  const glass = pool(
    fragment([
      [-0.5, -0.45],
      [0.5, -0.18],
      [-0.22, 0.5],
    ]),
    new T.MeshPhongMaterial({ shininess: 54, specular: 0xa1c9df }),
    900,
    false,
  );
  const pools = [masonry, frames, glass],
    piles = new Map();
  let time = 0,
    supportTime = 0,
    spall = 0,
    dust = 0;
  // This public query only reports the terrain and small fragments.
  function floor(p) {
    return terrain(p) + (piles.get(key(p.x, p.z))?.height || 0);
  }
  function depositBase(p) {
    const ground = terrain(p);
    if (!largeFloor || ground < 0) return ground;
    const support = largeFloor(p);
    return support > ground && support <= p.y + 0.8 ? support : ground;
  }
  function write(b) {
    b.pool.mesh.setMatrixAt(b.i, m.compose(b.p, b.q, b.size));
    b.pool.dirty = true;
  }
  function unstack(b) {
    if (!b.asleep) return;
    const heap = piles.get(b.cell);
    b.asleep = false;
    if (!heap) return;
    heap.height = Math.max(0, heap.height - b.height);
    heap.stack.delete(b);
    if (!heap.stack.size) piles.delete(b.cell);
    else
      for (const above of heap.stack)
        if (above.layer > b.layer) {
          above.layer -= b.height;
          above.p.y -= b.height;
          write(above);
        }
  }
  function settle(b, base, deck) {
    const p = b.p;
    b.asleep = true;
    b.cell = layerKey(p, base);
    b.deck = deck;
    b.base = base;
    let heap = piles.get(b.cell);
    if (!heap) piles.set(b.cell, (heap = { height: 0, stack: new Set() }));
    const s = b.size;
    b.layer = heap.height;
    b.height = Math.min(3.2 - b.layer, s.y * 0.88, s.x * s.y * s.z * 0.84);
    heap.height += b.height;
    heap.stack.add(b);
    // Keep the flatter face down and preserve each fragment's heading.
    const { x, y, z, w } = b.q;
    const heading = Math.atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y));
    const slant = (rand() - 0.5) * Math.min(0.54, (0.65 * s.y) / s.x + 0.46 * b.layer);
    b.q.setFromAxisAngle(up, heading).multiply(rot.setFromAxisAngle(b.spin, slant));
    p.y = base + b.layer + 0.46 * s.y;
  }
  function emit(pool, p, size, velocity, c, parent = null) {
    let i = pool.slot++ % pool.capacity;
    if (parent?.i === i) i = pool.slot++ % pool.capacity;
    let b = pool.items[i];
    if (!b) {
      b = { p: v(), v: v(), q: new T.Quaternion(), spin: v(), size: v(), i, pool };
      pool.items.push(b);
      pool.mesh.count = pool.items.length;
    } else unstack(b);
    b.p.copy(p);
    b.size.copy(size);
    b.v.copy(velocity);
    b.age = 0;
    b.asleep = false;
    b.secondary = !!parent;
    b.deck = null;
    b.spin.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    b.q.setFromAxisAngle(b.spin, rand() * 6.28);
    b.speed = (2.2 + rand() * 7.2) / Math.sqrt(0.35 + size.x);
    b.rebounds = 0;
    b.p.y = Math.max(b.p.y, floor(b.p) + 0.45 * size.y);
    pool.mesh.setColorAt(i, c);
    pool.colors = true;
    write(b);
  }

  const weights = [];
  function fracture(n, center, radius, transform, impact, quality = 1, impactSpeed = impact?.length() || 0) {
    const parts = n.parts;
    if (quality <= 0 || !parts.length) return;
    const severity = impact ? clamp((impactSpeed - 2) / 23, 0, 1) : clamp(0.65 + radius * 0.011, 0, 1);
    const density = impact ? 0.42 + 1.12 * severity : 0.96;
    const budget = (3 + Math.min(parts.length, 7)) * quality * density;
    const count = Math.max(1, Math.floor(budget + rand()));
    let weight = 0,
      pane = null,
      frame = null;
    for (let i = 0; i < parts.length; i++) {
      const a = parts[i];
      if (a.r < 0) pane = a;
      else if (Math.min(a.w, a.h, a.d) < 0.26 && !a.scar) frame = a;
      // Surface area, with a bias to visible frames and ribbon-like parts.
      const surface = a.w * a.h + a.w * a.d + a.h * a.d;
      weights[i] = weight += Math.sqrt(surface) * (a.scar ? 0.31 : 1);
    }
    for (let k = 0; k < count; k++) {
      let i = 0,
        t = weight * rand();
      while (weights[i] < t && i + 1 < parts.length) i++;
      const part = k === 0 ? parts[0] : k === 1 && pane ? pane : k === 2 && frame ? frame : parts[i];
      const { x, y, z, w, h, d } = part;
      const small = Math.min(w, h, d),
        big = Math.max(w, h, d);
      const mid = w + h + d - small - big;
      const type = part.r < 0 ? glass : mid < 0.75 && big > 2.6 * mid ? frames : masonry;
      source.set((rand() - 0.5) * w * 0.92, (rand() - 0.5) * h * 0.9, (rand() - 0.5) * d * 0.92);
      if (part.tiltX) source.applyAxisAngle(tiltAxis, part.tiltX);
      source.x += x;
      source.y += y;
      source.z += z;
      if (transform) source.applyMatrix4(transform);
      // A low-energy fall leaves slab-like pieces. Higher contact speeds
      // break the same material into more, smaller independent fragments.
      const lead = k === 0;
      const u = lead ? 0.68 + rand() * 0.32 : 0.12 + rand() ** 1.25 * 0.81;
      const cut = (2.28 - 1.11 * severity) * u;
      if (type === glass) {
        const edge = Math.min(0.91, big * (0.075 + 0.27 * rand())) * (1 - severity * 0.25);
        sz.set(edge, 0.027 + 0.026 * rand(), edge * (0.47 + rand() * 0.52));
      } else if (type === frames) {
        sz.set(
          Math.min(big, cut * 1.18),
          small * (0.71 + 0.28 * rand()),
          Math.min(mid, cut) * (0.58 + rand() * 0.4),
        );
      } else {
        const extent = Math.min(big, cut);
        sz.set(
          extent,
          Math.min(small, extent * 0.72) * (0.5 + rand() * 0.5),
          Math.min(extent, mid) * (0.52 + rand() * 0.49),
        );
      }
      const lift = clamp(1.35 - Math.cbrt(sz.x * sz.y * sz.z), 0.56, 1.25);
      if (impact) {
        const spray = (0.38 + severity * 7.7) * lift;
        const carry = 0.29 + rand() * 0.19;
        vel.set(
          impact.x * carry + (rand() - 0.5) * spray,
          impact.y * carry + rand() * spray,
          impact.z * carry + (rand() - 0.5) * spray,
        );
        if (source.y < floor(source) + 1.55) vel.y = Math.abs(vel.y) * 0.45 + 0.2 * spray;
      } else {
        vel.copy(source).sub(center);
        const speed = (3.9 + rand() * 8.5 + Math.max(0, radius - vel.length()) * 0.72) * lift;
        vel.normalize().multiplyScalar(speed);
        vel.x += (rand() - 0.5) * 4;
        vel.z += (rand() - 0.5) * 4;
        vel.y += 1 + rand() * 4.6;
      }
      col.setRGB(Math.abs(part.r), part.g, part.b);
      if (type === glass) col.lerp(glassTint, rand() * 0.55 + 0.08);
      col.multiplyScalar(0.63 + 0.52 * rand());
      emit(type, source, sz, vel, col);
    }
  }

  function shatter(b, speed) {
    // Occasional secondary fractures on hard landings. The one-generation
    // limit prevents cascading particle work during a city-wide collapse.
    const factor = clamp((speed - 11) / 18, 0, 1);
    if (b.secondary || factor === 0 || b.size.x < 0.66 || b.size.z < 0.4 || rand() > factor || spall < 2)
      return;
    spall -= 2;
    b.pool.mesh.getColorAt(b.i, col);
    b.size.multiplyScalar(0.67);
    b.secondary = true;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1;
      sz.copy(b.size).multiplyScalar(0.52 + rand() * 0.43);
      source.copy(b.p);
      source.x += sign * b.size.x * 0.44;
      vel.set(
        b.v.x * 0.5 + sign * factor * 3.1,
        rand() * 2 * factor,
        (rand() - 0.5) * 4 * factor + b.v.z * 0.58,
      );
      emit(masonry, source, sz, vel, col, b);
    }
  }
  function update(dt, wall) {
    time += dt;
    spall = Math.min(26, spall + dt * 132);
    dust = Math.min(2, dust + dt * 4);
    const check = time > supportTime;
    if (check) supportTime = time + 0.19;
    let changed = false;
    for (const pool of pools) {
      const drag = Math.exp(-dt * (pool === glass ? 0.46 : pool === frames ? 0.15 : 0.083));
      for (const b of pool.items) {
        if (b.asleep) {
          if (!check || b.base <= 0.15 || (b.deck ? b.deck.alive : depositBase(b.p) >= b.base - 0.23))
            continue;
          unstack(b);
          b.age = b.rebounds = 0;
          b.v.set(0, 0, 0);
          b.speed = 1.2;
        }
        changed = true;
        const p = b.p,
          V = b.v;
        b.age += dt;
        V.y -= 9.81 * dt;
        V.multiplyScalar(drag);
        point.copy(p);
        p.addScaledVector(V, dt);
        // A broad flat deck supports chips too. Track its owner so that an
        // opening formed by a later impact releases the pieces resting on it.
        let deck = null,
          deckTop = 0;
        if (V.y < 0 && p.y > 1.3) {
          probe.copy(p);
          probe.y -= 0.5 * b.size.y;
          const n = wall(probe)?.n;
          const slab = n?.parts[0];
          if (slab && !slab.tiltX && slab.w > 3 && slab.d > 3) {
            const top = slab.y + slab.h * 0.5;
            if (point.y >= top - 0.02 && probe.y <= top) {
              deck = n;
              deckTop = top;
            }
          }
        }
        if (!deck && b.age > 0.085 && b.age < 4 && p.y > 0.85 && wall(p) && !wall(point)) {
          p.copy(point);
          V.x *= -0.29;
          V.z *= -0.29;
          V.y = -Math.abs(V.y) * 0.7;
        }
        if (V.y < 0) {
          const base = deck ? deckTop : depositBase(p);
          const surface = base + (piles.get(layerKey(p, base))?.height || 0);
          if (p.y < surface + 0.5 * b.size.y) {
            p.y = surface + 0.5 * b.size.y;
            if (pool === masonry) {
              if (V.y < -14 && dust >= 1 && rand() < 0.12) {
                dust--;
                fx.crumble(p, 1.12);
              }
              shatter(b, -V.y);
            }
            p.y = surface + 0.5 * b.size.y;
            V.y *= -(0.12 + rand() * 0.13);
            V.x *= 0.57;
            V.z *= 0.57;
            b.speed *= 0.46;
            if (++b.rebounds >= 3 || V.lengthSq() < 1.7 || b.age > 7) settle(b, base, deck);
          }
        }
        if (!b.asleep) b.q.premultiply(rot.setFromAxisAngle(b.spin, b.speed * dt));
        write(b);
      }
    }
    for (const pool of pools) {
      if (pool.dirty) {
        pool.mesh.instanceMatrix.needsUpdate = true;
        changed = true;
      }
      if (pool.colors) pool.mesh.instanceColor.needsUpdate = true;
      pool.dirty = pool.colors = false;
    }
    return changed;
  }
  function scatter(center, r) {
    for (const pool of pools)
      for (const b of pool.items)
        if (b.p.distanceToSquared(center) < r * r) {
          unstack(b);
          b.age = b.rebounds = 0;
          b.v
            .copy(b.p)
            .sub(center)
            .normalize()
            .multiplyScalar((5 + rand() * 8) / (0.75 + 0.4 * b.size.x));
          b.v.y += 3 + rand() * 5;
          b.speed = 3 + rand() * 4;
        }
  }
  function clear() {
    for (const pool of pools) {
      pool.mesh.count = pool.items.length = pool.slot = 0;
      pool.dirty = pool.colors = false;
    }
    piles.clear();
    spall = dust = supportTime = time = 0;
  }
  return { fracture, scatter, update, clear, floor };
}
