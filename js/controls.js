/**
 * REAL BIKE SIMULATOR — Modular Input Controller (Separated from Movement Physics)
 *
 * Maps keyboard keys and on-screen touch/mouse buttons to semantic actions:
 *   - race      (alias: throttle) — Hold to accelerate forward
 *   - brake                        — Hold to decelerate quickly
 *   - reverse                      — Hold to move backward up to maxReverseSpeedMs
 *   - left / right                 — Steer laterally or spin 360° continuously on yaw
 *   - handbrake                    — Strong drift/stop brake (also enables 360° spin)
 *   - freeSpin                     — Toggle continuous 360° yaw rotation mode
 *   - tuck / sharpTurn / horn      — Existing bike simulator actions
 *
 * All key bindings can be remapped at runtime via `remap(action, codes)`.
 */

import { BIKE_CONTROLLER_CONFIG } from './config.js';

export function createBikeInputController(customBindings = null) {
  const bindings = {};
  const defaults = BIKE_CONTROLLER_CONFIG.keyBindings;
  for (const action of Object.keys(defaults)) {
    bindings[action] = Array.isArray(customBindings && customBindings[action])
      ? [...customBindings[action]]
      : [...defaults[action]];
  }

  const kbState = {
    race: false,
    brake: false,
    reverse: false,
    left: false,
    right: false,
    handbrake: false,
    tuck: false,
    sharpTurn: false,
    horn: false,
    fire: false,
  };

  // Multi-pointer map: pointerId -> { action, el, pointerType }
  const activePointers = new Map();

  // Unified snapshot read by physics each frame
  const state = {
    race: false,
    throttle: false, // Back-compat alias of race
    brake: false,
    reverse: false,
    left: false,
    right: false,
    handbrake: false,
    tuck: false,
    sharpTurn: false,
    horn: false,
    fire: false,
    freeSpinMode: false, // Toggleable continuous 360° yaw spin mode
  };

  const listeners = new Map();
  let preventDefaultPredicate = () => false;
  let ignoreKeyboardPredicate = () => false;

  function emit(eventName, payload) {
    const arr = listeners.get(eventName);
    if (!arr) return;
    for (const fn of arr) fn(payload);
  }

  function syncState() {
    const heldTouch = (action) => {
      for (const entry of activePointers.values()) {
        if (entry.action === action) return true;
      }
      return false;
    };

    state.race = kbState.race || heldTouch('race');
    state.throttle = state.race;
    state.brake = kbState.brake || heldTouch('brake');
    state.reverse = kbState.reverse || heldTouch('reverse');
    state.left = kbState.left || heldTouch('left');
    state.right = kbState.right || heldTouch('right');
    state.handbrake = kbState.handbrake || heldTouch('handbrake');
    state.tuck = kbState.tuck || heldTouch('tuck');
    state.sharpTurn = kbState.sharpTurn || heldTouch('sharpTurn');
    state.horn = kbState.horn || heldTouch('horn');
    state.fire = kbState.fire || heldTouch('fire');
  }

  function findActionsForCode(code) {
    const matched = [];
    for (const action of Object.keys(bindings)) {
      if (bindings[action].includes(code)) matched.push(action);
    }
    return matched;
  }

  function onKeyDown(e) {
    const code = e.code;
    if (ignoreKeyboardPredicate(e)) return;

    if (
      preventDefaultPredicate(e) &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }

    const actions = findActionsForCode(code);
    for (const action of actions) {
      if (action in kbState) {
        kbState[action] = true;
        if (action === 'horn') emit('hornPressed');
      } else if (!e.repeat) {
        emit('command', { action, code });
      }
    }
    syncState();
  }

  function onKeyUp(e) {
    const actions = findActionsForCode(e.code);
    for (const action of actions) {
      if (action in kbState) {
        kbState[action] = false;
      }
    }
    syncState();
  }

  function releasePointer(pointerId) {
    const entry = activePointers.get(pointerId);
    if (!entry) return;
    activePointers.delete(pointerId);
    let stillPressed = false;
    for (const other of activePointers.values()) {
      if (other.el === entry.el) {
        stillPressed = true;
        break;
      }
    }
    if (!stillPressed && entry.el) {
      entry.el.classList.remove('pressed');
    }
    syncState();
  }

  function releaseAllPointers() {
    if (activePointers.size === 0) return;
    for (const entry of activePointers.values()) {
      if (entry.el) entry.el.classList.remove('pressed');
    }
    activePointers.clear();
    syncState();
  }

  function releaseAll() {
    for (const key of Object.keys(kbState)) kbState[key] = false;
    releaseAllPointers();
    syncState();
  }

  function onWindowMouseUp() {
    for (const [id, entry] of activePointers) {
      if (entry.pointerType === 'mouse') releasePointer(id);
    }
  }

  function onWindowTouchEnd(e) {
    if (e.touches && e.touches.length === 0) releaseAllPointers();
  }

  function onWindowBlur() {
    releaseAll();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerup', (e) => releasePointer(e.pointerId));
  window.addEventListener('pointercancel', (e) => releasePointer(e.pointerId));
  window.addEventListener('mouseup', onWindowMouseUp);
  window.addEventListener('touchend', onWindowTouchEnd);
  window.addEventListener('touchcancel', releaseAllPointers);
  window.addEventListener('blur', onWindowBlur);

  function bindButton(el, action, onPress = null) {
    if (!el) return;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('selectstart', (e) => e.preventDefault());
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      if (onPress) onPress();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Fallback relies on window pointer/mouse/touch release listeners
      }
      activePointers.set(e.pointerId, { action, el, pointerType: e.pointerType });
      el.classList.add('pressed');
      syncState();
    });
    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      releasePointer(e.pointerId);
    });
    el.addEventListener('pointercancel', (e) => {
      e.preventDefault();
      releasePointer(e.pointerId);
    });
  }

  function remap(action, codes) {
    if (!Array.isArray(codes)) return;
    bindings[action] = [...codes];
  }

  function getBindings() {
    const out = {};
    for (const k of Object.keys(bindings)) out[k] = [...bindings[k]];
    return out;
  }

  function setFreeSpinMode(enabled) {
    state.freeSpinMode = Boolean(enabled);
    emit('freeSpinChanged', state.freeSpinMode);
    return state.freeSpinMode;
  }

  function toggleFreeSpinMode() {
    return setFreeSpinMode(!state.freeSpinMode);
  }

  function on(eventName, fn) {
    if (!listeners.has(eventName)) listeners.set(eventName, []);
    listeners.get(eventName).push(fn);
  }

  return {
    state,
    bindings,
    bindButton,
    remap,
    getBindings,
    releaseAll,
    releaseAllPointers,
    setFreeSpinMode,
    toggleFreeSpinMode,
    setPreventDefaultPredicate(fn) {
      preventDefaultPredicate = fn;
    },
    setIgnoreKeyboardPredicate(fn) {
      ignoreKeyboardPredicate = fn;
    },
    on,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', releaseAllPointers);
      window.removeEventListener('blur', onWindowBlur);
    },
  };
}
