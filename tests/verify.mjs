import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Vector2 } from '../src/physics/Vector2.js';
import { SATCollider } from '../src/physics/SATCollider.js';
import { PhysicsWorld } from '../src/physics/PhysicsWorld.js';
import { Arena } from '../src/entities/Arena.js';
import { CombatMachine } from '../src/entities/CombatMachine.js';
import { MachineAssembler } from '../src/entities/MachineAssembler.js';
import { ARENA_CONFIGS } from '../src/data/arenaConfigs.js';
import { AIController } from '../src/ai/AIController.js';
import { ParticleSystem } from '../src/engine/ParticleSystem.js';
import { MachineVisuals } from '../src/engine/MachineVisuals.js';
import { InputManager } from '../src/engine/InputManager.js';
import { StorageManager } from '../src/data/StorageManager.js';

const DT = 1 / 60;

function makeBlueprint(overrides = {}) {
  return {
    id: 'test_bp',
    name: 'Test Bot',
    weightClass: overrides.weightClass || 'MIDDLEWEIGHT',
    parts: {
      chassisId: overrides.chassisId || 'chs_square',
      driveId: overrides.driveId || 'drv_4wd_bal',
      weaponId: overrides.weaponId || 'wpn_hbar',
      armor: {
        front: overrides.front || 'arm_none',
        left: overrides.left || 'arm_none',
        right: overrides.right || 'arm_none',
        rear: overrides.rear || 'arm_none',
      },
      auxId: overrides.auxId || 'aux_none',
      weaponMods: overrides.weaponMods || [],
    },
  };
}

// 1. MachineAssembler Coupling & Validation
{
  const bare = MachineAssembler.computeSpecs(makeBlueprint());
  const frontArmored = MachineAssembler.computeSpecs(makeBlueprint({ front: 'arm_hardox' }));

  assert.ok(frontArmored.totalMass > bare.totalMass, 'Front armor increases mass');
  assert.ok(frontArmored.totalInertia > bare.totalInertia, 'Front armor increases inertia');
  assert.ok(frontArmored.comOffset.x > bare.comOffset.x, 'Front armor shifts CoM forward (+X)');
  assert.ok(frontArmored.effectiveTopSpeed < bare.effectiveTopSpeed, 'Added mass reduces top speed');

  const overweight = MachineAssembler.computeSpecs(
    makeBlueprint({
      weightClass: 'FEATHERWEIGHT',
      chassisId: 'chs_brick',
      driveId: 'drv_tank',
      weaponId: 'wpn_hdisc',
    })
  );
  assert.equal(overweight.isValid, false, 'Overweight Featherweight fails validation');
  assert.ok(overweight.errors.some((e) => e.includes('OVERWEIGHT')));
  console.log('[PASS] 1. MachineAssembler CoM, Inertia, TopSpeed & Validation');
}

// 2. Determinism & Zero-Tunneling Wall Collision
{
  const runSim = () => {
    const arena = new Arena(ARENA_CONFIGS[0]);
    const world = new PhysicsWorld(arena);
    const bot = new CombatMachine({
      id: 'p1',
      blueprint: makeBlueprint(),
      spawnPos: { x: 18, y: 8 },
      spawnAngle: 0.35,
    });
    bot.body.vel = { x: 22, y: -14 };
    world.addMachine(bot);

    for (let i = 0; i < 300; i++) {
      bot.input.throttle = 1;
      bot.input.steer = 0.25;
      arena.update(DT);
      world.step(DT);
      assert.ok(Number.isFinite(bot.body.pos.x) && Number.isFinite(bot.body.pos.y), 'Position finite');
      assert.ok(bot.body.pos.x >= -0.2 && bot.body.pos.x <= arena.width + 0.2, 'No X tunneling');
      assert.ok(bot.body.pos.y >= -0.2 && bot.body.pos.y <= arena.height + 0.2, 'No Y tunneling');
    }
    return { x: bot.body.pos.x, y: bot.body.pos.y, angle: bot.body.angle };
  };

  const r1 = runSim();
  const r2 = runSim();
  assert.ok(Math.abs(r1.x - r2.x) < 1e-9 && Math.abs(r1.y - r2.y) < 1e-9, 'Sim is bit-exact deterministic');
  console.log('[PASS] 2. 60Hz Determinism & High-Speed Zero-Tunneling');
}

