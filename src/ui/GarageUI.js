import { MAX_WEAPON_MOD_GRAMS, PARTS_CATALOG, WEIGHT_CLASSES } from '../data/partsCatalog.js';
import { ARENA_CONFIGS, getArenaConfigById } from '../data/arenaConfigs.js';
import { AI_OPPONENTS, getOpponentById } from '../data/aiOpponents.js';
import { MachineAssembler } from '../entities/MachineAssembler.js';
import { BlueprintPreview } from './BlueprintPreview.js';

export class GarageUI {
  constructor({ saveData, onSave, onDeploy, onTestDrive, onBack }) {
    this.saveData = saveData;
    this.onSave = onSave;
    this.onDeploy = onDeploy;
    this.onTestDrive = onTestDrive;
    this.onBack = onBack;

    this.activeSlot = 'chassis';
    this.editingPlayer = 1; // 1 = P1, 2 = P2
    this.matchMode = 'AI';
    this.selectedOpponentId = AI_OPPONENTS[0].id;
    this.selectedP2BuildKey = `bp:${saveData.p2BlueprintId || saveData.blueprints[1]?.id || saveData.blueprints[0].id}`;
    this.selectedArenaId = ARENA_CONFIGS[0].id;
    this.hoveredPart = null;
    this.toastTimer = null;

    this.preview = new BlueprintPreview(document.getElementById('blueprint-canvas'));

    this.bindElements();
    this.populateDropdowns();
    this.bindEvents();
  }

  bindElements() {
    this.elCredits = document.getElementById('garage-credits');
    this.elBpName = document.getElementById('garage-bp-name');
    this.elMatchMode = document.getElementById('select-match-mode');
    this.elWeightClass = document.getElementById('select-weight-class');
    this.elOpponent = document.getElementById('select-opponent');
    this.elWrapOpponent = document.getElementById('wrap-opponent-select');
    this.elP2Blueprint = document.getElementById('select-p2-blueprint');
    this.elWrapP2 = document.getElementById('wrap-p2-select');
    this.elArena = document.getElementById('select-arena');
    this.elBlueprintSelect = document.getElementById('select-blueprint');
    this.elPartsList = document.getElementById('parts-list');
    this.elValidation = document.getElementById('validation-banner');
    this.elBtnDeploy = document.getElementById('btn-deploy');
    this.elBtnTestDrive = document.getElementById('btn-test-drive');
    this.elBtnDeleteBp = document.getElementById('btn-delete-bp');
    this.elBtnEditP1 = document.getElementById('btn-edit-p1');
    this.elBtnEditP2 = document.getElementById('btn-edit-p2');
    this.elInputBpName = document.getElementById('input-bp-name');
    this.elBtnRenameBp = document.getElementById('btn-rename-bp');
    this.elModePills = document.getElementById('mode-pills');
    this.elToast = document.getElementById('garage-toast');

    this.elMassText = document.getElementById('tel-mass-text');
    this.elMassBar = document.getElementById('tel-mass-bar');
    this.elPowerText = document.getElementById('tel-power-text');
    this.elPowerBar = document.getElementById('tel-power-bar');
    this.elWmodText = document.getElementById('tel-wmod-text');
    this.elWmodBar = document.getElementById('tel-wmod-bar');

    this.elHp = document.getElementById('tel-hp');
    this.elInertia = document.getElementById('tel-inertia');
    this.elCom = document.getElementById('tel-com');
    this.elSpeed = document.getElementById('tel-speed');
    this.elAccel = document.getElementById('tel-accel');
    this.elTurn = document.getElementById('tel-turn');
    this.elGrip = document.getElementById('tel-grip');
    this.elWeaponKe = document.getElementById('tel-weapon-ke');

    this.elDiffs = {
      hp: document.getElementById('diff-hp'),
      inertia: document.getElementById('diff-inertia'),
      com: document.getElementById('diff-com'),
      speed: document.getElementById('diff-speed'),
      accel: document.getElementById('diff-accel'),
      turn: document.getElementById('diff-turn'),
      grip: document.getElementById('diff-grip'),
      weaponKe: document.getElementById('diff-weapon-ke'),
    };

    this.elOppPreview = document.getElementById('opponent-preview');
  }

