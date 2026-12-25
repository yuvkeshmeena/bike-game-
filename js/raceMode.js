/**
 * REAL BIKE SIMULATOR — Racing Mode System (7 AI Opponent Bikes)
 *
 * Lightweight, mobile-optimized procedural opponent bikes racing along
 * the curved highway spline with:
 *   - 7 distinct colors, speeds, and driving styles
 *   - Overtaking AI (checks clearance ahead and smoothly changes lanes)
 *   - Subtle fair rubber-banding for exciting pack battles
 *   - Non-fatal slow-down collision response (never ends the race)
 *   - 3-2-1-GO countdown, 3-lap tracking, live ranking (1st–8th) & race clock
 */

import * as THREE from 'three';
import { ROAD_CONFIG, RACE_CONFIG } from './config.js';

function createOpponentMesh(shared, spec) {
  const root = new THREE.Group();
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  const paintMat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: 0.28,
    metalness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accent,
    roughness: 0.35,
    metalness: 0.4,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: spec.suitColor,
    roughness: 0.72,
    metalness: 0.08,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: 0.22,
    metalness: 0.45,
  });

  // Wheels (shared geometry for fast mobile batching)
  const frontWheel = new THREE.Mesh(shared.wheelGeo, shared.tireMat);
  frontWheel.position.set(0, 0.315, -0.74);
  frontWheel.rotation.z = Math.PI / 2;
  leanPivot.add(frontWheel);

  const frontRim = new THREE.Mesh(shared.rimGeo, accentMat);
  frontRim.rotation.x = Math.PI / 2;
  frontWheel.add(frontRim);

  const rearWheel = new THREE.Mesh(shared.wheelGeo, shared.tireMat);
  rearWheel.position.set(0, 0.325, 0.72);
  rearWheel.rotation.z = Math.PI / 2;
  leanPivot.add(rearWheel);

  const rearRim = new THREE.Mesh(shared.rimGeo, accentMat);
  rearRim.rotation.x = Math.PI / 2;
  rearWheel.add(rearRim);

  // Chassis & fairing silhouette
  const body = new THREE.Mesh(shared.bodyGeo, paintMat);
  body.position.set(0, 0.62, -0.05);
  leanPivot.add(body);

  const nose = new THREE.Mesh(shared.noseGeo, paintMat);
  nose.position.set(0, 0.78, -0.66);
  nose.rotation.x = 0.28;
  leanPivot.add(nose);

  const stripe = new THREE.Mesh(shared.stripeGeo, accentMat);
  stripe.position.set(0, 0.87, -0.25);
  leanPivot.add(stripe);

  const tail = new THREE.Mesh(shared.tailGeo, paintMat);
  tail.position.set(0, 0.82, 0.62);
  tail.rotation.x = -0.18;
  leanPivot.add(tail);

  const screen = new THREE.Mesh(shared.screenGeo, shared.glassMat);
  screen.position.set(0, 1.0, -0.58);
  screen.rotation.x = -0.68;
  leanPivot.add(screen);

  // Headlight & glowing taillight
  const headlight = new THREE.Mesh(shared.headlightGeo, shared.headlightMat);
  headlight.position.set(0, 0.79, -0.88);
  leanPivot.add(headlight);

  const taillight = new THREE.Mesh(shared.taillightGeo, shared.taillightMat);
  taillight.position.set(0, 0.84, 0.84);
  leanPivot.add(taillight);

  // Rider silhouette + helmet
  const torso = new THREE.Mesh(shared.torsoGeo, suitMat);
  torso.position.set(0, 1.15, 0.08);
  torso.rotation.x = -0.45;
  leanPivot.add(torso);

  const helmet = new THREE.Mesh(shared.helmetGeo, helmetMat);
  helmet.position.set(0, 1.44, -0.12);
  leanPivot.add(helmet);

  const visor = new THREE.Mesh(shared.visorGeo, shared.glassMat);
  visor.position.set(0, 1.44, -0.25);
  leanPivot.add(visor);

  // Soft contact shadow blob underneath
  const shadow = new THREE.Mesh(shared.shadowGeo, shared.shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  root.visible = false;
  return { root, leanPivot, frontWheel, rearWheel };
}

