// Body factory: every physical thing in the sandbox is a body made here.
// Circles (balls, wheels), boxes (crates) and planks (thin boxes) share one shape:
// a circle has r, a box has w/h and an angle. Static bodies never move.
import { v } from './vec.js';

let nextId = 1;

const DENSITY = 0.0011;

function base(kind, x, y, opts) {
  const body = {
    id: nextId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: opts.angle || 0,
    av: 0,
    restitution: opts.restitution ?? 0.05,
    friction: opts.friction ?? 0.45,
    static: !!opts.static,
    sleeping: false,
    sleepTime: 0,
    color: opts.color || '#c98f4e',
    label: opts.label || '',
    born: Date.now(),
  };
  if (body.static) body.invMass = 0;
  return body;
}

export function makeCircle(x, y, r, opts = {}) {
  const body = base('circle', x, y, opts);
  body.r = r;
  const mass = Math.PI * r * r * (opts.density ?? DENSITY);
  body.invMass = body.static ? 0 : 1 / mass;
  body.inertia = 0.5 * mass * r * r;
  body.invInertia = body.static ? 0 : 1 / body.inertia;
  body.w = r * 2;
  body.h = r * 2;
  return body;
}

export function makeBox(x, y, w, h, opts = {}) {
  const body = base('box', x, y, opts);
  body.w = w;
  body.h = h;
  const mass = w * h * (opts.density ?? DENSITY);
  body.invMass = body.static ? 0 : 1 / mass;
  body.inertia = (mass * (w * w + h * h)) / 12;
  body.invInertia = body.static ? 0 : 1 / body.inertia;
  return body;
}

/** A plank is a long thin box. */
export function makePlank(x, y, len, opts = {}) {
  const body = makeBox(x, y, len, opts.thick || 14, {
    ...opts,
    density: opts.density ?? DENSITY,
    restitution: opts.restitution ?? 0.05,
    friction: opts.friction ?? 0.6,
  });
  body.kind = 'plank';
  return body;
}

/** A wheel: a circle with a hub, rolls with low friction. */
export function makeWheel(x, y, r, opts = {}) {
  const body = makeCircle(x, y, r, {
    ...opts,
    restitution: opts.restitution ?? 0.35,
    friction: opts.friction ?? 0.12,
  });
  body.kind = 'wheel';
  return body;
}

/** The four corners of a box body in world space, clockwise from top-left. */
export function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const local = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ];
  return local.map((p) => ({
    x: body.x + p.x * c - p.y * s,
    y: body.y + p.x * s + p.y * c,
  }));
}

/** The two axes of a box body (unit vectors along its local x and y). */
export function boxAxes(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

/** A point on the body, in world space, from a local offset. */
export function bodyPoint(body, local) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return {
    x: body.x + local.x * c - local.y * s,
    y: body.y + local.x * s + local.y * c,
  };
}

/** Velocity of a point on a rotating body. */
export function pointVelocity(body, point) {
  const r = { x: point.x - body.x, y: point.y - body.y };
  return {
    x: body.vx - body.av * r.y,
    y: body.vy + body.av * r.x,
  };
}

/** The body's axis-aligned bounding box, for the broad phase. */
export function bodyBounds(body) {
  if (body.kind === 'circle' || body.kind === 'wheel') {
    return { minX: body.x - body.r, maxX: body.x + body.r, minY: body.y - body.r, maxY: body.y + body.r };
  }
  const corners = boxCorners(body);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of corners) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

export function makeStaticBox(x, y, w, h, opts = {}) {
  return makeBox(x, y, w, h, { ...opts, static: true });
}

export function worldPos() {
  return v(0, 0);
}
