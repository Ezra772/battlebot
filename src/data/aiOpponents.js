/**
 * Curated AI Opponents spanning all weight classes, weapon archetypes, and FSM presets.
 */
export const AI_OPPONENTS = [
  {
    id: 'ai_razor_bar',
    name: 'SAWBLADE MK.II',
    preset: 'AGGRESSIVE',
    rewardCredits: 320,
    desc: 'Relentless horizontal bar spinner that charges directly into combat.',
    blueprint: {
      id: 'bp_ai_razor',
      name: 'Sawblade Mk.II',
      weightClass: 'MIDDLEWEIGHT',
      parts: {
        chassisId: 'chs_square',
        driveId: 'drv_4wd_bal',
        weaponId: 'wpn_hbar',
        armor: { front: 'arm_none', left: 'arm_hardox', right: 'arm_hardox', rear: 'arm_rubber' },
        auxId: 'aux_none',
      },
    },
  },
  {
    id: 'ai_bulldozer',
    name: 'IRON BASTION',
    preset: 'DEFENSIVE',
    rewardCredits: 350,
    desc: 'Heavy Hardox wedge designed to deflect spinners and shove foes into hazards.',
    blueprint: {
      id: 'bp_ai_bastion',
      name: 'Iron Bastion',
      weightClass: 'MIDDLEWEIGHT',
      parts: {
        chassisId: 'chs_brick',
        driveId: 'drv_tank',
        weaponId: 'wpn_wedge',
        armor: { front: 'arm_wedgelet', left: 'arm_hardox', right: 'arm_hardox', rear: 'arm_rubber' },
        auxId: 'aux_none',
      },
    },
  },
  {
    id: 'ai_tactician',
    name: 'VORTEX FLYWHEEL',
    preset: 'COUNTER_SPINNER',
    rewardCredits: 420,
    desc: 'Kites away to reach full 1950 RPM flywheel charge before striking exposed flanks.',
    blueprint: {
      id: 'bp_ai_vortex',
      name: 'Vortex Flywheel',
      weightClass: 'MIDDLEWEIGHT',
      parts: {
        chassisId: 'chs_dart',
        driveId: 'drv_2wd_speed',
        weaponId: 'wpn_hdisc',
        armor: { front: 'arm_none', left: 'arm_rubber', right: 'arm_rubber', rear: 'arm_none' },
        auxId: 'aux_supercap',
      },
    },
  },
  {
    id: 'ai_drum_stinger',
    name: 'UPPERCUT DRUM',
    preset: 'AGGRESSIVE',
    rewardCredits: 360,
    desc: 'Fast vertical drum spinner that disrupts wheel traction on every impact.',
    blueprint: {
      id: 'bp_ai_drum',
      name: 'Uppercut Drum',
      weightClass: 'MIDDLEWEIGHT',
      parts: {
        chassisId: 'chs_dart',
        driveId: 'drv_4wd_bal',
        weaponId: 'wpn_vdrum',
        armor: { front: 'arm_none', left: 'arm_rubber', right: 'arm_rubber', rear: 'arm_hardox' },
        auxId: 'aux_heatsink',
      },
    },
  },
  {
    id: 'ai_spike_axe',
    name: 'EXECUTIONER AXE',
    preset: 'AGGRESSIVE',
    rewardCredits: 380,
    desc: 'Pneumatic hammer brawler that pierces thick front armor plating.',
    blueprint: {
      id: 'bp_ai_axe',
      name: 'Executioner Axe',
      weightClass: 'MIDDLEWEIGHT',
      parts: {
        chassisId: 'chs_square',
        driveId: 'drv_4wd_bal',
        weaponId: 'wpn_hammer',
        armor: { front: 'arm_hardox', left: 'arm_hardox', right: 'arm_hardox', rear: 'arm_rubber' },
        auxId: 'aux_heatsink',
      },
    },
  },
];

export function getOpponentById(id) {
  return AI_OPPONENTS.find((o) => o.id === id) || AI_OPPONENTS[0];
}