// 3. Off-center collision rotational torque & Spinner Energy Transfer
{
  const runImpact = (spinRpm) => {
    const arena = new Arena(ARENA_CONFIGS[0]);
    const world = new PhysicsWorld(arena);
    const attacker = new CombatMachine({
      id: 'atk',
      blueprint: makeBlueprint({ weaponId: 'wpn_hbar' }),
      spawnPos: { x: 8.0, y: 8.0 },
      spawnAngle: 0,
    });
    attacker.weapon.omega = (spinRpm * Math.PI * 2) / 60;

    const target = new CombatMachine({
      id: 'def',
      blueprint: makeBlueprint({ weaponId: 'wpn_wedge' }),
      spawnPos: { x: 10.2, y: 8.35 }, // Off-center to induce angular torque
      spawnAngle: Math.PI,
    });

    world.addMachine(attacker);
    world.addMachine(target);

    for (let i = 0; i < 45; i++) {
      attacker.input.throttle = 1;
      world.step(DT);
    }

    return {
      damageTaken: target.maxHp - target.hp,
      targetSpeed: Vector2.len(target.body.vel),
      targetOmega: Math.abs(target.body.angularVel),
      attackerOmegaAfter: attacker.weapon.omega,
      initialOmega: (spinRpm * Math.PI * 2) / 60,
    };
  };

  const hit0 = runImpact(0);
  const hit2400 = runImpact(2400);

  assert.ok(hit2400.targetOmega > 0.1, 'Off-center collision induces angular velocity');
  assert.ok(hit2400.damageTaken > hit0.damageTaken * 2.5, '2400 RPM hit deals >= 2.5x damage vs 0 RPM');
  assert.ok(hit2400.attackerOmegaAfter < hit2400.initialOmega, 'Spinner experiences spin-down after impact');
  console.log(
    `[PASS] 3. Spinner Energy Transfer (0 RPM dmg=${hit0.damageTaken.toFixed(1)}, 2400 RPM dmg=${hit2400.damageTaken.toFixed(1)})`
  );
}

// 4. Pit Ring-Out Hazard & AI FSM Engagement
{
  const arena = new Arena(ARENA_CONFIGS[0]);
  arena.matchTime = 46; // Pit OPEN
  arena.update(DT);
  assert.equal(arena.pit.state, 'OPEN');

  const world = new PhysicsWorld(arena);
  let ringedOut = false;
  world.onRingOut = () => {
    ringedOut = true;
  };

  const pitVictim = new CombatMachine({
    id: 'vic',
    blueprint: makeBlueprint(),
    spawnPos: { x: arena.pit.center.x, y: arena.pit.center.y },
    spawnAngle: 0,
  });
  world.addMachine(pitVictim);

  for (let i = 0; i < 30; i++) {
    world.step(DT);
  }
  assert.equal(ringedOut, true, 'Machine inside open pit triggers Ring-Out after 0.35s');
  console.log('[PASS] 4. Active Pit Ring-Out Hazard Trigger');
}

