/**
 * Arena geometry definitions (in simulation meters, 1m = 50px).
 */
export const ARENA_CONFIGS = [
  {
    id: 'arena_crucible',
    name: 'The Crucible (Standard)',
    desc: 'Balanced 24×16m tournament floor with 45s Active Pit, wall spikes, and kinetic bumpers.',
    tags: ['PIT 45s', 'WALL SPIKES', 'KINETIC BUMPERS', 'OIL & MAG ZONES'],
    width: 24.0,
    height: 16.0,
    chamfer: 2.0,
    wallRestitution: 0.45,
    pit: {
      x: 19.6,
      y: 1.2,
      width: 3.0,
      height: 3.0,
      warningTime: 40.0,
      openTime: 45.0,
    },
    wallSpikes: [
      { wall: 'north', xMin: 8.5, xMax: 15.5, y: 0.0 },
      { wall: 'south', xMin: 8.5, xMax: 15.5, y: 16.0 },
    ],
    bumpers: [
      { x: 0.45, y: 8.0, width: 0.55, height: 2.8, restitution: 1.40, pushImpulse: 210 },
      { x: 23.55, y: 8.0, width: 0.55, height: 2.8, restitution: 1.40, pushImpulse: 210 },
    ],
    pillars: [],
    centerBlades: [],
    wallHammers: [],
    floorZones: [
      { type: 'OIL_SLICK', shape: 'CIRCLE', x: 7.0, y: 11.5, radius: 2.1, friction: 0.30, grip: 0.22, speedMult: 1.0 },
      { type: 'MAG_STRIP', shape: 'RECT', x: 10.0, y: 6.8, width: 4.0, height: 2.4, friction: 1.30, grip: 1.30, speedMult: 0.90 },
    ],
  },
  {
    id: 'arena_sawmill',
    name: 'The Sawmill (Center Blade)',
    desc: 'Lethal spinning center saw blade with armored pylon plus dual edge pulverizer hammers.',
    tags: ['CENTER SAW BLADE', '2 EDGE HAMMERS', 'KINETIC BUMPERS', 'PIT 40s'],
    width: 24.0,
    height: 16.0,
    chamfer: 2.0,
    wallRestitution: 0.48,
    pit: {
      x: 19.6,
      y: 11.8,
      width: 3.0,
      height: 3.0,
      warningTime: 35.0,
      openTime: 40.0,
    },
    wallSpikes: [],
    bumpers: [
      { x: 0.45, y: 8.0, width: 0.55, height: 2.6, restitution: 1.45, pushImpulse: 220 },
      { x: 23.55, y: 8.0, width: 0.55, height: 2.6, restitution: 1.45, pushImpulse: 220 },
    ],
    pillars: [],
    centerBlades: [
      { x: 12.0, y: 8.0, hubRadius: 0.55, bladeRadius: 1.65, omega: 15.0, damage: 22, knockbackImpulse: 230 },
    ],
    wallHammers: [
      { wall: 'north', x: 12.0, y: 0.0, reach: 1.55, strikeRadius: 0.95, damage: 24, knockbackImpulse: 220, initialDelay: 2.5 },
      { wall: 'south', x: 12.0, y: 16.0, reach: 1.55, strikeRadius: 0.95, damage: 24, knockbackImpulse: 220, initialDelay: 4.0 },
    ],
    floorZones: [
      { type: 'MAG_STRIP', shape: 'RECT', x: 6.2, y: 6.8, width: 2.4, height: 2.4, friction: 1.30, grip: 1.30, speedMult: 0.92 },
      { type: 'MAG_STRIP', shape: 'RECT', x: 15.4, y: 6.8, width: 2.4, height: 2.4, friction: 1.30, grip: 1.30, speedMult: 0.92 },
    ],
  },
  {
    id: 'arena_pulverizer',
    name: 'Pulverizer Gauntlet (Pillars + Hammers)',
    desc: '4 wall-mounted pneumatic hammers and 2 armored steel pillars for tactical pinning.',
    tags: ['4 EDGE HAMMERS', '2 STEEL PILLARS', 'WALL SPIKES', 'PIT 35s'],
    width: 24.0,
    height: 16.0,
    chamfer: 2.2,
    wallRestitution: 0.50,
    pit: {
      x: 10.5,
      y: 1.1,
      width: 3.0,
      height: 2.8,
      warningTime: 30.0,
      openTime: 35.0,
    },
    wallSpikes: [
      { wall: 'south', xMin: 8.5, xMax: 15.5, y: 16.0 },
    ],
    bumpers: [],
    pillars: [
      { x: 8.2, y: 5.5, radius: 0.85, restitution: 0.60 },
      { x: 15.8, y: 10.5, radius: 0.85, restitution: 0.60 },
    ],
    centerBlades: [],
    wallHammers: [
      { wall: 'north', x: 6.5, y: 0.0, reach: 1.55, strikeRadius: 0.95, damage: 26, knockbackImpulse: 230, initialDelay: 2.0 },
      { wall: 'north', x: 17.5, y: 0.0, reach: 1.55, strikeRadius: 0.95, damage: 26, knockbackImpulse: 230, initialDelay: 3.5 },
      { wall: 'west', x: 0.0, y: 8.0, reach: 1.55, strikeRadius: 0.95, damage: 26, knockbackImpulse: 240, initialDelay: 3.0 },
      { wall: 'east', x: 24.0, y: 8.0, reach: 1.55, strikeRadius: 0.95, damage: 26, knockbackImpulse: 240, initialDelay: 4.5 },
    ],
    floorZones: [
      { type: 'OIL_SLICK', shape: 'CIRCLE', x: 12.0, y: 8.0, radius: 2.2, friction: 0.28, grip: 0.20, speedMult: 1.0 },
    ],
  },
  {
    id: 'arena_foundry',
    name: 'Foundry Chaos (Twin Blades)',
    desc: 'Tighter 22×15m combat floor with twin spinning blades, edge hammers, and 25s Active Pit.',
    tags: ['TWIN BLADES', '2 EDGE HAMMERS', 'DUAL OIL SLICKS', 'PIT 25s'],
    width: 22.0,
    height: 15.0,
    chamfer: 2.2,
    wallRestitution: 0.52,
    pit: {
      x: 2.0,
      y: 10.6,
      width: 3.0,
      height: 3.0,
      warningTime: 20.0,
      openTime: 25.0,
    },
    wallSpikes: [
      { wall: 'north', xMin: 7.0, xMax: 15.0, y: 0.0 },
      { wall: 'south', xMin: 7.0, xMax: 15.0, y: 15.0 },
    ],
    bumpers: [
      { x: 0.45, y: 7.5, width: 0.55, height: 2.4, restitution: 1.45, pushImpulse: 240 },
      { x: 21.55, y: 7.5, width: 0.55, height: 2.4, restitution: 1.45, pushImpulse: 240 },
    ],
    pillars: [],
    centerBlades: [
      { x: 8.5, y: 5.5, hubRadius: 0.45, bladeRadius: 1.35, omega: 16.0, damage: 19, knockbackImpulse: 200 },
      { x: 13.5, y: 9.5, hubRadius: 0.45, bladeRadius: 1.35, omega: -16.0, damage: 19, knockbackImpulse: 200 },
    ],
    wallHammers: [
      { wall: 'north', x: 11.0, y: 0.0, reach: 1.45, strikeRadius: 0.9, damage: 24, knockbackImpulse: 215, initialDelay: 2.2 },
      { wall: 'south', x: 11.0, y: 15.0, reach: 1.45, strikeRadius: 0.9, damage: 24, knockbackImpulse: 215, initialDelay: 3.6 },
    ],
    floorZones: [
      { type: 'OIL_SLICK', shape: 'CIRCLE', x: 14.8, y: 4.2, radius: 1.9, friction: 0.28, grip: 0.20, speedMult: 1.0 },
      { type: 'OIL_SLICK', shape: 'CIRCLE', x: 7.2, y: 10.6, radius: 1.8, friction: 0.28, grip: 0.20, speedMult: 1.0 },
    ],
  },
];

export function getArenaConfigById(id) {
  return ARENA_CONFIGS.find((a) => a.id === id) || ARENA_CONFIGS[0];
}
