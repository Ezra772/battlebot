import { Vector2 } from '../physics/Vector2.js';
import { MachineVisuals } from './MachineVisuals.js';

/**
 * HTML5 Canvas 2D renderer with interpolated transforms, industrial arena visuals,
 * hazard state indicators, weapon animations, and particle layers.
 */
export class Renderer {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = camera;
    this.staticCacheCanvas = null;
    this.cachedArenaId = null;
  }

  buildStaticArenaCache(arena, ppm) {
    if (typeof document === 'undefined') return;
    const off = document.createElement('canvas');
    off.width = this.canvas.width;
    off.height = this.canvas.height;
    const octx = off.getContext('2d');

    this.drawArenaFloor(octx, arena, ppm);
    this.drawFloorZones(octx, arena, ppm);
    this.drawWallSpikes(octx, arena, ppm);
    this.drawPillars(octx, arena.pillars || [], ppm);
    this.drawArenaWalls(octx, arena, ppm);

    this.staticCacheCanvas = off;
    this.cachedArenaId = `${arena.config.id}_${off.width}x${off.height}`;
  }

  render(arena, machines, particles, alpha) {
    const ctx = this.ctx;
    const ppm = this.camera.ppm;
    const cacheKey = `${arena.config.id}_${this.canvas.width}x${this.canvas.height}`;
    if (!this.staticCacheCanvas || this.cachedArenaId !== cacheKey) {
      this.buildStaticArenaCache(arena, ppm);
    }

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    this.camera.applyTransform(ctx);

    if (this.staticCacheCanvas) {
      ctx.drawImage(this.staticCacheCanvas, 0, 0);
    } else {
      this.drawArenaFloor(ctx, arena, ppm);
      this.drawFloorZones(ctx, arena, ppm);
      this.drawWallSpikes(ctx, arena, ppm);
      this.drawPillars(ctx, arena.pillars || [], ppm);
      this.drawArenaWalls(ctx, arena, ppm);
    }

    this.drawPit(ctx, arena.pit, ppm, arena.matchTime);
    this.drawCenterBlades(ctx, arena.centerBlades || [], ppm);
    this.drawBumpers(ctx, arena.bumpers, ppm);

    particles.render(ctx, ppm);

    for (const m of machines) {
      if (m.fallingIntoPit && m.fallScale <= 0.05) continue;
      this.drawMachine(ctx, m, ppm, alpha);
    }

    // Wall hammers render overhead so smash arms appear above machines
    this.drawWallHammers(ctx, arena.wallHammers || [], ppm, arena.matchTime);

    ctx.restore();
  }

  drawArenaFloor(ctx, arena, ppm) {
    const poly = arena.boundaryPolygon;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0].x * ppm, poly[0].y * ppm);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x * ppm, poly[i].y * ppm);
    }
    ctx.closePath();
    ctx.fillStyle = '#131a24';
    ctx.fill();
    ctx.clip();

    // Industrial steel floor grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const step = 2.0 * ppm;
    for (let x = 0; x <= arena.width * ppm; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, arena.height * ppm);
      ctx.stroke();
    }
    for (let y = 0; y <= arena.height * ppm; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(arena.width * ppm, y);
      ctx.stroke();
    }

    // Center combat ring marking
    const cx = arena.width * 0.5 * ppm;
    const cy = arena.height * 0.5 * ppm;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * ppm, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawFloorZones(ctx, arena, ppm) {
    for (const z of arena.floorZones) {
      ctx.save();
      if (z.type === 'OIL_SLICK') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x * ppm, z.y * ppm, z.radius * ppm, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('OIL SLICK', z.x * ppm, z.y * ppm + 3);
      } else if (z.type === 'MAG_STRIP') {
        ctx.fillStyle = 'rgba(6, 182, 212, 0.10)';
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.45)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.fillRect(z.x * ppm, z.y * ppm, z.width * ppm, z.height * ppm);
        ctx.strokeRect(z.x * ppm, z.y * ppm, z.width * ppm, z.height * ppm);

        ctx.fillStyle = 'rgba(6, 182, 212, 0.65)';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MAG-GRIP ZONE', (z.x + z.width * 0.5) * ppm, (z.y + z.height * 0.5) * ppm + 4);
      }
      ctx.restore();
    }
  }

  drawPit(ctx, pit, ppm, matchTime) {
    if (!pit) return;
    const x = pit.x * ppm;
    const y = pit.y * ppm;
    const w = pit.width * ppm;
    const h = pit.height * ppm;

    ctx.save();
    if (pit.state === 'LOCKED') {
      ctx.fillStyle = '#1b2432';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`PIT (${Math.ceil(pit.openTime - matchTime)}s)`, x + w * 0.5, y + h * 0.5 + 4);
    } else if (pit.state === 'WARNING') {
      const blink = Math.floor(matchTime * 6) % 2 === 0;
      ctx.fillStyle = blink ? 'rgba(245, 158, 11, 0.30)' : '#1b2432';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PIT OPENING!', x + w * 0.5, y + h * 0.5 + 4);
    } else {
      ctx.fillStyle = '#030508';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
      // Inner depth bevel
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DANGER PIT', x + w * 0.5, y + h * 0.5 + 4);
    }
    ctx.restore();
  }

  drawWallSpikes(ctx, arena, ppm) {
    ctx.save();
    for (const s of arena.wallSpikes) {
      const x1 = s.xMin * ppm;
      const x2 = s.xMax * ppm;
      const y = s.y * ppm;
      const dir = s.wall === 'north' ? 1 : -1;
      const teeth = 16;
      const step = (x2 - x1) / teeth;

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const bx = x1 + i * step;
        ctx.moveTo(bx, y);
        ctx.lineTo(bx + step * 0.5, y + dir * 13);
        ctx.lineTo(bx + step, y);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  drawBumpers(ctx, bumpers, ppm) {
    ctx.save();
    for (const b of bumpers) {
      const x = (b.x - b.width * 0.5) * ppm;
      const y = (b.y - b.height * 0.5) * ppm;
      const w = b.width * ppm;
      const h = b.height * ppm;
      ctx.fillStyle = b.flashTimer > 0 ? '#38bdf8' : '#0284c7';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }
    ctx.restore();
  }

  drawPillars(ctx, pillars, ppm) {
    if (!pillars.length) return;
    ctx.save();
    for (const p of pillars) {
      const verts = p.vertices;
      ctx.beginPath();
      ctx.moveTo(verts[0].x * ppm, verts[0].y * ppm);
      for (let i = 1; i < verts.length; i++) {
        ctx.lineTo(verts[i].x * ppm, verts[i].y * ppm);
      }
      ctx.closePath();
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Inner bolted cap
      ctx.beginPath();
      ctx.arc(p.x * ppm, p.y * ppm, p.radius * ppm * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCenterBlades(ctx, blades, ppm) {
    if (!blades.length) return;
    for (const b of blades) {
      const cx = b.x * ppm;
      const cy = b.y * ppm;
      const r = b.bladeRadius * ppm;
      const hubR = b.hubRadius * ppm;

      ctx.save();
      ctx.translate(cx, cy);

      // Floor hazard boundary ring
      ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Spinning saw disk with 12 aggressive teeth
      ctx.save();
      ctx.rotate(b.angle);
      const teeth = 12;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = ((i + 0.55) / teeth) * Math.PI * 2;
        const a2 = ((i + 1) / teeth) * Math.PI * 2;
        const rInner = r * 0.80;
        if (i === 0) ctx.moveTo(Math.cos(a0) * rInner, Math.sin(a0) * rInner);
        ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * rInner, Math.sin(a2) * rInner);
      }
      ctx.closePath();
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Solid armored octagonal center hub
      ctx.beginPath();
      const hv = b.hubVertices;
      ctx.moveTo(hv[0].x * ppm - cx, hv[0].y * ppm - cy);
      for (let i = 1; i < hv.length; i++) {
        ctx.lineTo(hv[i].x * ppm - cx, hv[i].y * ppm - cy);
      }
      ctx.closePath();
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, hubR * 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  drawWallHammers(ctx, hammers, ppm, matchTime) {
    if (!hammers.length) return;
    for (const h of hammers) {
      const bx = h.x * ppm;
      const by = h.y * ppm;
      const sx = h.strikeCenter.x * ppm;
      const sy = h.strikeCenter.y * ppm;
      const sr = h.strikeRadius * ppm;

      ctx.save();
      // Target strike zone indicator on floor
      const isWarn = h.state === 'WARNING';
      const isSlam = h.state === 'SLAM';
      const pulse = isWarn && Math.floor(matchTime * 12) % 2 === 0;

      ctx.fillStyle = isSlam
        ? 'rgba(239, 68, 68, 0.35)'
        : isWarn
        ? pulse ? 'rgba(245, 158, 11, 0.28)' : 'rgba(245, 158, 11, 0.12)'
        : 'rgba(148, 163, 184, 0.06)';
      ctx.strokeStyle = isSlam ? '#ef4444' : isWarn ? '#f59e0b' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = isSlam || isWarn ? 2.5 : 1.5;
      ctx.setLineDash(isSlam ? [] : [5, 4]);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Wall mount housing
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = isWarn ? '#f59e0b' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hammer arm extending from wall mount toward strike center
      const extend = isSlam ? 1.0 : isWarn ? 0.25 : h.slamProgress * 0.65;
      const hx = bx + (sx - bx) * extend;
      const hy = by + (sy - by) * extend;

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      // Mallet head
      ctx.fillStyle = isSlam ? '#ef4444' : isWarn ? '#f59e0b' : '#64748b';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, hy, isSlam ? 18 : 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  drawArenaWalls(ctx, arena, ppm) {
    const poly = arena.boundaryPolygon;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(poly[0].x * ppm, poly[0].y * ppm);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x * ppm, poly[i].y * ppm);
    }
    ctx.closePath();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.restore();
  }

  drawMachine(ctx, machine, ppm, alpha) {
    const body = machine.body;
    const pos = Vector2.lerp(body.prevPos, body.pos, alpha);
    const angle = Vector2.lerpAngle(body.prevAngle, body.angle, alpha);
    const com = machine.specs.comOffset;
    const cx = -com.x * ppm;
    const cy = -com.y * ppm;

    ctx.save();
    ctx.translate(pos.x * ppm, pos.y * ppm);
    ctx.rotate(angle);
    if (machine.fallingIntoPit) {
      ctx.scale(machine.fallScale, machine.fallScale);
    }

    // 0. Ground Drop Shadow
    MachineVisuals.drawGroundShadow(ctx, machine.specs, body.localVertices, ppm, cx, cy);

    // 1. Steerable Wheels / Tracks + Motor Thruster Glow
    MachineVisuals.drawDriveSystem(
      ctx,
      machine.specs,
      ppm,
      cx,
      cy,
      machine.wheelPhase || 0,
      machine.input?.steer || 0,
      machine.input?.throttle || 0
    );

    // 2. Chassis Hull, Pulley Belt & Battle Scars
    const hpRatio = machine.hp / Math.max(1, machine.maxHp);
    const heatRatio = machine.heat / Math.max(1, machine.maxHeat);
    MachineVisuals.drawChassisHull(
      ctx,
      machine.specs,
      body.localVertices,
      ppm,
      cx,
      cy,
      machine.primaryColor,
      hpRatio,
      heatRatio,
      machine.stunTimer > 0,
      machine.weapon?.visualAngle || 0
    );

    // 3. Auxiliary Accessories (Supercapacitors / Cryo Fins)
    MachineVisuals.drawAuxiliaryAccessory(ctx, machine.specs, ppm, cx, cy);

    // 4. Directional Armor Plates (Hardox / Elastomer / Forked Wedgelets)
    MachineVisuals.drawDirectionalArmor(ctx, machine.specs, machine.armor, ppm, cx, cy, null);

    // 5. Weapon System
    const w = machine.weapon;
    MachineVisuals.drawWeapon(
      ctx,
      w.part,
      w,
      w.localPos.x * ppm,
      w.localPos.y * ppm,
      ppm,
      machine.primaryColor,
      false
    );

    // 6. Center of Mass Crosshair
    ctx.fillStyle = machine.primaryColor;
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 7. World-upright overhead status badge (Destroyed / Overheat / Airborne Stun / Player tag)
    if (!machine.alive && !machine.fallingIntoPit) {
      ctx.save();
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ef4444';
      ctx.fillText('OFFLINE / KO', pos.x * ppm, pos.y * ppm - 46);
      ctx.restore();
    } else if (machine.overheated || machine.stunTimer > 0 || machine.isHumanControlled) {
      ctx.save();
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      if (machine.stunTimer > 0) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('AIRBORNE STUN', pos.x * ppm, pos.y * ppm - 48);
      } else if (machine.overheated) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('OVERHEAT!', pos.x * ppm, pos.y * ppm - 48);
      } else if (machine.tagLabel) {
        ctx.fillStyle = machine.primaryColor;
        ctx.fillText(machine.tagLabel, pos.x * ppm, pos.y * ppm - 46);
      }
      ctx.restore();
    }
  }
}
