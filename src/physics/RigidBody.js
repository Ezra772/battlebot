/**
 * 2D RigidBody storing kinematic, inertial, and polygon collider state.
 * All localVertices are expressed relative to the body's Center of Mass (0, 0).
 */
export class RigidBody {
  constructor(config = {}) {
    this.id = config.id || 'body';
    this.isStatic = Boolean(config.isStatic);

    this.pos = { x: config.x || 0, y: config.y || 0 };
    this.prevPos = { x: this.pos.x, y: this.pos.y };
    this.vel = { x: config.vx || 0, y: config.vy || 0 };

    this.angle = config.angle || 0;
    this.prevAngle = this.angle;
    this.angularVel = config.angularVel || 0;

    this.force = { x: 0, y: 0 };
    this.torque = 0;

    this.mass = this.isStatic ? Infinity : Math.max(0.1, config.mass || 20);
    this.invMass = this.isStatic ? 0 : 1 / this.mass;

    this.inertia = this.isStatic ? Infinity : Math.max(0.1, config.inertia || 10);
    this.invInertia = this.isStatic ? 0 : 1 / this.inertia;

    this.restitution = config.restitution ?? 0.35;
    this.friction = config.friction ?? 0.35;
    this.linearDamping = config.linearDamping ?? 0.85;
    this.angularDamping = config.angularDamping ?? 3.2;

    this.localVertices = (config.localVertices || []).map((v) => ({ x: v.x, y: v.y }));
    this.boundingRadius = this.computeBoundingRadius();
  }

  computeBoundingRadius() {
    let maxSq = 0;
    for (let i = 0; i < this.localVertices.length; i++) {
      const v = this.localVertices[i];
      const dSq = v.x * v.x + v.y * v.y;
      if (dSq > maxSq) maxSq = dSq;
    }
    return Math.sqrt(maxSq);
  }

  syncPrevState() {
    this.prevPos.x = this.pos.x;
    this.prevPos.y = this.pos.y;
    this.prevAngle = this.angle;
  }

  applyForce(fx, fy) {
    if (this.isStatic) return;
    this.force.x += fx;
    this.force.y += fy;
  }

  applyTorque(tau) {
    if (this.isStatic) return;
    this.torque += tau;
  }

  applyImpulse(jx, jy, contactPoint) {
    if (this.isStatic) return;
    this.vel.x += jx * this.invMass;
    this.vel.y += jy * this.invMass;
    if (contactPoint) {
      const rx = contactPoint.x - this.pos.x;
      const ry = contactPoint.y - this.pos.y;
      const cross = rx * jy - ry * jx;
      this.angularVel += cross * this.invInertia;
    }
  }

  getVelocityAtPoint(worldPoint) {
    const rx = worldPoint.x - this.pos.x;
    const ry = worldPoint.y - this.pos.y;
    return {
      x: this.vel.x - this.angularVel * ry,
      y: this.vel.y + this.angularVel * rx,
    };
  }

  getForwardVector() {
    return { x: Math.cos(this.angle), y: Math.sin(this.angle) };
  }

  getRightVector() {
    return { x: -Math.sin(this.angle), y: Math.cos(this.angle) };
  }

  getWorldVertices() {
    const c = Math.cos(this.angle);
    const s = Math.sin(this.angle);
    const out = new Array(this.localVertices.length);
    for (let i = 0; i < this.localVertices.length; i++) {
      const lv = this.localVertices[i];
      out[i] = {
        x: this.pos.x + lv.x * c - lv.y * s,
        y: this.pos.y + lv.x * s + lv.y * c,
      };
    }
    return out;
  }

  integrate(dt, floorFriction = 1.0) {
    if (this.isStatic) return;

    this.vel.x += this.force.x * this.invMass * dt;
    this.vel.y += this.force.y * this.invMass * dt;
    this.angularVel += this.torque * this.invInertia * dt;

    // Frame-rate independent exponential floor damping
    const linDecay = Math.exp(-this.linearDamping * floorFriction * dt);
    const angDecay = Math.exp(-this.angularDamping * floorFriction * dt);
    this.vel.x *= linDecay;
    this.vel.y *= linDecay;
    this.angularVel *= angDecay;

    // Clamp extreme velocities for numerical safety
    const maxSpeed = 35;
    const speedSq = this.vel.x * this.vel.x + this.vel.y * this.vel.y;
    if (speedSq > maxSpeed * maxSpeed) {
      const scale = maxSpeed / Math.sqrt(speedSq);
      this.vel.x *= scale;
      this.vel.y *= scale;
    }
    this.angularVel = Math.max(-35, Math.min(35, this.angularVel));

    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.angle += this.angularVel * dt;

    this.force.x = 0;
    this.force.y = 0;
    this.torque = 0;
  }
}
