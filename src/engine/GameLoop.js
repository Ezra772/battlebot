/**
 * Deterministic 60Hz Fixed-Timestep Game Loop with Accumulator,
 * Interpolation Alpha, and Hit-Stop freeze frames.
 */
export class GameLoop {
  constructor(updateFixed, renderInterpolated) {
    this.FIXED_DT = 1 / 60;
    this.MAX_FRAME_DT = 0.10;
    this.accumulator = 0;
    this.lastTime = 0;
    this.running = false;
    this.hitStopTimer = 0;
    this.rafId = null;

    this.updateFixed = updateFixed;
    this.renderInterpolated = renderInterpolated;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.accumulator = 0;
    this.hitStopTimer = 0;
    this.lastTime = performance.now() * 0.001;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  triggerHitStop(durationSec) {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  tick = (nowMs) => {
    if (!this.running) return;

    const nowSec = nowMs * 0.001;
    let frameDt = nowSec - this.lastTime;
    this.lastTime = nowSec;
    if (frameDt < 0) frameDt = 0;
    if (frameDt > this.MAX_FRAME_DT) frameDt = this.MAX_FRAME_DT;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= frameDt;
      this.renderInterpolated(1.0, frameDt, true);
      this.rafId = requestAnimationFrame(this.tick);
      return;
    }

    this.accumulator += frameDt;
    while (this.accumulator >= this.FIXED_DT) {
      this.updateFixed(this.FIXED_DT);
      this.accumulator -= this.FIXED_DT;
    }

    const alpha = this.accumulator / this.FIXED_DT;
    this.renderInterpolated(alpha, frameDt, false);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