// 5. Headless 1v1 AI vs AI Combat Simulation across all 4 Weapon Types
{
  const weapons = ['wpn_hbar', 'wpn_vdrum', 'wpn_wedge', 'wpn_hammer'];
  const presets = ['AGGRESSIVE', 'AGGRESSIVE', 'DEFENSIVE', 'AGGRESSIVE'];

  for (let i = 0; i < weapons.length; i++) {
    const wA = weapons[i];
    const wB = weapons[(i + 1) % weapons.length];
    const arena = new Arena(ARENA_CONFIGS[0]);
    const world = new PhysicsWorld(arena);

    const mA = new CombatMachine({
      id: 'A',
      blueprint: makeBlueprint({ weaponId: wA, front: 'arm_hardox' }),
      spawnPos: { x: 4.5, y: 8 },
      spawnAngle: 0,
    });
    const mB = new CombatMachine({
      id: 'B',
      blueprint: makeBlueprint({ weaponId: wB, front: 'arm_hardox' }),
      spawnPos: { x: 19.5, y: 8 },
      spawnAngle: Math.PI,
    });
    const aiA = new AIController(mA, presets[i]);
    const aiB = new AIController(mB, presets[(i + 1) % weapons.length]);
    world.addMachine(mA);
    world.addMachine(mB);

    for (let step = 0; step < 60 * 30; step++) {
      aiA.update(DT, mB, arena);
      aiB.update(DT, mA, arena);
      arena.update(DT);
      world.step(DT);
      if (!mA.alive || !mB.alive) break;
    }

    const totalDmg = mA.telemetry.damageDealt + mB.telemetry.damageDealt;
    assert.ok(totalDmg > 15, `AI match ${wA} vs ${wB} produced combat engagement (dmg=${totalDmg.toFixed(1)})`);
  }
  console.log('[PASS] 5. AI FSM 6-State Combat Across All 4 Weapon Types');
}

// 6. SAT Point-in-Polygon & Polygon-vs-Polygon sanity
{
  const polyA = [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 2, y: 2 },
    { x: 0, y: 2 },
  ];
  const polyB = [
    { x: 1.5, y: 0.5 },
    { x: 3.5, y: 0.5 },
    { x: 3.5, y: 2.5 },
    { x: 1.5, y: 2.5 },
  ];
  const res = SATCollider.polygonVsPolygon(polyA, polyB);
  assert.equal(res.hit, true);
  assert.ok(Math.abs(res.penetration - 0.5) < 1e-6);
  console.log('[PASS] 6. SAT Polygon Collision & Penetration Exactness');
}

// 7. DOM ID & ES Module Import Integrity Check
{
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const htmlIds = new Set([...html.matchAll(/id=["']([^"']+)["']/g)].map((m) => m[1]));
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
      const full = path.join(dir, ent.name);
      return ent.isDirectory() ? walk(full) : full;
    });
  const jsFiles = walk('src').filter((f) => f.endsWith('.js'));
  const missingIds = [];
  const missingImports = [];

  for (const f of jsFiles) {
    const code = fs.readFileSync(f, 'utf8');
    for (const m of code.matchAll(/getElementById\(["']([^"']+)["']\)/g)) {
      if (!htmlIds.has(m[1])) missingIds.push(`${f}: #${m[1]}`);
    }
    for (const m of code.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const target = path.resolve(path.dirname(f), m[1]);
      if (!fs.existsSync(target)) missingImports.push(`${f} -> ${m[1]}`);
    }
  }

  assert.deepEqual(missingIds, [], `Missing DOM IDs: ${missingIds.join(', ')}`);
  assert.deepEqual(missingImports, [], `Missing ES module imports: ${missingImports.join(', ')}`);
  console.log(`[PASS] 7. DOM IDs & ES6 Module Imports Verified (${jsFiles.length} modules)`);
}

// 8. Object-Pooled Particle & Floating Text Lifecycle
{
  const ps = new ParticleSystem(1200, 800, 64);
  ps.spawnSparks(5, 5, 20);
  ps.spawnFloatingText(5, 5, '-142!', '#f59e0b', 16);
  const activeBefore = ps.pool.filter((p) => p.active).length;
  assert.equal(activeBefore, 21);
  for (let i = 0; i < 60; i++) ps.update(1 / 60);
  const activeAfter = ps.pool.filter((p) => p.active).length;
  assert.equal(activeAfter, 0, 'All pooled particles expire cleanly');
  console.log('[PASS] 8. Object-Pooled Sparks & Floating Text Lifecycle');
}