export function createRaceMode(scene, roadCurve) {
  const lanes = ROAD_CONFIG.forwardLaneCenters;
  const minD = ROAD_CONFIG.medianWidth / 2 + 1.05;
  const maxD = ROAD_CONFIG.totalRoadHalfWidth - 1.05;

  // Shared geometries & materials across all 7 opponent bikes for smooth phone FPS
  const shared = {
    wheelGeo: new THREE.CylinderGeometry(0.315, 0.315, 0.16, 14),
    rimGeo: new THREE.CylinderGeometry(0.2, 0.2, 0.175, 10),
    bodyGeo: new THREE.BoxGeometry(0.46, 0.42, 1.24),
    noseGeo: new THREE.BoxGeometry(0.4, 0.32, 0.56),
    stripeGeo: new THREE.BoxGeometry(0.18, 0.1, 0.85),
    tailGeo: new THREE.BoxGeometry(0.34, 0.22, 0.52),
    screenGeo: new THREE.BoxGeometry(0.34, 0.26, 0.06),
    headlightGeo: new THREE.BoxGeometry(0.26, 0.09, 0.06),
    taillightGeo: new THREE.BoxGeometry(0.24, 0.07, 0.05),
    torsoGeo: new THREE.BoxGeometry(0.36, 0.52, 0.28),
    helmetGeo: new THREE.SphereGeometry(0.165, 12, 10),
    visorGeo: new THREE.BoxGeometry(0.22, 0.09, 0.14),
    shadowGeo: new THREE.PlaneGeometry(1.05, 2.2),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.9, metalness: 0.04 }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.12, metalness: 0.85 }),
    headlightMat: new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
    taillightMat: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
    shadowMat: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
  };

  const group = new THREE.Group();
  scene.add(group);

  const opponents = RACE_CONFIG.opponents.map((spec) => {
    const mesh = createOpponentMesh(shared, spec);
    group.add(mesh.root);
    return {
      spec,
      mesh,
      s: 0,
      d: lanes[Math.abs(spec.preferredLaneIdx - 3) % lanes.length] ?? lanes[1],
      targetD: lanes[Math.abs(spec.preferredLaneIdx - 3) % lanes.length] ?? lanes[1],
      speedMs: 0,
      vd: 0,
      lean: 0,
      wheelSpin: 0,
      overtakeTimer: 0,
      phaseOffset: Math.random() * Math.PI * 2,
      finished: false,
      finishTime: 0,
    };
  });

  const state = {
    active: false,
    phase: 'idle', // 'idle' | 'countdown' | 'racing' | 'finished'
    countdownTimer: 0,
    lastCountdownTick: 4,
    raceTimeSec: 0,
    lap: 1,
    totalLaps: RACE_CONFIG.totalLaps,
    lapLengthM: RACE_CONFIG.lapLengthM,
    totalRaceDistanceM: RACE_CONFIG.lapLengthM * RACE_CONFIG.totalLaps,
    rank: 8,
    totalRacers: RACE_CONFIG.opponents.length + 1,
    finishRank: 8,
    finishTimeSec: 0,
    collisionCooldown: 0,
    nextGateS: RACE_CONFIG.lapLengthM,
  };

  function getOrdinal(n) {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return `${n}th`;
  }

  function syncOpponentMesh(opp) {
    const sm = roadCurve.sampleAt(opp.s);
    const wx = sm.x + sm.rx * opp.d;
    const wz = sm.z + sm.rz * opp.d;
    opp.mesh.root.position.set(wx, 0, wz);
    opp.mesh.root.rotation.y = sm.heading + THREE.MathUtils.clamp(-opp.vd * 0.03, -0.22, 0.22);
    opp.mesh.leanPivot.rotation.z = opp.lean;
    opp.mesh.frontWheel.rotation.x = -opp.wheelSpin;
    opp.mesh.rearWheel.rotation.x = -opp.wheelSpin;
  }

  function startRace() {
    state.active = true;
    state.phase = 'countdown';
    state.countdownTimer = RACE_CONFIG.countdownSec;
    state.lastCountdownTick = 4;
    state.raceTimeSec = 0;
    state.lap = 1;
    state.rank = 8;
    state.finishRank = 8;
    state.finishTimeSec = 0;
    state.collisionCooldown = 0;
    state.nextGateS = RACE_CONFIG.lapLengthM;

    // Place 7 opponents cleanly on starting grid across the 4 forward highway lanes
    const gridD = [lanes[0], lanes[1], lanes[2], lanes[3]];
    opponents.forEach((opp, idx) => {
      opp.s = 28 - opp.spec.startRow * 5.6;
      opp.d = gridD[(opp.spec.startSide + idx) % gridD.length];
      opp.targetD = opp.d;
      opp.speedMs = 0;
      opp.vd = 0;
      opp.lean = 0;
      opp.wheelSpin = 0;
      opp.overtakeTimer = 0;
      opp.finished = false;
      opp.finishTime = 0;
      opp.mesh.root.visible = true;
      syncOpponentMesh(opp);
    });
  }

  function stopRace() {
    state.active = false;
    state.phase = 'idle';
    opponents.forEach((opp) => {
      opp.mesh.root.visible = false;
    });
  }

  function chooseOvertakeLane(opp) {
    // Check forward clearance against all other opponents within overtakeMarginM
    let blocked = false;
    const occupiedLanes = lanes.map(() => false);
    for (let i = 0; i < opponents.length; i++) {
      const other = opponents[i];
      if (other === opp) continue;
      const ds = other.s - opp.s;
      if (ds > -4 && ds < opp.spec.overtakeMarginM) {
        if (Math.abs(other.d - opp.d) < 1.9 && ds > 0 && other.speedMs <= opp.speedMs + 2) {
          blocked = true;
        }
        for (let li = 0; li < lanes.length; li++) {
          if (Math.abs(other.d - lanes[li]) < 2.1) occupiedLanes[li] = true;
        }
      }
    }
    if (!blocked) return;

    let bestLane = opp.targetD;
    let bestDist = Infinity;
    for (let li = 0; li < lanes.length; li++) {
      if (occupiedLanes[li]) continue;
      const dist = Math.abs(lanes[li] - opp.d);
      if (dist > 1.2 && dist < bestDist) {
        bestDist = dist;
        bestLane = lanes[li];
      }
    }
    opp.targetD = bestLane;
    opp.overtakeTimer = 1.6 + Math.random() * 1.4;
  }

  /**
   * Advances countdown, opponent AI overtaking, collisions, laps & live ranking.
   * Returns events object for audio/HUD/banners in main.js.
   */
  function update(dt, playerState) {
    const events = {
      countdownText: '',
      countdownFired: false,
      goFired: false,
      lapAdvanced: false,
      newLap: state.lap,
      finished: false,
      collision: null,
    };

    if (!state.active) return events;
    if (state.collisionCooldown > 0) {
      state.collisionCooldown = Math.max(0, state.collisionCooldown - dt);
    }

    if (state.phase === 'countdown') {
      state.countdownTimer -= dt;
      const ceilVal = Math.ceil(state.countdownTimer);
      if (ceilVal < state.lastCountdownTick && ceilVal >= 1) {
        state.lastCountdownTick = ceilVal;
        events.countdownFired = true;
        events.countdownText = String(ceilVal);
      } else if (state.countdownTimer <= 0) {
        state.phase = 'racing';
        events.goFired = true;
        events.countdownText = 'GO!';
      }
      // Gentle idle rev sway on grid
      opponents.forEach((opp) => syncOpponentMesh(opp));
      return events;
    }

    if (state.phase === 'racing') {
      state.raceTimeSec += dt;
    }

    const playerS = playerState.s;

    // Update each of the 7 AI opponents
    let aheadCount = 0;
    for (let i = 0; i < opponents.length; i++) {
      const opp = opponents[i];
      const sm = roadCurve.sampleAt(opp.s);
      const absKappa = Math.abs(sm.curvature);

      // Driving style curve braking & speed personality
      let cornerFactor = 1.0;
      if (absKappa > 0.005) {
        if (opp.spec.style === 'apex-hunter' || opp.spec.style === 'late-braker') {
          cornerFactor = 0.86;
        } else if (opp.spec.style === 'steady-cruiser') {
          cornerFactor = 0.72;
        } else {
          cornerFactor = 0.78;
        }
      }

      // Subtle fair rubber-banding so the pack stays competitive on phones
      const gapToPlayer = opp.s - playerS;
      let paceMul = 1.0;
      if (state.phase === 'racing') {
        if (gapToPlayer > 140) paceMul = 0.9;
        else if (gapToPlayer < -130) paceMul = 1.09;
      }

      const targetSpeed =
        opp.spec.baseSpeedMs *
        cornerFactor *
        paceMul *
        (0.96 + 0.06 * Math.sin(state.raceTimeSec * 0.6 + opp.phaseOffset));

      const accelRate = targetSpeed > opp.speedMs ? opp.spec.accelMs2 : 14.0;
      opp.speedMs = THREE.MathUtils.damp(opp.speedMs, targetSpeed, accelRate * 0.25, dt);

      // Overtaking lane decisions
      opp.overtakeTimer = Math.max(0, opp.overtakeTimer - dt);
      if (opp.overtakeTimer <= 0) {
        chooseOvertakeLane(opp);
        if (opp.overtakeTimer <= 0) {
          // Return gently toward preferred racing line + subtle weaving style
          const prefD = lanes[Math.abs(opp.spec.preferredLaneIdx - 3) % lanes.length] ?? lanes[1];
          const weave = Math.sin(state.raceTimeSec * 0.9 + opp.phaseOffset) * opp.spec.weaveAmp;
          opp.targetD = THREE.MathUtils.clamp(prefD + weave, minD, maxD);
        }
      }

      // Smooth lateral lane steering
      const desiredVd = THREE.MathUtils.clamp((opp.targetD - opp.d) * 3.8, -6.5, 6.5);
      opp.vd = THREE.MathUtils.damp(opp.vd, desiredVd, 5.2, dt);
      opp.d = THREE.MathUtils.clamp(opp.d + opp.vd * dt, minD, maxD);

      // Arc-length forward progress scaled to lane radius
      const dsDenom = Math.max(0.55, 1 - sm.curvature * opp.d);
      opp.s += (opp.speedMs * dt) / dsDenom;
      opp.wheelSpin += (opp.speedMs / 0.32) * dt;

      // Visual lean matching lane steer + road curve
      const targetLean = THREE.MathUtils.clamp(-opp.vd * 0.08 + sm.curvature * opp.speedMs * 0.48, -0.68, 0.68);
      opp.lean = THREE.MathUtils.damp(opp.lean, targetLean, 8.0, dt);

      if (!opp.finished && opp.s >= state.totalRaceDistanceM) {
        opp.finished = true;
        opp.finishTime = state.raceTimeSec;
      }

      if (opp.s > playerS) aheadCount += 1;

      syncOpponentMesh(opp);

      // Player <-> Opponent Collision (NON-FATAL: slows down & deflects smoothly!)
      if (state.phase === 'racing' && state.collisionCooldown <= 0) {
        const ds = Math.abs(opp.s - playerS);
        const dd = opp.d - playerState.x;
        if (ds < 2.25 && Math.abs(dd) < 1.12) {
          state.collisionCooldown = RACE_CONFIG.minCollisionCooldown;
          const pushDir = dd >= 0 ? -1 : 1; // Push player away from opponent
          opp.speedMs *= RACE_CONFIG.opponentSlowdownRetain;
          opp.d = THREE.MathUtils.clamp(opp.d - pushDir * 0.65, minD, maxD);
          const hitW = roadCurve.toWorld((playerS + opp.s) * 0.5, (playerState.x + opp.d) * 0.5);
          events.collision = {
            pushDir,
            opponentName: opp.spec.name,
            hitPoint: { x: hitW.x, y: 0.72, z: hitW.z },
          };
        }
      }
    }

    if (state.phase === 'racing') {
      state.rank = aheadCount + 1;

      // Check Lap Progression
      const currentLap = Math.min(state.totalLaps, Math.floor(Math.max(0, playerS) / state.lapLengthM) + 1);
      if (currentLap > state.lap && playerS < state.totalRaceDistanceM) {
        state.lap = currentLap;
        state.nextGateS = state.lap * state.lapLengthM;
        events.lapAdvanced = true;
        events.newLap = state.lap;
      }

      // Check Finish Line (Lap 3 Complete!)
      if (playerS >= state.totalRaceDistanceM) {
        state.phase = 'finished';
        state.finishRank = state.rank;
        state.finishTimeSec = state.raceTimeSec;
        events.finished = true;
      }
    }

    return events;
  }

  return {
    state,
    opponents,
    startRace,
    stopRace,
    update,
    getOrdinal,
  };
}
