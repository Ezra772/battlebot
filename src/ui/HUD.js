/**
 * Updates the in-game HTML/CSS HUD overlay with throttled DOM writes.
 */
export class HUD {
  constructor() {
    this.p1Name = document.getElementById('hud-p1-name');
    this.p1HpText = document.getElementById('hud-p1-hp-text');
    this.p1HpFill = document.getElementById('hud-p1-hp-fill');
    this.p1HpTrail = document.getElementById('hud-p1-hp-trail');
    this.p1Armor = document.getElementById('hud-p1-armor');

    this.p2Name = document.getElementById('hud-p2-name');
    this.p2HpText = document.getElementById('hud-p2-hp-text');
    this.p2HpFill = document.getElementById('hud-p2-hp-fill');
    this.p2HpTrail = document.getElementById('hud-p2-hp-trail');
    this.p2Armor = document.getElementById('hud-p2-armor');

    this.timer = document.getElementById('hud-timer');
    this.pitStatus = document.getElementById('hud-pit-status');
    this.banner = document.getElementById('hud-banner');
    this.immobilize = document.getElementById('hud-immobilize');

    this.rpmVal = document.getElementById('hud-rpm-val');
    this.rpmBar = document.getElementById('hud-rpm-bar');
    this.heatVal = document.getElementById('hud-heat-val');
    this.heatBar = document.getElementById('hud-heat-bar');
    this.speedVal = document.getElementById('hud-speed-val');
    this.aiState = document.getElementById('hud-ai-state');
    this.controlsHint = document.getElementById('hud-controls-hint');

    this.p2Gauges = document.getElementById('hud-p2-gauges');
    this.p2RpmVal = document.getElementById('hud-p2-rpm-val');
    this.p2RpmBar = document.getElementById('hud-p2-rpm-bar');
    this.p2HeatVal = document.getElementById('hud-p2-heat-val');
    this.p2HeatBar = document.getElementById('hud-p2-heat-bar');
    this.p2SpeedVal = document.getElementById('hud-p2-speed-val');

    this._cache = {};
  }

  setCachedText(key, el, val) {
    if (this._cache[key] === val) return;
    this._cache[key] = val;
    el.textContent = val;
  }

  setCachedWidth(key, el, pctStr) {
    if (this._cache[key] === pctStr) return;
    this._cache[key] = pctStr;
    el.style.width = pctStr;
  }

  setCachedClass(key, el, cls) {
    if (this._cache[key] === cls) return;
    this._cache[key] = cls;
    el.className = cls;
  }

  initMatch(p1, p2, mode = 'AI') {
    this._cache = {};
    this.mode = mode;
    this.p1Name.textContent = mode === 'LOCAL_2P' ? `P1: ${p1.name.toUpperCase()}` : p1.name.toUpperCase();
    this.p2Name.textContent =
      mode === 'LOCAL_2P'
        ? `P2: ${p2.name.toUpperCase()}`
        : p2
        ? p2.name.toUpperCase()
        : 'TEST TARGET DUMMY';
    this.banner.classList.remove('hidden');
    this.immobilize.classList.add('hidden');
    if (this.p2Gauges) {
      this.p2Gauges.classList.toggle('hidden', mode !== 'LOCAL_2P');
    }
    if (this.controlsHint) {
      if (mode === 'TEST_DRIVE') {
        this.controlsHint.innerHTML =
          '<span><b>WASD</b> Drive</span><span><b>SPACE</b> Fire / Overdrive</span><span><b>SHIFT</b> Spinner</span><span><b>R</b> Reset Dummy</span><span><b>ESC</b> Pause</span>';
      } else if (mode === 'LOCAL_2P') {
        this.controlsHint.innerHTML =
          '<span><b>P1</b> WASD+SPACE+Q</span><span><b>P2</b> ARROWS+ENTER+R-SHIFT</span><span><b>ESC</b> Pause</span>';
      } else {
        this.controlsHint.innerHTML =
          '<span><b>WASD</b> Drive</span><span><b>SPACE</b> Fire / Overdrive</span><span><b>SHIFT</b> Spinner Motor</span><span><b>ESC</b> Pause</span>';
      }
    }
  }

  setBanner(text) {
    if (!text) {
      this.banner.classList.add('hidden');
    } else {
      this.banner.classList.remove('hidden');
      this.banner.textContent = text;
    }
  }

