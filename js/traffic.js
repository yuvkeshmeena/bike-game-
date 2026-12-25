/**
 * REAL BIKE SIMULATOR — AI Highway Traffic & Safe-Spacing System
 * Spawns multi-part cars (sedans, SUVs), transit buses, and heavy freight trucks.
 * Features lane-based car-following AI with safe spacing, dynamic brake lights,
 * near-miss scoring, and directional side-swipe vs head-on collision response.
 */

import * as THREE from 'three';
import { ROAD_CONFIG } from './config.js';

const CAR_COLORS = [
  0xd6dbe2, 0x262c36, 0x1e3a5f, 0x8b1e24, 0x4b5563, 0xc29356, 0x2e5347, 0xeef2f6,
];

const BUS_COLORS = [0x1d4ed8, 0xeab308, 0x0f766e, 0xe2e8f0];
const TRUCK_CAB_COLORS = [0x991b1b, 0x1e3a8a, 0x374151, 0xd97706];

function createVehicleMesh(type, colorHex, textures) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: type === 'truck' ? 0.25 : 0.45,
    roughness: type === 'truck' ? 0.5 : 0.28,
    clearcoat: type === 'truck' ? 0.35 : 0.85,
    clearcoatRoughness: 0.14,
  });

  const trailerMat = new THREE.MeshStandardMaterial({
    color: 0xe5e9f0,
    roughness: 0.62,
    metalness: 0.14,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x131d2b,
    roughness: 0.12,
    metalness: 0.82,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.9,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xbac2cc,
    metalness: 0.85,
    roughness: 0.25,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d1,
    emissiveIntensity: 1.8,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x990000,
    emissive: 0xff2222,
    emissiveIntensity: 1.6,
  });

  const amberMarkerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  let dims;
  const wheels = [];

  function addWheel(x, r, z, width = 0.26) {
    const wg = new THREE.Group();
    const wGeo = new THREE.CylinderGeometry(r, r, width, 14);
    wGeo.rotateZ(Math.PI / 2);
    const hGeo = new THREE.CylinderGeometry(r * 0.55, r * 0.55, width + 0.02, 10);
    hGeo.rotateZ(Math.PI / 2);
    wg.position.set(x, r, z);
    wg.add(new THREE.Mesh(wGeo, tireMat), new THREE.Mesh(hGeo, rimMat));
    g.add(wg);
    wheels.push(wg);
  }

  if (type === 'bus') {
    dims = { w: 2.52, h: 2.85, len: 10.6, wheelR: 0.46 };

    // Main bus body shell
    const body = new THREE.Mesh(new THREE.BoxGeometry(dims.w, 2.55, dims.len), bodyMat);
    body.position.y = dims.wheelR + 1.32;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Panoramic tinted side window ribbon
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(dims.w + 0.04, 0.96, dims.len - 1.1), glassMat);
    winBand.position.set(0, dims.wheelR + 1.82, 0.08);
    g.add(winBand);

    // Front panoramic windshield & destination LED strip
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(dims.w - 0.16, 1.35, 0.1), glassMat);
    frontWin.position.set(0, dims.wheelR + 1.72, -dims.len * 0.5 - 0.02);
    g.add(frontWin);

    const destBoard = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 0.08), amberMarkerMat);
    destBoard.position.set(0, dims.wheelR + 2.48, -dims.len * 0.5 - 0.04);
    g.add(destBoard);

    // Roof AC condenser pods
    for (const az of [-2.2, 1.6]) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.28, 1.9), trailerMat);
      ac.position.set(0, dims.wheelR + 2.72, az);
      g.add(ac);
    }

    // 3 axles (front steer + twin rear drive/tag)
    for (const sx of [-1, 1]) {
      addWheel(sx * (dims.w * 0.48), dims.wheelR, -3.5, 0.3);
      addWheel(sx * (dims.w * 0.48), dims.wheelR, 2.6, 0.3);
      addWheel(sx * (dims.w * 0.48), dims.wheelR, 3.85, 0.3);
    }
  } else if (type === 'truck') {
    dims = { w: 2.55, h: 3.35, len: 11.4, wheelR: 0.48 };

    // Tractor cab at front (-Z)
    const cabLen = 2.6;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.94, 2.15, cabLen), bodyMat);
    cab.position.set(0, dims.wheelR + 1.15, -dims.len * 0.5 + cabLen * 0.5);
    cab.castShadow = true;
    cab.receiveShadow = true;
    g.add(cab);

    // Aero roof fairing on cab
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.9, 0.72, 1.4), bodyMat);
    fairing.position.set(0, dims.wheelR + 2.55, -dims.len * 0.5 + 1.75);
    fairing.rotation.x = 0.22;
    g.add(fairing);

    // Cab windshield
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.84, 0.88, 0.1), glassMat);
    cabWin.position.set(0, dims.wheelR + 1.62, -dims.len * 0.5 - 0.02);
    g.add(cabWin);

    // Chassis rails connecting cab to trailer
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.32, dims.len - 0.8),
      new THREE.MeshStandardMaterial({ color: 0x22262e, roughness: 0.7 })
    );
    frame.position.set(0, dims.wheelR + 0.32, 0.2);
    g.add(frame);

    // Large rectangular freight box trailer
    const trLen = 8.1;
    const trailer = new THREE.Mesh(new THREE.BoxGeometry(dims.w, 2.75, trLen), trailerMat);
    trailer.position.set(0, dims.wheelR + 1.85, dims.len * 0.5 - trLen * 0.5);
    trailer.castShadow = true;
    trailer.receiveShadow = true;
    g.add(trailer);

    // Reflective amber side marker lights along trailer edge
    for (const s of [-1, 1]) {
      for (let mz = -1.2; mz <= 4.8; mz += 2.0) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.22), amberMarkerMat);
        m.position.set(s * (dims.w * 0.5 + 0.02), dims.wheelR + 0.58, mz);
        g.add(m);
      }
    }

    // Multi-axle wheels
    for (const sx of [-1, 1]) {
      addWheel(sx * (dims.w * 0.48), dims.wheelR, -4.4, 0.32);
      addWheel(sx * (dims.w * 0.48), dims.wheelR, -2.1, 0.32);
      addWheel(sx * (dims.w * 0.48), dims.wheelR, 3.3, 0.32);
      addWheel(sx * (dims.w * 0.48), dims.wheelR, 4.55, 0.32);
    }
  } else {
    // Sedan or SUV
    const isSuv = type === 'suv';
    dims = isSuv
      ? { w: 1.98, h: 1.55, len: 4.65, bodyH: 0.82, cabH: 0.68, cabLen: 2.85, cabZ: 0.25, wheelR: 0.36 }
      : { w: 1.88, h: 1.25, len: 4.45, bodyH: 0.62, cabH: 0.56, cabLen: 2.15, cabZ: 0.18, wheelR: 0.32 };

    const lower = new THREE.Mesh(new THREE.BoxGeometry(dims.w, dims.bodyH, dims.len), bodyMat);
    lower.position.y = dims.wheelR + dims.bodyH * 0.42;
    lower.castShadow = true;
    lower.receiveShadow = true;
    g.add(lower);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.88, dims.cabH, dims.cabLen), glassMat);
    cabin.position.set(0, dims.wheelR + dims.bodyH * 0.82 + dims.cabH * 0.42, dims.cabZ);
    cabin.castShadow = true;
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.84, 0.08, dims.cabLen * 0.88), bodyMat);
    roof.position.set(0, dims.wheelR + dims.bodyH * 0.82 + dims.cabH * 0.84, dims.cabZ);
    g.add(roof);

    const wheelZ = dims.len * 0.31;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addWheel(sx * (dims.w * 0.47), dims.wheelR, sz * wheelZ, 0.24);
      }
    }
  }

  // Grounded soft contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.w + 0.65, dims.len + 0.9),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);

  // Headlights (-Z) & Taillights (+Z)
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.08), headlightMat);
    hl.position.set(s * (dims.w * 0.34), dims.wheelR + 0.52, -dims.len * 0.5 - 0.02);
    g.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.08), taillightMat);
    tl.position.set(s * (dims.w * 0.34), dims.wheelR + 0.56, dims.len * 0.5 + 0.02);
    g.add(tl);
  }

  return {
    mesh: g,
    wheels,
    type,
    halfW: dims.w * 0.5,
    halfLen: dims.len * 0.5,
    wheelR: dims.wheelR,
    headlightMat,
    taillightMat,
  };
}

