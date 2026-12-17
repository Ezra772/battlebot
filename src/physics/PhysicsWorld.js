import { Vector2 } from './Vector2.js';
import { SATCollider } from './SATCollider.js';
import { CollisionResolver } from './CollisionResolver.js';
import { DamageCalculator } from './DamageCalculator.js';

/**
 * Deterministic 2D Rigid-Body Physics World.
 * Coordinates traction/drift, semi-implicit Euler integration, SAT collisions,
 * wall/hazard responses, and weapon kinetic energy transfers.
 */
export class PhysicsWorld {
  constructor(arena, callbacks = {}) {
    this.arena = arena;
    this.machines = [];
    this.onImpact = callbacks.onImpact || (() => {});
    this.onArmorBreak = callbacks.onArmorBreak || (() => {});
    this.onRingOut = callbacks.onRingOut || (() => {});
    this.weaponContactCooldowns = new Map();
  }

  addMachine(machine) {
    this.machines.push(machine);
  }

  step(dt) {
    // 1. Decay weapon contact cooldowns
    for (const [key, t] of this.weaponContactCooldowns.entries()) {
      if (t <= dt) this.weaponContactCooldowns.delete(key);
      else this.weaponContactCooldowns.set(key, t - dt);
    }

    // 2. Sync previous transforms & apply drive/traction (or coast-down if wrecked)
    for (const m of this.machines) {
      m.body.syncPrevState();
      if (m.fallingIntoPit) continue;

      const floorMod = this.arena.getFloorModifiersAt(m.body.pos);
      if (!m.alive) {
        m.weapon.motorEnabled = false;
        m.weapon.update(dt, m);
        m.body.integrate(dt, floorMod.friction * 1.4);
        continue;
      }

      m.updateSystems(dt, floorMod);
      this.applyDriveAndTraction(m, dt, floorMod);
      m.body.integrate(dt, floorMod.friction);
    }

    // 3. Machine vs Machine Body + Active Weapon Collisions
    for (let i = 0; i < this.machines.length; i++) {
      for (let j = i + 1; j < this.machines.length; j++) {
        const a = this.machines[i];
        const b = this.machines[j];
        if (a.fallingIntoPit || b.fallingIntoPit) continue;
        if (!a.alive && !b.alive) continue;

        this.resolveMachinePair(a, b);
      }
    }

    // 4. Machine vs Arena Walls, Bumpers, Pillars, Blades, Hammers, and Pit
    for (const m of this.machines) {
      if (!m.fallingIntoPit) {
        this.resolveArenaBounds(m);
        this.resolveStaticBumpers(m);
        this.resolvePillars(m);
        if (m.alive) {
          this.resolveCenterBlades(m);
          this.resolveWallHammers(m);
        }
      }
      if (m.alive) {
        this.checkPitHazard(m, dt);
      }
    }
  }

  applyDriveAndTraction(machine, dt, floorMod) {
    const body = machine.body;
    const specs = machine.specs;
    const stunMult = machine.stunTimer > 0 ? 0.25 : 1.0;

    const fwd = body.getForwardVector();
    const right = body.getRightVector();

    const vForward = Vector2.dot(body.vel, fwd);
    const vRight = Vector2.dot(body.vel, right);

    const throttle = Vector2.clamp(machine.input.throttle, -1, 1);
    const steer = Vector2.clamp(machine.input.steer, -1, 1);

    const effectiveTopSpeed = specs.drive.noLoadSpeed * floorMod.speedMult;

    // Longitudinal DC Motor curve + active braking when reversing direction
    let fDrive = 0;
    if (Math.abs(throttle) > 0.01) {
      const opposing = throttle * vForward < -0.25;
      const motorRatio = opposing
        ? 1.35
        : Math.max(0, 1 - Math.abs(vForward) / Math.max(0.5, effectiveTopSpeed));
      fDrive = throttle * specs.drive.stallForce * motorRatio * floorMod.friction * stunMult;
    }

    // Anisotropic lateral tire friction (traction vs drift)
    const gEff = 9.81;
    const maxLatGrip = body.mass * gEff * specs.drive.lateralGrip * floorMod.grip * stunMult;
    const neededLatForce = -(body.mass * vRight) / dt;
    const fLat = Vector2.clamp(neededLatForce, -maxLatGrip, maxLatGrip);

    machine.telemetry.isDrifting = Math.abs(vRight) > 1.8;

    const totalFx = fwd.x * fDrive + right.x * fLat;
    const totalFy = fwd.y * fDrive + right.y * fLat;
    body.applyForce(totalFx, totalFy);

    // Steering torque
    const steerFactor = Math.abs(vForward) > 0.5 && vForward < -0.3 ? -1 : 1;
    body.applyTorque(steer * steerFactor * specs.drive.turnTorque * floorMod.grip * stunMult);
  }

