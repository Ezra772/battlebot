import { RigidBody } from '../physics/RigidBody.js';
import { Vector2 } from '../physics/Vector2.js';
import { MachineAssembler } from './MachineAssembler.js';
import { WeaponSystem } from './WeaponSystem.js';

/**
 * Full simulated combat robot entity combining RigidBody, WeaponSystem,
 * 4-side directional armor, thermal management, and match telemetry.
 */
export class CombatMachine {
  constructor({ id, name, blueprint, spawnPos, spawnAngle, isPlayer = false, primaryColor = '#f59e0b' }) {
    this.id = id;
    this.name = name || blueprint.name;
    this.blueprint = blueprint;
    this.isPlayer = isPlayer;
    this.isHumanControlled = Boolean(isPlayer);
    this.tagLabel = '';
    this.primaryColor = primaryColor;
    this.wheelPhase = 0;

    this.specs = MachineAssembler.computeSpecs(blueprint);

    this.body = new RigidBody({
      id,
      x: spawnPos.x,
      y: spawnPos.y,
      angle: spawnAngle,
      mass: this.specs.totalMass,
      inertia: this.specs.totalInertia,
      restitution: this.specs.restitution,
      friction: 0.35,
      localVertices: this.specs.localVertices,
    });

    this.weapon = new WeaponSystem(this.specs.weapon, this.specs.weaponLocalPos, this.specs.aux);

    this.maxHp = this.specs.maxHp;
    this.hp = this.maxHp;
    this.alive = true;

    this.armor = {
      front: this.createArmorState(this.specs.armorParts.front),
      left: this.createArmorState(this.specs.armorParts.left),
      right: this.createArmorState(this.specs.armorParts.right),
      rear: this.createArmorState(this.specs.armorParts.rear),
    };

    // Thermal & Overheat
    this.heat = 0;
    this.maxHeat = 100;
    this.overheated = false;
    this.overheatTimer = 0;

    const powerRatio = this.specs.totalPower / Math.max(1, this.specs.maxPowerCap);
    this.heatMultiplier = powerRatio > 0.85 ? 1.0 + (powerRatio - 0.85) * 2.2 : 1.0;
    this.coolingRate = 8.5 * (1 + (this.specs.aux?.coolingBonus || 0));

    // Status & Hazard tracking
    this.stunTimer = 0;
    this.pitTimer = 0;
    this.fallingIntoPit = false;
    this.fallScale = 1.0;

    this.immobilizedTimer = 0;
    this.lastAnchorPos = { x: spawnPos.x, y: spawnPos.y };

    this.input = {
      throttle: 0,
      steer: 0,
      weaponTogglePressed: false,
      firePressed: false,
    };

    this.telemetry = {
      damageDealt: 0,
      damageTaken: 0,
      peakImpactJoules: 0,
      peakImpulse: 0,
      significantHits: 0,
      isDrifting: false,
      aiState: 'STANDBY',
    };
  }

  createArmorState(part) {
    return {
      part,
      hp: part.sideHp || 0,
      maxHp: part.sideHp || 0,
      mitigation: part.mitigation || 0,
    };
  }

  applyAirborneStun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  addHeat(amount) {
    if (this.overheated) return;
    this.heat += amount * this.heatMultiplier;
    if (this.heat >= this.maxHeat) {
      this.heat = this.maxHeat;
      this.overheated = true;
      this.overheatTimer = 2.0;
    }
  }

  updateSystems(dt) {
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      return;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
    }

    // Advance animated wheel/track tread phase based on forward speed
    const fwd = this.body.getForwardVector();
    const vFwd = Vector2.dot(this.body.vel, fwd);
    this.wheelPhase += vFwd * 50 * dt;

    // Handle active fire (Hammer) or spinner toggle
    if (this.input.weaponTogglePressed) {
      this.weapon.motorEnabled = !this.weapon.motorEnabled;
      this.input.weaponTogglePressed = false;
    }
    if (this.input.firePressed) {
      if (this.weapon.type === 'HAMMER') {
        this.weapon.triggerHammer(this);
      } else if (this.weapon.type === 'H_SPINNER' || this.weapon.type === 'V_SPINNER') {
        // Momentary overdrive boost while holding fire
        if (!this.overheated) {
          this.weapon.motorEnabled = true;
          this.addHeat(4.5 * dt);
        }
      }
    }

    // Thermal cooling / overheat recovery
    if (this.overheated) {
      this.overheatTimer -= dt;
      this.heat = Math.max(25, this.heat - this.coolingRate * 2.2 * dt);
      if (this.overheatTimer <= 0) {
        this.overheated = false;
      }
    } else {
      this.heat = Math.max(0, this.heat - this.coolingRate * dt);
    }

    this.weapon.update(dt, this);

    // Immobilization tracking (must move > 0.30m or sustain speed > 0.15 m/s)
    const speed = Vector2.len(this.body.vel);
    const movedDist = Vector2.dist(this.body.pos, this.lastAnchorPos);
    if (speed > 0.20 || movedDist > 0.35) {
      this.immobilizedTimer = 0;
      this.lastAnchorPos.x = this.body.pos.x;
      this.lastAnchorPos.y = this.body.pos.y;
    } else {
      this.immobilizedTimer += dt;
    }
  }

  getSpeed() {
    return Vector2.len(this.body.vel);
  }
}
