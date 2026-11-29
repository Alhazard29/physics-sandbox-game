// The physics engine: a small impulse-based rigid-body solver written for this game.
// Gravity, circle/box/plank bodies, SAT collision for boxes, circle-box and circle-circle
// narrow phases, friction, restitution, positional correction and sleeping bodies.
import { vDot, vSub, vNorm, clamp } from './vec.js';
import { boxCorners, boxAxes, bodyBounds, pointVelocity } from './shapes.js';

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GROUND_Y = 740;

const SLEEP_SPEED = 20;
const SLEEP_TIME = 0.5;
const MAX_BODIES = 130;

export class World {
  constructor() {
    this.bodies = [];
    this.gravity = 1400;
    this.gravityMode = 'normal'; // normal | low | zero
    this.time = 0;
    this.impacts = []; // {x, y, strength} filled each step for sound + particles
    this.wind = 0; // remaining wind time (s); windForce is its direction * strength
    this.windForce = 0;
  }

  add(body) {
    if (this.bodies.length >= MAX_BODIES) {
      // Drop the oldest non-static body to keep the simulation bounded.
      const idx = this.bodies.findIndex((b) => !b.static);
      if (idx >= 0) this.bodies.splice(idx, 1);
    }
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    const i = this.bodies.indexOf(body);
    if (i >= 0) this.bodies.splice(i, 1);
  }

  removeAllDynamic() {
    this.bodies = this.bodies.filter((b) => b.static);
  }

  dynamicCount() {
    let n = 0;
    for (const b of this.bodies) if (!b.static) n++;
    return n;
  }

  setGravityMode(mode) {
    this.gravityMode = mode;
    this.gravity = mode === 'low' ? 520 : mode === 'zero' ? 0 : 1400;
    for (const b of this.bodies) if (!b.static) this.wake(b);
  }

  cycleGravity() {
    const order = ['normal', 'low', 'zero'];
    const next = order[(order.indexOf(this.gravityMode) + 1) % order.length];
    this.setGravityMode(next);
    return next;
  }

  wake(body) {
    body.sleeping = false;
    body.sleepTime = 0;
  }

  wakeNear(x, y, radius) {
    for (const b of this.bodies) {
      if (b.static || !b.sleeping) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < radius * radius) this.wake(b);
    }
  }

  /** A radial explosion: throws bodies away from (x, y) and wakes everything nearby. */
  explode(x, y, power = 900) {
    const radius = 260;
    for (const b of this.bodies) {
      if (b.static) continue;
      const dx = b.x - x;
      const dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 40) continue;
      this.wake(b);
      const fall = 1 - Math.min(1, d / radius);
      const dir = d < 1 ? { x: 0, y: -1 } : { x: dx / d, y: dy / d };
      const kick = power * (0.35 + 0.65 * fall);
      b.vx += dir.x * kick;
      b.vy += dir.y * kick - 160 * fall;
      b.av += (Math.random() - 0.5) * 6 * fall;
    }
    this.impacts.push({ x, y, strength: 1 });
  }

  /** A gust of wind pushing every dynamic body sideways for `seconds`. */
  gust(direction, seconds = 1.4) {
    this.wind = seconds;
    this.windForce = direction * 520;
    for (const b of this.bodies) if (!b.static) this.wake(b);
  }

  step(dt) {
    this.time += dt;
    this.impacts.length = 0;
    const g = this.gravity;
    for (const b of this.bodies) {
      if (b.static || b.sleeping) continue;
      b.vy += g * dt;
      if (this.wind > 0) b.vx += this.windForce * dt * b.invMass * 60;
      // Mild air drag so nothing accelerates forever.
      b.vx *= 1 - 0.02 * dt * 60 * 0.016;
      b.vy *= 1 - 0.004 * dt * 60 * 0.016;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
      // Angular damping.
      b.av *= 1 - 0.06 * dt * 60 * 0.016;
    }
    if (this.wind > 0) this.wind -= dt;

    // Broad phase: naive pairs, cheap at our body counts.
    const contacts = [];
    const list = this.bodies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const ba = bodyBounds(a);
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (a.static && b.static) continue;
        if (a.sleeping && b.sleeping) continue;
        const bb = bodyBounds(b);
        if (ba.maxX < bb.minX || bb.maxX < ba.minX || ba.maxY < bb.minY || bb.maxY < ba.minY) continue;
        contacts.push(...collide(a, b));
      }
    }
    // Solve in several passes for stable stacks: sequential impulses converge
    // only after a few rounds, and a single pass leaves one corner's impulse
    // unanswered by the other, which walks stacks sideways. Each pass runs
    // normals first, then friction (see solveNormal/solveFriction).
    for (let pass = 0; pass < 10; pass++) {
      for (const c of contacts) solveNormal(c, this, pass === 0);
      for (const c of contacts) solveFriction(c);
    }
    // Sleep check, AFTER solving: gravity is added before the solve, so a body
    // resting on the ground still carries one step of fall speed at solve time
    // and would never be seen as still if checked earlier.
    for (const b of this.bodies) {
      if (b.static || b.sleeping) continue;
      const speedSq = b.vx * b.vx + b.vy * b.vy;
      if (speedSq < SLEEP_SPEED * SLEEP_SPEED && Math.abs(b.av) < 0.25) {
        b.sleepTime += dt;
        if (b.sleepTime > SLEEP_TIME) {
          b.sleeping = true;
          b.vx = 0;
          b.vy = 0;
          b.av = 0;
        }
      } else {
        b.sleepTime = 0;
      }
    }
    for (const c of contacts) {
      if (c.impact > 90) this.impacts.push({ x: c.point.x, y: c.point.y, strength: Math.min(1, c.impact / 700) });
    }
  }
}

