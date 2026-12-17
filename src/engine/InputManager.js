/**
 * Unified Keyboard + Mouse + HTML5 Gamepad API InputManager.
 * Handles standard and DirectInput (non-standard) controllers with strict POV hat
 * validation, rest-pinned axis filtering, and configurable 1P/2P pad routing.
 */
export class InputManager {
  constructor(targetElement = window, actions = {}) {
    this.keys = new Set();
    this.mouseDown = false;
    this.p1ToggleQueued = false;
    this.p2ToggleQueued = false;
    this.touchHeld = new Set();
    this.touchAnalog = { throttle: 0, steer: 0 };
    this.prevPadToggle = new Map();
    this.prevPadPause = new Map();
    this.padRestState = new Map();
    this.singlePadTarget = 'P1';
    this.gamepadEnabled = true;
    this.targetElement = targetElement;
    this.actions = actions;

    this.onKeyDown = (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (typeof document !== 'undefined' && document.getElementById('screen-arena')?.classList.contains('active')) {
          e.preventDefault();
        }
      }
      if (!e.repeat) {
        if (e.code === 'ShiftLeft' || e.code === 'KeyQ') {
          this.p1ToggleQueued = true;
        } else if (e.code === 'ShiftRight' || e.code === 'Period') {
          this.p2ToggleQueued = true;
        } else if (e.code === 'Escape' || e.code === 'KeyP') {
          this.actions.onTogglePause?.();
        } else if (e.code === 'KeyM') {
          this.actions.onToggleMute?.();
        } else if (e.code === 'KeyR') {
          this.actions.onTestReset?.();
        }
      }
      this.keys.add(e.code);
    };

    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this.onMouseDown = (e) => {
      if (e.button === 0) this.mouseDown = true;
    };

    this.onMouseUp = () => {
      this.mouseDown = false;
    };

    this.onBlur = () => {
      this.keys.clear();
      this.touchHeld.clear();
      this.touchAnalog.throttle = 0;
      this.touchAnalog.steer = 0;
      this.mouseDown = false;
    };