// 9. MachineVisuals Branch Coverage & Local 2P Independent Control Sim
{
  const noop = () => {};
  const mockCtx = {
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    rect: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    setLineDash: noop,
    fillText: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
  };

  const combos = [
    { chassisId: 'chs_square', driveId: 'drv_2wd_speed', weaponId: 'wpn_hbar', front: 'arm_wedgelet', auxId: 'aux_supercap' },
    { chassisId: 'chs_dart', driveId: 'drv_tank', weaponId: 'wpn_vdrum', front: 'arm_rubber', auxId: 'aux_heatsink' },
    { chassisId: 'chs_brick', driveId: 'drv_drift', weaponId: 'wpn_wedge', front: 'arm_hardox', auxId: 'aux_none' },
    { chassisId: 'chs_compact', driveId: 'drv_4wd_bal', weaponId: 'wpn_hammer', front: 'arm_hardox', auxId: 'aux_supercap' },
  ];

  for (const cfg of combos) {
    const specs = MachineAssembler.computeSpecs(makeBlueprint(cfg));
    MachineVisuals.drawGroundShadow(mockCtx, specs, specs.localVertices, 50, 0, 0);
    MachineVisuals.drawDriveSystem(mockCtx, specs, 50, 0, 0, 12, 0.5, 1.0);
    MachineVisuals.drawChassisHull(mockCtx, specs, specs.localVertices, 50, 0, 0, '#f59e0b', 0.3, 0.4, false, 1.2);
    MachineVisuals.drawAuxiliaryAccessory(mockCtx, specs, 50, 0, 0);
    MachineVisuals.drawDirectionalArmor(mockCtx, specs, null, 50, 0, 0, 'armor_front');
    MachineVisuals.drawWeapon(mockCtx, specs.weapon, { visualAngle: 1.2, strikeActiveTimer: 0.1, getRPMRatio: () => 0.9 }, 30, 0, 50, '#f59e0b', false);
  }

  // Simulate Local 2P head-on clash with independent inputs
  const arena = new Arena(ARENA_CONFIGS[0]);
  const world = new PhysicsWorld(arena);
  const p1 = new CombatMachine({ id: 'p1', blueprint: makeBlueprint(), spawnPos: { x: 6, y: 8 }, spawnAngle: 0, isPlayer: true });
  const p2 = new CombatMachine({ id: 'p2', blueprint: makeBlueprint({ weaponId: 'wpn_vdrum' }), spawnPos: { x: 18, y: 8 }, spawnAngle: Math.PI, isPlayer: true });
  world.addMachine(p1);
  world.addMachine(p2);

  for (let i = 0; i < 180; i++) {
    p1.input = { throttle: 1, steer: 0, firePressed: false, weaponTogglePressed: false };
    p2.input = { throttle: 1, steer: 0, firePressed: false, weaponTogglePressed: false };
    arena.update(DT);
    world.step(DT);
  }
  assert.ok(p1.telemetry.damageDealt + p2.telemetry.damageDealt > 10, 'Local 2P dual inputs resolve head-on combat');
  console.log('[PASS] 9. MachineVisuals All-Variant Render & Local 2P Dual Input Combat');
}

// 10. Weapon Mods (150 g Budget & Rotational Energy Coupling)
{
  const stock = MachineAssembler.computeSpecs(makeBlueprint({ weaponId: 'wpn_hbar', weaponMods: [] }));
  const tuned = MachineAssembler.computeSpecs(
    makeBlueprint({
      weaponId: 'wpn_hbar',
      weaponMods: ['mod_flywheel_mass', 'mod_high_rpm_coil', 'mod_carbide_teeth'], // 65 + 40 + 45 = 150 g
    })
  );
  assert.equal(tuned.weaponModGrams, 150);
  assert.equal(tuned.isValid, true, 'Exactly 150 g weapon mods is valid');
  assert.ok(tuned.weaponMaxKE > stock.weaponMaxKE * 1.5, 'Mods significantly boost max rotational kinetic energy');
  assert.ok(tuned.weapon.baseMultiplier > stock.weapon.baseMultiplier);

  const overMod = MachineAssembler.computeSpecs(
    makeBlueprint({
      weaponId: 'wpn_hbar',
      weaponMods: ['mod_flywheel_mass', 'mod_armor_piercer', 'mod_high_rpm_coil'], // 65 + 50 + 40 = 155 g
    })
  );
  assert.equal(overMod.isValid, false, 'Exceeding 150 g fails validation');
  assert.ok(overMod.errors.some((e) => e.includes('WEAPON MODS OVERWEIGHT')));
  console.log(`[PASS] 10. Weapon Mods 150g Budget & Kinetic Coupling (stock=${Math.round(stock.weaponMaxKE)}J -> tuned=${Math.round(tuned.weaponMaxKE)}J)`);
}

