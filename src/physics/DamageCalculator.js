import { Vector2 } from './Vector2.js';

/**
 * Converts physical impact energies into directional armor and structural HP damage.
 */
export const DamageCalculator = {
  /**
   * Determines which armor quadrant ('front', 'left', 'right', 'rear') on `target`
   * was struck at `worldContactPoint`.
   */
  getImpactedSide(target, worldContactPoint) {
    const rel = Vector2.sub(worldContactPoint, target.body.pos);
    const local = Vector2.rotate(rel, -target.body.angle);
    const halfW = target.specs.dimensions.width * 0.5;
    const halfH = target.specs.dimensions.height * 0.5;

    // Normalize by chassis aspect ratio so corners map cleanly to sides
    const nx = local.x / Math.max(0.1, halfW);
    const ny = local.y / Math.max(0.1, halfH);

    if (Math.abs(nx) >= Math.abs(ny)) {
      return nx >= 0 ? 'front' : 'rear';
    }
    return ny >= 0 ? 'right' : 'left';
  },

  /**
   * Computes and applies damage from an impact event.
   * Returns telemetry object { damageApplied, side, totalEnergy }.
   */
  applyImpactDamage({
    target,
    attacker = null,
    contactPoint,
    linearEnergy = 0,
    rotationalEnergyTransferred = 0,
    weaponBonusEnergy = 0,
    weaponMultiplier = 1.0,
    pierceFactor = 0.0,
    hazardMultiplier = 1.0,
    isFrontalWedgeHit = false,
  }) {
    const side = DamageCalculator.getImpactedSide(target, contactPoint);

    let effectiveLinear = linearEnergy * 0.35;
    if (isFrontalWedgeHit) {
      effectiveLinear = linearEnergy * 1.35;
    }

    const totalEnergy =
      (effectiveLinear + rotationalEnergyTransferred + weaponBonusEnergy) * hazardMultiplier;

    // Micro-jitter gate prevents passive rubbing from draining HP
    const MIN_DAMAGE_ENERGY = 45;
    if (totalEnergy < MIN_DAMAGE_ENERGY) {
      return { damageApplied: 0, side, totalEnergy };
    }

    const rawDamage = ((totalEnergy - MIN_DAMAGE_ENERGY) / 38.0) * weaponMultiplier;
    const armorSlot = target.armor[side];

    let mitigation = target.specs.baseArmorMitigation || 0;
    if (armorSlot && armorSlot.hp > 0) {
      mitigation += armorSlot.mitigation;
    }
    if (side === 'front' && target.weapon?.type === 'WEDGE') {
      mitigation += 0.25;
    }
    mitigation = Math.min(0.75, mitigation);

    const effectiveMitigation = mitigation * (1 - Vector2.clamp(pierceFactor, 0, 1));
    const finalDamage = Math.max(0, rawDamage * (1 - effectiveMitigation));

    let armorAbsorbed = 0;
    let chassisDamage = finalDamage;

    if (armorSlot && armorSlot.hp > 0) {
      armorAbsorbed = Math.min(armorSlot.hp, finalDamage * 0.60);
      armorSlot.hp = Math.max(0, armorSlot.hp - armorAbsorbed);
      chassisDamage = finalDamage - armorAbsorbed;
    }

    target.hp = Math.max(0, target.hp - chassisDamage);

    if (attacker) {
      attacker.telemetry.damageDealt += finalDamage;
      if (totalEnergy > attacker.telemetry.peakImpactJoules) {
        attacker.telemetry.peakImpactJoules = totalEnergy;
      }
      if (finalDamage >= 3.0) {
        attacker.telemetry.significantHits += 1;
      }
    }
    target.telemetry.damageTaken += finalDamage;

    return {
      damageApplied: finalDamage,
      armorBroken: Boolean(armorSlot && armorSlot.maxHp > 0 && armorSlot.hp <= 0),
      side,
      totalEnergy,
    };
  },
};
