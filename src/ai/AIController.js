import { Vector2 } from '../physics/Vector2.js';
import { AI_PRESETS } from './AIPresets.js';
import { HazardSensor } from './HazardSensor.js';

/**
 * 6-State Finite State Machine (FSM) driving opponent machines via virtual input.
 * States: SEEK | ALIGN_WEAPON | ATTACK_RAM | EVADE_HAZARD | RECOVER | RETREAT_SPINUP
 */
export class AIController {
  constructor(machine, presetId = 'AGGRESSIVE') {
    this.machine = machine;
    this.preset = AI_PRESETS[presetId] || AI_PRESETS.AGGRESSIVE;
    this.state = 'SEEK';
    this.evalTimer = 0;
    this.evalInterval = 1 / 15; // 15 Hz FSM transitions

    this.stuckTimer = 0;
    this.recoverTimer = 0;
    this.recoverSteerSign = 1;

    this.desiredThrottle = 0;
    this.desiredSteer = 0;
    this.desiredFire = false;
  }

  update(dt, target, arena) {
    if (!this.machine.alive || !target || !target.alive) {
      this.machine.input.throttle = 0;
      this.machine.input.steer = 0;
      this.machine.input.firePressed = false;
      return;
    }

    this.evalTimer += dt;
    if (this.evalTimer >= this.evalInterval) {
      this.evalTimer -= this.evalInterval;
      this.evaluateFSM(this.evalInterval, target, arena);
    }

    // Apply continuous proportional steering & throttle at 60 Hz
    this.computeControlOutputs(target, arena);
    this.machine.telemetry.aiState = this.state;
  }

  evaluateFSM(dt, target, arena) {
    const m = this.machine;
    const speed = m.getSpeed();
    const distToTarget = Vector2.dist(m.body.pos, target.body.pos);
    const sensor = HazardSensor.evaluate(m, arena);

    // Check stuck or violent spin-out
    const pushingHard = Math.abs(this.desiredThrottle) > 0.5 && speed < 0.28;
    if (pushingHard) this.stuckTimer += dt;
    else this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);

    if (this.recoverTimer > 0) {
      this.recoverTimer -= dt;
      this.state = 'RECOVER';
      return;
    }

    // Priority 1: Hazard override
    if (sensor.danger) {
      this.state = 'EVADE_HAZARD';
      return;
    }

    // Priority 2: Recover from stuck / spin-out
    if (this.stuckTimer >= 1.15 || Math.abs(m.body.angularVel) > 9.0) {
      this.stuckTimer = 0;
      this.recoverTimer = 0.72;
      this.recoverSteerSign = Math.random() < 0.5 ? 1 : -1;
      this.state = 'RECOVER';
      return;
    }

    // Priority 3: Counter-Spinner retreat when RPM depleted
    const rpmRatio = m.weapon.getRPMRatio();
    if (
      this.preset.retreatEnabled &&
      (m.weapon.type === 'H_SPINNER' || m.weapon.type === 'V_SPINNER') &&
      rpmRatio < 0.48 &&
      distToTarget < 6.5
    ) {
      this.state = 'RETREAT_SPINUP';
      return;
    }

    if (this.state === 'RETREAT_SPINUP' && rpmRatio < this.preset.minAttackRpmRatio) {
      return;
    }

    // Priority 4: Combat engagement transitions
    const aimVec = Vector2.sub(target.body.pos, m.body.pos);
    const desiredAngle = Math.atan2(aimVec.y, aimVec.x);
    const angleDiff = Math.abs(Vector2.normalizeAngle(desiredAngle - m.body.angle));

    const weaponReady =
      m.weapon.type === 'WEDGE' ||
      m.weapon.type === 'HAMMER' ||
      rpmRatio >= this.preset.minAttackRpmRatio;

