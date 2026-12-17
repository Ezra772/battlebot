import { getPartById, MAX_WEAPON_MOD_GRAMS, PARTS_CATALOG, WEIGHT_CLASSES } from '../data/partsCatalog.js';

/**
 * Computes coupled physical properties (Total Mass, Center of Mass,
 * Parallel-Axis Moment of Inertia, Effective Top Speed, Max Kinetic Energy)
 * and shifts local collider vertices so (0,0) aligns strictly with CoM.
 */
export const MachineAssembler = {
  buildChassisPolygon(chassis) {
    const hw = chassis.width * 0.5;
    const hh = chassis.height * 0.5;
    if (chassis.shape === 'TRAPEZOID') {
      // Tapered nose (+X) for Apex Dart
      return [
        { x: hw, y: -hh * 0.52 },
        { x: hw, y: hh * 0.52 },
        { x: -hw, y: hh },
        { x: -hw, y: -hh },
      ];
    }
    return [
      { x: hw, y: -hh },
      { x: hw, y: hh },
      { x: -hw, y: hh },
      { x: -hw, y: -hh },
    ];
  },

  computeSpecs(blueprint) {
    const weightClass = WEIGHT_CLASSES[blueprint.weightClass] || WEIGHT_CLASSES.MIDDLEWEIGHT;
    const chassis = getPartById('chassis', blueprint.parts.chassisId);
    const drive = getPartById('drive', blueprint.parts.driveId);
    const baseWeapon = getPartById('weapon', blueprint.parts.weaponId);
    const aux = getPartById('aux', blueprint.parts.auxId);

    const modIds = Array.isArray(blueprint.parts.weaponMods) ? blueprint.parts.weaponMods : [];
    const weaponMods = modIds
      .map((id) => PARTS_CATALOG.weaponMods.find((m) => m.id === id))
      .filter(Boolean);

    let weaponModGrams = 0;
    let damageMultBonus = 0;
    let pierceBonus = 0;
    let inertiaMult = 1.0;
    let maxRpmMult = 1.0;
    let spinUpMult = 1.0;
    let cooldownMult = 1.0;
    let heatMult = 1.0;
    let sparkBonus = 0;

    for (const mod of weaponMods) {
      weaponModGrams += mod.grams || 0;
      damageMultBonus += mod.damageMultBonus || 0;
      pierceBonus += mod.pierceBonus || 0;
      inertiaMult *= mod.inertiaMult ?? 1.0;
      maxRpmMult *= mod.maxRpmMult ?? 1.0;
      spinUpMult *= mod.spinUpMult ?? 1.0;
      cooldownMult *= mod.cooldownMult ?? 1.0;
      heatMult *= mod.heatMult ?? 1.0;
      sparkBonus += mod.sparkBonus || 0;
    }

    const weapon = {
      ...baseWeapon,
      mass: baseWeapon.mass + weaponModGrams / 1000,
      maxRpm: Math.round((baseWeapon.maxRpm || 0) * maxRpmMult),
      inertia: (baseWeapon.inertia || 0) * inertiaMult,
      spinUpTorque: (baseWeapon.spinUpTorque || 0) * spinUpMult,
      baseMultiplier: (baseWeapon.baseMultiplier || 1.0) + damageMultBonus,
      pierceFactor: Math.min(0.90, (baseWeapon.pierceFactor || 0) + pierceBonus),
      cooldown: (baseWeapon.cooldown || 0) * cooldownMult,
      heatPerSec: (baseWeapon.heatPerSec || 0) * heatMult,
      heatPerHit: (baseWeapon.heatPerHit || 0) * heatMult,
      sparkBonus,
      weaponMods,
    };

    const hw = chassis.width * 0.5;
    const hh = chassis.height * 0.5;

    const armorParts = {
      front: getPartById('armor', blueprint.parts.armor?.front || 'arm_none'),
      left: getPartById('armor', blueprint.parts.armor?.left || 'arm_none'),
      right: getPartById('armor', blueprint.parts.armor?.right || 'arm_none'),
      rear: getPartById('armor', blueprint.parts.armor?.rear || 'arm_none'),
    };

    // Component placements in chassis-geometric coordinates (0,0 at hull center)
    const components = [
      { part: chassis, x: 0, y: 0, w: chassis.width, h: chassis.height },
      { part: drive, x: -hw * 0.18, y: 0, w: chassis.width * 0.5, h: chassis.height * 0.65 },
      { part: weapon, x: hw * 0.85, y: 0, w: 0.45, h: 0.45 },
      { part: armorParts.front, x: hw, y: 0, w: 0.12, h: chassis.height * 0.85 },
      { part: armorParts.rear, x: -hw, y: 0, w: 0.12, h: chassis.height * 0.85 },
      { part: armorParts.left, x: 0, y: -hh, w: chassis.width * 0.85, h: 0.12 },
      { part: armorParts.right, x: 0, y: hh, w: chassis.width * 0.85, h: 0.12 },
      { part: aux, x: -hw * 0.35, y: 0, w: 0.32, h: 0.32 },
    ];

    // 1. Total Mass
    let totalMass = 0;
    let sumMx = 0;
    let sumMy = 0;
    for (const c of components) {
      totalMass += c.part.mass;
      sumMx += c.part.mass * c.x;
      sumMy += c.part.mass * c.y;
    }

    // 2. Center of Mass offset relative to hull geometric center
    const comOffset = {
      x: totalMass > 0 ? sumMx / totalMass : 0,
      y: totalMass > 0 ? sumMy / totalMass : 0,
    };

    // 3. Moment of Inertia via Parallel Axis Theorem: I = sum(I_0 + m * d^2)
    let totalInertia = 0;
    for (const c of components) {
      const m = c.part.mass;
      if (m <= 0) continue;
      const i0 = (1 / 12) * m * (c.w * c.w + c.h * c.h);
      const dx = c.x - comOffset.x;
      const dy = c.y - comOffset.y;
      totalInertia += i0 + m * (dx * dx + dy * dy);
    }

    // 4. Power / Battery Budget
    const maxPowerCap = weightClass.batteryCap + (aux.powerCapBonus || 0);
    const totalPower =
      (drive.powerDraw || 0) +
      (weapon.powerDraw || 0) +
      (aux.powerDraw || 0);

    // 5. Effective Mobility Metrics
    const cRoll = 1.8; // N/kg rolling resistance
    const effectiveTopSpeed =
      drive.noLoadSpeed * Math.max(0.35, 1 - (totalMass * cRoll) / Math.max(1, drive.stallForce));
    const peakAccel = drive.stallForce / Math.max(1, totalMass);
    const turnAgility = drive.turnTorque / Math.max(0.5, totalInertia);

    // 6. Total Structural HP & Restitution
    const maxHp =
      chassis.baseHp +
      armorParts.front.hpBonus +
      armorParts.left.hpBonus +
      armorParts.right.hpBonus +
      armorParts.rear.hpBonus;

    const avgRestitution = Math.min(
      0.85,
      0.32 +
        (armorParts.front.restitutionMod +
          armorParts.left.restitutionMod +
          armorParts.right.restitutionMod +
          armorParts.rear.restitutionMod) *
          0.25
    );

    // 7. Weapon Max Kinetic Energy
    const maxOmega = (weapon.maxRpm * Math.PI * 2) / 60;
    const weaponMaxKE = weapon.inertia > 0 ? 0.5 * weapon.inertia * maxOmega * maxOmega : 0;

    // 8. Shifted collider vertices (so RigidBody origin (0,0) === CoM)
    const rawVerts = MachineAssembler.buildChassisPolygon(chassis);
    const localVertices = rawVerts.map((v) => ({
      x: v.x - comOffset.x,
      y: v.y - comOffset.y,
    }));

    const weaponLocalPos = {
      x: hw * 0.85 - comOffset.x,
      y: -comOffset.y,
    };

    const errors = [];
    if (totalMass > weightClass.maxMass + 1e-6) {
      errors.push(`OVERWEIGHT: ${totalMass.toFixed(1)} kg > ${weightClass.maxMass.toFixed(1)} kg limit`);
    }
    if (totalPower > maxPowerCap) {
      errors.push(`POWER OVERLOAD: ${totalPower} PP > ${maxPowerCap} PP budget`);
    }
    if (weaponModGrams > MAX_WEAPON_MOD_GRAMS) {
      errors.push(`WEAPON MODS OVERWEIGHT: ${weaponModGrams} g > ${MAX_WEAPON_MOD_GRAMS} g max`);
    }

    return {
      weightClass,
      chassis,
      drive,
      weapon,
      weaponMods,
      weaponModGrams,
      maxWeaponModGrams: MAX_WEAPON_MOD_GRAMS,
      armorParts,
      aux,
      totalMass,
      totalInertia,
      comOffset,
      totalPower,
      maxPowerCap,
      effectiveTopSpeed,
      peakAccel,
      turnAgility,
      maxHp,
      baseArmorMitigation: chassis.baseArmorMitigation,
      restitution: avgRestitution,
      weaponMaxKE,
      dimensions: { width: chassis.width, height: chassis.height },
      localVertices,
      weaponLocalPos,
      isValid: errors.length === 0,
      errors,
    };
  },
};
