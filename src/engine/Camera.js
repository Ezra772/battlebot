/**
 * Manages world-to-pixel scale (50 px/m) and trauma-based quadratic screen shake.
 */
export class Camera {
  constructor(canvasWidth = 1200, canvasHeight = 800, pixelsPerMeter = 50) {
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;
    this.ppm = pixelsPerMeter;
    this.trauma = 0;
    this.maxShakePx = 18;
    this.maxShakeAngle = 0.024;
    this.offsetX = 0;
    this.offsetY = 0;
    this.shakeAngle = 0;
  }

  addTrauma(amount) {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  update(dt) {
    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma;
      this.offsetX = this.maxShakePx * shake * (Math.random() * 2 - 1);
      this.offsetY = this.maxShakePx * shake * (Math.random() * 2 - 1);
      this.shakeAngle = this.maxShakeAngle * shake * (Math.random() * 2 - 1);
      this.trauma = Math.max(0, this.trauma - 1.9 * dt);
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
      this.shakeAngle = 0;
    }
  }

  applyTransform(ctx) {
    const cx = this.canvasWidth * 0.5;
    const cy = this.canvasHeight * 0.5;
    ctx.translate(cx + this.offsetX, cy + this.offsetY);
    ctx.rotate(this.shakeAngle);
    ctx.translate(-cx, -cy);
  }
}
