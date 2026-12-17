/**
 * Shared high-detail Canvas 2D drawing routines for CombatMachines,
 * featuring ground drop shadows, steerable wheels, drive pulleys, thruster glow,
 * battle scars, and fluid swept-arc weapon motion.
 */
export const MachineVisuals = {
  drawGroundShadow(ctx, specs, localVerts, ppm, centerX, centerY) {
    ctx.save();
    ctx.translate(4, 6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.moveTo(localVerts[0].x * ppm, localVerts[0].y * ppm);
    for (let i = 1; i < localVerts.length; i++) {
      ctx.lineTo(localVerts[i].x * ppm, localVerts[i].y * ppm);
    }
    ctx.closePath();
    ctx.fill();

    // Weapon shadow envelope
    const hw = specs.dimensions.width * 0.5 * ppm;
    const r = (specs.weapon.radius || 0.45) * ppm;
    ctx.beginPath();
    ctx.arc(centerX + hw * 0.85, centerY, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },

  drawDriveSystem(ctx, specs, ppm, centerX, centerY, wheelPhase = 0, steerInput = 0, throttleInput = 0) {
    const hw = specs.dimensions.width * 0.5 * ppm;
    const hh = specs.dimensions.height * 0.5 * ppm;
    const driveId = specs.drive.id;
    const frontSteerAngle = steerInput * 0.34;

    ctx.save();
    ctx.translate(centerX, centerY);

    // Subtle motor exhaust/thruster glow when accelerating hard
    if (Math.abs(throttleInput) > 0.25) {
      const len = 10 + Math.abs(throttleInput) * 10;
      const dir = throttleInput > 0 ? -1 : 1;
      const baseX = throttleInput > 0 ? -hw * 0.92 : hw * 0.92;
      ctx.fillStyle = throttleInput > 0 ? 'rgba(245, 158, 11, 0.38)' : 'rgba(56, 189, 248, 0.32)';
      [-hh * 0.36, hh * 0.36].forEach((ey) => {
        ctx.beginPath();
        ctx.moveTo(baseX, ey - 3.5);
        ctx.lineTo(baseX + dir * len, ey);
        ctx.lineTo(baseX, ey + 3.5);
        ctx.closePath();
        ctx.fill();
      });
    }

    const drawWheel = (wx, wy, wLen, wThick, accentColor = '#64748b', steerRad = 0, isTrack = false) => {
      ctx.save();
      ctx.translate(wx, wy);

      // Suspension / axle strut
      ctx.fillStyle = '#334155';
      ctx.fillRect(-3, wy < 0 ? 0 : -7, 6, 7);

      ctx.rotate(steerRad);

      // Tire rubber body with subtle bevel gradient
      const tGrad = ctx.createLinearGradient(0, -wThick * 0.5, 0, wThick * 0.5);
      tGrad.addColorStop(0, '#1e293b');
      tGrad.addColorStop(0.5, '#090d14');
      tGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = tGrad;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-wLen * 0.5, -wThick * 0.5, wLen, wThick, 3.5);
      ctx.fill();
      ctx.stroke();

      // Animated tire tread ribs
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.5;
      const step = 8;
      const shift = ((wheelPhase % step) + step) % step;
      ctx.beginPath();
      for (let tx = -wLen * 0.5 + 3 + shift; tx < wLen * 0.5 - 2; tx += step) {
        ctx.moveTo(tx, -wThick * 0.5 + 1.5);
        ctx.lineTo(tx, wThick * 0.5 - 1.5);
      }
      ctx.stroke();

      // Track inner road rollers
      if (isTrack) {
        ctx.fillStyle = '#64748b';
        for (const rx of [-wLen * 0.30, 0, wLen * 0.30]) {
          ctx.beginPath();
          ctx.arc(rx, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    if (driveId === 'drv_tank') {
      const trackLen = hw * 1.55;
      const trackThick = 11.5;
      drawWheel(-hw * 0.06, -hh - 3.5, trackLen, trackThick, '#94a3b8', 0, true);
      drawWheel(-hw * 0.06, hh + 3.5, trackLen, trackThick, '#94a3b8', 0, true);
    } else if (driveId === 'drv_2wd_speed') {
      // Front caster wheel + big high-speed rear slicks
      drawWheel(hw * 0.44, -hh * 0.65, 9, 5, '#94a3b8', frontSteerAngle);
      drawWheel(hw * 0.44, hh * 0.65, 9, 5, '#94a3b8', frontSteerAngle);
      drawWheel(-hw * 0.45, -hh - 2.5, 22, 10.5, '#f59e0b', 0);
      drawWheel(-hw * 0.45, hh + 2.5, 22, 10.5, '#f59e0b', 0);
    } else if (driveId === 'drv_drift') {
      drawWheel(hw * 0.38, -hh - 2.5, 17, 9, '#06b6d4', frontSteerAngle);
      drawWheel(hw * 0.38, hh + 2.5, 17, 9, '#06b6d4', frontSteerAngle);
      drawWheel(-hw * 0.45, -hh - 2.5, 19, 10, '#06b6d4', 0);
      drawWheel(-hw * 0.45, hh + 2.5, 19, 10, '#06b6d4', 0);
    } else {
      drawWheel(hw * 0.38, -hh - 2.5, 16, 8.5, '#64748b', frontSteerAngle);
      drawWheel(hw * 0.38, hh + 2.5, 16, 8.5, '#64748b', frontSteerAngle);
      drawWheel(-hw * 0.44, -hh - 2.5, 16, 8.5, '#64748b', 0);
      drawWheel(-hw * 0.44, hh + 2.5, 16, 8.5, '#64748b', 0);
    }

    ctx.restore();
  },

  drawChassisHull(
    ctx,
    specs,
    localVerts,
    ppm,
    centerX,
    centerY,
    primaryColor,
    hpRatio = 1,
    heatRatio = 0,
    isStunned = false,
    weaponAngle = 0
  ) {
    // Outer chassis polygon with metallic 2-tone sheen
    ctx.beginPath();
    ctx.moveTo(localVerts[0].x * ppm, localVerts[0].y * ppm);
    for (let i = 1; i < localVerts.length; i++) {
      ctx.lineTo(localVerts[i].x * ppm, localVerts[i].y * ppm);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(centerX - 38, centerY - 38, centerX + 38, centerY + 38);
    grad.addColorStop(0, specs.chassis.color);
    grad.addColorStop(0.55, '#1e293b');
    grad.addColorStop(1, '#0b1018');
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner bevel highlight
    ctx.strokeStyle = isStunned ? '#38bdf8' : primaryColor;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const hw = specs.dimensions.width * 0.5 * ppm;
    const hh = specs.dimensions.height * 0.5 * ppm;

    ctx.save();
    ctx.translate(centerX, centerY);

    // Recessed armored motor deck
    ctx.fillStyle = 'rgba(11, 16, 24, 0.62)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-hw * 0.68, -hh * 0.64, hw * 1.26, hh * 1.28, 5);
    ctx.fill();
    ctx.stroke();

    // Animated weapon pulley & drive belt connecting internal motor to front shaft
    if (specs.weapon.type === 'H_SPINNER' || specs.weapon.type === 'V_SPINNER') {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hw * 0.08, -4.5);
      ctx.lineTo(hw * 0.80, -4.5);
      ctx.moveTo(hw * 0.08, 4.5);
      ctx.lineTo(hw * 0.80, 4.5);
      ctx.stroke();

      ctx.save();
      ctx.translate(hw * 0.08, 0);
      ctx.rotate(weaponAngle * 0.6);
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-5, -1, 10, 2);
      ctx.restore();
    }

    // Chassis-specific structural details
    if (specs.chassis.id === 'chs_brick') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.65, -hh * 0.58);
      ctx.lineTo(hw * 0.50, hh * 0.58);
      ctx.moveTo(-hw * 0.65, hh * 0.58);
      ctx.lineTo(hw * 0.50, -hh * 0.58);
      ctx.stroke();
    } else if (specs.chassis.id === 'chs_dart') {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.55, 0);
      ctx.lineTo(hw * 0.72, 0);
      ctx.stroke();
    }

    // Corner steel rivets
    const rivets = [
      [-hw * 0.76, -hh * 0.72],
      [-hw * 0.76, hh * 0.72],
      [hw * 0.58, -hh * 0.55],
      [hw * 0.58, hh * 0.55],
    ];
    ctx.fillStyle = '#94a3b8';
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dynamic battle damage scorch & hull cracks as HP drops
    if (hpRatio < 0.65) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.35, -hh * 0.5);
      ctx.lineTo(-hw * 0.12, -hh * 0.18);
      ctx.lineTo(-hw * 0.24, hh * 0.05);
      if (hpRatio < 0.35) {
        ctx.moveTo(hw * 0.35, hh * 0.45);
        ctx.lineTo(hw * 0.10, hh * 0.15);
        ctx.lineTo(hw * 0.22, -hh * 0.12);
      }
      ctx.stroke();
    }

    // Rear thermal / motor exhaust vents (glows orange/red as heat rises)
    const ventGlow = Math.min(1, heatRatio * 1.15);
    ctx.fillStyle = ventGlow > 0.12
      ? `rgba(239, 68, 68, ${0.28 + ventGlow * 0.72})`
      : '#090d14';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    for (let vy = -hh * 0.42; vy <= hh * 0.42; vy += hh * 0.28) {
      ctx.fillRect(-hw * 0.88, vy - 2.5, 8, 5);
      ctx.strokeRect(-hw * 0.88, vy - 2.5, 8, 5);
    }

    // Team & HP LED status strip on top deck
    const ledColor = hpRatio > 0.55 ? primaryColor : hpRatio > 0.28 ? '#f59e0b' : '#ef4444';
    ctx.fillStyle = ledColor;
    ctx.beginPath();
    ctx.roundRect(-hw * 0.28, -hh * 0.34, 4.5, hh * 0.68, 2);
    ctx.fill();

    // Front orientation chevron
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hw * 0.28, -5);
    ctx.lineTo(hw * 0.43, 0);
    ctx.lineTo(hw * 0.28, 5);
    ctx.stroke();

    ctx.restore();
  },

  drawAuxiliaryAccessory(ctx, specs, ppm, centerX, centerY) {
    const auxId = specs.aux?.id;
    if (!auxId || auxId === 'aux_none') return;

    const hw = specs.dimensions.width * 0.5 * ppm;
    const hh = specs.dimensions.height * 0.5 * ppm;

    ctx.save();
    ctx.translate(centerX - hw * 0.38, centerY);

    if (auxId === 'aux_supercap') {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -hh * 0.38);
      ctx.lineTo(8, -hh * 0.38);
      ctx.moveTo(-4, hh * 0.38);
      ctx.lineTo(8, hh * 0.38);
      ctx.stroke();

      [-hh * 0.34, hh * 0.34].forEach((cy) => {
        ctx.fillStyle = '#0891b2';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-8, cy - 5, 16, 10, 4);
        ctx.fill();
        ctx.stroke();
      });
    } else if (auxId === 'aux_heatsink') {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-10, -hh * 0.45, 20, hh * 0.9);
      ctx.strokeRect(-10, -hh * 0.45, 20, hh * 0.9);

      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.5;
      for (let fy = -hh * 0.34; fy <= hh * 0.34; fy += 5) {
        ctx.beginPath();
        ctx.moveTo(-8, fy);
        ctx.lineTo(8, fy);
        ctx.stroke();
      }
    }

    ctx.restore();
  },

  drawDirectionalArmor(ctx, specs, armorStateMap, ppm, centerX, centerY, activeSlot = null) {
    const hw = specs.dimensions.width * 0.5 * ppm;
    const hh = specs.dimensions.height * 0.5 * ppm;

    const drawSide = (sideKey, slotName, x, y, w, h, isVertical) => {
      const slot = armorStateMap?.[sideKey];
      const part = slot?.part || specs.armorParts?.[sideKey];
      const isSelected = activeSlot === slotName;

      if (!part || part.id === 'arm_none') {
        if (isSelected) {
          ctx.save();
          ctx.strokeStyle = '#f59e0b';
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
          ctx.restore();
        }
        return;
      }

      if (slot && slot.maxHp > 0 && slot.hp <= 0) return;

      const hpRatio = slot && slot.maxHp > 0 ? slot.hp / slot.maxHp : 1;
      const borderCol = isSelected
        ? '#f59e0b'
        : slot
        ? hpRatio > 0.5 ? '#10b981' : hpRatio > 0.2 ? '#f59e0b' : '#ef4444'
        : '#06b6d4';

      ctx.save();
      if (part.id === 'arm_wedgelet') {
        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.5;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);

        ctx.fillStyle = '#e2e8f0';
        if (sideKey === 'front') {
          for (const fy of [y + h * 0.2, y + h * 0.72]) {
            ctx.beginPath();
            ctx.moveTo(x + w, fy - 4);
            ctx.lineTo(x + w + 13, fy - 1);
            ctx.lineTo(x + w + 13, fy + 3);
            ctx.lineTo(x + w, fy + 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (part.id === 'arm_rubber') {
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1;
        const segs = 4;
        for (let i = 1; i < segs; i++) {
          ctx.beginPath();
          if (isVertical) {
            ctx.moveTo(x, y + (h / segs) * i);
            ctx.lineTo(x + w, y + (h / segs) * i);
          } else {
            ctx.moveTo(x + (w / segs) * i, y);
            ctx.lineTo(x + (w / segs) * i, y + h);
          }
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = part.color;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        if (isVertical) {
          ctx.fillRect(x + w * 0.25, y + 4, 2.5, 2.5);
          ctx.fillRect(x + w * 0.25, y + h - 6.5, 2.5, 2.5);
        } else {
          ctx.fillRect(x + 4, y + h * 0.25, 2.5, 2.5);
          ctx.fillRect(x + w - 6.5, y + h * 0.25, 2.5, 2.5);
        }
      }
      ctx.restore();
    };

    drawSide('front', 'armor_front', centerX + hw - 3, centerY - hh * 0.74, 8, hh * 1.48, true);
    drawSide('rear', 'armor_rear', centerX - hw - 5, centerY - hh * 0.74, 8, hh * 1.48, true);
    drawSide('left', 'armor_left', centerX - hw * 0.74, centerY - hh - 5, hw * 1.48, 8, false);
    drawSide('right', 'armor_right', centerX - hw * 0.74, centerY + hh - 3, hw * 1.48, 8, false);
  },

  drawWeapon(ctx, weaponPart, weaponState, wx, wy, ppm, primaryColor = '#f59e0b', isSelected = false) {
    const type = weaponPart.type;
    const r = (weaponPart.radius || 0.45) * ppm;
    const visualAngle = weaponState?.visualAngle || 0;
    const rpmRatio = weaponState?.getRPMRatio?.() ?? 0.5;
    const strikeTimer = weaponState?.strikeActiveTimer || 0;
    const hammerActive = strikeTimer > 0;
    const modIds = new Set((weaponPart.weaponMods || []).map((m) => m.id));
    const hasCryoEdge = modIds.has('mod_cryo_edge');
    const hasRimWeight = modIds.has('mod_flywheel_mass');
    const hasCarbideTeeth = modIds.has('mod_carbide_teeth');

    ctx.save();
    ctx.translate(wx, wy);

    if (type === 'H_SPINNER') {
      // Swept dual-arc kinetic motion blur trailing behind blade tips
      if (rpmRatio > 0.18) {
        const arcSweep = 0.45 + rpmRatio * 1.45;
        const blurColor = isSelected
          ? '#f59e0b'
          : hasCryoEdge
          ? `rgba(56, 189, 248, ${0.18 + rpmRatio * 0.42})`
          : `rgba(245, 158, 11, ${0.18 + rpmRatio * 0.42})`;
        ctx.strokeStyle = blurColor;
        ctx.lineWidth = 3 + rpmRatio * 5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, visualAngle - arcSweep, visualAngle);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, visualAngle + Math.PI - arcSweep, visualAngle + Math.PI);
        ctx.stroke();
      }
      if (hasRimWeight) {
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.5)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(visualAngle);
      if (weaponPart.id === 'wpn_hdisc') {
        const dGrad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
        dGrad.addColorStop(0, '#64748b');
        dGrad.addColorStop(1, hasCryoEdge ? '#bae6fd' : '#e2e8f0');
        ctx.fillStyle = dGrad;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 2) {
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = hasCarbideTeeth ? '#f59e0b' : '#ef4444';
        ctx.fillRect(r - 9, -5, 11, 10);
        ctx.fillRect(-r - 2, -5, 11, 10);
      } else {
        ctx.fillStyle = hasCryoEdge ? '#bae6fd' : '#e2e8f0';
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-r, -6, r * 2, 12, 2.5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.fillRect(-r * 0.55, -2, r * 1.1, 4);

        ctx.fillStyle = hasCarbideTeeth ? '#f59e0b' : '#ef4444';
        ctx.fillRect(r - 11, -7, 11, 14);
        ctx.fillRect(-r, -7, 11, 14);
      }

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (type === 'V_SPINNER') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-13, -r * 0.96, 26, 5);
      ctx.fillRect(-13, r * 0.96 - 5, 26, 5);

      const vGrad = ctx.createLinearGradient(-10, 0, 10, 0);
      vGrad.addColorStop(0, '#0e7490');
      vGrad.addColorStop(0.5, '#22d3ee');
      vGrad.addColorStop(1, '#0e7490');
      ctx.fillStyle = vGrad;
      ctx.strokeStyle = isSelected ? '#f59e0b' : '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.fillRect(-10, -r * 0.88, 20, r * 1.76);
      ctx.strokeRect(-10, -r * 0.88, 20, r * 1.76);

      ctx.fillStyle = `rgba(255, 255, 255, ${0.30 + rpmRatio * 0.65})`;
      for (let i = -2; i <= 2; i++) {
        const yOff = ((((visualAngle * 8 + i * 12) % (r * 1.6)) + r * 1.6) % (r * 1.6)) - r * 0.8;
        ctx.fillRect(-9, yOff - 2, 18, 4);
      }
    } else if (type === 'WEDGE') {
      const wGrad = ctx.createLinearGradient(0, 0, 18, 0);
      wGrad.addColorStop(0, '#475569');
      wGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = wGrad;
      ctx.strokeStyle = isSelected ? '#f59e0b' : '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.35);
      ctx.lineTo(19, -r * 0.95);
      ctx.lineTo(19, r * 0.95);
      ctx.lineTo(0, r * 1.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, -r * 0.9);
      ctx.lineTo(18, r * 0.9);
      ctx.stroke();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.5;
      [-r * 0.55, 0, r * 0.55].forEach((ry) => {
        ctx.beginPath();
        ctx.moveTo(2, ry);
        ctx.lineTo(16, ry);
        ctx.stroke();
      });
    } else if (type === 'HAMMER') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-14, -7, 16, 14);

      // Smooth whip-extend curve during strike window & smooth retract during cooldown
      const cd = weaponState?.cooldownTimer || 0;
      const cdDur = weaponState?.cooldownDuration || 1.8;
      let reach = 12;
      if (hammerActive) {
        const phase = 1 - strikeTimer / 0.18;
        reach = 12 + Math.sin(Math.min(1, phase * 1.4) * Math.PI * 0.5) * 30;
      } else if (cd > cdDur - 0.35) {
        const ret = (cdDur - cd) / 0.35;
        reach = 42 - ret * 30;
      }

      if (hammerActive) {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, reach, -0.5, 0.5);
        ctx.stroke();
      }

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-8, -3.5, reach + 8, 7);

      ctx.fillStyle = hammerActive ? '#ef4444' : '#f59e0b';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(reach - 5, -10);
      ctx.lineTo(reach + 11, 0);
      ctx.lineTo(reach - 5, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  },
};
