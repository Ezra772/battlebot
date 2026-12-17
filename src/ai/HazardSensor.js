import { Vector2 } from '../physics/Vector2.js';

/**
 * Provides spatial awareness for AI machines: pit proximity, wall distance,
 * and 3-ray lookahead feelers for obstacle avoidance.
 */
export const HazardSensor = {
  evaluate(machine, arena) {
    const pos = machine.body.pos;
    const angle = machine.body.angle;
    const vel = machine.body.vel;

    let danger = false;
    let dangerCenter = null;
    let wallAvoidBias = 0;

    // 1. Check Open or Imminent Pit
    if (arena.pit && (arena.pit.state === 'OPEN' || arena.pit.state === 'WARNING')) {
      const pit = arena.pit;
      const clampedX = Vector2.clamp(pos.x, pit.x, pit.x + pit.width);
      const clampedY = Vector2.clamp(pos.y, pit.y, pit.y + pit.height);
      const distToPit = Vector2.dist(pos, { x: clampedX, y: clampedY });

      // Predictive check: is velocity carrying machine toward pit?
      const toPit = Vector2.normalize(Vector2.sub(pit.center, pos));
      const speedTowardPit = Vector2.dot(vel, toPit);
      const dangerThreshold = speedTowardPit > 1.5 ? 3.2 : 2.1;

      if (distToPit < dangerThreshold) {
        danger = true;
        dangerCenter = pit.center;
      }
    }

    // 2. Check Center Spinning Blades & Active Wall Hammers
    if (arena.centerBlades) {
      for (const blade of arena.centerBlades) {
        const dist = Vector2.dist(pos, blade);
        if (dist < blade.bladeRadius + 0.95) {
          danger = true;
          dangerCenter = { x: blade.x, y: blade.y };
          break;
        }
      }
    }

    if (!danger && arena.wallHammers) {
      for (const h of arena.wallHammers) {
        if (h.state === 'WARNING' || h.state === 'SLAM') {
          if (Vector2.dist(pos, h.strikeCenter) < h.strikeRadius + 1.15) {
            danger = true;
            dangerCenter = h.strikeCenter;
            break;
          }
        }
      }
    }

    // 3. Check Wall Spikes proximity when moving fast toward wall
    const wallMargin = 1.65;
    if (pos.x < wallMargin || pos.x > arena.width - wallMargin || pos.y < wallMargin || pos.y > arena.height - wallMargin) {
      const center = { x: arena.width * 0.5, y: arena.height * 0.5 };
      if (arena.isPointOnWallSpikes({ x: pos.x, y: pos.y < wallMargin ? 0 : arena.height })) {
        danger = true;
        dangerCenter = { x: pos.x, y: pos.y < wallMargin ? 0 : arena.height };
      } else if (!dangerCenter) {
        // Soft inward steering bias near perimeter walls
        const toCenter = Vector2.sub(center, pos);
        const desiredAngle = Math.atan2(toCenter.y, toCenter.x);
        const diff = Vector2.normalizeAngle(desiredAngle - angle);
        wallAvoidBias = Vector2.clamp(diff * 1.4, -1, 1);
      }
    }

    // 3. Three-ray lookahead feelers for bumpers/walls (0°, +32°, -32°)
    const feelerLen = 2.6;
    const feelerOffsets = [0, 0.56, -0.56];
    let leftBlocked = false;
    let rightBlocked = false;

    for (let i = 0; i < feelerOffsets.length; i++) {
      const rayAngle = angle + feelerOffsets[i];
      const probe = {
        x: pos.x + Math.cos(rayAngle) * feelerLen,
        y: pos.y + Math.sin(rayAngle) * feelerLen,
      };
      const outOfBounds =
        probe.x < 0.7 || probe.x > arena.width - 0.7 || probe.y < 0.7 || probe.y > arena.height - 0.7;

      const hitsBumper = arena.bumpers.some(
        (b) => Math.abs(probe.x - b.x) < b.width * 0.5 + 0.4 && Math.abs(probe.y - b.y) < b.height * 0.5 + 0.4
      );
      const hitsPillar = (arena.pillars || []).some(
        (p) => Vector2.dist(probe, p) < p.radius + 0.55
      );
      const hitsBlade = (arena.centerBlades || []).some(
        (bl) => Vector2.dist(probe, bl) < bl.bladeRadius + 0.45
      );

      if (outOfBounds || hitsBumper || hitsPillar || hitsBlade) {
        if (i === 1) rightBlocked = true;
        if (i === 2) leftBlocked = true;
      }
    }

    if (leftBlocked && !rightBlocked) wallAvoidBias = 0.75;
    if (rightBlocked && !leftBlocked) wallAvoidBias = -0.75;

    return {
      danger,
      dangerCenter,
      wallAvoidBias,
    };
  },
};
