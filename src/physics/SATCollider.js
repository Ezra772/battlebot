import { Vector2 } from './Vector2.js';

/**
 * Separating Axis Theorem (SAT) narrow-phase collision detector
 * for convex polygons, circles, and inward arena half-planes.
 */
function projectPolygon(verts, axis) {
  let min = Vector2.dot(verts[0], axis);
  let max = min;
  for (let i = 1; i < verts.length; i++) {
    const p = Vector2.dot(verts[i], axis);
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function getPolygonCenter(verts) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < verts.length; i++) {
    x += verts[i].x;
    y += verts[i].y;
  }
  return { x: x / verts.length, y: y / verts.length };
}

function findBestEdge(verts, normal) {
  let bestIdx = 0;
  let maxProj = -Infinity;
  for (let i = 0; i < verts.length; i++) {
    const proj = Vector2.dot(verts[i], normal);
    if (proj > maxProj) {
      maxProj = proj;
      bestIdx = i;
    }
  }
  const v = verts[bestIdx];
  const vPrev = verts[(bestIdx - 1 + verts.length) % verts.length];
  const vNext = verts[(bestIdx + 1) % verts.length];

  const leftDir = Vector2.normalize(Vector2.sub(v, vNext));
  const rightDir = Vector2.normalize(Vector2.sub(v, vPrev));

  if (Math.abs(Vector2.dot(rightDir, normal)) <= Math.abs(Vector2.dot(leftDir, normal))) {
    return { v1: vPrev, v2: v, maxVertex: v };
  }
  return { v1: v, v2: vNext, maxVertex: v };
}

function clipSegmentToLine(v1, v2, normal, offset) {
  const clipped = [];
  const d1 = Vector2.dot(normal, v1) - offset;
  const d2 = Vector2.dot(normal, v2) - offset;
  if (d1 >= 0) clipped.push(v1);
  if (d2 >= 0) clipped.push(v2);
  if (d1 * d2 < 0) {
    const e = Vector2.sub(v2, v1);
    const u = d1 / (d1 - d2);
    clipped.push(Vector2.add(v1, Vector2.scale(e, u)));
  }
  return clipped;
}

function computeContactPoint(vertsA, vertsB, normal) {
  const eA = findBestEdge(vertsA, normal);
  const eB = findBestEdge(vertsB, Vector2.scale(normal, -1));

  const edgeVecA = Vector2.sub(eA.v2, eA.v1);
  const edgeVecB = Vector2.sub(eB.v2, eB.v1);

  let refEdge = eA;
  let incEdge = eB;
  let flip = false;

  if (Math.abs(Vector2.dot(edgeVecA, normal)) > Math.abs(Vector2.dot(edgeVecB, normal))) {
    refEdge = eB;
    incEdge = eA;
    flip = true;
  }

  const refVec = Vector2.normalize(Vector2.sub(refEdge.v2, refEdge.v1));
  const o1 = Vector2.dot(refVec, refEdge.v1);
  let clipped = clipSegmentToLine(incEdge.v1, incEdge.v2, refVec, o1);
  if (clipped.length < 2) return flip ? eA.maxVertex : eB.maxVertex;

  const negRefVec = Vector2.scale(refVec, -1);
  const o2 = Vector2.dot(negRefVec, refEdge.v2);
  clipped = clipSegmentToLine(clipped[0], clipped[1], negRefVec, o2);
  if (clipped.length < 2) return flip ? eA.maxVertex : eB.maxVertex;

  let refNorm = { x: refVec.y, y: -refVec.x };
  const checkDir = flip ? Vector2.scale(normal, -1) : normal;
  if (Vector2.dot(refNorm, checkDir) < 0) {
    refNorm = Vector2.scale(refNorm, -1);
  }
  const maxDepthOffset = Vector2.dot(refNorm, refEdge.maxVertex);

  const valid = [];
  for (const pt of clipped) {
    if (Vector2.dot(refNorm, pt) - maxDepthOffset <= 0.02) {
      valid.push(pt);
    }
  }
  if (valid.length === 0) return flip ? eA.maxVertex : eB.maxVertex;
  if (valid.length === 1) return valid[0];
  return Vector2.scale(Vector2.add(valid[0], valid[1]), 0.5);
}

