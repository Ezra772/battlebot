import {
  createArmoredPillar,
  createCenterBlade,
  createKineticBumper,
  createPitHazard,
  createWallHammer,
} from './Hazard.js';
import { Vector2 } from '../physics/Vector2.js';

/**
 * Closed combat arena with 45° chamfered corner walls, dynamic obstacles
 * (spinning blades, edge hammers, steel pillars), surface friction zones, and match timer.
 */
export class Arena {
  constructor(config) {
    this.config = config;
    this.width = config.width;
    this.height = config.height;
    this.chamfer = config.chamfer || 2.0;
    this.wallRestitution = config.wallRestitution ?? 0.45;

    this.matchTime = 0;
    this.maxDuration = 120.0;

    this.pit = config.pit ? createPitHazard(config.pit) : null;
    this.wallSpikes = config.wallSpikes || [];
    this.bumpers = (config.bumpers || []).map(createKineticBumper);
    this.pillars = (config.pillars || []).map(createArmoredPillar);
    this.centerBlades = (config.centerBlades || []).map(createCenterBlade);
    this.wallHammers = (config.wallHammers || []).map(createWallHammer);
    this.floorZones = config.floorZones || [];

    this.wallPlanes = this.buildWallPlanes();
    this.boundaryPolygon = this.buildBoundaryPolygon();
  }

  buildBoundaryPolygon() {
    const w = this.width;
    const h = this.height;
    const c = this.chamfer;
    return [
      { x: c, y: 0 },
      { x: w - c, y: 0 },
      { x: w, y: c },
      { x: w, y: h - c },
      { x: w - c, y: h },
      { x: c, y: h },
      { x: 0, y: h - c },
      { x: 0, y: c },
    ];
  }

  buildWallPlanes() {
    const w = this.width;
    const h = this.height;
    const c = this.chamfer;
    const s = Math.SQRT1_2;

    return [
      { point: { x: w * 0.5, y: 0 }, inwardNormal: { x: 0, y: 1 } },
      { point: { x: w * 0.5, y: h }, inwardNormal: { x: 0, y: -1 } },
      { point: { x: 0, y: h * 0.5 }, inwardNormal: { x: 1, y: 0 } },
      { point: { x: w, y: h * 0.5 }, inwardNormal: { x: -1, y: 0 } },
      { point: { x: c, y: 0 }, inwardNormal: { x: s, y: s } },
      { point: { x: w - c, y: 0 }, inwardNormal: { x: -s, y: s } },
      { point: { x: c, y: h }, inwardNormal: { x: s, y: -s } },
      { point: { x: w - c, y: h }, inwardNormal: { x: -s, y: -s } },
    ];
  }

  update(dt, machines = []) {
    this.matchTime += dt;

    if (this.pit) {
      if (this.matchTime >= this.pit.openTime) {
        this.pit.state = 'OPEN';
      } else if (this.matchTime >= this.pit.warningTime) {
        this.pit.state = 'WARNING';
      } else {
        this.pit.state = 'LOCKED';
      }
    }

    for (const bumper of this.bumpers) {
      if (bumper.flashTimer > 0) {
        bumper.flashTimer = Math.max(0, bumper.flashTimer - dt);
      }
    }

    for (const blade of this.centerBlades) {
      blade.angle += blade.omega * dt;
    }

    for (const h of this.wallHammers) {
      this.updateWallHammer(h, dt, machines);
    }
  }

  updateWallHammer(h, dt, machines) {
    if (h.state === 'IDLE') {
      h.timer -= dt;
      const targetNearby = machines.some(
        (m) => m.alive && Vector2.dist(m.body.pos, h.strikeCenter) <= h.strikeRadius + 1.35
      );
      if (h.timer <= 0 || targetNearby) {
        h.state = 'WARNING';
        h.timer = h.warningDuration;
      }
    } else if (h.state === 'WARNING') {
      h.timer -= dt;
      if (h.timer <= 0) {
        h.state = 'SLAM';
        h.timer = h.slamDuration;
        h.slamProgress = 1.0;
        h.hitMachines.clear();
        h.justSlammed = true;
      }
    } else if (h.state === 'SLAM') {
      h.justSlammed = false;
      h.timer -= dt;
      if (h.timer <= 0) {
        h.state = 'COOLDOWN';
        h.timer = h.cooldownDuration;
      }
    } else if (h.state === 'COOLDOWN') {
      h.slamProgress = Math.max(0, h.slamProgress - dt * 2.5);
      h.timer -= dt;
      if (h.timer <= 0) {
        h.state = 'IDLE';
        h.timer = 1.8;
      }
    }
  }

  isPointOnWallSpikes(pt) {
    const eps = 0.28;
    for (const strip of this.wallSpikes) {
      if (Math.abs(pt.y - strip.y) <= eps && pt.x >= strip.xMin && pt.x <= strip.xMax) {
        return true;
      }
    }
    return false;
  }

  getFloorModifiersAt(pos) {
    for (const z of this.floorZones) {
      if (z.shape === 'CIRCLE') {
        if (Vector2.distSq(pos, z) <= z.radius * z.radius) {
          return { friction: z.friction, grip: z.grip, speedMult: z.speedMult, type: z.type };
        }
      } else if (z.shape === 'RECT') {
        if (pos.x >= z.x && pos.x <= z.x + z.width && pos.y >= z.y && pos.y <= z.y + z.height) {
          return { friction: z.friction, grip: z.grip, speedMult: z.speedMult, type: z.type };
        }
      }
    }
    return { friction: 1.0, grip: 1.0, speedMult: 1.0, type: 'STEEL' };
  }
}
