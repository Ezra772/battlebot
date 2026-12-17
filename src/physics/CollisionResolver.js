import { Vector2 } from './Vector2.js';

/**
 * Resolves rigid-body contacts using impulse-based dynamics with
 * Coulomb friction, Baumgarte positional correction, and rotational weapon transfer.
 */
export const CollisionResolver = {
  /**
   * Resolves a polygon collision between bodyA and bodyB (bodyB may be static/null).
   * contact: { normal (A -> B), penetration, contactPoint }
   */
  resolveBodyPair(bodyA, bodyB, contact, options = {}) {
    const { normal, penetration, contactPoint } = contact;

    const invMassA = bodyA.invMass;
    const invInertiaA = bodyA.invInertia;
    const invMassB = bodyB ? bodyB.invMass : 0;
    const invInertiaB = bodyB ? bodyB.invInertia : 0;
    const invMassSum = invMassA + invMassB;

    if (invMassSum <= 0) {
      return { normalImpulse: 0, tangentImpulse: 0, relativeNormalSpeed: 0, linearEnergy: 0 };
    }

    // 1. Positional correction (Baumgarte slop)
    const slop = 0.004;
    const percent = 0.80;
    const corrMag = (Math.max(0, penetration - slop) / invMassSum) * percent;
    const corrX = normal.x * corrMag;
    const corrY = normal.y * corrMag;
    if (!bodyA.isStatic) {
      bodyA.pos.x -= corrX * invMassA;
      bodyA.pos.y -= corrY * invMassA;
    }
    if (bodyB && !bodyB.isStatic) {
      bodyB.pos.x += corrX * invMassB;
      bodyB.pos.y += corrY * invMassB;
    }

    // 2. Contact kinematics
    const rA = Vector2.sub(contactPoint, bodyA.pos);
    const rB = bodyB ? Vector2.sub(contactPoint, bodyB.pos) : { x: 0, y: 0 };

    const velA = bodyA.getVelocityAtPoint(contactPoint);
    const velB = bodyB ? bodyB.getVelocityAtPoint(contactPoint) : { x: 0, y: 0 };

    const relVel = Vector2.sub(velB, velA);
    const velAlongNormal = Vector2.dot(relVel, normal);

    if (velAlongNormal > 0) {
      return { normalImpulse: 0, tangentImpulse: 0, relativeNormalSpeed: 0, linearEnergy: 0 };
    }

    // 3. Normal Impulse
    const e = options.restitutionOverride ?? (bodyB
      ? Math.max(bodyA.restitution, bodyB.restitution)
      : Math.max(bodyA.restitution, options.wallRestitution ?? 0.45));

    const rAxN = Vector2.cross(rA, normal);
    const rBxN = bodyB ? Vector2.cross(rB, normal) : 0;
    const denomN = invMassSum + rAxN * rAxN * invInertiaA + rBxN * rBxN * invInertiaB;

    const jn = (-(1 + e) * velAlongNormal) / denomN;
    const impulseNx = normal.x * jn;
    const impulseNy = normal.y * jn;

    if (!bodyA.isStatic) {
      bodyA.applyImpulse(-impulseNx, -impulseNy, contactPoint);
    }
    if (bodyB && !bodyB.isStatic) {
      bodyB.applyImpulse(impulseNx, impulseNy, contactPoint);
    }

    // 4. Tangential Friction Impulse
    const tangentRaw = {
      x: relVel.x - normal.x * velAlongNormal,
      y: relVel.y - normal.y * velAlongNormal,
    };
    const tangentLen = Math.hypot(tangentRaw.x, tangentRaw.y);
    let jt = 0;

    if (tangentLen > 1e-6) {
      const tangent = { x: tangentRaw.x / tangentLen, y: tangentRaw.y / tangentLen };
      const rAxT = Vector2.cross(rA, tangent);
      const rBxT = bodyB ? Vector2.cross(rB, tangent) : 0;
      const denomT = invMassSum + rAxT * rAxT * invInertiaA + rBxT * rBxT * invInertiaB;

      const mu = options.frictionOverride ?? (bodyB
        ? Math.sqrt(bodyA.friction * bodyB.friction)
        : 0.30);

      jt = Vector2.clamp(-Vector2.dot(relVel, tangent) / denomT, -mu * Math.abs(jn), mu * Math.abs(jn));
      const impulseTx = tangent.x * jt;
      const impulseTy = tangent.y * jt;

      if (!bodyA.isStatic) {
        bodyA.applyImpulse(-impulseTx, -impulseTy, contactPoint);
      }
      if (bodyB && !bodyB.isStatic) {
        bodyB.applyImpulse(impulseTx, impulseTy, contactPoint);
      }
    }

    // Extra kinetic bumper pushback
    if (options.bumperPushImpulse && !bodyA.isStatic) {
      const push = options.bumperPushImpulse;
      bodyA.applyImpulse(-normal.x * push, -normal.y * push, contactPoint);
    }

    const closingSpeed = -velAlongNormal;
    const effMass = 1 / denomN;
    const linearEnergy = 0.5 * effMass * closingSpeed * closingSpeed;

    return {
      normalImpulse: Math.abs(jn),
      tangentImpulse: Math.abs(jt),
      relativeNormalSpeed: closingSpeed,
      linearEnergy,
    };
  },

  /**
   * Transfers rotational kinetic energy from an attacker's spinner weapon
   * into knockback impulse, self-recoil, and spinner spin-down.
   */
  resolveWeaponKineticHit(attacker, defender, hitInfo) {
    const { contactPoint, normal, strikeDir } = hitInfo;
    const weapon = attacker.weapon;
    const bodyA = attacker.body;
    const bodyB = defender.body;

    const eRot = weapon.getRotationalEnergy();
    const alphaImpact = Vector2.clamp(Math.abs(Vector2.dot(strikeDir, normal)), 0.25, 1.0);
    const bite = 0.25 + 0.75 * alphaImpact;

    const eta = 0.55;
    const eTransfer = eRot * eta * bite;
    const mEff = 1 / (bodyA.invMass + bodyB.invMass);
    const jSpin = Math.sqrt(2 * eTransfer * mEff);

    let kickDir = normal;
    let recoilRatio = 0.5;

    if (weapon.type === 'H_SPINNER') {
      kickDir = Vector2.normalize({
        x: normal.x * 0.65 + strikeDir.x * 0.35,
        y: normal.y * 0.65 + strikeDir.y * 0.35,
      });
      recoilRatio = 0.72;
    } else if (weapon.type === 'V_SPINNER') {
      kickDir = normal;
      recoilRatio = 0.35;
      if (eTransfer > 220) {
        defender.applyAirborneStun(0.30);
      }
    }

    const jx = kickDir.x * jSpin;
    const jy = kickDir.y * jSpin;

    bodyB.applyImpulse(jx, jy, contactPoint);
    bodyA.applyImpulse(-jx * recoilRatio, -jy * recoilRatio, contactPoint);

    // Spinner spin-down after transferring energy
    if (weapon.omega > 0) {
      const retention = Math.sqrt(Math.max(0.15, 1 - 0.60 * bite));
      weapon.omega *= retention;
    }

    return {
      impulseMag: jSpin,
      eTransfer,
      bite,
      alphaImpact,
    };
  },
};