  update(p1, p2, arena) {
    this.updateFighter('p1', p1, this.p1HpText, this.p1HpFill, this.p1HpTrail, this.p1Armor, false);
    if (p2) {
      this.updateFighter('p2', p2, this.p2HpText, this.p2HpFill, this.p2HpTrail, this.p2Armor, true);
    }

    // Match Clock
    const remaining = Math.max(0, arena.maxDuration - arena.matchTime);
    const mins = Math.floor(remaining / 60);
    const secs = Math.floor(remaining % 60);
    this.setCachedText('timer', this.timer, `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);

    // Pit status
    if (arena.pit) {
      if (arena.pit.state === 'OPEN') {
        this.setCachedText('pitTxt', this.pitStatus, 'PIT OPEN!');
        this.setCachedClass('pitCls', this.pitStatus, 'pit-status mono open');
      } else if (arena.pit.state === 'WARNING') {
        this.setCachedText('pitTxt', this.pitStatus, 'PIT OPENING!');
        this.setCachedClass('pitCls', this.pitStatus, 'pit-status mono warning');
      } else {
        const left = Math.max(0, Math.ceil(arena.pit.openTime - arena.matchTime));
        this.setCachedText('pitTxt', this.pitStatus, `PIT IN ${left}s`);
        this.setCachedClass('pitCls', this.pitStatus, 'pit-status mono');
      }
    }

    // Immobilize warning
    const maxImmob = Math.max(p1.immobilizedTimer, p2 ? p2.immobilizedTimer : 0);
    if (maxImmob >= 3.0) {
      const who = p1.immobilizedTimer >= (p2?.immobilizedTimer || 0) ? p1.name : p2.name;
      const left = Math.max(0, 10.0 - maxImmob);
      this.immobilize.classList.remove('hidden');
      this.setCachedText('immob', this.immobilize, `IMMOBILIZATION (${who}): ${left.toFixed(1)}s`);
    } else {
      this.immobilize.classList.add('hidden');
    }

    // Bottom gauges (Player 1)
    this.updateWeaponGauge('p1', p1, this.rpmVal, this.rpmBar, this.heatVal, this.heatBar, this.speedVal);
    this.setCachedText(
      'aiVal',
      this.aiState,
      this.mode === 'LOCAL_2P'
        ? 'WASD + SPACE'
        : this.mode === 'TEST_DRIVE'
        ? 'MODE: TEST DRIVE'
        : `AI: ${p2.telemetry.aiState}`
    );

    if (this.mode === 'LOCAL_2P' && p2) {
      this.updateWeaponGauge('p2g', p2, this.p2RpmVal, this.p2RpmBar, this.p2HeatVal, this.p2HeatBar, this.p2SpeedVal);
    }
  }

  updateWeaponGauge(prefix, machine, elRpm, elRpmBar, elHeat, elHeatBar, elSpeed) {
    const w = machine.weapon;
    if (w.type === 'H_SPINNER' || w.type === 'V_SPINNER') {
      const rpm = Math.round(w.getRPM());
      const ratio = w.getRPMRatio();
      this.setCachedText(`${prefix}_rpmVal`, elRpm, `${rpm} RPM`);
      this.setCachedWidth(`${prefix}_rpmBar`, elRpmBar, `${Math.round(ratio * 100)}%`);
    } else if (w.type === 'HAMMER') {
      const ready = w.cooldownTimer <= 0;
      const pct = ready ? 100 : Math.round((1 - w.cooldownTimer / w.cooldownDuration) * 100);
      this.setCachedText(`${prefix}_rpmVal`, elRpm, ready ? 'AXE READY' : `RELOAD ${w.cooldownTimer.toFixed(1)}s`);
      this.setCachedWidth(`${prefix}_rpmBar`, elRpmBar, `${pct}%`);
    } else {
      this.setCachedText(`${prefix}_rpmVal`, elRpm, 'WEDGE ACTIVE');
      this.setCachedWidth(`${prefix}_rpmBar`, elRpmBar, '100%');
    }

    const heatPct = Math.round(machine.heat);
    this.setCachedText(`${prefix}_heatVal`, elHeat, machine.overheated ? 'OVERHEAT!' : `${heatPct}%`);
    this.setCachedWidth(`${prefix}_heatBar`, elHeatBar, `${heatPct}%`);
    this.setCachedClass(`${prefix}_heatCls`, elHeatBar, `gauge-fill ${machine.overheated ? 'overheat' : 'amber'}`);

    this.setCachedText(`${prefix}_spdVal`, elSpeed, `${machine.getSpeed().toFixed(1)} m/s`);
  }

  updateFighter(prefix, machine, elText, elFill, elTrail, elArmor, isEnemy) {
    const pct = Math.max(0, (machine.hp / machine.maxHp) * 100);
    const pctStr = `${pct.toFixed(1)}%`;
    this.setCachedText(`${prefix}_hpTxt`, elText, `${Math.ceil(machine.hp)} / ${machine.maxHp}`);
    this.setCachedWidth(`${prefix}_hpFill`, elFill, pctStr);
    this.setCachedWidth(`${prefix}_hpTrail`, elTrail, pctStr);

    let cls = `hp-bar-fill ${isEnemy ? 'enemy' : ''}`;
    if (pct < 28) cls += ' crit';
    else if (pct < 55) cls += ' warn';
    this.setCachedClass(`${prefix}_hpCls`, elFill, cls);

    const spans = elArmor.querySelectorAll('span');
    spans.forEach((span) => {
      const side = span.dataset.side;
      const slot = machine.armor[side];
      let armCls = '';
      if (!slot || slot.maxHp <= 0) {
        armCls = 'broken';
      } else {
        const r = slot.hp / slot.maxHp;
        armCls = r <= 0 ? 'broken' : r < 0.25 ? 'crit' : r < 0.60 ? 'warn' : '';
      }
      this.setCachedClass(`${prefix}_arm_${side}`, span, armCls);
    });
  }
}