// ---------------------------------------------------------------- narrow phase

export function collide(a, b) {
  const aCircle = a.kind === 'circle' || a.kind === 'wheel';
  const bCircle = b.kind === 'circle' || b.kind === 'wheel';
  if (aCircle && bCircle) {
    const c = circleCircle(a, b);
    return c ? [c] : [];
  }
  if (aCircle && !bCircle) {
    const c = circleBox(a, b);
    return c ? [c] : [];
  }
  if (!aCircle && bCircle) {
    const c = circleBox(b, a);
    if (!c) return [];
    c.normal = { x: -c.normal.x, y: -c.normal.y };
    const t = c.a;
    c.a = c.b;
    c.b = t;
    return [c];
  }
  return boxBox(a, b);
}

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  const n = { x: dx / dist, y: dy / dist };
  return {
    a,
    b,
    normal: n,
    penetration: min - dist,
    point: { x: a.x + n.x * a.r, y: a.y + n.y * a.r },
    impact: 0,
  };
}

function circleBox(circle, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = clamp(lx, -hw, hw);
  const cy = clamp(ly, -hh, hh);
  let nx = lx - cx;
  let ny = ly - cy;
  let dist = Math.hypot(nx, ny);
  let penetration;
  let localNormal;
  if (dist > 0.0001) {
    if (dist >= circle.r) return null;
    penetration = circle.r - dist;
    // From the circle toward the box: the solver reads the normal as pointing
    // from the contact's first body (the circle) to its second (the box).
    localNormal = { x: -nx / dist, y: -ny / dist };
  } else {
    // Circle centre is inside the box: push out along the shallowest axis.
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    if (px < py) {
      penetration = px + circle.r;
      localNormal = { x: lx >= 0 ? -1 : 1, y: 0 };
    } else {
      penetration = py + circle.r;
      localNormal = { x: 0, y: ly >= 0 ? -1 : 1 };
    }
    dist = 0;
  }
  const wc = Math.cos(box.angle);
  const ws = Math.sin(box.angle);
  const normal = { x: localNormal.x * wc - localNormal.y * ws, y: localNormal.x * ws + localNormal.y * wc };
  const closestLocal = { x: cx, y: cy };
  const point = {
    x: box.x + closestLocal.x * wc - closestLocal.y * ws,
    y: box.y + closestLocal.x * ws + closestLocal.y * wc,
  };
  return { a: circle, b: box, normal, penetration, point, impact: 0 };
}