  resolveMachinePair(a, b) {
    // Broad-phase circle check (includes max weapon reach margin)
    const reachA = a.body.boundingRadius + (a.weapon?.reach || 0.3);
    const reachB = b.body.boundingRadius + (b.weapon?.reach || 0.3);
    const maxDist = reachA + reachB;
    if (Vector2.distSq(a.body.pos, b.body.pos) > maxDist * maxDist) return;

    const vertsA = a.body.getWorldVertices();
    const vertsB = b.body.getWorldVertices();

    // A) Chassis-vs-Chassis SAT Collision
    const bodyHit = SATCollider.polygonVsPolygon(vertsA, vertsB);
    if (bodyHit.hit) {
      const res = CollisionResolver.resolveBodyPair(a.body, b.body, bodyHit);

      // Wedge deflection bonus
      const aWedge = a.weapon?.type === 'WEDGE' && this.isFrontalAttack(a, bodyHit.normal);
      const bWedge = b.weapon?.type === 'WEDGE' && this.isFrontalAttack(b, Vector2.scale(bodyHit.normal, -1));

      if (res.linearEnergy >= 30) {
        const dmgB = DamageCalculator.applyImpactDamage({
          target: b,
          attacker: a,
          contactPoint: bodyHit.contactPoint,
          linearEnergy: res.linearEnergy,
          weaponMultiplier: aWedge ? 1.2 : 1.0,
          isFrontalWedgeHit: aWedge,
        });
        const dmgA = DamageCalculator.applyImpactDamage({
          target: a,
          attacker: b,
          contactPoint: bodyHit.contactPoint,
          linearEnergy: res.linearEnergy,
          weaponMultiplier: bWedge ? 1.2 : 1.0,
          isFrontalWedgeHit: bWedge,
        });

        this.emitImpactFeedback(a, b, bodyHit.contactPoint, res.normalImpulse, dmgA, dmgB);
      }
    }

    // B) Active Weapon Hits (only from alive machines onto alive defenders)
    if (a.alive && b.alive) {
      this.checkWeaponStrike(a, b, vertsB);
      this.checkWeaponStrike(b, a, vertsA);
    }
  }

  isFrontalAttack(machine, outwardNormal) {
    const fwd = machine.body.getForwardVector();
    return Vector2.dot(fwd, outwardNormal) > 0.72;
  }

  checkWeaponStrike(attacker, defender, defenderVerts) {
    const w = attacker.weapon;
    if (!w) return;

    const pairKey = `${attacker.id}->${defender.id}`;
    if (this.weaponContactCooldowns.has(pairKey)) return;

    // Spinners (H_SPINNER / V_SPINNER)
    if (w.type === 'H_SPINNER' || w.type === 'V_SPINNER') {
      if (w.omega < 12) return; // Too slow to bite
      const wCenter = w.getWorldCenter(attacker.body);
      const hit = SATCollider.circleVsPolygon(wCenter, w.radius, defenderVerts);
      if (!hit.hit) return;

      this.weaponContactCooldowns.set(pairKey, 0.09);

      const relToWeapon = Vector2.sub(hit.contactPoint, wCenter);
      let strikeDir;
      if (w.type === 'H_SPINNER') {
        strikeDir = Vector2.normalize(Vector2.perp(relToWeapon));
      } else {
        strikeDir = attacker.body.getForwardVector();
      }

      const kinetic = CollisionResolver.resolveWeaponKineticHit(attacker, defender, {
        contactPoint: hit.contactPoint,
        normal: hit.normal,
        strikeDir,
      });

      const dmg = DamageCalculator.applyImpactDamage({
        target: defender,
        attacker,
        contactPoint: hit.contactPoint,
        rotationalEnergyTransferred: kinetic.eTransfer,
        weaponMultiplier: w.baseMultiplier,
        pierceFactor: w.pierceFactor,
      });

      if (kinetic.impulseMag > attacker.telemetry.peakImpulse) {
        attacker.telemetry.peakImpulse = kinetic.impulseMag;
      }

      this.emitImpactFeedback(attacker, defender, hit.contactPoint, kinetic.impulseMag, null, dmg, w.sparkBonus || 0);
    }

    // Active Hammer / Spike Axe Strike
    if (w.type === 'HAMMER' && w.isStrikeWindowActive()) {
      const strikePt = w.getHammerStrikePoint(attacker.body);
      const hit = SATCollider.circleVsPolygon(strikePt, 0.42, defenderVerts);
      if (!hit.hit) return;

      this.weaponContactCooldowns.set(pairKey, 0.35);
      w.consumeHit();

      defender.body.applyImpulse(hit.normal.x * 140, hit.normal.y * 140, hit.contactPoint);
      const dmg = DamageCalculator.applyImpactDamage({
        target: defender,
        attacker,
        contactPoint: hit.contactPoint,
        weaponBonusEnergy: 1850,
        weaponMultiplier: w.baseMultiplier,
        pierceFactor: w.pierceFactor,
      });

      this.emitImpactFeedback(attacker, defender, hit.contactPoint, 180, null, dmg, (w.sparkBonus || 0) + 8);
    }
  }

