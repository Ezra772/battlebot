import { StorageManager } from './data/StorageManager.js';
import { PARTS_CATALOG } from './data/partsCatalog.js';
import { getArenaConfigById } from './data/arenaConfigs.js';
import { getOpponentById } from './data/aiOpponents.js';
import { Arena } from './entities/Arena.js';
import { CombatMachine } from './entities/CombatMachine.js';
import { MachineAssembler } from './entities/MachineAssembler.js';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { AIController } from './ai/AIController.js';
import { GameLoop } from './engine/GameLoop.js';
import { InputManager } from './engine/InputManager.js';
import { Camera } from './engine/Camera.js';
import { ParticleSystem } from './engine/ParticleSystem.js';
import { AudioSystem } from './engine/AudioSystem.js';
import { Renderer } from './engine/Renderer.js';
import { GarageUI } from './ui/GarageUI.js';
import { BlueprintPreview } from './ui/BlueprintPreview.js';
import { HUD } from './ui/HUD.js';
import { PostMatchUI } from './ui/PostMatchUI.js';

class IronTorqueApp {
  constructor() {
    this.saveData = StorageManager.load();

    this.screens = {
      menu: document.getElementById('screen-menu'),
      garage: document.getElementById('screen-garage'),
      arena: document.getElementById('screen-arena'),
    };

    this.arenaCanvas = document.getElementById('arena-canvas');
    this.camera = new Camera(1200, 800, 50);
    this.renderer = new Renderer(this.arenaCanvas, this.camera);
    this.particles = new ParticleSystem(1200, 800, 768);
    this.audio = new AudioSystem();
    this.hud = new HUD();
    this.pauseModal = document.getElementById('pause-modal');
    this.menuPreview = new BlueprintPreview(document.getElementById('menu-preview-canvas'), 68);

    this.activeMatch = null;
    this.lastDeployConfig = null;
    this.hudTickAccum = 0;

    this.input = new InputManager(this.arenaCanvas, {
      onTogglePause: () => this.togglePause(),
      onToggleMute: () => this.toggleMute(),
      onTestReset: () => this.resetTestDummy(),
      onGamepadChange: (pads) => this.updateGamepadStatus(pads),
    });

    this.loop = new GameLoop(
      (dt) => this.updateFixed(dt),
      (alpha, frameDt, isHitStop) => this.renderFrame(alpha, frameDt, isHitStop)
    );

    this.garageUI = new GarageUI({
      saveData: this.saveData,
      onSave: (data) => StorageManager.save(data),
      onDeploy: (cfg) => this.startMatch({ ...cfg, isTestDrive: false }),
      onTestDrive: (cfg) => this.startMatch({ ...cfg, isTestDrive: true }),
      onBack: () => this.showScreen('menu'),
    });

    this.postMatchUI = new PostMatchUI({
      onRematch: () => {
        if (this.lastDeployConfig) this.startMatch(this.lastDeployConfig);
      },
      onReturnGarage: () => {
        this.cleanupMatch();
        this.showScreen('garage');
      },
    });

    this.bindMenuEvents();
    this.refreshMenuStats();
    this.updateGamepadStatus(this.input.getConnectedGamepads());
    this.startMenuShowcase();
  }

  startMenuShowcase() {
    const bp = this.garageUI.getP1Blueprint();
    this.menuPreview.startLoop({
      blueprint: bp,
      activeSlot: null,
      teamColor: '#f59e0b',
      rotateHull: true,
    });
    if (!this.menuPadPoll) {
      this.menuPadPoll = setInterval(() => {
        if (this.screens.menu.classList.contains('active')) {
          this.updateGamepadStatus(this.input.getConnectedGamepads());
        }
      }, 150);
    }
  }