    this.onGamepadChanged = (e) => {
      if (e?.gamepad) {
        this.padRestState.delete(e.gamepad.index);
      }
      this.actions.onGamepadChange?.(this.getConnectedGamepads());
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
      window.addEventListener('mouseup', this.onMouseUp);
      window.addEventListener('gamepadconnected', this.onGamepadChanged);
      window.addEventListener('gamepaddisconnected', this.onGamepadChanged);
    }
    if (targetElement?.addEventListener) {
      targetElement.addEventListener('mousedown', this.onMouseDown);
    }
  }

  setSinglePadTarget(target) {
    this.singlePadTarget = target === 'P2' ? 'P2' : 'P1';
  }

  setTouchControl(action, pressed) {
    if (pressed) {
      if (action === 'spin' && !this.touchHeld.has('spin')) {
        this.p1ToggleQueued = true;
      }
      this.touchHeld.add(action);
    } else {
      this.touchHeld.delete(action);
    }
  }

  setTouchAnalog(steer, throttle) {
    this.touchAnalog.steer = Math.max(-1, Math.min(1, Number.isFinite(steer) ? steer : 0));
    this.touchAnalog.throttle = Math.max(-1, Math.min(1, Number.isFinite(throttle) ? throttle : 0));
  }

  getConnectedGamepads() {
    if (!this.gamepadEnabled) return [];
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    const raw = navigator.getGamepads();
    const list = [];
    for (let i = 0; i < raw.length; i++) {
      const pad = raw[i];
      if (pad && pad.connected) list.push(pad);
    }
    return list;
  }

  applyDeadzone(val, dz = 0.22) {
    if (!Number.isFinite(val) || Math.abs(val) < dz) return 0;
    const sign = Math.sign(val);
    return (sign * (Math.abs(val) - dz)) / (1 - dz);
  }

  readBtnPressed(btn) {
    if (!btn) return false;
    return Boolean(btn.pressed || (typeof btn.value === 'number' && btn.value > 0.5));
  }

  readBtnValue(btn) {
    if (!btn) return 0;
    if (typeof btn.value === 'number' && Number.isFinite(btn.value) && btn.value > 0) {
      return btn.value;
    }
    return btn.pressed ? 1 : 0;
  }

  /**
   * Tracks initial rest values so pinned sliders/triggers (±1.0) or unmoved
   * POV axes on non-standard controllers cannot spin the robot on connect.
   */
  ensureRestState(pad) {
    let state = this.padRestState.get(pad.index);
    if (!state) {
      const axes = pad.axes || [];
      state = {
        initX: axes[0] || 0,
        initY: axes[1] || 0,
        initPov: axes.length > 9 ? axes[9] : null,
        xUnlocked: Math.abs(axes[0] || 0) < 0.85,
        yUnlocked: Math.abs(axes[1] || 0) < 0.85,
        povUnlocked: false,
      };
      this.padRestState.set(pad.index, state);
    }
    return state;
  }

  /**
   * Decodes Windows DirectInput POV Hat Switch (axes[9]) when mapping !== 'standard'.
   * Chromium encodes 8 directions at exact steps (-1, -5/7, -3/7, -1/7, 1/7, 3/7, 5/7, 1).
   * Neutral is ~3.2857 (and 0.0 is NOT a valid POV direction).
   */
  readPovHat(axes, restState) {
    if (!axes || axes.length <= 9) return { x: 0, y: 0 };
    const pov = axes[9];
    if (!Number.isFinite(pov) || pov < -1.05 || pov > 1.05) return { x: 0, y: 0 };

    if (!restState.povUnlocked) {
      if (Math.abs(pov - restState.initPov) > 0.05) {
        restState.povUnlocked = true;
      } else {
        return { x: 0, y: 0 };
      }
    }

    const dirs = [
      { v: -1.0, x: 0, y: 1 },
      { v: -5 / 7, x: 1, y: 1 },
      { v: -3 / 7, x: 1, y: 0 },
      { v: -1 / 7, x: 1, y: -1 },
      { v: 1 / 7, x: 0, y: -1 },
      { v: 3 / 7, x: -1, y: -1 },
      { v: 5 / 7, x: -1, y: 0 },
      { v: 1.0, x: -1, y: 1 },
    ];
    let best = dirs[0];
    let minDiff = Infinity;
    for (const d of dirs) {
      const diff = Math.abs(pov - d.v);
      if (diff < minDiff) {
        minDiff = diff;
        best = d;
      }
    }
    // Tight tolerance (0.055) guarantees 0.0 or arbitrary slider values never trigger false steer
    return minDiff < 0.055 ? { x: best.x, y: best.y } : { x: 0, y: 0 };
  }

  pollPauseFromGamepads() {
    const pads = this.getConnectedGamepads();
    for (const pad of pads) {
      const startPressed = this.readBtnPressed(pad.buttons?.[9]);
      const wasPressed = Boolean(this.prevPadPause.get(pad.index));
      this.prevPadPause.set(pad.index, startPressed);
      if (startPressed && !wasPressed) {
        this.actions.onTogglePause?.();
      }
    }
  }

  readGamepad(pad) {
    if (!pad) return { throttle: 0, steer: 0, firePressed: false, weaponTogglePressed: false, hasActivity: false };

    const axes = pad.axes || [];
    const btns = pad.buttons || [];
    const isStandard = pad.mapping === 'standard';
    const rest = this.ensureRestState(pad);

    const rawX = axes[0] || 0;
    const rawY = axes[1] || 0;
    if (!rest.xUnlocked && Math.abs(rawX - rest.initX) > 0.20) rest.xUnlocked = true;
    if (!rest.yUnlocked && Math.abs(rawY - rest.initY) > 0.20) rest.yUnlocked = true;

    const stickX = rest.xUnlocked ? this.applyDeadzone(rawX) : 0;
    const stickY = rest.yUnlocked ? this.applyDeadzone(-rawY) : 0;

    const dpadLeft = this.readBtnPressed(btns[14]) ? -1 : 0;
    const dpadRight = this.readBtnPressed(btns[15]) ? 1 : 0;
    const dpadUp = this.readBtnPressed(btns[12]) ? 1 : 0;
    const dpadDown = this.readBtnPressed(btns[13]) ? -1 : 0;
    const pov = !isStandard ? this.readPovHat(axes, rest) : { x: 0, y: 0 };

    const rt = this.readBtnValue(btns[7]);
    const lt = this.readBtnValue(btns[6]);
    const triggerThrottle = rt > 0.12 || lt > 0.12 ? rt - lt : 0;

    const throttle = Math.max(-1, Math.min(1, triggerThrottle + stickY + dpadUp + dpadDown + pov.y));
    const steer = Math.max(-1, Math.min(1, stickX + dpadLeft + dpadRight + pov.x));
    const firePressed = this.readBtnPressed(btns[0]) || this.readBtnPressed(btns[5]);

    const toggleDown = this.readBtnPressed(btns[2]) || this.readBtnPressed(btns[3]);
    const wasDown = Boolean(this.prevPadToggle.get(pad.index));
    this.prevPadToggle.set(pad.index, toggleDown);
    const weaponTogglePressed = toggleDown && !wasDown;

    const hasActivity =
      Math.abs(throttle) > 0.05 ||
      Math.abs(steer) > 0.05 ||
      firePressed ||
      toggleDown;

    return {
      throttle,
      steer,
      firePressed,
      weaponTogglePressed,
      hasActivity,
    };
  }

  mergeInputs(a, b) {
    return {
      throttle: Math.abs(b.throttle) > Math.abs(a.throttle) ? b.throttle : a.throttle,
      steer: Math.abs(b.steer) > Math.abs(a.steer) ? b.steer : a.steer,
      firePressed: a.firePressed || b.firePressed,
      weaponTogglePressed: a.weaponTogglePressed || b.weaponTogglePressed,
    };
  }

  sampleMachineInput(allowArrowsFallback = true) {
    let throttle = 0;
    let steer = 0;

    if (this.keys.has('KeyW') || this.touchHeld.has('fwd') || (allowArrowsFallback && this.keys.has('ArrowUp'))) throttle += 1;
    if (this.keys.has('KeyS') || this.touchHeld.has('rev') || (allowArrowsFallback && this.keys.has('ArrowDown'))) throttle -= 1;
    if (this.keys.has('KeyD') || this.touchHeld.has('right') || (allowArrowsFallback && this.keys.has('ArrowRight'))) steer += 1;
    if (this.keys.has('KeyA') || this.touchHeld.has('left') || (allowArrowsFallback && this.keys.has('ArrowLeft'))) steer -= 1;

    if (Math.abs(this.touchAnalog.throttle) > Math.abs(throttle)) {
      throttle = this.touchAnalog.throttle;
    }
    if (Math.abs(this.touchAnalog.steer) > Math.abs(steer)) {
      steer = this.touchAnalog.steer;
    }

    const firePressed =
      this.keys.has('Space') ||
      this.keys.has('KeyF') ||
      this.touchHeld.has('fire') ||
      (allowArrowsFallback && this.mouseDown);

    let weaponTogglePressed = this.p1ToggleQueued;
    this.p1ToggleQueued = false;
    if (allowArrowsFallback && this.p2ToggleQueued) {
      weaponTogglePressed = true;
      this.p2ToggleQueued = false;
    }

    let combined = { throttle, steer, firePressed, weaponTogglePressed };
    const pads = this.getConnectedGamepads();
    if (pads.length === 0) return combined;

    if (allowArrowsFallback) {
      for (const pad of pads) {
        combined = this.mergeInputs(combined, this.readGamepad(pad));
      }
      return combined;
    }

    // In Local 2P: singlePadTarget === 'P1' puts Pad[0] on P1 (and Pad[1] on P2); 'P2' puts Pad[0] on P2 (and Pad[1] on P1)
    const padForP1 = this.singlePadTarget === 'P1' ? pads[0] : pads.length >= 2 ? pads[1] : null;
    if (padForP1) {
      combined = this.mergeInputs(combined, this.readGamepad(padForP1));
    }
    return combined;
  }

  samplePlayer2Input() {
    let throttle = 0;
    let steer = 0;

    if (this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('ArrowLeft')) steer -= 1;

    const firePressed =
      this.keys.has('Enter') ||
      this.keys.has('Slash') ||
      this.keys.has('Numpad0');

    const weaponTogglePressed = this.p2ToggleQueued;
    this.p2ToggleQueued = false;

    const kb = { throttle, steer, firePressed, weaponTogglePressed };
    const pads = this.getConnectedGamepads();
    const padForP2 = this.singlePadTarget === 'P2' ? pads[0] : pads.length >= 2 ? pads[1] : null;
    if (padForP2) {
      return this.mergeInputs(kb, this.readGamepad(padForP2));
    }
    return kb;
  }

  destroy() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
      window.removeEventListener('mouseup', this.onMouseUp);
      window.removeEventListener('gamepadconnected', this.onGamepadChanged);
      window.removeEventListener('gamepaddisconnected', this.onGamepadChanged);
    }
    if (this.targetElement?.removeEventListener) {
      this.targetElement.removeEventListener('mousedown', this.onMouseDown);
    }
  }
}