    if (distToTarget <= this.preset.preferredEngageDist && angleDiff <= this.preset.alignToleranceRad && weaponReady) {
      this.state = 'ATTACK_RAM';
    } else if (distToTarget <= 7.5) {
      this.state = 'ALIGN_WEAPON';
    } else {
      this.state = 'SEEK';
    }
  }

  computeControlOutputs(target, arena) {
    const m = this.machine;
    const sensor = HazardSensor.evaluate(m, arena);

    // Lead target slightly
    const leadPos = Vector2.add(target.body.pos, Vector2.scale(target.body.vel, 0.28));
    let aimPoint = leadPos;

    // Defensive wedge tries to herd opponent toward open pit or wall spikes
    if (this.preset.id === 'DEFENSIVE' && arena.pit && arena.pit.state === 'OPEN') {
      const targetToPit = Vector2.normalize(Vector2.sub(arena.pit.center, target.body.pos));
      aimPoint = Vector2.sub(target.body.pos, Vector2.scale(targetToPit, 0.6));
    }

    const toTarget = Vector2.sub(aimPoint, m.body.pos);
    const targetAngle = Math.atan2(toTarget.y, toTarget.x);
    const angleErr = Vector2.normalizeAngle(targetAngle - m.body.angle);
    const dist = Vector2.len(toTarget);

    let throttle = 0;
    let steer = 0;
    let fire = false;

    switch (this.state) {
      case 'EVADE_HAZARD': {
        const away = sensor.dangerCenter
          ? Vector2.sub(m.body.pos, sensor.dangerCenter)
          : Vector2.sub({ x: arena.width * 0.5, y: arena.height * 0.5 }, m.body.pos);
        const awayAngle = Math.atan2(away.y, away.x);
        const err = Vector2.normalizeAngle(awayAngle - m.body.angle);
        if (Math.abs(err) > Math.PI * 0.62) {
          // Faster to reverse straight away
          throttle = -1.0;
          steer = Vector2.clamp(Vector2.normalizeAngle(err + Math.PI) * 1.8, -1, 1);
        } else {
          throttle = 1.0;
          steer = Vector2.clamp(err * 2.2, -1, 1);
        }
        break;
      }

      case 'RECOVER': {
        throttle = -0.9;
        steer = this.recoverSteerSign * 1.0;
        break;
      }

      case 'RETREAT_SPINUP': {
        const awayAngle = Math.atan2(-toTarget.y, -toTarget.x);
        const err = Vector2.normalizeAngle(awayAngle - m.body.angle);
        steer = Vector2.clamp(err * 2.1 + sensor.wallAvoidBias * 0.6, -1, 1);
        throttle = Math.abs(err) < 0.9 ? 0.95 : 0.45;
        break;
      }

      case 'SEEK': {
        steer = Vector2.clamp(angleErr * 2.2 + sensor.wallAvoidBias * 0.7, -1, 1);
        throttle = Math.abs(angleErr) < 1.1 ? 1.0 : 0.40;
        break;
      }

      case 'ALIGN_WEAPON': {
        steer = Vector2.clamp(angleErr * 2.6 + sensor.wallAvoidBias * 0.4, -1, 1);
        const rpmRatio = m.weapon.getRPMRatio();
        const needsSpinUp =
          (m.weapon.type === 'H_SPINNER' || m.weapon.type === 'V_SPINNER') &&
          rpmRatio < this.preset.minAttackRpmRatio;

        if (needsSpinUp && dist < 4.0) {
          throttle = -0.35; // Hold distance while spinning up
        } else {
          throttle = Math.abs(angleErr) < 0.65 ? 0.75 : 0.20;
        }
        break;
      }

      case 'ATTACK_RAM': {
        steer = Vector2.clamp(angleErr * 2.5, -1, 1);
        throttle = 1.0;
        if (m.weapon.type === 'HAMMER' && dist < 1.45 && Math.abs(angleErr) < 0.45) {
          fire = true;
        } else if (dist < 2.8 && !m.overheated) {
          fire = true; // Overdrive burst
        }
        break;
      }
    }

    this.desiredThrottle = throttle;
    this.desiredSteer = steer;
    this.desiredFire = fire;

    m.input.throttle = throttle;
    m.input.steer = steer;
    m.input.firePressed = fire;
  }
}