function boxBox(a, b) {
  const axesA = boxAxes(a);
  const axesB = boxAxes(b);
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  // SAT: the least-penetrating axis is the collision normal, and the box that
  // owns that axis is the reference face for the contact manifold.
  let minPen = Infinity;
  let minAxis = null;
  let refIsA = true;
  const allAxes = [
    { axis: axesA[0], ownerA: true },
    { axis: axesA[1], ownerA: true },
    { axis: axesB[0], ownerA: false },
    { axis: axesB[1], ownerA: false },
  ];
  for (const { axis, ownerA } of allAxes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const d = vDot(p, axis);
      if (d < minA) minA = d;
      if (d > maxA) maxA = d;
    }
    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const d = vDot(p, axis);
      if (d < minB) minB = d;
      if (d > maxB) maxB = d;
    }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return [];
    if (overlap < minPen) {
      minPen = overlap;
      minAxis = axis;
      refIsA = ownerA;
    }
  }
  const ref = refIsA ? a : b;
  const inc = refIsA ? b : a;
  // Normal points from the reference body to the incident body.
  let normal = minAxis;
  const toInc = vSub({ x: inc.x, y: inc.y }, { x: ref.x, y: ref.y });
  if (vDot(toInc, normal) < 0) normal = { x: -normal.x, y: -normal.y };
  // Reference face: the face of `ref` whose outward normal best matches `normal`.
  const refFace = bestFace(ref, normal);
  // Incident face: the face of `inc` whose outward normal best matches -normal.
  const incFace = bestFace(inc, { x: -normal.x, y: -normal.y });
  // Clip the incident face segment by the reference face's side planes.
  const tangent = vNorm({ x: refFace[1].x - refFace[0].x, y: refFace[1].y - refFace[0].y });
  let points = clipSegment(incFace, { x: -tangent.x, y: -tangent.y }, -vDot(tangent, refFace[0]));
  if (points.length === 0) return [];
  points = clipSegment(points, tangent, vDot(tangent, refFace[1]));
  if (points.length === 0) return [];
  // Keep the clipped points that actually touch the reference face. The
  // solver reads the normal as pointing from the first body (a) to the second
  // (b); the manifold's normal points from the reference body to the incident
  // one, so flip it when the reference body is b.
  const outNormal = refIsA ? normal : { x: -normal.x, y: -normal.y };
  const contacts = [];
  for (const p of points) {
    const separation = vDot(vSub(p, refFace[0]), normal);
    if (separation > 1) continue;
    contacts.push({
      a,
      b,
      normal: outNormal,
      penetration: Math.max(minPen, -separation),
      point: p,
      impact: 0,
    });
  }
  return contacts;
}

/** The face (two world-space corners) of a box whose outward normal best matches `dir`. */
function bestFace(body, dir) {
  const corners = boxCorners(body);
  const axes = boxAxes(body);
  let best = 0;
  let bestDot = -Infinity;
  for (let i = 0; i < 2; i++) {
    const d = vDot(axes[i], dir);
    if (d > bestDot) {
      bestDot = d;
      best = i;
    }
    const dNeg = vDot({ x: -axes[i].x, y: -axes[i].y }, dir);
    if (dNeg > bestDot) {
      bestDot = dNeg;
      best = i + 2;
    }
  }
  // Face 0/1: +x / +y axis side; face 2/3: -x / -y axis side.
  if (best === 0) return [corners[1], corners[2]];
  if (best === 1) return [corners[2], corners[3]];
  if (best === 2) return [corners[3], corners[0]];
  return [corners[0], corners[1]];
}

