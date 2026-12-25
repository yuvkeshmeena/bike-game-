/**
 * REAL BIKE SIMULATOR — Pooled Zero-GC Particle System
 * Handles exhaust pops, high-speed wind streaks, and guardrail scrape sparks.
 */

import * as THREE from 'three';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

export function createParticleSystem(scene) {
  // 1. Sparks pool (guardrail / crash)
  const sparkCount = 48;
  const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.22);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparkMesh.frustumCulled = false;
  scene.add(sparkMesh);

  const sparks = Array.from({ length: sparkCount }, () => ({
    active: false,
    life: 0,
    maxLife: 0.4,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  }));
  let sparkCursor = 0;

  // 2. High-speed Wind Streak lines
  const windCount = 26;
  const windGeo = new THREE.BoxGeometry(0.03, 0.03, 3.8);
  const windMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const windMesh = new THREE.InstancedMesh(windGeo, windMat, windCount);
  windMesh.frustumCulled = false;
  scene.add(windMesh);

  const winds = Array.from({ length: windCount }, (_, i) => ({
    x: (Math.random() - 0.5) * 18,
    y: 0.8 + Math.random() * 5.2,
    zOff: -Math.random() * 90,
    speedMul: 0.9 + (i % 5) * 0.12,
  }));

  function spawnSparkBurst(x, y, z, count = 12, speedZ = 0) {
    for (let i = 0; i < count; i++) {
      const s = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % sparkCount;
      s.active = true;
      s.life = 0;
      s.maxLife = 0.25 + Math.random() * 0.28;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = (Math.random() - 0.5) * 10;
      s.vy = 2.0 + Math.random() * 5.5;
      s.vz = -speedZ * 0.35 + (Math.random() - 0.5) * 6;
    }
  }

  const _yAxis = new THREE.Vector3(0, 1, 0);

  function update(dt, playerX, playerZ, speedMs, active, heading = 0) {
    // Sparks
    for (let i = 0; i < sparkCount; i++) {
      const s = sparks[i];
      if (!s.active) {
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
        _quat.identity();
      } else {
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          _scale.set(0, 0, 0);
          _pos.set(0, -100, 0);
        } else {
          s.vy -= 18 * dt;
          s.x += s.vx * dt;
          s.y = Math.max(0.05, s.y + s.vy * dt);
          s.z += s.vz * dt;
          const k = 1 - s.life / s.maxLife;
          _pos.set(s.x, s.y, s.z);
          _quat.identity();
          _scale.set(k, k, k);
        }
      }
      _mat4.compose(_pos, _quat, _scale);
      sparkMesh.setMatrixAt(i, _mat4);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;

    // Wind streaks appear smoothly above 130 km/h (~34 m/s) aligned to curved bike heading
    const windAlpha = active ? THREE.MathUtils.clamp((speedMs - 34) / 42, 0, 1) : 0;
    windMat.opacity = windAlpha * 0.32;
    const fx = -Math.sin(heading);
    const fz = -Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = -Math.sin(heading);
    _quat.setFromAxisAngle(_yAxis, heading);

    for (let i = 0; i < windCount; i++) {
      const w = winds[i];
      if (windAlpha <= 0.01) {
        _scale.set(0, 0, 0);
        _pos.set(0, -100, 0);
      } else {
        w.zOff += speedMs * w.speedMul * dt;
        if (w.zOff > 8) {
          w.zOff = -85 - Math.random() * 25;
          w.x = (Math.random() - 0.5) * 16;
          w.y = 0.7 + Math.random() * 4.8;
        }
        _pos.set(playerX + rx * w.x - fx * w.zOff, w.y, playerZ + rz * w.x - fz * w.zOff);
        _scale.set(1, 1, 0.8 + windAlpha * 1.6);
      }
      _mat4.compose(_pos, _quat, _scale);
      windMesh.setMatrixAt(i, _mat4);
    }
    windMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    spawnSparkBurst,
    update,
  };
}
