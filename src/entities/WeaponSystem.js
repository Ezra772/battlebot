import { Vector2 } from '../physics/Vector2.js';

/**
 * Manages weapon rotational physics (Spinners), passive deflection (Wedge),
 * and active strike arcs + cooldowns (Hammer).
 */
export class WeaponSystem {
  constructor(weaponPart, localPos, auxPart) {
    this.part = weaponPart;
    this.type = weaponPart.type;
    this.localPos = { x: localPos.x, y: localPos.y };

    this.maxRpm = weaponPart.maxRpm || 0;
    this.maxOmega = (this.maxRpm * Math.PI * 2) / 60;
    this.inertia = weaponPart.inertia || 0;
    this.spinUpTorque = (weaponPart.spinUpTorque || 0) * (1 + (auxPart?.spinUpBonus || 0));
    this.radius = weaponPart.radius || 0.45;
    this.reach = this.radius + 0.35;
    this.baseMultiplier = weaponPart.baseMultiplier || 1.0;
    this.pierceFactor = weaponPart.pierceFactor || 0;
    this.sparkBonus = weaponPart.sparkBonus || 0;

    this.omega = 0;
    this.visualAngle = 0;
    this.motorEnabled = true;

    // Hammer state
    this.cooldownDuration = weaponPart.cooldown || 1.8;
    this.cooldownTimer = 0;
    this.strikeActiveTimer = 0;
    this.strikeHasHit = false;
  }

  getRPM() {
    return (this.omega * 60) / (Math.PI * 2);
  }

  getRPMRatio() {
    return this.maxOmega > 0 ? Vector2.clamp(this.omega / this.maxOmega, 0, 1) : 0;
  }

  getRotationalEnergy() {
    if (this.inertia <= 0) return 0;
    return 0.5 * this.inertia * this.omega * this.omega;
  }

  getWorldCenter(body) {
    const rotated = Vector2.rotate(this.localPos, body.angle);
    return Vector2.add(body.pos, rotated);
  }

  getHammerStrikePoint(body) {
    const reachOffset = { x: this.localPos.x + 0.55, y: 0 };
    return Vector2.add(body.pos, Vector2.rotate(reachOffset, body.angle));
  }

  triggerHammer(machine) {
    if (this.type !== 'HAMMER') return false;
    if (this.cooldownTimer > 0 || machine.overheated) return false;

    this.cooldownTimer = this.cooldownDuration;
    this.strikeActiveTimer = 0.18;
    this.strikeHasHit = false;
    machine.addHeat(this.part.heatPerHit || 18);
    return true;
  }

  isStrikeWindowActive() {
    return this.type === 'HAMMER' && this.strikeActiveTimer > 0 && !this.strikeHasHit;
  }

  consumeHit() {
    this.strikeHasHit = true;
  }

  update(dt, machine) {
    if (this.type === 'H_SPINNER' || this.type === 'V_SPINNER') {
      const thermalFactor = machine.overheated ? 0.35 : 1.0;
      const airDrag = 0.015 * this.omega;
      let netTorque = -airDrag;

      if (this.motorEnabled && this.inertia > 0) {
        const motorTorque =
          this.spinUpTorque * Math.max(0, 1 - this.omega / Math.max(1, this.maxOmega)) * thermalFactor;
        netTorque += motorTorque;

        // Heat generation proportional to active spin draw
        const ratio = this.getRPMRatio();
        const heatRate = (this.part.heatPerSec || 8) * (0.25 + 0.75 * ratio);
        machine.addHeat(heatRate * dt);
      }

      if (this.inertia > 0) {
        this.omega = Vector2.clamp(this.omega + (netTorque / this.inertia) * dt, 0, this.maxOmega);
      }
      this.visualAngle += this.omega * dt;
    } else if (this.type === 'HAMMER') {
      if (this.cooldownTimer > 0) this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
      if (this.strikeActiveTimer > 0) this.strikeActiveTimer = Math.max(0, this.strikeActiveTimer - dt);
    }
  }
}