  updateGamepadStatus(pads) {
    const el = document.getElementById('menu-gamepad-status');
    const btnPadRoute = document.getElementById('btn-hud-pad-route');
    if (btnPadRoute) {
      const showRoute = Boolean(this.activeMatch?.isLocal2P && pads && pads.length >= 1);
      btnPadRoute.classList.toggle('hidden', !showRoute);
      btnPadRoute.textContent = `PAD→${this.input.singlePadTarget}`;
    }
    if (!el) return;
    if (!pads || pads.length === 0) {
      el.textContent = 'GAMEPAD: NONE DETECTED (PRESS ANY PAD BUTTON)';
      return;
    }
    const sample = this.input.readGamepad(pads[0]);
    const diag = `T:${sample.throttle.toFixed(1)} S:${sample.steer.toFixed(1)}`;
    if (pads.length === 1) {
      el.textContent = `PAD 1 (${pads[0].mapping || 'raw'}): ${pads[0].id.slice(0, 14)} [${diag}]`;
    } else {
      el.textContent = `${pads.length} PADS READY [${diag}]`;
    }
  }

  bindMenuEvents() {
    document.getElementById('btn-menu-garage').addEventListener('click', () => {
      this.audio.resume();
      this.showScreen('garage');
    });

    document.getElementById('btn-menu-quickfight').addEventListener('click', () => {
      this.audio.resume();
      const bp = this.garageUI.getP1Blueprint();
      this.startMatch({
        blueprint: bp,
        mode: 'AI',
        opponentId: this.garageUI.selectedOpponentId,
        arenaId: this.garageUI.selectedArenaId,
        isTestDrive: false,
      });
    });

    document.getElementById('btn-menu-local2p').addEventListener('click', () => {
      this.audio.resume();
      const bp = this.garageUI.getP1Blueprint();
      this.startMatch({
        blueprint: bp,
        mode: 'LOCAL_2P',
        p2Blueprint: this.garageUI.resolveP2Blueprint(),
        arenaId: this.garageUI.selectedArenaId,
        isTestDrive: false,
      });
    });

    document.getElementById('btn-hud-mute').addEventListener('click', () => this.toggleMute());
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());

    const btnMenuPadRole = document.getElementById('btn-menu-pad-role');
    const selectPadRole = document.getElementById('select-pad-role');
    const btnPadRoute = document.getElementById('btn-hud-pad-route');

    const applyPadRole = (target) => {
      const next = target === 'P2' ? 'P2' : 'P1';
      this.input.setSinglePadTarget(next);
      if (btnMenuPadRole) btnMenuPadRole.textContent = `PAD: ${next}`;
      if (selectPadRole) selectPadRole.value = next;
      if (btnPadRoute) btnPadRoute.textContent = `PAD→${next}`;
      this.updateGamepadStatus(this.input.getConnectedGamepads());
    };

    btnMenuPadRole?.addEventListener('click', () => {
      applyPadRole(this.input.singlePadTarget === 'P1' ? 'P2' : 'P1');
    });

    selectPadRole?.addEventListener('change', () => {
      applyPadRole(selectPadRole.value);
    });

    btnPadRoute?.addEventListener('click', () => {
      applyPadRole(this.input.singlePadTarget === 'P1' ? 'P2' : 'P1');
    });

    const touchOverlay = document.getElementById('touch-controls');
    const btnTouchToggle = document.getElementById('btn-hud-touch');
    btnTouchToggle?.addEventListener('click', () => {
      if (!touchOverlay) return;
      const isCoarse = window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches;
      if (isCoarse) {
        touchOverlay.classList.toggle('force-off');
      } else {
        touchOverlay.classList.toggle('active');
      }
    });