// 11. Gamepad API Parsing, Deadzone & Rising-Edge Toggle
{
  const im = new InputManager(null);
  assert.equal(im.applyDeadzone(0.08), 0, 'Stick inside deadzone returns 0');
  assert.ok(im.applyDeadzone(1.0) === 1, 'Full stick returns 1');

  const fakePad = {
    index: 0,
    connected: true,
    mapping: 'standard',
    axes: [0.8, -0.5],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })),
  };
  fakePad.buttons[0] = { pressed: true, value: 1 }; // A -> fire
  fakePad.buttons[2] = { pressed: true, value: 1 }; // X -> toggle spinner
  fakePad.buttons[7] = { pressed: true, value: 0.9 }; // RT -> forward

  const first = im.readGamepad(fakePad);
  assert.equal(first.firePressed, true);
  assert.equal(first.weaponTogglePressed, true, 'First X press triggers rising-edge toggle');
  assert.ok(first.steer > 0.7 && first.throttle > 0.8);

  const held = im.readGamepad(fakePad);
  assert.equal(held.weaponTogglePressed, false, 'Holding X does not re-trigger toggle');

  // Non-standard DirectInput: axes[9]=0.0 or pinned -1.0 at rest MUST NOT spin the robot
  const zeroPovPad = {
    index: 0,
    connected: true,
    mapping: '',
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0],
    buttons: Array.from({ length: 12 }, () => ({ pressed: false, value: 0 })),
  };
  const zeroRes = im.readGamepad(zeroPovPad);
  assert.equal(zeroRes.steer, 0, 'axes[9]=0.0 must never cause spinning');
  assert.equal(zeroRes.throttle, 0, 'axes[9]=0.0 must never cause reverse throttle');

  // Virtual HID device pinned at -1.0 on connect must remain ignored until moved
  const pinnedPad = {
    index: 2,
    connected: true,
    mapping: '',
    axes: [-1.0, -1.0, 0, 0, 0, 0, 0, 0, 0, -1.0],
    buttons: Array.from({ length: 12 }, () => ({ pressed: false, value: 0 })),
  };
  const pinnedRes = im.readGamepad(pinnedPad);
  assert.equal(pinnedRes.steer, 0, 'Pinned -1.0 axis at connect does not spin robot');
  assert.equal(pinnedRes.throttle, 0);

  // Active POV hat transition from neutral (3.2857) -> East (-3/7) steers right cleanly
  const povPad = {
    index: 1,
    connected: true,
    mapping: '',
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.2857],
    buttons: Array.from({ length: 12 }, () => ({ pressed: false, value: 0 })),
  };
  assert.equal(im.readGamepad(povPad).steer, 0, 'Neutral POV 3.2857 is centered');
  povPad.axes[9] = -3 / 7;
  povPad.buttons[0] = { pressed: true, value: 1 };

  im.getConnectedGamepads = () => [zeroPovPad, povPad];
  const merged1P = im.sampleMachineInput(true);
  assert.equal(merged1P.steer, 1, '1P mode reads active pad[1] POV hat even when pad[0] has axes[9]=0');
  assert.equal(merged1P.firePressed, true);

  // Single-pad & Dual-pad Local 2P routing (P1 <-> P2 swap)
  im.setSinglePadTarget('P1');
  im.getConnectedGamepads = () => [povPad];
  assert.equal(im.sampleMachineInput(false).steer, 1, 'Single pad routes to P1 by default');
  assert.equal(im.samplePlayer2Input().steer, 0);
  im.setSinglePadTarget('P2');
  assert.equal(im.samplePlayer2Input().steer, 1, 'Single pad routes to P2 when toggled');
  assert.equal(im.sampleMachineInput(false).steer, 0);

  // Dual-pad swap: Pad[0]=fakePad (steer>0.7), Pad[1]=povPad (steer=1, throttle=0)
  im.setSinglePadTarget('P1');
  im.getConnectedGamepads = () => [fakePad, povPad];
  assert.ok(im.sampleMachineInput(false).throttle > 0.8, 'With P1 target, Pad[0] drives P1');
  assert.equal(im.samplePlayer2Input().throttle, 0, 'With P1 target, Pad[1] drives P2');
  im.setSinglePadTarget('P2');
  assert.equal(im.sampleMachineInput(false).throttle, 0, 'With P2 target, Pad[1] drives P1');
  assert.ok(im.samplePlayer2Input().throttle > 0.8, 'With P2 target, Pad[0] drives P2');

  // Virtual touch analog joystick & FIRE/SPIN actions
  im.getConnectedGamepads = () => [];
  im.setTouchAnalog(-0.65, 0.85);
  im.setTouchControl('fire', true);
  im.setTouchControl('spin', true);
  const touchSample = im.sampleMachineInput(true);
  assert.equal(touchSample.steer, -0.65);
  assert.equal(touchSample.throttle, 0.85);
  assert.equal(touchSample.firePressed, true);
  assert.equal(touchSample.weaponTogglePressed, true);
  im.setTouchAnalog(0, 0);
  im.setTouchControl('fire', false);
  im.setTouchControl('spin', false);
  console.log('[PASS] 11. Gamepad Deadzone, POV Hat, Analog Touch Joystick & P1/P2 Swap');
}