  populateDropdowns() {
    this.elOpponent.innerHTML = AI_OPPONENTS.map(
      (o) => `<option value="${o.id}">${o.name} (${o.preset})</option>`
    ).join('');
    this.elArena.innerHTML = ARENA_CONFIGS.map(
      (a) => `<option value="${a.id}">${a.name}</option>`
    ).join('');
    this.populateP2BuildSelect();
  }

  populateP2BuildSelect() {
    const bpOpts = this.saveData.blueprints.map(
      (b) => `<option value="bp:${b.id}">[Custom] ${b.name}</option>`
    );
    const presetOpts = AI_OPPONENTS.map(
      (o) => `<option value="ai:${o.id}">[Preset] ${o.name}</option>`
    );
    this.elP2Blueprint.innerHTML = [...bpOpts, ...presetOpts].join('');
    this.elP2Blueprint.value = this.selectedP2BuildKey;
    if (!this.elP2Blueprint.value && this.elP2Blueprint.options.length > 0) {
      this.selectedP2BuildKey = `bp:${this.saveData.p2BlueprintId || this.saveData.blueprints[0].id}`;
      this.elP2Blueprint.value = this.selectedP2BuildKey;
    }
  }

  resolveP2Blueprint() {
    const key = this.selectedP2BuildKey || '';
    if (key.startsWith('bp:')) {
      const id = key.slice(3);
      return this.saveData.blueprints.find((b) => b.id === id) || this.saveData.blueprints[0];
    }
    if (key.startsWith('ai:')) {
      return getOpponentById(key.slice(3)).blueprint;
    }
    return this.getP2Blueprint();
  }

  getP1Blueprint() {
    return (
      this.saveData.blueprints.find((b) => b.id === this.saveData.activeBlueprintId) ||
      this.saveData.blueprints[0]
    );
  }

  getP2Blueprint() {
    return (
      this.saveData.blueprints.find((b) => b.id === this.saveData.p2BlueprintId) ||
      this.saveData.blueprints[1] ||
      this.saveData.blueprints[0]
    );
  }

  getActiveBlueprint() {
    return this.editingPlayer === 2 ? this.getP2Blueprint() : this.getP1Blueprint();
  }

