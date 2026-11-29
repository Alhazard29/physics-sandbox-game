// Toppleworks — a physics sandbox game. All code written fresh in this session.
// Vector helpers: tiny 2D vector math used by the physics engine.
export function v(x = 0, y = 0) {
  return { x, y };
}

export function vAdd(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function vSub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function vScale(a, s) {
  return { x: a.x * s, y: a.y * s };
}

export function vDot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function vCross(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function vLen(a) {
  return Math.hypot(a.x, a.y);
}

export function vLenSq(a) {
  return a.x * a.x + a.y * a.y;
}

export function vNorm(a) {
  const l = vLen(a);
  return l > 0.000001 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
}

export function vPerp(a) {
  return { x: -a.y, y: a.x };
}

/** Rotate a vector by angle (radians). */
export function vRot(a, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