  resolveArenaBounds(machine) {
    const verts = machine.body.getWorldVertices();
    const planes = this.arena.wallPlanes;

    for (const plane of planes) {
      const hit = SATCollider.polygonVsHalfPlane(verts, plane.point, plane.inwardNormal);
      if (!hit.hit) continue;

      const isSpike = this.arena.isPointOnWallSpikes(hit.contactPoint);
      const res = CollisionResolver.resolveBodyPair(machine.body, null, hit, {
        wallRestitution: isSpike ? 0.15 : this.arena.wallRestitution,
      });

      if (res.relativeNormalSpeed > 3.2 || (isSpike && res.relativeNormalSpeed > 2.2)) {
        const dmg = DamageCalculator.applyImpactDamage({
          target: machine,
          contactPoint: hit.contactPoint,
          linearEnergy: res.linearEnergy,
          weaponMultiplier: 0.45,
          hazardMultiplier: isSpike ? 1.65 : 1.0,
        });
        this.onImpact({
          point: hit.contactPoint,
          impulse: res.normalImpulse,
          energy: dmg.totalEnergy,
          isSpike,
        });
      } else if (res.normalImpulse > 28) {
        this.onImpact({
          point: hit.contactPoint,
          impulse: res.normalImpulse,
          energy: res.linearEnergy,
        });
      }
    }
  }

  resolveStaticBumpers(machine) {
    const verts = machine.body.getWorldVertices();
    for (const bumper of this.arena.bumpers) {
      const hit = SATCollider.polygonVsPolygon(verts, bumper.vertices);
      if (!hit.hit) continue;

      bumper.flashTimer = 0.22;
      const res = CollisionResolver.resolveBodyPair(machine.body, null, hit, {
        restitutionOverride: bumper.restitution,
        bumperPushImpulse: bumper.pushImpulse,
      });

      this.onImpact({
        point: hit.contactPoint,
        impulse: res.normalImpulse + bumper.pushImpulse * 0.5,
        energy: res.linearEnergy,
        isBumper: true,
      });
    }
  }

  resolvePillars(machine) {
    if (!this.arena.pillars?.length) return;
    const verts = machine.body.getWorldVertices();
    for (const pillar of this.arena.pillars) {
      const hit = SATCollider.polygonVsPolygon(verts, pillar.vertices);
      if (!hit.hit) continue;

      const res = CollisionResolver.resolveBodyPair(machine.body, null, hit, {
        restitutionOverride: pillar.restitution,
      });

      if (res.relativeNormalSpeed > 3.5) {
        const dmg = DamageCalculator.applyImpactDamage({
          target: machine,
          contactPoint: hit.contactPoint,
          linearEnergy: res.linearEnergy,
          weaponMultiplier: 0.40,
        });
        this.onImpact({
          point: hit.contactPoint,
          impulse: res.normalImpulse,
          energy: dmg.totalEnergy,
        });
      } else if (res.normalImpulse > 25) {
        this.onImpact({
          point: hit.contactPoint,
          impulse: res.normalImpulse,
          energy: res.linearEnergy,
        });
      }
    }
  }

