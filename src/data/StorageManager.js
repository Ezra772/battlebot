import { DEFAULT_UNLOCKED_PARTS } from './partsCatalog.js';

const STORAGE_KEY = 'iron_torque_save_v1';

let memoryFallback = null;

function getStorageBackend() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restriction
  }
  return null;
}

export function createDefaultP2Blueprint() {
  return {
    id: 'bp_player_02',
    name: 'Cobalt Crusher',
    weightClass: 'MIDDLEWEIGHT',
    parts: {
      chassisId: 'chs_dart',
      driveId: 'drv_4wd_bal',
      weaponId: 'wpn_vdrum',
      armor: {
        front: 'arm_none',
        left: 'arm_rubber',
        right: 'arm_rubber',
        rear: 'arm_hardox',
      },
      auxId: 'aux_none',
      weaponMods: ['mod_high_rpm_coil'],
    },
  };
}

export function createDefaultSave() {
  return {
    schemaVersion: 1,
    credits: 600,
    unlockedPartIds: [...DEFAULT_UNLOCKED_PARTS],
    activeBlueprintId: 'bp_player_01',
    p2BlueprintId: 'bp_player_02',
    blueprints: [
      {
        id: 'bp_player_01',
        name: 'Crimson Shredder',
        weightClass: 'MIDDLEWEIGHT',
        parts: {
          chassisId: 'chs_square',
          driveId: 'drv_4wd_bal',
          weaponId: 'wpn_hbar',
          armor: {
            front: 'arm_none',
            left: 'arm_hardox',
            right: 'arm_hardox',
            rear: 'arm_rubber',
          },
          auxId: 'aux_none',
          weaponMods: ['mod_carbide_teeth'],
        },
      },
      createDefaultP2Blueprint(),
    ],
    careerStats: {
      matchesPlayed: 0,
      wins: 0,
      kos: 0,
      ringOuts: 0,
      highestSingleHitJoules: 0,
    },
  };
}

export const StorageManager = {
  load() {
    const backend = getStorageBackend();
    if (!backend) {
      if (!memoryFallback) memoryFallback = createDefaultSave();
      return memoryFallback;
    }

    try {
      const raw = backend.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultSave();
        this.save(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.blueprints) || parsed.blueprints.length === 0) {
        const fresh = createDefaultSave();
        this.save(fresh);
        return fresh;
      }
      // Ensure starter parts remain unlocked
      const mergedUnlocks = new Set([...DEFAULT_UNLOCKED_PARTS, ...(parsed.unlockedPartIds || [])]);
      parsed.unlockedPartIds = Array.from(mergedUnlocks);

      // Ensure P2 has a dedicated customizable blueprint if upgrading from older save
      if (parsed.blueprints.length === 1) {
        parsed.blueprints.push(createDefaultP2Blueprint());
      }
      if (!parsed.p2BlueprintId || !parsed.blueprints.some((b) => b.id === parsed.p2BlueprintId)) {
        parsed.p2BlueprintId = parsed.blueprints[1]?.id || parsed.blueprints[0].id;
      }
      return parsed;
    } catch {
      const fresh = createDefaultSave();
      this.save(fresh);
      return fresh;
    }
  },

  save(data) {
    memoryFallback = data;
    const backend = getStorageBackend();
    if (!backend) return;
    try {
      backend.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota exceeded
    }
  },
};