// 12. Expanded ParticleSystem (Shockwaves, Shards, Detached Parts, Oil, Embers, KO Explosion)
{
  const ps = new ParticleSystem(1200, 800, 128);
  ps.spawnShockwave(10, 8, 2.5, '#f59e0b');
  ps.spawnDamageShards(10, 8, 8, '#06b6d4');
  ps.spawnDetachedPart(10, 8, '#64748b', '#f59e0b');
  ps.spawnOilSplash(10, 8, 3, 1);
  ps.spawnEmber(10, 8, 0, '#ef4444');
  ps.spawnKOExplosion(10, 8, '#f59e0b');
  assert.ok(ps.pool.filter((p) => p.active).length > 60, 'KO explosion & shards spawn multi-layer particles');
  for (let i = 0; i < 180; i++) ps.update(1 / 60);
  assert.equal(ps.pool.filter((p) => p.active).length, 0, 'All expanded particle types & detached parts expire cleanly');
  console.log('[PASS] 12. Expanded ParticleSystem (Shards, Detached Parts, Shockwaves, KO)');
}

// 13. Arena Obstacles: Center Spinning Blade, Edge Wall Hammers, Armored Pillars
{
  assert.equal(ARENA_CONFIGS.length, 4, '4 distinct arena presets configured');

  // Test Sawmill Center Blade & Edge Hammers
  const sawmill = new Arena(ARENA_CONFIGS.find((a) => a.id === 'arena_sawmill'));
  const world = new PhysicsWorld(sawmill);
  const victim = new CombatMachine({
    id: 'v1',
    blueprint: makeBlueprint(),
    spawnPos: { x: 12.0, y: 9.2 }, // Inside Center Blade ring (radius 1.65)
    spawnAngle: 0,
  });
  world.addMachine(victim);
  for (let i = 0; i < 15; i++) {
    sawmill.update(DT, [victim]);
    world.step(DT);
  }
  assert.ok(victim.hp < victim.maxHp, 'Center spinning blade damages machine entering blade ring');

  // Test Edge Wall Hammer SLAM
  const hammerArena = new Arena(ARENA_CONFIGS.find((a) => a.id === 'arena_pulverizer'));
  const hWorld = new PhysicsWorld(hammerArena);
  const h = hammerArena.wallHammers[0];
  const hVictim = new CombatMachine({
    id: 'v2',
    blueprint: makeBlueprint(),
    spawnPos: { x: h.strikeCenter.x, y: h.strikeCenter.y },
    spawnAngle: 0,
  });
  hWorld.addMachine(hVictim);
  // Advance until hammer enters SLAM
  for (let i = 0; i < 60 * 3; i++) {
    hammerArena.update(DT, [hVictim]);
    hWorld.step(DT);
    if (hVictim.hp < hVictim.maxHp) break;
  }
  assert.ok(hVictim.hp < hVictim.maxHp && hVictim.stunTimer > 0, 'Edge wall hammer slams, damages, and stuns victim');

  // Test Armored Pillar collision bounce
  const p0 = hammerArena.pillars[0];
  const pBot = new CombatMachine({
    id: 'v3',
    blueprint: makeBlueprint(),
    spawnPos: { x: p0.x - 1.5, y: p0.y },
    spawnAngle: 0,
  });
  pBot.body.vel = { x: 10, y: 0 };
  hWorld.addMachine(pBot);
  for (let i = 0; i < 30; i++) {
    hWorld.step(DT);
  }
  assert.ok(Vector2.dist(pBot.body.pos, p0) >= p0.radius * 0.9, 'Armored pillar blocks and bounces machine');
  console.log('[PASS] 13. Arena Obstacles (Center Saw Blade, Edge Wall Hammers, Armored Pillars)');
}

