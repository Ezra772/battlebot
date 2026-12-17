/**
 * Pure 2D vector math utilities for deterministic rigid-body physics.
 */
export const Vector2 = {
  create(x = 0, y = 0) {
    return { x, y };
  },

  clone(v) {
    return { x: v.x, y: v.y };
  },

  add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
  },

  sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
  },

  scale(v, s) {
    return { x: v.x * s, y: v.y * s };
  },

  dot(a, b) {
    return a.x * b.x + a.y * b.y;
  },

  /** 2D scalar cross product (z-component of a x b) */
  cross(a, b) {
    return a.x * b.y - a.y * b.x;
  },

  /** Scalar omega x vector r -> (-omega * r.y, omega * r.x) */
  crossSV(s, v) {
    return { x: -s * v.y, y: s * v.x };
  },

  lenSq(v) {
    return v.x * v.x + v.y * v.y;
  },

  len(v) {
    return Math.hypot(v.x, v.y);
  },

  distSq(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  },

  dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  },

  normalize(v) {
    const length = Math.hypot(v.x, v.y);
    if (length < 1e-9) return { x: 1, y: 0 };
    return { x: v.x / length, y: v.y / length };
  },

  perp(v) {
    return { x: -v.y, y: v.x };
  },

  rotate(v, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return {
      x: v.x * c - v.y * s,
      y: v.x * s + v.y * c,
    };
  },

  lerp(a, b, t) {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    };
  },

  clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  },

  normalizeAngle(angle) {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  },

  lerpAngle(a, b, t) {
    const diff = Vector2.normalizeAngle(b - a);
    return a + diff * t;
  },
};
