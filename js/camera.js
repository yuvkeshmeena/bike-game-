/**
 * REAL BIKE SIMULATOR — Smoothly Damped Multi-Mode Camera Rig
 * Supports: Title Orbit, Garage 360° Drag Turntable, Chase, Far Chase, and Cockpit.
 */

import * as THREE from 'three';
import { TURN_CONFIG } from './config.js';

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3();

export function createCameraRig(camera, domElement) {
  let trauma = 0;
  let titleAngle = 0.65;
  let garageYaw = 0.72;
  let garagePitch = 0.22;
  let garageDist = 3.85;
  let isDragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let allowOrbit = false;
  let initialized = false;
  let smoothRoll = 0;

  function onPointerDown(e) {
    if (!allowOrbit) return;
    isDragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
  }

  function onPointerMove(e) {
    if (!allowOrbit || !isDragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    garageYaw -= dx * 0.0085;
    garagePitch = THREE.MathUtils.clamp(garagePitch + dy * 0.006, 0.06, 0.72);
  }

  function onPointerUp() {
    isDragging = false;
  }

  function onWheel(e) {
    if (!allowOrbit) return;
    garageDist = THREE.MathUtils.clamp(garageDist + e.deltaY * 0.0025, 2.75, 6.0);
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: true });

  function addTrauma(amount) {
    trauma = Math.min(1.0, trauma + amount);
  }

  function setAllowOrbit(enabled) {
    allowOrbit = !!enabled;
    if (!enabled) isDragging = false;
  }

  function update(dt, mode, bikeMode, bikeState, bike, roadCurve = null) {
    trauma = Math.max(0, trauma - dt * 2.1);
    const shake = trauma * trauma;
    const sx = (Math.random() - 0.5) * 0.22 * shake;
    const sy = (Math.random() - 0.5) * 0.16 * shake;

    const bx = bike.root.position.x;
    const bz = bike.root.position.z;
    const h = bikeState.heading || 0;
    const fullYaw = Number.isFinite(bikeState.worldYaw) ? bikeState.worldYaw : h;
    const fx = -Math.sin(h);
    const fz = -Math.cos(h);
    const rx = Math.cos(h);
    const rz = -Math.sin(h);
    // Bike nose direction (tracks full 360° yaw spins)
    const bfx = -Math.sin(fullYaw);
    const bfz = -Math.cos(fullYaw);
    const brx = Math.cos(fullYaw);
    const brz = -Math.sin(fullYaw);

    if (mode === 'title') {
      titleAngle += dt * 0.16;
      const rad = 4.35;
      const ang = 0.78 + Math.sin(titleAngle) * 0.38;
      const ox = Math.sin(ang) * rad - 0.9;
      const oz = -Math.cos(ang) * rad * 0.88;
      _targetPos.set(
        bx + rx * ox - fx * oz,
        1.38 + Math.sin(titleAngle * 0.6) * 0.14,
        bz + rz * ox - fz * oz
      );
      _targetLook.set(bx - rx * 0.65 - fx * 0.05, 0.88, bz - rz * 0.65 - fz * 0.05);
      camera.fov = THREE.MathUtils.damp(camera.fov, 44, 4, dt);
      camera.updateProjectionMatrix();
    } else if (mode === 'garage') {
      if (!isDragging) {
        garageYaw += dt * 0.12;
      }
      const horiz = Math.cos(garagePitch) * garageDist;
      const vert = Math.sin(garagePitch) * garageDist + 0.78;
      const yaw = garageYaw + h;
      _targetPos.set(bx + Math.sin(yaw) * horiz, vert, bz - Math.cos(yaw) * horiz);
      _targetLook.set(bx, 0.78, bz);
      camera.fov = THREE.MathUtils.damp(camera.fov, 42, 5, dt);
      camera.updateProjectionMatrix();
    } else {
      // Live Riding Modes — aligned to exact curved highway tangent (or bike nose on 360° spins!)
      const absSpeed = Math.abs(bikeState.speedMs || 0);
      const speedRatio = THREE.MathUtils.clamp(absSpeed / 83, 0, 1);
      const leanOffset = bikeState.leanAngle * -0.55;
      const kappa = bikeState.curvature || 0;
      const isRotated = Math.abs(bikeState.yawOffset || 0) > 0.28 || bikeState.isReversing || bikeState.isSpinning;

      // Sample look-ahead point along the curved spline when riding normally, or along bike nose when spinning
      const lookDist =
        bikeMode === 'front' ? 28 : bikeMode === 'cockpit' ? 22 : TURN_CONFIG.cameraLookAheadM;
      const aheadSample = !isRotated && roadCurve ? roadCurve.sampleAt(bikeState.s + lookDist) : null;
      const aheadX = aheadSample
        ? aheadSample.x + aheadSample.rx * (bikeState.x * 0.78)
        : bx + bfx * lookDist;
      const aheadZ = aheadSample
        ? aheadSample.z + aheadSample.rz * (bikeState.x * 0.78)
        : bz + bfz * lookDist;

      if (bikeMode === 'cockpit') {
        const latOff = Math.sin(bikeState.leanAngle) * -0.46;
        _targetPos.set(
          bx + brx * latOff + bfx * 0.12 + sx * 0.2,
          1.34 - bikeState.tuckRatio * 0.12 + bikeState.pitchAngle * 0.35 + sy * 0.3,
          bz + brz * latOff + bfz * 0.12
        );
        _targetLook.set(
          aheadX + brx * leanOffset * 1.1,
          1.08 + bikeState.pitchAngle * 2.2,
          aheadZ + brz * leanOffset * 1.1
        );
        const targetFov = 64 + speedRatio * 18;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
        camera.updateProjectionMatrix();
      } else if (bikeMode === 'front') {
        const latOff = Math.sin(bikeState.leanAngle) * -0.35;
        _targetPos.set(
          bx + brx * latOff + bfx * 0.88 + sx * 0.35,
          0.92 + bikeState.suspensionY * 0.7 + bikeState.pitchAngle * 0.25 + sy * 0.3,
          bz + brz * latOff + bfz * 0.88
        );
        _targetLook.set(
          aheadX + brx * leanOffset * 1.2,
          0.88 + bikeState.pitchAngle * 1.4,
          aheadZ + brz * leanOffset * 1.2
        );
        const targetFov = 68 + speedRatio * 20;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, dt);
        camera.updateProjectionMatrix();
      } else {
        // Third-Person Chase Camera — smoothly widens during 360° spin / reverse so bike stays framed
        const backDist = 4.45 + speedRatio * 0.78 + (bikeState.isBraking ? -0.36 : 0) + (isRotated ? 0.95 : 0);
        const latChase = isRotated ? 0 : leanOffset * 0.78 - kappa * speedRatio * 24;
        const cfx = isRotated ? fx : fx;
        const cfz = isRotated ? fz : fz;
        _targetPos.set(
          bx - cfx * backDist + rx * latChase + sx,
          2.02 + (isRotated ? 0.55 : 0) - bikeState.tuckRatio * 0.14 + bikeState.suspensionY * 0.3 + Math.min(0.28, Math.abs(kappa) * 14) + sy,
          bz - cfz * backDist + rz * latChase
        );
        _targetLook.set(
          isRotated ? bx + bfx * 1.4 : aheadX + rx * (leanOffset * 0.35),
          1.0 + bikeState.pitchAngle * 0.65,
          isRotated ? bz + bfz * 1.4 : aheadZ + rz * (leanOffset * 0.35)
        );
        const targetFov = 56 + speedRatio * 18;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
        camera.updateProjectionMatrix();
      }

      // Compute smooth horizon bank roll combining bike lean + road curvature!
      const rollFactor = bikeMode === 'cockpit' ? 0.28 : bikeMode === 'front' ? 0.22 : 0.11;
      const curveBank = kappa * speedRatio * 8.5 * TURN_CONFIG.cameraBankFactor;
      const targetRoll = THREE.MathUtils.clamp(bikeState.leanAngle * rollFactor + curveBank, -0.34, 0.34);
      smoothRoll = THREE.MathUtils.damp(smoothRoll, targetRoll, 7.5, dt);
    }

    if (!initialized) {
      camera.position.copy(_targetPos);
      _currentLook.copy(_targetLook);
      initialized = true;
    } else {
      const posLambda = mode === 'playing' ? (bikeMode === 'cockpit' || bikeMode === 'front' ? 14 : 9.2) : 6.5;
      const lookLambda = mode === 'playing' ? 12.5 : 7;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, posLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, posLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, posLambda, dt);
      _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _targetLook.x, lookLambda, dt);
      _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _targetLook.y, lookLambda, dt);
      _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _targetLook.z, lookLambda, dt);
    }

    camera.lookAt(_currentLook);

    if (mode === 'playing') {
      camera.rotation.z += smoothRoll;
    } else {
      smoothRoll = THREE.MathUtils.damp(smoothRoll, 0, 6, dt);
    }
  }

  return {
    addTrauma,
    setAllowOrbit,
    update,
    dispose() {
      domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
    },
  };
}
