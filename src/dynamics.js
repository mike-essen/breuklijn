import R from '@dimforge/rapier3d-compat';
import * as T from 'three';
import { H, S } from './buildings.js';

const v = () => new T.Vector3(),
  zero = v();
const lever = v(),
  velocityA = v(),
  velocityB = v(),
  relative = v();
export const STEP = 1 / 60;

// Adjacent intact cells form maximal boxes. Broken or L-shaped levels keep their
// holes without paying the cost of a collider for every window, car and rail.
function boxes(nodes, emit) {
  if (!nodes.length) return;
  const b = nodes[0].building;
  const { nx, nz } = b.lot;
  const layer = nx * nz,
    left = new Set(nodes.map((n) => n.id));
  for (const n of nodes) {
    if (!left.delete(n.id)) continue;
    const start = n.id;
    let sx = 1,
      sz = 1,
      sy = 1;
    while (n.i + sx < nx && left.delete(start + sx)) sx++;
    outer: while (n.j + sz < nz) {
      let id = start + sz * nx;
      for (let i = 0; i < sx; i++) if (!left.has(id + i)) break outer;
      for (let i = 0; i < sx; i++) left.delete(id + i);
      sz++;
    }
    outer: while (n.k + sy < b.lot.f) {
      const id = start + layer * sy;
      for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) if (!left.has(id + j * nx + i)) break outer;
      for (let j = 0; j < sz; j++) for (let i = 0; i < sx; i++) left.delete(id + j * nx + i);
      sy++;
    }
    emit(
      n.pos.x + (sx - 1) * S * 0.5,
      n.pos.y + (sy - 1) * H * 0.5,
      n.pos.z + (sz - 1) * S * 0.5,
      sx * S,
      sy * H,
      sz * S,
    );
  }
}
export function velocityAt(a, point, out = v()) {
  if (!a?.speed) return out.set(0, 0, 0);
  return out.crossVectors(a.omega, lever.copy(point).sub(a.p)).add(a.speed);
}
function pose(a) {
  a.rb.translation(a.p);
  a.rb.rotation(a.q);
  a.rb.linvel(a.speed);
  a.rb.angvel(a.omega);
  const offset = lever.copy(a.origin).applyQuaternion(a.q).negate().add(a.p);
  a.matrix.makeRotationFromQuaternion(a.q).setPosition(offset);
  const mesh = a.batch.mesh;
  mesh.matrix.copy(a.matrix);
  mesh.matrixWorldNeedsUpdate = true;
}
export function physics() {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 6;
  const events = new R.EventQueue(true);
  world.createCollider(R.ColliderDesc.cuboid(182, 0.5, 182).setTranslation(0, -0.36, 0).setFriction(0.87));
  world.createCollider(R.ColliderDesc.cuboid(52, 0.5, 26).setTranslation(26, -0.36, 208).setFriction(0.87));
  world.createCollider(R.ColliderDesc.cuboid(1500, 0.5, 1500).setTranslation(0, -1.82, 0).setFriction(0.96));
  function remove(owner) {
    if (owner.rb) {
      world.removeRigidBody(owner.rb);
      owner.rb = null;
    }
  }
  function attach(owner, nodes, dynamic = false) {
    remove(owner);
    const p = dynamic ? owner.p : zero,
      o = dynamic ? owner.origin : zero;
    const desc = dynamic
      ? R.RigidBodyDesc.dynamic()
          .setRotation(owner.q)
          .setLinvel(owner.speed.x, owner.speed.y, owner.speed.z)
          .setAngvel(owner.omega)
          .setLinearDamping(0.055)
          .setAngularDamping(0.24)
      : R.RigidBodyDesc.fixed();
    const body = world.createRigidBody(desc.setTranslation(p.x, p.y, p.z));
    owner.rb = body;
    boxes(nodes, (x, y, z, w, h, d) => {
      const box = R.ColliderDesc.cuboid(w * 0.5 - 0.035, h * 0.5 - 0.025, d * 0.5 - 0.035)
        .setTranslation(x - o.x, y - o.y, z - o.z)
        .setFriction(0.69)
        .setRestitution(0.015)
        .setMass((w * h * d) / (S * S * H));
      if (dynamic)
        box.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2.5);
      const c = world.createCollider(box, body);
      c.owner = owner;
    });
    if (dynamic) pose(owner);
  }
  function step(active, hit) {
    world.step(events);
    // Use pre-solve point velocities. A tower can be nearly stationary at its
    // hinge while its roof sweeps into another building at high speed.
    events.drainContactForceEvents((e) => {
      const ca = world.getCollider(e.collider1()),
        cb = world.getCollider(e.collider2());
      if (!ca || !cb) return;
      const a = ca.owner,
        b = cb.owner;
      if (!a?.speed && !b?.speed) return;
      const impulse = e.totalForceMagnitude() * STEP;
      if (impulse < 0.075) return;
      world.contactPair(ca, cb, (manifold, flipped) => {
        const count = manifold.numSolverContacts();
        if (!count) return;
        const normal = v()
          .copy(manifold.normal())
          .multiplyScalar(flipped ? -1 : 1);
        const samples = [];
        for (let i = 0; i < count; i++) {
          const point = v().copy(manifold.solverContactPoint(i));
          velocityAt(a, point, velocityA);
          velocityAt(b, point, velocityB);
          relative.subVectors(velocityA, velocityB);
          const approach = relative.dot(normal);
          if (approach < 0.35) continue;
          const speed = Math.sqrt(approach * approach * 0.975 + relative.lengthSq() * 0.025);
          samples.push({ point, speed, relative: relative.clone(), impulse: impulse / count });
        }
        if (samples.length) {
          if (a?.speed) hit(a, b, normal, samples, impulse);
          if (b?.speed)
            hit(
              b,
              a,
              normal.clone().negate(),
              samples.map((s) => ({ ...s, relative: s.relative.clone().negate() })),
              impulse,
            );
        }
      });
    });
    for (const a of active) pose(a);
  }
  return {
    attach,
    remove,
    step,
    dispose() {
      events.free();
      world.free();
    },
  };
}
