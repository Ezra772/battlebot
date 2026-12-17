import { MachineAssembler } from '../entities/MachineAssembler.js';
import { MachineVisuals } from '../engine/MachineVisuals.js';

/**
 * Renders an animated top-down engineering schematic of a CombatMachine
 * for both the Garage viewport and the Main Menu showcase.
 */
export class BlueprintPreview {
  constructor(canvas, ppm = 135) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.ppm = ppm;
    this.rafId = null;
    this.animState = {
      blueprint: null,
      activeSlot: 'chassis',
      teamColor: '#f59e0b',
      spinAngle: 0,
      hullAngle: 0,
      rotateHull: false,
      lastTime: 0,
    };
  }

  startLoop({ blueprint, activeSlot = 'chassis', teamColor = '#f59e0b', rotateHull = false }) {
    this.animState.blueprint = blueprint;
    this.animState.activeSlot = activeSlot;
    this.animState.teamColor = teamColor;
    this.animState.rotateHull = rotateHull;

    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.animState.lastTime = performance.now() * 0.001;

    const tick = (nowMs) => {
      const now = nowMs * 0.001;
      const dt = Math.min(0.05, Math.max(0, now - this.animState.lastTime));
      this.animState.lastTime = now;

      this.animState.spinAngle += dt * 4.5;
      if (this.animState.rotateHull) {
        this.animState.hullAngle += dt * 0.35;
      } else {
        this.animState.hullAngle = 0;
      }

      if (this.animState.blueprint) {
        this.render(
          this.animState.blueprint,
          this.animState.activeSlot,
          this.animState.teamColor,
          now
        );
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  updateTarget({ blueprint, activeSlot, teamColor }) {
    if (blueprint) this.animState.blueprint = blueprint;
    if (activeSlot !== undefined) this.animState.activeSlot = activeSlot;
    if (teamColor) this.animState.teamColor = teamColor;
  }

  hitTestSlot(offsetX, offsetY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / Math.max(1, rect.width);
    const scaleY = this.canvas.height / Math.max(1, rect.height);
    const cx = offsetX * scaleX - this.canvas.width * 0.5;
    const cy = offsetY * scaleY - this.canvas.height * 0.5;

    if (Math.hypot(cx - 105, cy) < 42) return 'weapon';
    if (Math.abs(cx) < 42 && Math.abs(cy) < 42) return 'chassis';

    if (Math.abs(cx) >= Math.abs(cy)) {
      return cx >= 0 ? 'armor_front' : 'armor_rear';
    }
    return cy >= 0 ? 'armor_right' : 'armor_left';
  }

  render(blueprint, activeSlot = 'chassis', teamColor = '#f59e0b', timeSec = 0) {
    if (!this.ctx || !blueprint) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const specs = MachineAssembler.computeSpecs(blueprint);
    const ppm = this.ppm;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);

    if (!this.animState.rotateHull) {
      // Engineering axis guides
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-w * 0.45, 0);
      ctx.lineTo(w * 0.45, 0);
      ctx.moveTo(0, -h * 0.45);
      ctx.lineTo(0, h * 0.45);
      ctx.stroke();

      ctx.fillStyle = teamColor;
      ctx.font = 'bold 11px monospace';
      ctx.fillText('FRONT +X →', 135, -8);
    }

    ctx.rotate(this.animState.hullAngle);

    const rawVerts = MachineAssembler.buildChassisPolygon(specs.chassis);
    const hw = specs.dimensions.width * 0.5;

    MachineVisuals.drawGroundShadow(ctx, specs, rawVerts, ppm, 0, 0);
    MachineVisuals.drawDriveSystem(ctx, specs, ppm, 0, 0, timeSec * 14, Math.sin(timeSec * 1.4) * 0.45, 0);
    MachineVisuals.drawChassisHull(
      ctx,
      specs,
      rawVerts,
      ppm,
      0,
      0,
      activeSlot === 'chassis' ? '#f59e0b' : teamColor,
      1.0,
      0.15,
      false,
      this.animState.spinAngle
    );
    MachineVisuals.drawAuxiliaryAccessory(ctx, specs, ppm, 0, 0);
    MachineVisuals.drawDirectionalArmor(
      ctx,
      specs,
      null,
      ppm,
      0,
      0,
      this.animState.rotateHull ? null : activeSlot
    );

    if (!this.animState.rotateHull) {
      const hh = specs.dimensions.height * 0.5;
      const labels = [
        ['F', hw * ppm + 20, 4, 'armor_front'],
        ['B', -hw * ppm - 22, 4, 'armor_rear'],
        ['L', 0, -hh * ppm - 16, 'armor_left'],
        ['R', 0, hh * ppm + 24, 'armor_right'],
      ];
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      for (const [lbl, lx, ly, slotName] of labels) {
        ctx.fillStyle = activeSlot === slotName ? '#f59e0b' : '#64748b';
        ctx.fillText(lbl, lx, ly);
      }
    }

    const fakeWeaponState = {
      visualAngle: this.animState.spinAngle,
      strikeActiveTimer: specs.weapon.type === 'HAMMER' && Math.sin(timeSec * 2.5) > 0.92 ? 0.1 : 0,
      getRPMRatio: () => 0.45,
    };

    MachineVisuals.drawWeapon(
      ctx,
      specs.weapon,
      fakeWeaponState,
      hw * 0.85 * ppm,
      0,
      ppm,
      teamColor,
      !this.animState.rotateHull && activeSlot === 'weapon'
    );

    // Pulsing Center of Mass Marker
    if (!this.animState.rotateHull) {
      const cx = specs.comOffset.x * ppm;
      const cy = specs.comOffset.y * ppm;
      const pulse = 9 + Math.sin(timeSec * 4) * 1.5;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
      ctx.moveTo(cx - 14, cy);
      ctx.lineTo(cx + 14, cy);
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx, cy + 14);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('CoM', cx + 13, cy - 10);
    }

    ctx.restore();
  }
}
