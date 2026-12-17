/**
 * Zero-GC object-pooled particle system (512 slots) + offscreen skid-mark trail layer.
 */
export class ParticleSystem {
  constructor(arenaWidthPx = 1200, arenaHeightPx = 800, poolSize = 768) {
    this.poolSize = poolSize;
    this.pool = new Array(poolSize);
    for (let i = 0; i < poolSize; i++) {
      this.pool[i] = {
        active: false,
        type: 'SPARK',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: '#ffd166',
        angle: 0,
        spin: 0,
        text: '',
        accentColor: '#f59e0b',
      };
    }
    this.cursor = 0;

    // Offscreen canvas for persistent fading tire skid marks
    this.trailCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.trailCanvas) {
      this.trailCanvas.width = arenaWidthPx;
      this.trailCanvas.height = arenaHeightPx;
      this.trailCtx = this.trailCanvas.getContext('2d');
    } else {
      this.trailCtx = null;
    }
    this.fadeAccum = 0;
  }

  clearTrails() {
    if (this.trailCtx) {
      this.trailCtx.clearRect(0, 0, this.trailCanvas.width, this.trailCanvas.height);
    }
  }

  alloc() {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.poolSize;
    return p;
  }

  spawnSparks(worldX, worldY, count = 14, speedScale = 1.0) {
    const colors = ['#ffffff', '#fef08a', '#f59e0b', '#fb7185'];
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 9.0) * speedScale;
      p.active = true;
      p.type = 'SPARK';
      p.x = worldX;
      p.y = worldY;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.maxLife = 0.16 + Math.random() * 0.24;
      p.life = p.maxLife;
      p.size = 1.5 + Math.random() * 2.0;
      p.color = colors[i % colors.length];
    }
  }

  spawnFlash(worldX, worldY, radius = 0.9) {
    const p = this.alloc();
    p.active = true;
    p.type = 'FLASH';
    p.x = worldX;
    p.y = worldY;
    p.vx = 0;
    p.vy = 0;
    p.maxLife = 0.10;
    p.life = p.maxLife;
    p.size = radius;
    p.color = '#ffffff';
  }

  spawnSmoke(worldX, worldY) {
    const p = this.alloc();
    const ang = Math.random() * Math.PI * 2;
    p.active = true;
    p.type = 'SMOKE';
    p.x = worldX + (Math.random() - 0.5) * 0.3;
    p.y = worldY + (Math.random() - 0.5) * 0.3;
    p.vx = Math.cos(ang) * 0.6;
    p.vy = Math.sin(ang) * 0.6;
    p.maxLife = 0.55 + Math.random() * 0.35;
    p.life = p.maxLife;
    p.size = 0.22;
    p.color = '#64748b';
  }

  spawnDebris(worldX, worldY, count = 8) {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 5.0;
      p.active = true;
      p.type = 'DEBRIS';
      p.x = worldX;
      p.y = worldY;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.maxLife = 0.75 + Math.random() * 0.55;
      p.life = p.maxLife;
      p.size = 0.13 + Math.random() * 0.11;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 18;
      p.color = '#94a3b8';
    }
  }

  /**
   * Jagged metallic splinters & sheared fragments flying out on damaging hits.
   */
  spawnDamageShards(worldX, worldY, count = 6, accentColor = '#f59e0b') {
    const steelShades = ['#e2e8f0', '#94a3b8', '#64748b', accentColor];
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 7.2;
      p.active = true;
      p.type = 'SHARD';
      p.x = worldX;
      p.y = worldY;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.maxLife = 0.55 + Math.random() * 0.55;
      p.life = p.maxLife;
      p.size = 0.10 + Math.random() * 0.11;
      p.angle = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 26;
      p.color = steelShades[i % steelShades.length];
      p.accentColor = accentColor;
    }
  }

  /**
   * Large detached armor plate or structural panel tumbling across the arena floor.
   */
  spawnDetachedPart(worldX, worldY, partColor = '#64748b', accentColor = '#f59e0b') {
    const p = this.alloc();
    const ang = Math.random() * Math.PI * 2;
    const spd = 2.6 + Math.random() * 4.4;
    p.active = true;
    p.type = 'DETACHED_PART';
    p.x = worldX;
    p.y = worldY;
    p.vx = Math.cos(ang) * spd;
    p.vy = Math.sin(ang) * spd;
    p.maxLife = 1.65 + Math.random() * 0.75;
    p.life = p.maxLife;
    p.size = 0.30 + Math.random() * 0.14;
    p.angle = Math.random() * Math.PI * 2;
    p.spin = (Math.random() - 0.5) * 14;
    p.color = partColor && partColor !== 'transparent' ? partColor : '#475569';
    p.accentColor = accentColor;
  }

  spawnFloatingText(worldX, worldY, text, color = '#f59e0b', sizePx = 14) {
    const p = this.alloc();
    p.active = true;
    p.type = 'TEXT';
    p.x = worldX + (Math.random() - 0.5) * 0.35;
    p.y = worldY - 0.45;
    p.vx = (Math.random() - 0.5) * 0.6;
    p.vy = -1.75;
    p.maxLife = 0.72;
    p.life = p.maxLife;
    p.size = sizePx;
    p.color = color;
    p.text = text;
  }

  spawnShockwave(worldX, worldY, maxRadius = 2.0, color = '#f59e0b') {
    const p = this.alloc();
    p.active = true;
    p.type = 'SHOCKWAVE';
    p.x = worldX;
    p.y = worldY;
    p.vx = 0;
    p.vy = 0;
    p.maxLife = 0.28;
    p.life = p.maxLife;
    p.size = maxRadius;
    p.color = color;
  }

  spawnEmber(worldX, worldY, dirAngle = 0, color = '#f59e0b') {
    const p = this.alloc();
    const spread = dirAngle + (Math.random() - 0.5) * 0.85;
    const spd = 2.2 + Math.random() * 4.5;
    p.active = true;
    p.type = 'EMBER';
    p.x = worldX;
    p.y = worldY;
    p.vx = Math.cos(spread) * spd;
    p.vy = Math.sin(spread) * spd;
    p.maxLife = 0.22 + Math.random() * 0.22;
    p.life = p.maxLife;
    p.size = 2.2 + Math.random() * 2.0;
    p.color = color;
  }

  spawnOilSplash(worldX, worldY, vx = 0, vy = 0) {
    for (let i = 0; i < 2; i++) {
      const p = this.alloc();
      p.active = true;
      p.type = 'OIL';
      p.x = worldX + (Math.random() - 0.5) * 0.3;
      p.y = worldY + (Math.random() - 0.5) * 0.3;
      p.vx = -vx * 0.35 + (Math.random() - 0.5) * 1.8;
      p.vy = -vy * 0.35 + (Math.random() - 0.5) * 1.8;
      p.maxLife = 0.30 + Math.random() * 0.18;
      p.life = p.maxLife;
      p.size = 0.08 + Math.random() * 0.06;
      p.color = i === 0 ? '#0f172a' : '#38bdf8';
    }
  }

  spawnKOExplosion(worldX, worldY, accentColor = '#f59e0b') {
    this.spawnFlash(worldX, worldY, 1.9);
    this.spawnShockwave(worldX, worldY, 3.6, '#ef4444');
    this.spawnShockwave(worldX, worldY, 2.2, '#f59e0b');
    this.spawnSparks(worldX, worldY, 48, 1.5);
    this.spawnDamageShards(worldX, worldY, 18, accentColor);
    for (let i = 0; i < 4; i++) {
      this.spawnDetachedPart(worldX, worldY, i % 2 === 0 ? '#475569' : '#64748b', accentColor);
    }
    for (let i = 0; i < 10; i++) {
      this.spawnSmoke(worldX, worldY);
    }
  }

  addSkidMark(pxX, pxY, angleRad, halfTrackPx = 22) {
    if (!this.trailCtx) return;
    const nx = -Math.sin(angleRad) * halfTrackPx;
    const ny = Math.cos(angleRad) * halfTrackPx;
    this.trailCtx.fillStyle = 'rgba(15, 20, 28, 0.32)';
    this.trailCtx.fillRect(pxX + nx - 2, pxY + ny - 2, 4, 4);
    this.trailCtx.fillRect(pxX - nx - 2, pxY - ny - 2, 4, 4);
  }

  update(dt) {
    for (let i = 0; i < this.poolSize; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.type === 'SPARK' || p.type === 'DEBRIS' || p.type === 'SHARD' || p.type === 'EMBER' || p.type === 'OIL') {
        const drag = Math.exp((p.type === 'SHARD' ? -2.9 : -4.2) * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.angle += p.spin * dt;
        if (p.type === 'SHARD') p.spin *= Math.exp(-1.5 * dt);
      } else if (p.type === 'DETACHED_PART') {
        const drag = Math.exp(-2.1 * dt);
        p.vx *= drag;
        p.vy *= drag;
        p.angle += p.spin * dt;
        p.spin *= Math.exp(-1.8 * dt);
      } else if (p.type === 'SMOKE') {
        p.size += 0.45 * dt;
      } else if (p.type === 'TEXT') {
        p.vy *= Math.exp(-2.2 * dt);
      }
    }

    // Gradually fade skid marks every 0.25s
    if (this.trailCtx) {
      this.fadeAccum += dt;
      if (this.fadeAccum >= 0.25) {
        this.fadeAccum = 0;
        this.trailCtx.save();
        this.trailCtx.globalCompositeOperation = 'destination-out';
        this.trailCtx.fillStyle = 'rgba(0, 0, 0, 0.04)';
        this.trailCtx.fillRect(0, 0, this.trailCanvas.width, this.trailCanvas.height);
        this.trailCtx.restore();
      }
    }
  }

  render(ctx, ppm) {
    if (this.trailCanvas) {
      ctx.drawImage(this.trailCanvas, 0, 0);
    }

    for (let i = 0; i < this.poolSize; i++) {
      const p = this.pool[i];
      if (!p.active) continue;

      const t = p.life / p.maxLife;
      const sx = p.x * ppm;
      const sy = p.y * ppm;

      if (p.type === 'SPARK') {
        ctx.save();
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - p.vx * 0.032 * ppm, sy - p.vy * 0.032 * ppm);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'FLASH') {
        ctx.save();
        ctx.globalAlpha = t * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * ppm * (1.4 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'SMOKE') {
        ctx.save();
        ctx.globalAlpha = t * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * ppm, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'DEBRIS') {
        ctx.save();
        ctx.globalAlpha = t;
        ctx.translate(sx, sy);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        const s = p.size * ppm;
        ctx.fillRect(-s * 0.5, -s * 0.35, s, s * 0.7);
        ctx.restore();
      } else if (p.type === 'SHARD') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.5);
        ctx.translate(sx, sy);
        ctx.rotate(p.angle);
        const s = p.size * ppm;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-s * 0.7, -s * 0.35);
        ctx.lineTo(s * 0.85, 0);
        ctx.lineTo(-s * 0.25, s * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'DETACHED_PART') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 2.2);
        ctx.translate(sx, sy);
        ctx.rotate(p.angle);
        const s = p.size * ppm;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.accentColor;
        ctx.lineWidth = 1.6;
        ctx.fillRect(-s * 0.75, -s * 0.32, s * 1.5, s * 0.64);
        ctx.strokeRect(-s * 0.75, -s * 0.32, s * 1.5, s * 0.64);
        // Rivets on detached armor plate
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(-s * 0.55, -1.5, 3, 3);
        ctx.fillRect(s * 0.45, -1.5, 3, 3);
        ctx.restore();
      } else if (p.type === 'TEXT') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.font = `800 ${p.size}px "JetBrains Mono", Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(7, 9, 13, 0.9)';
        ctx.lineWidth = 3;
        ctx.strokeText(p.text, sx, sy);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, sx, sy);
        ctx.restore();
      } else if (p.type === 'SHOCKWAVE') {
        ctx.save();
        ctx.globalAlpha = t * 0.75;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 + 4 * t;
        const rad = p.size * ppm * (1 - t * 0.85);
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2, rad), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'EMBER') {
        ctx.save();
        ctx.globalAlpha = t;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.type === 'OIL') {
        ctx.save();
        ctx.globalAlpha = t * 0.65;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * ppm, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
