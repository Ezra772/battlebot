/**
 * Builds static and dynamic hazard/obstacle entities from arena configuration.
 */
export function createKineticBumper(cfg) {
  const hw = cfg.width * 0.5;
  const hh = cfg.height * 0.5;
  return {
    x: cfg.x,
    y: cfg.y,
    width: cfg.width,
    height: cfg.height,
    restitution: cfg.restitution,
    pushImpulse: cfg.pushImpulse,
    flashTimer: 0,
    vertices: [
      { x: cfg.x - hw, y: cfg.y - hh },
      { x: cfg.x + hw, y: cfg.y - hh },
      { x: cfg.x + hw, y: cfg.y + hh },
      { x: cfg.x - hw, y: cfg.y + hh },
    ],
  };
}

export function createPitHazard(cfg) {
  return {
    x: cfg.x,
    y: cfg.y,
    width: cfg.width,
    height: cfg.height,
    warningTime: cfg.warningTime,
    openTime: cfg.openTime,
    state: 'LOCKED', // LOCKED | WARNING | OPEN
    center: {
      x: cfg.x + cfg.width * 0.5,
      y: cfg.y + cfg.height * 0.5,
    },
  };
}

export function createArmoredPillar(cfg) {
  const r = cfg.radius || 0.85;
  const sides = 8; // Octagonal steel pillar prevents corner snagging
  const vertices = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
    vertices.push({
      x: cfg.x + Math.cos(a) * r,
      y: cfg.y + Math.sin(a) * r,
    });
  }
  return {
    x: cfg.x,
    y: cfg.y,
    radius: r,
    restitution: cfg.restitution ?? 0.55,
    vertices,
  };
}

export function createCenterBlade(cfg) {
  const hubR = cfg.hubRadius ?? 0.52;
  const sides = 8;
  const hubVertices = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    hubVertices.push({
      x: cfg.x + Math.cos(a) * hubR,
      y: cfg.y + Math.sin(a) * hubR,
    });
  }
  return {
    x: cfg.x,
    y: cfg.y,
    hubRadius: hubR,
    hubVertices,
    bladeRadius: cfg.bladeRadius ?? 1.55,
    omega: cfg.omega ?? 14.0,
    angle: 0,
    damage: cfg.damage ?? 18,
    knockbackImpulse: cfg.knockbackImpulse ?? 190,
  };
}

export function createWallHammer(cfg) {
  // wall: 'north' | 'south' | 'west' | 'east'
  const inwardMap = {
    north: { x: 0, y: 1 },
    south: { x: 0, y: -1 },
    west: { x: 1, y: 0 },
    east: { x: -1, y: 0 },
  };
  const inward = inwardMap[cfg.wall] || { x: 0, y: 1 };
  const reach = cfg.reach ?? 1.55;
  return {
    x: cfg.x,
    y: cfg.y,
    wall: cfg.wall,
    inward,
    reach,
    strikeCenter: {
      x: cfg.x + inward.x * reach,
      y: cfg.y + inward.y * reach,
    },
    strikeRadius: cfg.strikeRadius ?? 0.95,
    damage: cfg.damage ?? 26,
    knockbackImpulse: cfg.knockbackImpulse ?? 220,
    state: 'IDLE', // IDLE | WARNING | SLAM | COOLDOWN
    timer: cfg.initialDelay ?? 1.5,
    warningDuration: 0.65,
    slamDuration: 0.22,
    cooldownDuration: cfg.cooldown ?? 2.6,
    slamProgress: 0,
    hitMachines: new Set(),
  };
}