  resolveCenterBlades(machine) {
    if (!this.arena.centerBlades?.length) return;
    const verts = machine.body.getWorldVertices();

    for (let i = 0; i < this.arena.centerBlades.length; i++) {
      const blade = this.arena.centerBlades[i];

      // 1. Solid armored center hub
      const hubHit = SATCollider.polygonVsPolygon(verts, blade.hubVertices);
      if (hubHit.hit) {
        CollisionResolver.resolveBodyPair(machine.body, null, hubHit, {
          restitutionOverride: 0.55,
        });
      }

      // 2. Spinning saw blade teeth ring
      const key = `blade_${i}->${machine.id}`;
      if (this.weaponContactCooldowns.has(key)) continue;

      const hit = SATCollider.circleVsPolygon({ x: blade.x, y: blade.y }, blade.bladeRadius, verts);
      if (!hit.hit) continue;

      this.weaponContactCooldowns.set(key, 0.16);
      const rel = Vector2.sub(hit.contactPoint, { x: blade.x, y: blade.y });
      const spinSign = Math.sign(blade.omega) || 1;
      const tangent = Vector2.normalize({ x: -rel.y * spinSign, y: rel.x * spinSign });
      const outward = Vector2.normalize(rel);
      const kickDir = Vector2.normalize({
        x: tangent.x * 0.65 + outward.x * 0.35,
        y: tangent.y * 0.65 + outward.y * 0.35,
      });

      machine.body.applyImpulse(
        kickDir.x * blade.knockbackImpulse,
        kickDir.y * blade.knockbackImpulse,
        hit.contactPoint
      );

      const dmg = DamageCalculator.applyImpactDamage({
        target: machine,
        contactPoint: hit.contactPoint,
        weaponBonusEnergy: blade.damage * 42,
        weaponMultiplier: 1.0,
        pierceFactor: 0.25,
      });

      this.onImpact({
        point: hit.contactPoint,
        impulse: blade.knockbackImpulse,
        energy: dmg.totalEnergy,
        damageDealt: dmg.damageApplied,
        sparkBonus: 14,
      });
    }
  }

  resolveWallHammers(machine) {
    if (!this.arena.wallHammers?.length) return;
    const verts = machine.body.getWorldVertices();

    for (const h of this.arena.wallHammers) {
      if (h.state !== 'SLAM' || h.hitMachines.has(machine.id)) continue;

      const hit = SATCollider.circleVsPolygon(h.strikeCenter, h.strikeRadius, verts);
      if (!hit.hit) continue;

      h.hitMachines.add(machine.id);
      machine.body.applyImpulse(
        h.inward.x * h.knockbackImpulse,
        h.inward.y * h.knockbackImpulse,
        hit.contactPoint
      );
      machine.applyAirborneStun(0.28);

      const dmg = DamageCalculator.applyImpactDamage({
        target: machine,
        contactPoint: hit.contactPoint,
        weaponBonusEnergy: h.damage * 46,
        weaponMultiplier: 1.15,
        pierceFactor: 0.55,
      });

      this.onImpact({
        point: hit.contactPoint,
        impulse: h.knockbackImpulse,
        energy: Math.max(1600, dmg.totalEnergy),
        damageDealt: dmg.damageApplied,
        sparkBonus: 16,
      });
    }
  }

  checkPitHazard(machine, dt) {
    const pit = this.arena.pit;
    if (!pit || pit.state !== 'OPEN') return;

    const inPit =
      machine.body.pos.x >= pit.x &&
      machine.body.pos.x <= pit.x + pit.width &&
      machine.body.pos.y >= pit.y &&
      machine.body.pos.y <= pit.y + pit.height;

    if (inPit) {
      machine.pitTimer += dt;
      if (machine.pitTimer >= 0.35 && !machine.fallingIntoPit) {
        machine.fallingIntoPit = true;
        machine.fallScale = 1.0;
        this.onRingOut(machine);
      }
    } else if (!machine.fallingIntoPit) {
      machine.pitTimer = Math.max(0, machine.pitTimer - dt * 2);
    }
  }

  emitImpactFeedback(a, b, point, impulse, dmgA, dmgB, sparkBonus = 0) {
    const maxEnergy = Math.max(dmgA?.totalEnergy || 0, dmgB?.totalEnergy || 0);
    if (impulse > a.telemetry.peakImpulse) a.telemetry.peakImpulse = impulse;
    if (impulse > b.telemetry.peakImpulse) b.telemetry.peakImpulse = impulse;

    if (dmgA?.armorBroken) this.onArmorBreak(a, dmgA.side, point);
    if (dmgB?.armorBroken) this.onArmorBreak(b, dmgB.side, point);

    this.onImpact({
      point,
      impulse,
      energy: maxEnergy,
      sparkBonus,
      damageDealt: (dmgA?.damageApplied || 0) + (dmgB?.damageApplied || 0),
    });
  }
}