    touchOverlay?.querySelectorAll('.touch-btn').forEach((btn) => {
      const action = btn.dataset.touch;
      const press = (e) => {
        e.preventDefault();
        btn.classList.add('pressed');
        this.input.setTouchControl(action, true);
      };
      const release = (e) => {
        e.preventDefault();
        btn.classList.remove('pressed');
        this.input.setTouchControl(action, false);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    const joyBase = document.getElementById('touch-joystick');
    const joyKnob = document.getElementById('touch-joystick-knob');
    if (joyBase && joyKnob) {
      let activePtr = null;
      const maxRadius = 40;

      const updateStick = (clientX, clientY) => {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) {
          dx = (dx / dist) * maxRadius;
          dy = (dy / dist) * maxRadius;
        }
        joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;

        const nx = dx / maxRadius;
        const ny = -dy / maxRadius;
        const steer = Math.abs(nx) < 0.12 ? 0 : nx;
        const throttle = Math.abs(ny) < 0.12 ? 0 : ny;
        this.input.setTouchAnalog(steer, throttle);
      };

      const resetStick = (e) => {
        if (activePtr === null || (e && e.pointerId !== undefined && e.pointerId !== activePtr)) return;
        activePtr = null;
        joyBase.classList.remove('active');
        joyKnob.style.transform = 'translate(0px, 0px)';
        this.input.setTouchAnalog(0, 0);
      };

      joyBase.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (activePtr !== null) return;
        activePtr = e.pointerId;
        joyBase.setPointerCapture?.(e.pointerId);
        joyBase.classList.add('active');
        updateStick(e.clientX, e.clientY);
      });

      joyBase.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePtr) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });

      joyBase.addEventListener('pointerup', resetStick);
      joyBase.addEventListener('pointercancel', resetStick);
    }

    document.getElementById('btn-hud-quit').addEventListener('click', () => {
      this.cleanupMatch();
      this.showScreen('garage');
    });

    document.getElementById('btn-pause-resume').addEventListener('click', () => this.togglePause(false));
    document.getElementById('btn-pause-restart').addEventListener('click', () => {
      if (this.lastDeployConfig) this.startMatch(this.lastDeployConfig);
    });
    document.getElementById('btn-pause-garage').addEventListener('click', () => {
      this.cleanupMatch();
      this.showScreen('garage');
    });
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    const btnMute = document.getElementById('btn-hud-mute');
    if (btnMute) btnMute.textContent = `AUDIO: ${this.audio.muted ? 'OFF' : 'ON'}`;
  }

  togglePause(forceState = null) {
    const m = this.activeMatch;
    if (!m || m.ended) return;
    const nextPaused = forceState !== null ? forceState : !m.paused;
    m.paused = nextPaused;
    if (nextPaused) {
      this.loop.stop();
      this.audio.silenceMotors();
      this.pauseModal.classList.remove('hidden');
      this.startPausedPadPoll();
    } else {
      this.stopPausedPadPoll();
      this.pauseModal.classList.add('hidden');
      this.loop.start();
    }
  }

  startPausedPadPoll() {
    this.stopPausedPadPoll();
    this.pausedPadPoll = setInterval(() => {
      if (this.activeMatch?.paused) {
        this.input.pollPauseFromGamepads();
      } else {
        this.stopPausedPadPoll();
      }
    }, 80);
  }

  stopPausedPadPoll() {
    if (this.pausedPadPoll) {
      clearInterval(this.pausedPadPoll);
      this.pausedPadPoll = null;
    }
  }

  resetTestDummy() {
    const m = this.activeMatch;
    if (!m || !m.isTestDrive) return;
    const p2 = m.opponent;
    p2.hp = p2.maxHp;
    p2.alive = true;
    p2.fallingIntoPit = false;
    p2.fallScale = 1;
    p2.body.pos = { x: m.arena.width * 0.65, y: m.arena.height * 0.5 };
    p2.body.vel = { x: 0, y: 0 };
    p2.body.angularVel = 0;
    Object.values(p2.armor).forEach((slot) => {
      slot.hp = slot.maxHp;
    });
    this.particles.spawnFloatingText(p2.body.pos.x, p2.body.pos.y, 'DUMMY RESET', '#06b6d4', 13);
  }

  refreshMenuStats() {
    const s = this.saveData.careerStats;
    document.getElementById('menu-credits').textContent = `${this.saveData.credits} CR`;
    document.getElementById('stat-matches').textContent = s.matchesPlayed;
    document.getElementById('stat-wins').textContent = s.wins;
    document.getElementById('stat-kos').textContent = `${s.kos} / ${s.ringOuts}`;
    document.getElementById('stat-peak-hit').textContent = `${Math.round(s.highestSingleHitJoules)} J`;

    const bp = this.garageUI.getP1Blueprint();
    const specs = MachineAssembler.computeSpecs(bp);
    document.getElementById('menu-bp-name').textContent = bp.name.toUpperCase();
    document.getElementById('menu-bp-summary').textContent =
      `${specs.weightClass.label.toUpperCase()} // ${specs.totalMass.toFixed(1)} kg // ${specs.weapon.name}`;
  }

  showScreen(name) {
    Object.values(this.screens).forEach((el) => el.classList.remove('active'));
    this.screens[name].classList.add('active');

    if (name === 'menu') {
      this.garageUI.stopPreview();
      this.refreshMenuStats();
      this.startMenuShowcase();
    } else if (name === 'garage') {
      this.menuPreview.stopLoop();
      this.garageUI.refresh();
      this.garageUI.startPreview();
    } else {
      this.menuPreview.stopLoop();
      this.garageUI.stopPreview();
    }
  }

  startMatch(deployCfg) {
    this.audio.resume();
    this.cleanupMatch();
    this.lastDeployConfig = deployCfg;
    this.postMatchUI.hide();

    const arenaCfg = getArenaConfigById(deployCfg.arenaId);
    const arena = new Arena(arenaCfg);
    this.camera = new Camera(arena.width * 50, arena.height * 50, 50);
    this.arenaCanvas.width = arena.width * 50;
    this.arenaCanvas.height = arena.height * 50;
    this.renderer = new Renderer(this.arenaCanvas, this.camera);

    this.particles.clearTrails();

    const mode = deployCfg.isTestDrive ? 'TEST_DRIVE' : deployCfg.mode === 'LOCAL_2P' ? 'LOCAL_2P' : 'AI';
    const isLocal2P = mode === 'LOCAL_2P';

    const player = new CombatMachine({
      id: 'p1',
      name: deployCfg.blueprint.name,
      blueprint: deployCfg.blueprint,
      spawnPos: { x: 4.2, y: arena.height * 0.5 },
      spawnAngle: 0,
      isPlayer: true,
      primaryColor: '#f59e0b',
    });
    player.tagLabel = isLocal2P ? 'P1' : '';

    let opponent = null;
    let aiController = null;
    let oppMeta = null;

    if (isLocal2P) {
      const p2Bp = deployCfg.p2Blueprint || this.garageUI.resolveP2Blueprint();
      opponent = new CombatMachine({
        id: 'p2',
        name: p2Bp.name,
        blueprint: p2Bp,
        spawnPos: { x: arena.width - 4.2, y: arena.height * 0.5 },
        spawnAngle: Math.PI,
        isPlayer: true,
        primaryColor: '#06b6d4',
      });
      opponent.tagLabel = 'P2';
    } else if (!deployCfg.isTestDrive) {
      oppMeta = getOpponentById(deployCfg.opponentId);
      opponent = new CombatMachine({
        id: 'p2',
        name: oppMeta.name,
        blueprint: oppMeta.blueprint,
        spawnPos: { x: arena.width - 4.2, y: arena.height * 0.5 },
        spawnAngle: Math.PI,
        isPlayer: false,
        primaryColor: '#06b6d4',
      });
      aiController = new AIController(opponent, oppMeta.preset);
    } else {
      // Stationary heavy dummy target for weapon & physics testing
      opponent = new CombatMachine({
        id: 'dummy',
        name: 'TEST TARGET DUMMY',
        blueprint: {
          id: 'bp_dummy',
          name: 'Test Dummy',
          weightClass: 'HEAVYWEIGHT',
          parts: {
            chassisId: 'chs_brick',
            driveId: 'drv_4wd_bal',
            weaponId: 'wpn_wedge',
            armor: { front: 'arm_hardox', left: 'arm_hardox', right: 'arm_hardox', rear: 'arm_hardox' },
            auxId: 'aux_none',
          },
        },
        spawnPos: { x: arena.width * 0.65, y: arena.height * 0.5 },
        spawnAngle: Math.PI,
        isPlayer: false,
        primaryColor: '#64748b',
      });
    }

    const world = new PhysicsWorld(arena, {
      onImpact: (evt) => this.handleImpact(evt),
      onArmorBreak: (machine, side, pt) => {
        const plateColor = machine.armor[side]?.part?.color || '#64748b';
        this.audio.playPartDetach();
        this.particles.spawnDetachedPart(pt.x, pt.y, plateColor, machine.primaryColor);
        this.particles.spawnDamageShards(pt.x, pt.y, 12, machine.primaryColor);
        this.particles.spawnFloatingText(pt.x, pt.y, `${side.toUpperCase()} BREAK!`, '#ef4444', 13);
        this.camera.addTrauma(0.28);
      },
      onRingOut: (machine) => {
        this.audio.playMetalImpact(300);
        this.particles.spawnFloatingText(machine.body.pos.x, machine.body.pos.y, 'RING OUT!', '#ef4444', 16);
        this.camera.addTrauma(0.45);
      },
    });

    world.addMachine(player);
    world.addMachine(opponent);

    this.activeMatch = {
      arena,
      world,
      player,
      opponent,
      aiController,
      oppMeta,
      mode,
      isLocal2P,
      isTestDrive: Boolean(deployCfg.isTestDrive),
      countdownTimer: deployCfg.isTestDrive ? 0 : 2.6,
      pendingFinish: null,
      paused: false,
      ended: false,
    };

    this.pauseModal.classList.add('hidden');
    this.showScreen('arena');
    this.hud.initMatch(player, opponent, mode);
    this.updateGamepadStatus(this.input.getConnectedGamepads());
    this.loop.start();
  }

  handleImpact(evt) {
    if (evt.impulse > 22) {
      this.audio.playMetalImpact(evt.impulse);
    }
    if (evt.damageDealt >= 4) {
      const dmgNum = Math.round(evt.damageDealt);
      const isHeavy = evt.energy >= 1500;
      const shardCount = Math.min(12, Math.max(3, Math.floor(dmgNum / 5)));
      this.particles.spawnDamageShards(evt.point.x, evt.point.y, shardCount);
      this.particles.spawnFloatingText(
        evt.point.x,
        evt.point.y,
        isHeavy ? `-${dmgNum}!` : `-${dmgNum}`,
        isHeavy ? '#f59e0b' : '#e2e8f0',
        isHeavy ? 16 : 12
      );
    }
    if (evt.impulse > 38 || evt.energy > 90) {
      const sparkCount =
        Math.min(54, Math.max(6, Math.floor((evt.energy || evt.impulse * 3) / 130))) +
        (evt.sparkBonus || 0);
      this.particles.spawnSparks(evt.point.x, evt.point.y, sparkCount, evt.isSpike ? 1.35 : 1.05);
      if (evt.isBumper) {
        this.particles.spawnShockwave(evt.point.x, evt.point.y, 1.5, '#38bdf8');
      }
      this.camera.addTrauma(Math.min(0.65, evt.impulse / 560));
    }
    if (evt.energy >= 1500) {
      this.particles.spawnFlash(evt.point.x, evt.point.y, 1.1);
      this.particles.spawnShockwave(evt.point.x, evt.point.y, 2.3, '#f59e0b');
      const stopDur = Math.min(0.072, 0.032 + (evt.energy - 1500) / 110000);
      this.loop.triggerHitStop(stopDur);
    }
  }

  updateFixed(dt) {
    this.input.pollPauseFromGamepads();
    const m = this.activeMatch;
    if (!m) return;
    if (m.ended) {
      this.particles.update(dt);
      this.camera.update(dt);
      return;
    }

    // Pre-fight 3-2-1 Countdown
    if (m.countdownTimer > 0) {
      m.countdownTimer -= dt;
      const sec = Math.ceil(m.countdownTimer);
      this.hud.setBanner(sec > 0 ? String(sec) : 'FIGHT!');
      // Allow spinner spool-up during countdown
      m.player.weapon.update(dt, m.player);
      m.opponent.weapon.update(dt, m.opponent);
      this.audio.updateMotors(m.player, m.isLocal2P ? m.opponent : null);
      return;
    }

    if (m.pendingFinish) {
      m.pendingFinish.timer -= dt;
      // Coast both machines down to a full stop after KO before showing Post-Match modal
      for (const bot of [m.player, m.opponent]) {
        bot.input.throttle = 0;
        bot.input.steer = 0;
        bot.input.firePressed = false;
        bot.weapon.motorEnabled = false;
      }
      m.world.step(dt);
      for (const bot of [m.player, m.opponent]) {
        if (bot.fallingIntoPit) {
          bot.fallScale = Math.max(0, bot.fallScale - dt * 2.4);
        } else if (!bot.alive && Math.random() < 0.35) {
          this.particles.spawnSmoke(bot.body.pos.x, bot.body.pos.y);
        }
      }
      this.particles.update(dt);
      this.camera.update(dt);
      this.audio.updateMotors(m.player, m.isLocal2P ? m.opponent : null);
      this.hud.update(m.player, m.opponent, m.arena);

      if (m.pendingFinish.timer <= 0) {
        const pf = m.pendingFinish;
        m.pendingFinish = null;
        this.hud.setBanner(null);
        this.finishMatch(pf.outcome, pf.reason, pf.wasRingOut);
      }
      return;
    }

    if (m.arena.matchTime < 0.75 && !m.isTestDrive) {
      this.hud.setBanner('FIGHT!');
    } else {
      this.hud.setBanner(null);
    }

    // Sample player and P2/AI controls
    m.player.input = this.input.sampleMachineInput(!m.isLocal2P);
    if (m.isLocal2P) {
      m.opponent.input = this.input.samplePlayer2Input();
    } else if (m.aiController) {
      m.aiController.update(dt, m.player, m.arena);
    }

    m.arena.update(dt, [m.player, m.opponent]);
    for (const h of m.arena.wallHammers || []) {
      if (h.justSlammed) {
        h.justSlammed = false;
        this.particles.spawnShockwave(h.strikeCenter.x, h.strikeCenter.y, h.strikeRadius * 1.45, '#ef4444');
        this.audio.playMetalImpact(145);
        this.camera.addTrauma(0.18);
      }
    }
    m.world.step(dt);

    // Pit-fall shrinking, oil splashes, overheat embers, & critical smoke/skid emissions
    for (const bot of [m.player, m.opponent]) {
      if (bot.fallingIntoPit) {
        bot.fallScale = Math.max(0, bot.fallScale - dt * 2.4);
        if (Math.random() < 0.45) {
          this.particles.spawnEmber(bot.body.pos.x, bot.body.pos.y, Math.random() * Math.PI * 2, '#ef4444');
        }
        if (bot.fallScale <= 0.05) {
          bot.alive = false;
        }
      }
      if (!bot.alive && !bot.fallingIntoPit && !bot._koBurstSpawned) {
        bot._koBurstSpawned = true;
        this.audio.playPartDetach();
        this.particles.spawnKOExplosion(bot.body.pos.x, bot.body.pos.y, bot.primaryColor);
      }
      if (bot.alive && bot.hp / bot.maxHp < 0.60 && !bot._shed60) {
        bot._shed60 = true;
        this.audio.playPartDetach();
        this.particles.spawnDetachedPart(bot.body.pos.x, bot.body.pos.y, bot.specs.chassis.color, bot.primaryColor);
        this.particles.spawnDamageShards(bot.body.pos.x, bot.body.pos.y, 7, bot.primaryColor);
      }
      if (bot.alive && bot.hp / bot.maxHp < 0.30 && !bot._shed30) {
        bot._shed30 = true;
        this.audio.playPartDetach();
        this.particles.spawnDetachedPart(bot.body.pos.x, bot.body.pos.y, '#475569', bot.primaryColor);
        this.particles.spawnDamageShards(bot.body.pos.x, bot.body.pos.y, 9, bot.primaryColor);
      }
      if (bot.alive && bot.hp / bot.maxHp < 0.35 && Math.random() < 0.25) {
        this.particles.spawnSmoke(bot.body.pos.x, bot.body.pos.y);
      }
      if (bot.alive && (bot.overheated || (bot.input.firePressed && bot.weapon.getRPMRatio() > 0.65)) && Math.random() < 0.40) {
        const rearAngle = bot.body.angle + Math.PI;
        this.particles.spawnEmber(
          bot.body.pos.x + Math.cos(rearAngle) * 0.55,
          bot.body.pos.y + Math.sin(rearAngle) * 0.55,
          rearAngle,
          bot.overheated ? '#ef4444' : '#f59e0b'
        );
      }
      if (bot.alive && bot.getSpeed() > 2.2) {
        const zone = m.arena.getFloorModifiersAt(bot.body.pos);
        if (zone.type === 'OIL_SLICK' && Math.random() < 0.5) {
          this.particles.spawnOilSplash(bot.body.pos.x, bot.body.pos.y, bot.body.vel.x, bot.body.vel.y);
        }
      }
      if (bot.alive && bot.telemetry.isDrifting) {
        this.particles.addSkidMark(bot.body.pos.x * 50, bot.body.pos.y * 50, bot.body.angle);
      }
    }

    this.particles.update(dt);
    this.camera.update(dt);
    this.audio.updateMotors(m.player, m.isLocal2P ? m.opponent : null);

    this.hudTickAccum += dt;
    if (this.hudTickAccum >= 0.05) {
      this.hudTickAccum = 0;
      this.hud.update(m.player, m.opponent, m.arena);
    }

    this.checkMatchEndConditions();
  }

  queueMatchFinish(outcome, reason, wasRingOut = false, bannerText = 'K.O.!') {
    const m = this.activeMatch;
    if (!m || m.pendingFinish || m.ended) return;
    m.pendingFinish = {
      outcome,
      reason,
      wasRingOut,
      timer: 2.4,
    };
    this.hud.setBanner(bannerText);
    this.hud.update(m.player, m.opponent, m.arena);
  }

  checkMatchEndConditions() {
    const m = this.activeMatch;
    if (m.ended || m.pendingFinish) return;

    const p1 = m.player;
    const p2 = m.opponent;

    // Test drive: auto-reset dummy if destroyed
    if (m.isTestDrive) {
      if (!p2.alive || p2.hp <= 0) {
        p2.hp = p2.maxHp;
        p2.alive = true;
        p2.fallingIntoPit = false;
        p2.fallScale = 1;
        p2.body.pos = { x: m.arena.width * 0.65, y: m.arena.height * 0.5 };
        p2.body.vel = { x: 0, y: 0 };
      }
      return;
    }

    if (!p1.alive && !p2.alive) {
      if (!p1._koBurstSpawned) {
        p1._koBurstSpawned = true;
        this.particles.spawnKOExplosion(p1.body.pos.x, p1.body.pos.y, p1.primaryColor);
      }
      if (!p2._koBurstSpawned) {
        p2._koBurstSpawned = true;
        this.particles.spawnKOExplosion(p2.body.pos.x, p2.body.pos.y, p2.primaryColor);
      }
      return this.queueMatchFinish('DRAW', 'DOUBLE KNOCKOUT', false, 'DOUBLE K.O.!');
    }
    if (!p2.alive) {
      if (!p2.fallingIntoPit && !p2._koBurstSpawned) {
        p2._koBurstSpawned = true;
        this.audio.playPartDetach();
        this.particles.spawnKOExplosion(p2.body.pos.x, p2.body.pos.y, p2.primaryColor);
      }
      const reason = p2.fallingIntoPit ? 'PIT RING-OUT VICTORY' : 'KNOCKOUT VICTORY';
      return this.queueMatchFinish('VICTORY', reason, p2.fallingIntoPit, p2.fallingIntoPit ? 'RING OUT!' : 'K.O.!');
    }
    if (!p1.alive) {
      if (!p1.fallingIntoPit && !p1._koBurstSpawned) {
        p1._koBurstSpawned = true;
        this.audio.playPartDetach();
        this.particles.spawnKOExplosion(p1.body.pos.x, p1.body.pos.y, p1.primaryColor);
      }
      const reason = p1.fallingIntoPit ? 'FELL INTO THE PIT' : 'CHASSIS DESTROYED';
      return this.queueMatchFinish('DEFEAT', reason, p1.fallingIntoPit, p1.fallingIntoPit ? 'RING OUT!' : 'K.O.!');
    }

    if (p2.immobilizedTimer >= 10.0) {
      return this.queueMatchFinish('VICTORY', 'OPPONENT IMMOBILIZED (10s COUNT)', false, 'IMMOBILIZED!');
    }
    if (p1.immobilizedTimer >= 10.0) {
      return this.queueMatchFinish('DEFEAT', 'MACHINE IMMOBILIZED (10s COUNT)', false, 'IMMOBILIZED!');
    }

    if (m.arena.matchTime >= m.arena.maxDuration) {
      const score1 =
        0.45 * (p1.telemetry.damageDealt / p2.maxHp) +
        0.30 * (p1.hp / p1.maxHp) +
        0.25 * Math.min(1, p1.telemetry.significantHits / 15);
      const score2 =
        0.45 * (p2.telemetry.damageDealt / p1.maxHp) +
        0.30 * (p2.hp / p2.maxHp) +
        0.25 * Math.min(1, p2.telemetry.significantHits / 15);

      if (Math.abs(score1 - score2) < 0.02) {
        return this.queueMatchFinish('DRAW', "JUDGES' SPLIT DECISION", false, 'TIME UP!');
      }
      return this.queueMatchFinish(
        score1 > score2 ? 'VICTORY' : 'DEFEAT',
        `JUDGES' DECISION (${Math.round(score1 * 100)} vs ${Math.round(score2 * 100)})`,
        false,
        'TIME UP!'
      );
    }
  }

  finishMatch(outcome, reason, wasRingOut = false) {
    const m = this.activeMatch;
    m.ended = true;
    this.audio.silenceMotors();
    this.hud.update(m.player, m.opponent, m.arena);

    const baseReward = m.isLocal2P ? 100 : m.oppMeta ? m.oppMeta.rewardCredits : 250;
    const creditsEarned = m.isLocal2P
      ? 100
      : outcome === 'VICTORY'
      ? baseReward
      : outcome === 'DRAW'
      ? Math.round(baseReward * 0.45)
      : Math.round(baseReward * 0.25);

    this.saveData.credits += creditsEarned;
    if (!m.isLocal2P) {
      this.saveData.careerStats.matchesPlayed += 1;
      if (outcome === 'VICTORY') {
        this.saveData.careerStats.wins += 1;
        if (wasRingOut) this.saveData.careerStats.ringOuts += 1;
        else if (reason.includes('KNOCKOUT')) this.saveData.careerStats.kos += 1;
      }
      if (m.player.telemetry.peakImpactJoules > this.saveData.careerStats.highestSingleHitJoules) {
        this.saveData.careerStats.highestSingleHitJoules = m.player.telemetry.peakImpactJoules;
      }
    }
    StorageManager.save(this.saveData);

    const displayOutcome = m.isLocal2P
      ? outcome === 'VICTORY'
        ? 'PLAYER 1 WINS'
        : outcome === 'DEFEAT'
        ? 'PLAYER 2 WINS'
        : 'DRAW'
      : outcome;

    const unlockedSet = new Set(this.saveData.unlockedPartIds);
    const affordableUpgrade = Object.values(PARTS_CATALOG)
      .flat()
      .find((p) => !unlockedSet.has(p.id) && p.cost > 0 && p.cost <= this.saveData.credits);

    const note = m.isLocal2P
      ? `Local 1v1 Summary — P1 Damage: ${Math.round(m.player.telemetry.damageDealt)} | P2 Damage: ${Math.round(m.opponent.telemetry.damageDealt)} (+100 CR sparring bonus).`
      : affordableUpgrade
      ? `Upgrade available in Garage: ${affordableUpgrade.name} (${affordableUpgrade.cost} CR).`
      : outcome === 'VICTORY'
      ? 'Telemetry logged. Visit the Garage to tune Center of Mass and armor.'
      : 'Tip: Check your Center of Mass and directional armor facing in the Garage.';

    this.postMatchUI.show({
      outcome: displayOutcome,
      reason,
      creditsEarned,
      playerTelemetry: m.player.telemetry,
      duration: m.arena.matchTime,
      note,
    });
  }

  renderFrame(alpha, frameDt, isHitStop) {
    const m = this.activeMatch;
    if (!m) return;
    if (isHitStop) {
      this.particles.update(frameDt * 0.5);
    }
    this.renderer.render(m.arena, [m.player, m.opponent], this.particles, alpha);
  }

  cleanupMatch() {
    this.stopPausedPadPoll();
    this.loop.stop();
    this.audio.silenceMotors();
    this.pauseModal?.classList.add('hidden');
    this.activeMatch = null;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__ironTorque = new IronTorqueApp();
});