export const SATCollider = {
  /**
   * Convex Polygon vs Convex Polygon SAT test.
   * Returns { hit, normal (A -> B), penetration, contactPoint }.
   */
  polygonVsPolygon(vertsA, vertsB) {
    let minOverlap = Infinity;
    let bestAxis = null;

    const testAxes = (verts) => {
      for (let i = 0; i < verts.length; i++) {
        const p1 = verts[i];
        const p2 = verts[(i + 1) % verts.length];
        const edge = { x: p2.x - p1.x, y: p2.y - p1.y };
        const axis = Vector2.normalize({ x: -edge.y, y: edge.x });

        const projA = projectPolygon(vertsA, axis);
        const projB = projectPolygon(vertsB, axis);
        const overlap = Math.min(projA.max, projB.max) - Math.max(projA.min, projB.min);
        if (overlap <= 0) return false;
        if (overlap < minOverlap) {
          minOverlap = overlap;
          bestAxis = axis;
        }
      }
      return true;
    };

    if (!testAxes(vertsA)) return { hit: false };
    if (!testAxes(vertsB)) return { hit: false };

    const centerA = getPolygonCenter(vertsA);
    const centerB = getPolygonCenter(vertsB);
    const dir = Vector2.sub(centerB, centerA);
    if (Vector2.dot(dir, bestAxis) < 0) {
      bestAxis = Vector2.scale(bestAxis, -1);
    }

    const contactPoint = computeContactPoint(vertsA, vertsB, bestAxis);

    return {
      hit: true,
      normal: bestAxis,
      penetration: minOverlap,
      contactPoint,
    };
  },

  /**
   * Circle vs Convex Polygon SAT test.
   * Returns { hit, normal (Circle -> Polygon), penetration, contactPoint }.
   */
  circleVsPolygon(center, radius, verts) {
    let minDistSq = Infinity;
    let closestPt = verts[0];

    for (let i = 0; i < verts.length; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const ab = Vector2.sub(b, a);
      const abLenSq = Vector2.lenSq(ab);
      let t = abLenSq > 1e-9 ? Vector2.dot(Vector2.sub(center, a), ab) / abLenSq : 0;
      t = Vector2.clamp(t, 0, 1);
      const pt = Vector2.add(a, Vector2.scale(ab, t));
      const dSq = Vector2.distSq(center, pt);
      if (dSq < minDistSq) {
        minDistSq = dSq;
        closestPt = pt;
      }
    }

    // Also check if circle center is strictly inside polygon
    const inside = SATCollider.pointInPolygon(center, verts);
    const dist = Math.sqrt(minDistSq);

    if (!inside && dist > radius) {
      return { hit: false };
    }

    let normal;
    let penetration;
    if (inside) {
      normal = Vector2.normalize(Vector2.sub(center, closestPt));
      penetration = radius + dist;
    } else {
      normal = dist > 1e-6
        ? Vector2.normalize(Vector2.sub(closestPt, center))
        : Vector2.normalize(Vector2.sub(getPolygonCenter(verts), center));
      penetration = radius - dist;
    }

    return {
      hit: true,
      normal,
      penetration,
      contactPoint: closestPt,
    };
  },

  /**
   * Tests a convex polygon against an inward wall half-plane.
   * Plane is defined by a point on the wall and an inward unit normal.
   * Returns { hit, normal (Polygon -> Wall = -inwardNormal), penetration, contactPoint }.
   */
  polygonVsHalfPlane(verts, planePoint, inwardNormal) {
    let deepestPen = 0;
    let deepestSumX = 0;
    let deepestSumY = 0;
    let deepestCount = 0;

    const depths = new Array(verts.length);
    for (let i = 0; i < verts.length; i++) {
      const signedDist = Vector2.dot(Vector2.sub(verts[i], planePoint), inwardNormal);
      const pen = -signedDist;
      depths[i] = pen;
      if (pen > deepestPen) {
        deepestPen = pen;
      }
    }

    if (deepestPen <= 0) return { hit: false };

    for (let i = 0; i < verts.length; i++) {
      if (depths[i] >= deepestPen - 0.025 && depths[i] > 0) {
        deepestSumX += verts[i].x;
        deepestSumY += verts[i].y;
        deepestCount++;
      }
    }

    const contactPoint = deepestCount > 0
      ? { x: deepestSumX / deepestCount, y: deepestSumY / deepestCount }
      : verts[0];

    return {
      hit: true,
      normal: Vector2.scale(inwardNormal, -1),
      penetration: deepestPen,
      contactPoint,
    };
  },

  pointInPolygon(pt, verts) {
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x;
      const yi = verts[i].y;
      const xj = verts[j].x;
      const yj = verts[j].y;
      const intersect = (yi > pt.y) !== (yj > pt.y) &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  },
};