  bindEvents() {
    document.getElementById('btn-garage-back').addEventListener('click', () => this.onBack());

    document.getElementById('slot-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.slot-tab');
      if (!btn) return;
      this.selectSlot(btn.dataset.slot);
    });

    // Interactive schematic click to jump directly to armor/weapon/chassis tab
    this.preview.canvas.addEventListener('click', (e) => {
      const slot = this.preview.hitTestSlot(e.offsetX, e.offsetY);
      this.selectSlot(slot);
    });

    this.elWeightClass.addEventListener('change', () => {
      const bp = this.getActiveBlueprint();
      bp.weightClass = this.elWeightClass.value;
      this.onSave(this.saveData);
      this.refresh();
    });

    this.elMatchMode.addEventListener('change', () => {
      this.setMatchMode(this.elMatchMode.value);
    });

    this.elModePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-btn');
      if (!btn) return;
      this.setMatchMode(btn.dataset.mode);
    });

    this.elOpponent.addEventListener('change', () => {
      this.selectedOpponentId = this.elOpponent.value;
      this.renderOpponentPreview();
    });

    this.elP2Blueprint.addEventListener('change', () => {
      this.selectedP2BuildKey = this.elP2Blueprint.value;
      if (this.selectedP2BuildKey.startsWith('bp:')) {
        this.saveData.p2BlueprintId = this.selectedP2BuildKey.slice(3);
        this.onSave(this.saveData);
      }
      if (this.editingPlayer === 2) {
        this.refresh();
      } else {
        this.renderOpponentPreview();
        this.renderTelemetry(this.getActiveBlueprint(), null);
      }
    });

    this.elBtnEditP1.addEventListener('click', () => {
      this.editingPlayer = 1;
      this.refresh();
    });

    this.elBtnEditP2.addEventListener('click', () => {
      this.editingPlayer = 2;
      if (!this.selectedP2BuildKey.startsWith('bp:')) {
        this.selectedP2BuildKey = `bp:${this.getP2Blueprint().id}`;
      }
      if (this.matchMode !== 'LOCAL_2P') {
        this.matchMode = 'LOCAL_2P';
        this.elMatchMode.value = 'LOCAL_2P';
      }
      this.refresh();
      this.showToast('Editing Player 2 Custom Robot', 'ok');
    });

    this.elArena.addEventListener('change', () => {
      this.selectedArenaId = this.elArena.value;
      this.renderOpponentPreview();
    });

    this.elBlueprintSelect.addEventListener('change', () => {
      const nextId = this.elBlueprintSelect.value;
      if (this.editingPlayer === 2) {
        this.saveData.p2BlueprintId = nextId;
        this.selectedP2BuildKey = `bp:${nextId}`;
      } else {
        this.saveData.activeBlueprintId = nextId;
      }
      this.onSave(this.saveData);
      this.refresh();
    });

    const commitRename = () => {
      if (this.elInputBpName.classList.contains('hidden')) return;
      const val = this.elInputBpName.value.trim();
      const bp = this.getActiveBlueprint();
      if (val) {
        bp.name = val.slice(0, 24);
        this.onSave(this.saveData);
        this.showToast(`Renamed to "${bp.name}"`, 'ok');
      }
      this.elInputBpName.classList.add('hidden');
      this.elBlueprintSelect.classList.remove('hidden');
      this.elBtnRenameBp.textContent = 'RENAME';
      this.refresh();
    };

    this.elBtnRenameBp.addEventListener('click', () => {
      if (!this.elInputBpName.classList.contains('hidden')) {
        commitRename();
        return;
      }
      const bp = this.getActiveBlueprint();
      this.elBlueprintSelect.classList.add('hidden');
      this.elInputBpName.classList.remove('hidden');
      this.elInputBpName.value = bp.name;
      this.elBtnRenameBp.textContent = 'SAVE';
      this.elInputBpName.focus();
      this.elInputBpName.select();
    });

    this.elInputBpName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commitRename();
      else if (e.key === 'Escape') {
        this.elInputBpName.classList.add('hidden');
        this.elBlueprintSelect.classList.remove('hidden');
        this.elBtnRenameBp.textContent = 'RENAME';
      }
    });

    document.getElementById('btn-new-bp').addEventListener('click', () => {
      const idx = this.saveData.blueprints.length + 1;
      const newBp = {
        id: `bp_custom_${Date.now()}`,
        name: `Custom Frame #${idx}`,
        weightClass: 'MIDDLEWEIGHT',
        parts: {
          chassisId: 'chs_square',
          driveId: 'drv_4wd_bal',
          weaponId: 'wpn_hbar',
          armor: { front: 'arm_none', left: 'arm_none', right: 'arm_none', rear: 'arm_none' },
          auxId: 'aux_none',
          weaponMods: [],
        },
      };
      this.saveData.blueprints.push(newBp);
      if (this.editingPlayer === 2) {
        this.saveData.p2BlueprintId = newBp.id;
        this.selectedP2BuildKey = `bp:${newBp.id}`;
      } else {
        this.saveData.activeBlueprintId = newBp.id;
      }
      this.onSave(this.saveData);
      this.refresh();
      this.showToast(`Created ${newBp.name}`, 'ok');
    });

    this.elBtnDeleteBp.addEventListener('click', () => {
      if (this.saveData.blueprints.length <= 1) return;
      const bp = this.getActiveBlueprint();
      this.saveData.blueprints = this.saveData.blueprints.filter((b) => b.id !== bp.id);
      if (!this.saveData.blueprints.some((b) => b.id === this.saveData.activeBlueprintId)) {
        this.saveData.activeBlueprintId = this.saveData.blueprints[0].id;
      }
      if (!this.saveData.blueprints.some((b) => b.id === this.saveData.p2BlueprintId)) {
        this.saveData.p2BlueprintId = this.saveData.blueprints[1]?.id || this.saveData.blueprints[0].id;
      }
      if (this.selectedP2BuildKey === `bp:${bp.id}`) {
        this.selectedP2BuildKey = `bp:${this.saveData.p2BlueprintId}`;
      }
      this.onSave(this.saveData);
      this.refresh();
      this.showToast(`Deleted "${bp.name}"`, 'ok');
    });

    this.elBtnDeploy.addEventListener('click', () => {
      const p1Bp = this.getP1Blueprint();
      const p1Specs = MachineAssembler.computeSpecs(p1Bp);
      if (!p1Specs.isValid) {
        this.showToast(`P1 Error: ${p1Specs.errors[0]}`, 'error');
        return;
      }
      const p2Bp = this.resolveP2Blueprint();
      if (this.matchMode === 'LOCAL_2P') {
        const p2Specs = MachineAssembler.computeSpecs(p2Bp);
        if (!p2Specs.isValid) {
          this.showToast(`P2 Error: ${p2Specs.errors[0]}`, 'error');
          return;
        }
      }
      this.onDeploy({
        blueprint: p1Bp,
        mode: this.matchMode,
        opponentId: this.selectedOpponentId,
        p2Blueprint: p2Bp,
        arenaId: this.selectedArenaId,
      });
    });

    this.elBtnTestDrive.addEventListener('click', () => {
      const bp = this.getActiveBlueprint();
      const specs = MachineAssembler.computeSpecs(bp);
      if (!specs.isValid) {
        this.showToast(specs.errors[0], 'error');
        return;
      }
      this.onTestDrive({
        blueprint: bp,
        arenaId: this.selectedArenaId,
      });
    });
  }

  selectSlot(slot) {
    this.activeSlot = slot;
    this.hoveredPart = null;
    document.querySelectorAll('.slot-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.slot === slot);
    });
    this.refresh();
  }

  showToast(message, type = 'ok') {
    if (!this.elToast) return;
    this.elToast.textContent = message;
    this.elToast.className = `garage-toast mono ${type}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.elToast.classList.add('hidden');
    }, 2200);
  }

  cloneBlueprintWithPart(bp, slotInfo, partId) {
    const copy = {
      ...bp,
      parts: {
        ...bp.parts,
        armor: { ...bp.parts.armor },
        weaponMods: [...(bp.parts.weaponMods || [])],
      },
    };
    if (slotInfo.category === 'chassis') copy.parts.chassisId = partId;
    else if (slotInfo.category === 'drive') copy.parts.driveId = partId;
    else if (slotInfo.category === 'weapon') copy.parts.weaponId = partId;
    else if (slotInfo.category === 'aux') copy.parts.auxId = partId;
    else if (slotInfo.category === 'armor') copy.parts.armor[slotInfo.armorSide] = partId;
    else if (slotInfo.category === 'weaponMods') {
      const idx = copy.parts.weaponMods.indexOf(partId);
      if (idx >= 0) copy.parts.weaponMods.splice(idx, 1);
      else copy.parts.weaponMods.push(partId);
    }
    return copy;
  }

  setMatchMode(mode) {
    this.matchMode = mode === 'LOCAL_2P' ? 'LOCAL_2P' : 'AI';
    this.elMatchMode.value = this.matchMode;
    this.syncMatchModeUI();
    this.renderOpponentPreview();
    this.renderTelemetry(this.getActiveBlueprint(), null);
  }

  syncMatchModeUI() {
    const isLocal = this.matchMode === 'LOCAL_2P';
    this.elWrapOpponent.classList.toggle('hidden', isLocal);
    this.elWrapP2.classList.toggle('hidden', !isLocal);
    this.elBtnDeploy.textContent = isLocal ? 'START LOCAL 1v1 →' : 'DEPLOY TO ARENA →';
    this.elModePills?.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === this.matchMode);
    });
  }

  startPreview() {
    const bp = this.getActiveBlueprint();
    const isP2 = this.editingPlayer === 2;
    this.preview.startLoop({
      blueprint: bp,
      activeSlot: this.activeSlot,
      teamColor: isP2 ? '#06b6d4' : '#f59e0b',
      rotateHull: false,
    });
  }

  stopPreview() {
    this.preview.stopLoop();
  }

  refresh() {
    const bp = this.getActiveBlueprint();
    const isP2 = this.editingPlayer === 2;
    this.elCredits.textContent = `${this.saveData.credits} CR`;
    this.elBpName.textContent = `${isP2 ? 'P2' : 'P1'} // ${bp.name.toUpperCase()}`;
    this.elBpName.className = isP2 ? 'accent-cyan' : 'accent-amber';
    this.elBtnEditP1.className = `btn-switch ${!isP2 ? 'active-p1' : ''}`;
    this.elBtnEditP2.className = `btn-switch ${isP2 ? 'active-p2' : ''}`;

    this.elWeightClass.value = bp.weightClass;
    this.elBtnDeleteBp.disabled = this.saveData.blueprints.length <= 1;

    this.elBlueprintSelect.innerHTML = this.saveData.blueprints
      .map((b) => `<option value="${b.id}" ${b.id === bp.id ? 'selected' : ''}>${b.name}</option>`)
      .join('');

    this.populateP2BuildSelect();
    this.syncMatchModeUI();
    this.renderPartsList();
    this.renderTelemetry(bp, null);
    this.renderOpponentPreview();
    this.preview.updateTarget({
      blueprint: bp,
      activeSlot: this.activeSlot,
      teamColor: isP2 ? '#06b6d4' : '#f59e0b',
    });
    this.preview.render(bp, this.activeSlot, isP2 ? '#06b6d4' : '#f59e0b');
  }

  getSlotCategoryAndEquippedId(bp, slot) {
    if (slot === 'chassis') return { category: 'chassis', equippedId: bp.parts.chassisId };
    if (slot === 'drive') return { category: 'drive', equippedId: bp.parts.driveId };
    if (slot === 'weapon') return { category: 'weapon', equippedId: bp.parts.weaponId };
    if (slot === 'weapon_mods') return { category: 'weaponMods', equippedIds: bp.parts.weaponMods || [] };
    if (slot === 'aux') return { category: 'aux', equippedId: bp.parts.auxId };
    const side = slot.replace('armor_', '');
    return { category: 'armor', equippedId: bp.parts.armor[side], armorSide: side };
  }

  equipPart(part, slotInfo) {
    const bp = this.getActiveBlueprint();
    const unlocked = new Set(this.saveData.unlockedPartIds);

    if (slotInfo.category === 'weaponMods') {
      if (!Array.isArray(bp.parts.weaponMods)) bp.parts.weaponMods = [];
      const existingIdx = bp.parts.weaponMods.indexOf(part.id);

      if (existingIdx >= 0) {
        bp.parts.weaponMods.splice(existingIdx, 1);
        this.showToast(`Removed ${part.name} (-${part.grams} g)`, 'ok');
      } else {
        if (!unlocked.has(part.id)) {
          if (this.saveData.credits < part.cost) {
            this.showToast(`Need ${part.cost} CR to unlock ${part.name}`, 'error');
            return;
          }
          this.saveData.credits -= part.cost;
          this.saveData.unlockedPartIds.push(part.id);
        }
        const currentGrams = MachineAssembler.computeSpecs(bp).weaponModGrams;
        if (currentGrams + part.grams > MAX_WEAPON_MOD_GRAMS) {
          this.showToast(`Weapon Mod limit: ${currentGrams + part.grams}g > ${MAX_WEAPON_MOD_GRAMS}g max`, 'error');
          this.onSave(this.saveData);
          this.refresh();
          return;
        }
        bp.parts.weaponMods.push(part.id);
        this.showToast(`Installed ${part.name} (+${part.grams} g)`, 'ok');
      }

      this.hoveredPart = null;
      this.onSave(this.saveData);
      this.refresh();
      return;
    }

    if (!unlocked.has(part.id)) {
      if (this.saveData.credits < part.cost) {
        this.showToast(`Need ${part.cost} CR to unlock ${part.name}`, 'error');
        return;
      }
      this.saveData.credits -= part.cost;
      this.saveData.unlockedPartIds.push(part.id);
      this.showToast(`Unlocked & equipped ${part.name}!`, 'ok');
    }

    if (slotInfo.category === 'chassis') bp.parts.chassisId = part.id;
    else if (slotInfo.category === 'drive') bp.parts.driveId = part.id;
    else if (slotInfo.category === 'weapon') bp.parts.weaponId = part.id;
    else if (slotInfo.category === 'aux') bp.parts.auxId = part.id;
    else if (slotInfo.category === 'armor') bp.parts.armor[slotInfo.armorSide] = part.id;

    this.hoveredPart = null;
    this.onSave(this.saveData);
    this.refresh();
  }

  renderPartsList() {
    const bp = this.getActiveBlueprint();
    const slotInfo = this.getSlotCategoryAndEquippedId(bp, this.activeSlot);
    const parts = PARTS_CATALOG[slotInfo.category] || [];
    const unlocked = new Set(this.saveData.unlockedPartIds);

    this.elPartsList.innerHTML = '';
    for (const part of parts) {
      const isUnlocked = unlocked.has(part.id);
      const isEquipped =
        slotInfo.category === 'weaponMods'
          ? slotInfo.equippedIds.includes(part.id)
          : part.id === slotInfo.equippedId;
      const canAfford = this.saveData.credits >= part.cost;

      const card = document.createElement('div');
      card.className = `part-card ${isEquipped ? 'equipped' : ''} ${!isUnlocked ? 'locked' : ''}`;

      let badgeHtml = '';
      if (isEquipped) {
        badgeHtml = `<span class="part-badge equipped">${slotInfo.category === 'weaponMods' ? 'INSTALLED' : 'EQUIPPED'}</span>`;
      } else if (!isUnlocked) {
        badgeHtml = `<span class="part-badge buy">${canAfford ? `BUY ${part.cost} CR` : `NEED ${part.cost} CR`}</span>`;
      }

      const specChips = [];
      if (part.grams) specChips.push(`<span class="accent-amber">${part.grams} g</span>`);
      else specChips.push(`<span>${part.mass.toFixed(1)} kg</span>`);
      if (part.powerDraw) specChips.push(`<span>${part.powerDraw > 0 ? part.powerDraw : '+' + Math.abs(part.powerDraw)} PP</span>`);
      if (part.baseHp) specChips.push(`<span>${part.baseHp} HP</span>`);
      if (part.noLoadSpeed) specChips.push(`<span>${part.noLoadSpeed} m/s</span>`);
      if (part.stallForce) specChips.push(`<span>${part.stallForce} N</span>`);
      if (part.maxRpm) specChips.push(`<span>${part.maxRpm} RPM</span>`);
      if (part.hpBonus) specChips.push(`<span>+${part.hpBonus} HP</span>`);
      if (part.mitigation) specChips.push(`<span>${Math.round(part.mitigation * 100)}% MIT</span>`);
      if (part.damageMultBonus) specChips.push(`<span>+${Math.round(part.damageMultBonus * 100)}% DMG</span>`);
      if (part.pierceBonus) specChips.push(`<span>+${Math.round(part.pierceBonus * 100)}% PIERCE</span>`);
      if (part.inertiaMult && part.inertiaMult !== 1) specChips.push(`<span>${Math.round((part.inertiaMult - 1) * 100)}% I_w</span>`);
      if (part.maxRpmMult && part.maxRpmMult !== 1) specChips.push(`<span>+${Math.round((part.maxRpmMult - 1) * 100)}% RPM</span>`);
      if (part.heatMult && part.heatMult < 1) specChips.push(`<span>${Math.round((part.heatMult - 1) * 100)}% HEAT</span>`);
      if (part.cooldownMult && part.cooldownMult < 1) specChips.push(`<span>${Math.round((part.cooldownMult - 1) * 100)}% CD</span>`);

      card.innerHTML = `
        <div class="part-card-top">
          <span class="part-name">${part.name}</span>
          ${badgeHtml}
        </div>
        <div class="part-desc">${part.desc}</div>
        <div class="part-specs">${specChips.join('')}</div>
      `;

      card.addEventListener('click', () => this.equipPart(part, slotInfo));
      card.addEventListener('mouseenter', () => {
        if (isEquipped && slotInfo.category !== 'weaponMods') return;
        const previewBp = this.cloneBlueprintWithPart(bp, slotInfo, part.id);
        const col = this.editingPlayer === 2 ? '#06b6d4' : '#f59e0b';
        this.renderTelemetry(bp, previewBp);
        this.preview.updateTarget({ blueprint: previewBp, activeSlot: this.activeSlot, teamColor: col });
      });
      card.addEventListener('mouseleave', () => {
        const col = this.editingPlayer === 2 ? '#06b6d4' : '#f59e0b';
        this.renderTelemetry(bp, null);
        this.preview.updateTarget({ blueprint: bp, activeSlot: this.activeSlot, teamColor: col });
      });

      this.elPartsList.appendChild(card);
    }
  }

  formatDiff(el, delta, unit = '', decimals = 1, higherIsBetter = true) {
    if (!el) return;
    if (Math.abs(delta) < Math.pow(10, -decimals - 1)) {
      el.textContent = '';
      el.className = 'stat-diff';
      return;
    }
    const sign = delta > 0 ? '+' : '';
    el.textContent = `(${sign}${delta.toFixed(decimals)}${unit})`;
    const good = higherIsBetter ? delta > 0 : delta < 0;
    el.className = `stat-diff ${good ? 'pos' : 'neg'}`;
  }

  renderTelemetry(bp, previewBp) {
    const base = MachineAssembler.computeSpecs(bp);
    const s = previewBp ? MachineAssembler.computeSpecs(previewBp) : base;

    const massPct = Math.min(100, (s.totalMass / s.weightClass.maxMass) * 100);
    this.elMassText.textContent = `${s.totalMass.toFixed(1)} / ${s.weightClass.maxMass.toFixed(1)} kg`;
    this.elMassBar.style.width = `${massPct}%`;
    this.elMassBar.className = `meter-fill ${s.totalMass > s.weightClass.maxMass ? 'over' : massPct > 88 ? 'warn' : ''}`;

    const powerPct = Math.min(100, (s.totalPower / s.maxPowerCap) * 100);
    this.elPowerText.textContent = `${s.totalPower} / ${s.maxPowerCap} PP`;
    this.elPowerBar.style.width = `${powerPct}%`;
    this.elPowerBar.className = `meter-fill ${s.totalPower > s.maxPowerCap ? 'over' : powerPct > 85 ? 'warn' : ''}`;

    const wmodPct = Math.min(100, (s.weaponModGrams / s.maxWeaponModGrams) * 100);
    this.elWmodText.textContent = `${s.weaponModGrams} / ${s.maxWeaponModGrams} g`;
    this.elWmodBar.style.width = `${wmodPct}%`;
    this.elWmodBar.className = `meter-fill ${s.weaponModGrams > s.maxWeaponModGrams ? 'over' : wmodPct > 85 ? 'warn' : ''}`;

    this.elHp.textContent = `${s.maxHp}`;
    this.elInertia.textContent = `${s.totalInertia.toFixed(2)} kg·m²`;
    this.elCom.textContent = `${s.comOffset.x >= 0 ? '+' : ''}${s.comOffset.x.toFixed(2)}, ${s.comOffset.y.toFixed(2)} m`;
    this.elSpeed.textContent = `${s.effectiveTopSpeed.toFixed(2)} m/s`;
    this.elAccel.textContent = `${s.peakAccel.toFixed(2)} m/s²`;
    this.elTurn.textContent = `${s.turnAgility.toFixed(2)} rad/s²`;
    this.elGrip.textContent = `${Math.round(s.drive.lateralGrip * 100)}%`;
    this.elWeaponKe.textContent = s.weaponMaxKE > 0 ? `${Math.round(s.weaponMaxKE)} J` : s.weapon.type;

    if (previewBp) {
      this.formatDiff(this.elDiffs.hp, s.maxHp - base.maxHp, '', 0, true);
      this.formatDiff(this.elDiffs.inertia, s.totalInertia - base.totalInertia, '', 2, true);
      this.formatDiff(this.elDiffs.speed, s.effectiveTopSpeed - base.effectiveTopSpeed, '', 2, true);
      this.formatDiff(this.elDiffs.accel, s.peakAccel - base.peakAccel, '', 2, true);
      this.formatDiff(this.elDiffs.turn, s.turnAgility - base.turnAgility, '', 2, true);
      this.formatDiff(this.elDiffs.grip, (s.drive.lateralGrip - base.drive.lateralGrip) * 100, '%', 0, true);
      this.formatDiff(this.elDiffs.weaponKe, s.weaponMaxKE - base.weaponMaxKE, ' J', 0, true);
    } else {
      Object.values(this.elDiffs).forEach((el) => {
        if (el) el.textContent = '';
      });
    }

    const p1Valid = MachineAssembler.computeSpecs(this.getP1Blueprint()).isValid;
    const p2Valid = this.matchMode !== 'LOCAL_2P' || MachineAssembler.computeSpecs(this.resolveP2Blueprint()).isValid;
    const bothValid = s.isValid && (this.matchMode !== 'LOCAL_2P' || (p1Valid && p2Valid));

    if (s.isValid && bothValid) {
      this.elValidation.className = 'validation-banner ok';
      this.elValidation.textContent = `${this.editingPlayer === 2 ? 'P2' : 'P1'} SYSTEM NOMINAL (${WEIGHT_CLASSES[bp.weightClass].label.toUpperCase()}) — READY FOR DEPLOYMENT`;
      this.elBtnDeploy.disabled = false;
      this.elBtnTestDrive.disabled = false;
    } else if (!s.isValid) {
      this.elValidation.className = 'validation-banner error';
      this.elValidation.textContent = `${this.editingPlayer === 2 ? 'P2' : 'P1'} ${s.errors.join(' | ')}`;
      this.elBtnDeploy.disabled = true;
      this.elBtnTestDrive.disabled = true;
    } else {
      const otherLabel = p1Valid ? 'P2' : 'P1';
      this.elValidation.className = 'validation-banner error';
      this.elValidation.textContent = `${otherLabel} BUILD HAS CONSTRAINT ERRORS — SWITCH TO ${otherLabel} TO FIX`;
      this.elBtnDeploy.disabled = true;
      this.elBtnTestDrive.disabled = false;
    }
  }

  renderOpponentPreview() {
    const arena = getArenaConfigById(this.selectedArenaId);
    const arenaTagsHtml = (arena.tags || [])
      .map((t) => `<span style="background:var(--bg-panel);border:1px solid var(--border);padding:1px 5px;border-radius:2px;margin-right:4px;font-size:9px;">${t}</span>`)
      .join('');
    const arenaBlock = `
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);">
        <div class="mono" style="color:var(--amber);font-size:10px;margin-bottom:4px;">ARENA: ${arena.name.toUpperCase()}</div>
        <div class="mono">${arenaTagsHtml}</div>
      </div>
    `;

    if (this.matchMode === 'LOCAL_2P') {
      const p2Bp = this.resolveP2Blueprint();
      const s = MachineAssembler.computeSpecs(p2Bp);
      this.elOppPreview.innerHTML = `
        <h4>PLAYER 2: ${p2Bp.name.toUpperCase()}</h4>
        <p class="muted">Local 2P Controls: Arrow Keys / Pad (Drive), Enter / A (Fire), R-Shift / X (Spinner).</p>
        <div class="mono" style="margin-top:6px;">
          HP: ${s.maxHp} | Mass: ${s.totalMass.toFixed(1)} kg | Wpn: ${s.weapon.name}
        </div>
        ${arenaBlock}
      `;
      return;
    }

    const opp = getOpponentById(this.selectedOpponentId);
    const s = MachineAssembler.computeSpecs(opp.blueprint);
    this.elOppPreview.innerHTML = `
      <h4>TARGET: ${opp.name} (${opp.preset})</h4>
      <p class="muted">${opp.desc}</p>
      <div class="mono" style="margin-top:6px;">
        HP: ${s.maxHp} | Mass: ${s.totalMass.toFixed(1)} kg | Wpn: ${s.weapon.name} | Reward: +${opp.rewardCredits} CR
      </div>
      ${arenaBlock}
    `;
  }
}