export function createTrafficSystem(scene, textures, roadCurve = null) {
  const laneCenters = ROAD_CONFIG.allLaneCenters;
  const maxPool = 20;
  const vehicles = [];
  let activeCount = 16;
  let baseLightBoost = 1.2;

  // Deterministic varied fleet of sedans, SUVs, buses, and freight trucks
  const fleetTypes = [
    'sedan', 'suv', 'bus', 'sedan', 'truck',
    'sedan', 'suv', 'sedan', 'truck', 'sedan',
    'bus', 'suv', 'sedan', 'sedan', 'truck',
    'sedan', 'suv', 'sedan', 'bus', 'sedan',
  ];

  function baseSpeedFor(type, isOncoming) {
    const dir = isOncoming ? -1 : 1;
    if (type === 'truck') return dir * (13 + Math.random() * 5.5);
    if (type === 'bus') return dir * (14 + Math.random() * 5.5);
    if (type === 'suv') return dir * (18 + Math.random() * 8.0);
    return dir * (20 + Math.random() * 10.0);
  }

  function applyVehiclePose(v) {
    if (roadCurve) {
      const sm = roadCurve.sampleAt(v.s);
      v.mesh.position.set(sm.x + sm.rx * v.d, 0, sm.z + sm.rz * v.d);
      v.mesh.rotation.y = sm.heading + (v.isOncoming ? Math.PI : 0);
      return sm;
    }
    v.mesh.position.set(v.d, 0, -v.s);
    v.mesh.rotation.y = v.isOncoming ? Math.PI : 0;
    return null;
  }

  const halfLanes = laneCenters.length / 2; // 4 oncoming (0..3), 4 forward (4..7)

  for (let i = 0; i < maxPool; i++) {
    const type = fleetTypes[i % fleetTypes.length];
    const color =
      type === 'bus'
        ? BUS_COLORS[i % BUS_COLORS.length]
        : type === 'truck'
        ? TRUCK_CAB_COLORS[i % TRUCK_CAB_COLORS.length]
        : CAR_COLORS[i % CAR_COLORS.length];

    const v = createVehicleMesh(type, color, textures);
    v.laneIndex =
      type === 'bus' || type === 'truck'
        ? i % 2 === 0 ? laneCenters.length - 1 : 0
        : i % laneCenters.length;
    v.isOncoming = v.laneIndex < halfLanes;
    v.d = laneCenters[v.laneIndex];
    v.s = 80;
    v.cruiseSpeedMs = baseSpeedFor(type, v.isOncoming);
    v.speedMs = v.cruiseSpeedMs;
    v.nearMissed = false;
    v.swipeCooldown = 0;
    applyVehiclePose(v);
    scene.add(v.mesh);
    vehicles.push(v);
  }

  function hasClearSpawn(laneIdx, candidateS, halfLen, skipIdx) {
    for (let j = 0; j < activeCount; j++) {
      if (j === skipIdx) continue;
      const other = vehicles[j];
      if (other.laneIndex !== laneIdx) continue;
      const minGap = halfLen + other.halfLen + 14;
      if (Math.abs(other.s - candidateS) < minGap) {
        return false;
      }
    }
    return true;
  }

  function resetAround(playerZ) {
    const playerS = -playerZ;
    const laneCursors = laneCenters.map((_, idx) => 75 + (idx % 4) * 28 + (idx >= halfLanes ? 18 : 0));
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      v.mesh.visible = i < activeCount;
      v.laneIndex =
        v.type === 'bus' || v.type === 'truck'
          ? i % 2 === 0 ? laneCenters.length - 1 : 0
          : i % laneCenters.length;
      v.isOncoming = v.laneIndex < halfLanes;
      v.d = laneCenters[v.laneIndex];
      v.cruiseSpeedMs = baseSpeedFor(v.type, v.isOncoming);
      v.speedMs = v.cruiseSpeedMs;
      v.nearMissed = false;
      v.swipeCooldown = 0;

      v.s = playerS + laneCursors[v.laneIndex];
      applyVehiclePose(v);
      laneCursors[v.laneIndex] += v.halfLen * 2 + 34 + Math.random() * 26;
    }
  }

  function setQuality(quality) {
    activeCount = quality === 'low' ? 9 : quality === 'medium' ? 14 : 20;
    for (let i = 0; i < vehicles.length; i++) {
      vehicles[i].mesh.visible = i < activeCount;
    }
  }

  function setLightBoost(headlightIntensity) {
    baseLightBoost = headlightIntensity;
    for (let i = 0; i < vehicles.length; i++) {
      vehicles[i].headlightMat.emissiveIntensity = 1.1 + headlightIntensity * 0.85;
      vehicles[i].taillightMat.emissiveIntensity = 1.2 + headlightIntensity * 0.5;
    }
  }

  function update(dt, playerD, playerZ, playerSpeedMs, isRiding) {
    const playerS = -playerZ;
    let collision = null;
    let nearMissCount = 0;
    let nearMissIntensity = 0;

    // 1. Safe-spacing car-following AI per lane along exact curve arc-length s
    for (let i = 0; i < activeCount; i++) {
      const v = vehicles[i];
      if (v.swipeCooldown > 0) v.swipeCooldown = Math.max(0, v.swipeCooldown - dt);

      const curSample = roadCurve ? roadCurve.sampleAt(v.s) : null;
      const absKappa = curSample ? Math.abs(curSample.curvature) : 0;

      // Vehicles slightly moderate cruise speed inside sharp hairpins
      const curveSpeedMul = absKappa > 0.008 ? 0.72 : absKappa > 0.003 ? 0.86 : 1.0;
      let targetSpeed = v.cruiseSpeedMs * curveSpeedMul;
      let isBraking = false;
      const forwardSign = v.isOncoming ? -1 : 1; // Forward travels +s, oncoming travels -s

      let minGapAhead = Infinity;
      let leaderSpeed = targetSpeed;

      for (let j = 0; j < activeCount; j++) {
        if (i === j) continue;
        const other = vehicles[j];
        if (other.laneIndex !== v.laneIndex) continue;

        const signedDs = (other.s - v.s) * forwardSign;
        if (signedDs > 0) {
          const bumperGap = signedDs - (v.halfLen + other.halfLen);
          if (bumperGap < minGapAhead) {
            minGapAhead = bumperGap;
            leaderSpeed = other.speedMs;
          }
        }
      }

      const safeDist = 11 + Math.abs(v.speedMs) * 0.65;
      if (minGapAhead < safeDist) {
        const blend = THREE.MathUtils.clamp((minGapAhead - 3) / safeDist, 0, 1);
        const matchSpeed = leaderSpeed * (minGapAhead < 4 ? 0.85 : 0.98);
        targetSpeed = THREE.MathUtils.lerp(matchSpeed, targetSpeed, blend);
        isBraking = Math.abs(targetSpeed) < Math.abs(v.speedMs) - 0.8;
      }

      v.speedMs = THREE.MathUtils.damp(v.speedMs, targetSpeed, isBraking ? 6 : 2.8, dt);
      v.taillightMat.emissiveIntensity = isBraking
        ? 4.0
        : 1.2 + baseLightBoost * 0.5;

      // Advance along road spline centerline arc-length s (accounting for inner/outer lane radius!)
      const kappa = curSample ? curSample.curvature : 0;
      const dsDenom = Math.max(0.55, 1 - kappa * v.d);
      v.s += (v.speedMs * dt) / dsDenom;

      // Spin wheels according to ground speed
      const rotDelta = (v.speedMs / v.wheelR) * dt;
      for (let w = 0; w < v.wheels.length; w++) {
        v.wheels[w].rotation.x += rotDelta;
      }

      // Recycle vehicles far behind or ahead
      const dsPlayer = v.s - playerS;
      if (dsPlayer < -62 || dsPlayer > 380) {
        const isHeavy = v.type === 'bus' || v.type === 'truck';
        const laneIdx = isHeavy
          ? v.isOncoming ? 0 : laneCenters.length - 1
          : v.isOncoming
          ? Math.floor(Math.random() * halfLanes)
          : halfLanes + Math.floor(Math.random() * halfLanes);

        let spawnS = playerS + (220 + Math.random() * 140);
        for (let tries = 0; tries < 5; tries++) {
          if (hasClearSpawn(laneIdx, spawnS, v.halfLen, i)) break;
          spawnS += v.halfLen * 2 + 26;
        }
        v.laneIndex = laneIdx;
        v.d = laneCenters[laneIdx];
        v.s = spawnS;
        v.cruiseSpeedMs = baseSpeedFor(v.type, v.isOncoming);
        v.speedMs = v.cruiseSpeedMs;
        v.nearMissed = false;
      }

      applyVehiclePose(v);

      // Exact curved-road (s, d) Collision & Near-Miss detection
      if (isRiding && !v.isOncoming) {
        const dd = playerD - v.d;
        const absDd = Math.abs(dd);
        const absDs = Math.abs(playerS - v.s);
        const hitD = v.halfW + 0.36;
        const hitS = v.halfLen + 0.88;

        if (absDd < hitD && absDs < hitS) {
          const closingMs = Math.max(0, playerSpeedMs - v.speedMs);
          const sideOverlap = hitD - absDd;
          const isSideSwipe = sideOverlap < 0.62 && absDs < v.halfLen * 0.92;

          const hitDPos = isSideSwipe ? v.d + Math.sign(dd || 1) * v.halfW : playerD;
          const hitSPos = isSideSwipe ? playerS : v.s - v.halfLen;
          const hitWorld = roadCurve ? roadCurve.toWorld(hitSPos, hitDPos) : { x: hitDPos, z: -hitSPos };

          if (isSideSwipe && v.swipeCooldown <= 0) {
            v.swipeCooldown = 0.45;
            collision = {
              type: 'sideswipe',
              pushDir: dd >= 0 ? 1 : -1,
              impactDeltaMs: closingMs,
              hitPoint: { x: hitWorld.x, y: 0.65, z: hitWorld.z },
            };
          } else if (!isSideSwipe) {
            collision = {
              type: closingMs > 18 ? 'crash' : 'sideswipe',
              pushDir: dd >= 0 ? 1 : -1,
              impactDeltaMs: closingMs,
              hitPoint: { x: hitWorld.x, y: 0.72, z: hitWorld.z },
            };
          }
        } else if (
          !v.nearMissed &&
          playerSpeedMs > 18 &&
          absDd < v.halfW + 1.55 &&
          absDs < v.halfLen + 0.9
        ) {
          v.nearMissed = true;
          nearMissCount += 1;
          nearMissIntensity = Math.min(1.45, playerSpeedMs / 48);
        }
      }
    }

    return { collision, nearMissCount, nearMissIntensity };
  }

  return {
    resetAround,
    setQuality,
    setLightBoost,
    update,
    vehicles,
  };
}