/** Sutherland clip of a segment against one half-plane (keep dot(n, p) - offset <= 0). */
function clipSegment(segment, n, offset) {
  const out = [];
  const d0 = vDot(n, segment[0]) - offset;
  const d1 = vDot(n, segment[1]) - offset;
  if (d0 <= 0) out.push(segment[0]);
  if (d1 <= 0) out.push(segment[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({
      x: segment[0].x + (segment[1].x - segment[0].x) * t,
      y: segment[0].y + (segment[1].y - segment[0].y) * t,
    });
  }
  return out;
}

// ---------------------------------------------------------------- solver
//
// Two phases per pass: first all normal impulses, then all friction
// impulses. Friction must see the velocity AFTER the normal impulses have
// removed the approach speed — solving friction per contact, right after
// that contact's normal impulse, feeds it the mid-solve velocity (gravity's
// per-step tap plus one corner's spin) and the resulting spurious friction
// walks stacks sideways. c.jn carries this pass's normal impulse into the
// friction phase, where it sets the Coulomb clamp.

function solveNormal(c, world, correctPosition) {
  const { a, b } = c;
  const invMass = a.invMass + b.invMass;
  if (invMass === 0) return;
  const ra = { x: c.point.x - a.x, y: c.point.y - a.y };
  const rb = { x: c.point.x - b.x, y: c.point.y - b.y };
  const va = pointVelocity(a, c.point);
  const vb = pointVelocity(b, c.point);
  const rv = { x: vb.x - va.x, y: vb.y - va.y };
  const vn = vDot(rv, c.normal);
  // Wake a sleeping body only on a real hit. A resting stack's own solver
  // jitter is far below this, and waking on every touch lets a body drift
  // for a whole wake cycle before it can fall asleep again.
  const relSpeed = Math.hypot(rv.x, rv.y);
  if (a.sleeping && !b.sleeping && relSpeed > 60) world.wake(a);
  if (b.sleeping && !a.sleeping && relSpeed > 60) world.wake(b);
  if (a.sleeping && b.sleeping) return;
  c.impact = Math.max(c.impact, -vn);

  // Positional correction (split impulse, small slop) — first pass only.
  if (correctPosition) {
    const slop = 0.5;
    const percent = 0.45;
    const corr = (Math.max(c.penetration - slop, 0) / invMass) * percent;
    a.x -= c.normal.x * corr * a.invMass;
    a.y -= c.normal.y * corr * a.invMass;
    b.x += c.normal.x * corr * b.invMass;
    b.y += c.normal.y * corr * b.invMass;
  }

  c.jn = 0;
  if (vn >= 0) return;
  // Restitution only for real impacts: below this approach speed a resting
  // contact gets none, or gravity's per-step tap would keep stacks bouncing
  // and every landing would kick a corner and spin the body.
  const restitution = -vn > 260 ? Math.min(a.restitution, b.restitution) : 0;
  const raCrossN = ra.x * c.normal.y - ra.y * c.normal.x;
  const rbCrossN = rb.x * c.normal.y - rb.y * c.normal.x;
  const massSum = invMass + raCrossN * raCrossN * a.invInertia + rbCrossN * rbCrossN * b.invInertia;
  const jn = (-(1 + restitution) * vn) / massSum;
  const impulse = { x: c.normal.x * jn, y: c.normal.y * jn };
  applyImpulse(a, impulse, ra, -1);
  applyImpulse(b, impulse, rb, 1);
  c.jn = jn;
}

function solveFriction(c) {
  const { a, b } = c;
  const invMass = a.invMass + b.invMass;
  if (invMass === 0 || a.sleeping || b.sleeping) return;
  if (!c.jn) return; // No normal force this pass, so no friction.
  const ra = { x: c.point.x - a.x, y: c.point.y - a.y };
  const rb = { x: c.point.x - b.x, y: c.point.y - b.y };
  const va = pointVelocity(a, c.point);
  const vb = pointVelocity(b, c.point);
  const rv = { x: vb.x - va.x, y: vb.y - va.y };
  if (vDot(rv, c.normal) > 1) return; // Separating: no friction.
  // Coulomb friction, with the tangent's own effective mass: the rotational
  // terms use the tangent, not the normal.
  const tangent = { x: -c.normal.y, y: c.normal.x };
  const raCrossT = ra.x * tangent.y - ra.y * tangent.x;
  const rbCrossT = rb.x * tangent.y - rb.y * tangent.x;
  const massSumT = invMass + raCrossT * raCrossT * a.invInertia + rbCrossT * rbCrossT * b.invInertia;
  const vt = vDot(rv, tangent);
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = (-vt / massSumT) * 0.9;
  const maxFriction = mu * c.jn;
  jt = clamp(jt, -maxFriction, maxFriction);
  const fImpulse = { x: tangent.x * jt, y: tangent.y * jt };
  applyImpulse(a, fImpulse, ra, -1);
  applyImpulse(b, fImpulse, rb, 1);
}

function applyImpulse(body, impulse, r, sign) {
  if (body.invMass === 0) return;
  body.vx += sign * impulse.x * body.invMass;
  body.vy += sign * impulse.y * body.invMass;
  const cross = r.x * impulse.y - r.y * impulse.x;
  body.av += sign * cross * body.invInertia;
}