// 14. Dedicated Player 2 Blueprint Storage & Customization
{
  const save = StorageManager.load();
  assert.ok(save.blueprints.length >= 2, 'Default save includes both P1 and P2 blueprints');
  assert.ok(save.p2BlueprintId && save.p2BlueprintId !== save.activeBlueprintId, 'P2 has its own dedicated blueprint ID');
  const p2Bp = save.blueprints.find((b) => b.id === save.p2BlueprintId);
  assert.ok(p2Bp, 'P2 blueprint exists in save blueprints array');
  p2Bp.parts.weaponId = 'wpn_hammer';
  p2Bp.parts.weaponMods = ['mod_quick_valve', 'mod_armor_piercer'];
  const p2Specs = MachineAssembler.computeSpecs(p2Bp);
  assert.equal(p2Specs.isValid, true);
  assert.equal(p2Specs.weaponModGrams, 85);
  console.log('[PASS] 14. Dedicated Player 2 Custom Blueprint & Storage Persistence');
}

// 15. Post-KO Wrecked Machine Coast-Down Physics
{
  const arena = new Arena(ARENA_CONFIGS[0]);
  const world = new PhysicsWorld(arena);
  const wrecked = new CombatMachine({
    id: 'ko_bot',
    blueprint: makeBlueprint({ weaponId: 'wpn_hbar' }),
    spawnPos: { x: 8, y: 8 },
    spawnAngle: 0,
  });
  wrecked.alive = false;
  wrecked.hp = 0;
  wrecked.body.vel = { x: 8.5, y: 0 };
  wrecked.weapon.omega = 200;
  world.addMachine(wrecked);

  for (let i = 0; i < Math.round(2.4 / DT); i++) {
    world.step(DT);
  }
  assert.ok(Vector2.len(wrecked.body.vel) < 0.8, 'Wrecked machine coasts down nearly to a halt over 2.4s');
  assert.ok(wrecked.weapon.omega < 200, 'Wrecked machine spinner winds down');
  console.log('[PASS] 15. Post-KO Wrecked Machine Coast-Down & Spinner Spin-Down');
}

console.log('\nALL VERIFICATION TESTS PASSED!');
