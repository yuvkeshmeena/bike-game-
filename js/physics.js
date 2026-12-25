/**
 * REAL BIKE SIMULATOR — Realistic Motorcycle Physics, Suspension & Collision Response
 *
 * Includes:
 *   - 6-gear progressive torque delivery with realistic rolling friction & aero drag
 *   - Counter-steer lean kinematics & dynamic rider hang-off
 *   - Spring-damper vertical suspension (road undulations + bridge expansion joints)
 *   - Spring-damper pitch dynamics (acceleration squat, wheelie lift, braking fork dive)
 *   - Clean directional deflection for traffic side-swipes & roadside obstacles
 */

import * as THREE from 'three';
import { ROAD_CONFIG, PHYSICS_CONFIG, TURN_CONFIG, BIKE_CONTROLLER_CONFIG } from './config.js';

/** Normalize any angle (radians) cleanly into [-PI, PI] to prevent overflow or drift. */
function wrapAngleRad(angle) {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) wrapped += twoPi;
  return wrapped - Math.PI;
}

export function createBikePhysics(roadCurve = null) {
  const state = {
    x: ROAD_CONFIG.allLaneCenters[5], // Lateral offset d from road centerline
    z: 0, // Negative arc-length -s (kept for backward compatibility)
    s: 0, // Forward distance along curved road centerline (meters)
    worldX: ROAD_CONFIG.allLaneCenters[5],
    worldZ: 0,
    heading: 0,
    yawOffset: 0, // Independent 360° yaw offset relative to road tangent (wrapped [-PI, PI])
    yawVel: 0, // Smoothed yaw angular velocity (rad/s)
    worldYaw: 0, // Final wrapped world Y rotation (radians)
    yawDeg: 0, // Clean 0–359° display readout
    curvature: 0,
    slipYaw: 0,
    speedMs: 0, // Signed: >0 forward, <0 reverse
    vx: 0,
    gear: 1,
    displayGear: 'N', // 'R' reverse, 'N' neutral, '1'..'6' forward gears
    rpmRatio: 0.12,
    leanAngle: 0,
    pitchAngle: 0,
    pitchVel: 0,
    steerAngle: 0,
    tuckRatio: 0,
    wheelSpinFront: 0,
    wheelSpinRear: 0,
    suspensionY: 0,
    suspensionVel: 0,
    distanceM: 0,
    topSpeedKmh: 0,
    score: 0,
    nearMisses: 0,
    isBraking: false,
    isReversing: false,
    isSpinning: false,
    hitstopTimer: 0,
    crashed: false,
    shiftedUpThisFrame: false,
    scrapedEdge: false,
    scrapeSide: 0,
    jointCooldown: 0,
    hitJointThisFrame: false,
    steerHoldTime: 0,
    sharpTurnRatio: 0,
    sharpTurnActive: false,
    cornerAssistActive: false,
    kneeScrape: false,
  };

  function syncWorldPose() {
    if (roadCurve) {
      const sm = roadCurve.sampleAt(state.s);
      state.worldX = sm.x + sm.rx * state.x;
      state.worldZ = sm.z + sm.rz * state.x;
      state.heading = wrapAngleRad(sm.heading);
      state.curvature = sm.curvature;
    } else {
      state.worldX = state.x;
      state.worldZ = state.z;
      state.heading = 0;
      state.curvature = 0;
    }
    state.yawOffset = wrapAngleRad(state.yawOffset);
    state.worldYaw = wrapAngleRad(state.heading + state.yawOffset + state.slipYaw);
    state.yawDeg = ((Math.round((state.yawOffset * 180) / Math.PI) % 360) + 360) % 360;
  }

  function reset() {
    state.x = ROAD_CONFIG.allLaneCenters[5];
    state.z = 0;
    state.s = 0;
    state.yawOffset = 0;
    state.yawVel = 0;
    state.worldYaw = 0;
    state.yawDeg = 0;
    state.slipYaw = 0;
    state.speedMs = 0;
    state.vx = 0;
    state.gear = 1;
    state.displayGear = 'N';
    state.rpmRatio = 0.12;
    state.leanAngle = 0;
    state.pitchAngle = 0;
    state.pitchVel = 0;
    state.steerAngle = 0;
    state.tuckRatio = 0;
    state.wheelSpinFront = 0;
    state.wheelSpinRear = 0;
    state.suspensionY = 0;
    state.suspensionVel = 0;
    state.distanceM = 0;
    state.topSpeedKmh = 0;
    state.score = 0;
    state.nearMisses = 0;
    state.isBraking = false;
    state.isReversing = false;
    state.isSpinning = false;
    state.hitstopTimer = 0;
    state.crashed = false;
    state.shiftedUpThisFrame = false;
    state.scrapedEdge = false;
    state.scrapeSide = 0;
    state.jointCooldown = 0;
    state.hitJointThisFrame = false;
    state.steerHoldTime = 0;
    state.sharpTurnRatio = 0;
    state.sharpTurnActive = false;
    state.cornerAssistActive = false;
    state.kneeScrape = false;
    syncWorldPose();
  }

  function applyDeflection(pushDir, speedRetain = PHYSICS_CONFIG.sideSwipeSpeedRetain, impulseY = -1.2, stabilityMul = 1.0) {
    const dir = pushDir >= 0 ? 1 : -1;
    const stab = Math.max(0.6, stabilityMul || 1.0);
    state.vx = (dir * 6.8) / stab;
    state.x += (dir * 0.42) / stab;
    state.speedMs = Math.max(4, state.speedMs * THREE.MathUtils.lerp(speedRetain, 0.92, Math.min(0.7, (stab - 1) * 0.7)));
    state.suspensionVel += impulseY / stab;
    state.pitchVel -= 0.55 / stab;
    state.leanAngle = THREE.MathUtils.clamp(state.leanAngle - (dir * 0.24) / stab, -0.75, 0.75);

    // Keep safely clamped inside highway lanes so bike can never get stuck outside
    const minX = ROAD_CONFIG.medianWidth / 2 + 0.85;
    const maxX = ROAD_CONFIG.totalRoadHalfWidth - 0.85;
    state.x = THREE.MathUtils.clamp(state.x, minX, maxX);
    syncWorldPose();
  }

  function step(dt, input, sensitivity = 1.0, zoneBumpAmp = 0.01, onExpansionJoint = false, zoneId = 'city', bikeSpec = null) {
    state.shiftedUpThisFrame = false;
    state.scrapedEdge = false;
    state.hitJointThisFrame = false;
    state.kneeScrape = false;
    state.cornerAssistActive = false;
    if (state.jointCooldown > 0) state.jointCooldown = Math.max(0, state.jointCooldown - dt);

    if (state.crashed) {
      state.speedMs = THREE.MathUtils.damp(state.speedMs, 0, 4.8, dt);
      state.s += state.speedMs * dt;
      state.z = -state.s;
      state.pitchAngle = THREE.MathUtils.damp(state.pitchAngle, -0.04, 6, dt);
      state.leanAngle = THREE.MathUtils.damp(state.leanAngle, 1.02, 5, dt);
      state.suspensionY = THREE.MathUtils.damp(state.suspensionY, 0, 12, dt);
      state.sharpTurnActive = false;
      state.sharpTurnRatio = 0;
      state.slipYaw = THREE.MathUtils.damp(state.slipYaw, 0, 6, dt);
      syncWorldPose();
      return state;
    }

    // Crisp brief hitstop freeze on heavy collisions
    if (state.hitstopTimer > 0) {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
      return state;
    }

    const raceHeld = Boolean(input.race ?? input.throttle);
    const reverseHeld = Boolean(input.reverse);
    const braking = Boolean(input.brake || input.handbrake);
    const tuck = input.tuck ? 1 : 0;
    const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const absSpeed = Math.abs(state.speedMs);

    const curveSample = roadCurve ? roadCurve.sampleAt(state.s) : null;
    const kappa = curveSample ? curveSample.curvature : 0;
    const absKappa = Math.abs(kappa);
    const inCurve = absKappa > 0.0035;

    const maxSpeedBase = bikeSpec && bikeSpec.maxSpeedMs ? bikeSpec.maxSpeedMs : BIKE_CONTROLLER_CONFIG.maxSpeedMs;
    const maxReverseSpeed = BIKE_CONTROLLER_CONFIG.maxReverseSpeedMs;
    const accelMul = bikeSpec && bikeSpec.accelMul ? bikeSpec.accelMul : 1.0;
    const steerMul = bikeSpec && bikeSpec.steerMul ? bikeSpec.steerMul : 1.0;
    const brakeMul = bikeSpec && bikeSpec.brakeMul ? bikeSpec.brakeMul : 1.0;
    const stabilityMul = bikeSpec && bikeSpec.stabilityMul ? bikeSpec.stabilityMul : 1.0;
    const isCar = Boolean(bikeSpec && bikeSpec.isCar);

    // Decide whether LEFT/RIGHT performs independent continuous 360° yaw spin:
    // Active whenever Free 360° mode is on, stationary/slow, reversing, or holding handbrake!
    const spinActive =
      BIKE_CONTROLLER_CONFIG.allowFree360Yaw &&
      (input.freeSpinMode ||
        reverseHeld ||
        state.speedMs < -0.15 ||
        absSpeed < 6.0 ||
        input.handbrake ||
        Math.abs(state.yawOffset) > 0.08);

    // Track continuous steering hold or sharp curve entry to trigger knee-down carving
    if (steerInput !== 0 && state.speedMs > 10 && !spinActive) {
      state.steerHoldTime = Math.min(1.5, state.steerHoldTime + dt);
    } else {
      state.steerHoldTime = Math.max(0, state.steerHoldTime - dt * 3.5);
    }

    const sharpRequested =
      !spinActive &&
      state.speedMs > 12 &&
      ((steerInput !== 0 && (input.sharpTurn || input.tuck || state.steerHoldTime > 0.22)) ||
        absKappa > 0.0085);
    state.sharpTurnActive = sharpRequested;
    state.sharpTurnRatio = THREE.MathUtils.damp(state.sharpTurnRatio, sharpRequested ? 1 : 0, 7.5, dt);
    state.isBraking = braking;

    // 1. Automatic 6-Gear Selection (plus 'R' for Reverse and 'N' when stopped)
    const prevGear = state.gear;
    let newGear = 1;
    for (let g = 0; g < PHYSICS_CONFIG.gearSpeedsMs.length; g++) {
      if (state.speedMs > PHYSICS_CONFIG.gearSpeedsMs[g] * 0.92 && g < 5) {
        newGear = g + 2;
      }
    }
    state.gear = newGear;
    if (state.speedMs < -0.15) {
      state.displayGear = 'R';
    } else if (absSpeed < 0.35 && !raceHeld && !reverseHeld) {
      state.displayGear = 'N';
    } else {
      state.displayGear = String(state.gear);
    }
    if (newGear > prevGear && raceHeld && state.speedMs > 0) {
      state.shiftedUpThisFrame = true;
      state.pitchVel += 0.25;
      state.suspensionVel -= 0.2;
    }

    // 2. RPM ratio inside active gear band (also revs cleanly during reverse or spin!)
    const prevBand = state.gear === 1 ? 0 : PHYSICS_CONFIG.gearSpeedsMs[state.gear - 2] * 0.72;
    const topBand = PHYSICS_CONFIG.gearSpeedsMs[state.gear - 1];
    let targetRpm;
    if (state.speedMs < -0.2) {
      targetRpm = THREE.MathUtils.clamp(0.24 + (absSpeed / Math.max(1, maxReverseSpeed)) * 0.56, 0.24, 0.85);
    } else if (absSpeed < 0.8) {
      targetRpm = raceHeld || reverseHeld ? 0.48 : steerInput !== 0 && spinActive ? 0.3 : 0.11;
    } else {
      targetRpm = THREE.MathUtils.clamp(
        (state.speedMs - prevBand) / Math.max(10, topBand - prevBand),
        0.26,
        0.99
      );
    }
    state.rpmRatio = THREE.MathUtils.damp(state.rpmRatio, targetRpm, 9, dt);

    // 3. Longitudinal Forces: RACE curve, strong BRAKE, REVERSE, and optional Natural Friction/Drag
    const gearGain = PHYSICS_CONFIG.accelerationGains[state.gear - 1];
    const forwardSpeedRatio = THREE.MathUtils.clamp(Math.max(0, state.speedMs) / Math.max(1, maxSpeedBase), 0, 1);
    const curveFactor = Math.pow(1 - forwardSpeedRatio * 0.55, BIKE_CONTROLLER_CONFIG.accelerationCurve);
    const torqueCurve = 0.72 + 0.36 * Math.sin(Math.min(1, state.rpmRatio) * Math.PI * 0.88);
    const tuckBonus = tuck ? 1.1 : 1.0;

    let accel = 0;

    if (braking) {
      // BRAKE is always stronger than natural friction and smoothly stops either forward OR reverse!
      const brakeMag = (input.handbrake ? BIKE_CONTROLLER_CONFIG.handbrakeForce : BIKE_CONTROLLER_CONFIG.brakeForce) * brakeMul;
      if (state.speedMs > 0.08) {
        accel -= brakeMag;
      } else if (state.speedMs < -0.08) {
        accel += brakeMag;
      } else {
        state.speedMs = 0;
      }
    } else if (raceHeld && !reverseHeld) {
      if (state.speedMs < -0.15) {
        // Switching from reverse to RACE brakes smoothly through 0
        accel += BIKE_CONTROLLER_CONFIG.brakeForce * 0.85 * brakeMul;
      } else {
        // Smooth forward acceleration curve
        const basePull = Math.max(gearGain, BIKE_CONTROLLER_CONFIG.baseAcceleration * curveFactor);
        accel += basePull * torqueCurve * tuckBonus * accelMul;
      }
    } else if (reverseHeld && !raceHeld) {
      if (state.speedMs > 0.15) {
        // Switching from forward to REVERSE brakes smoothly down to 0 first
        accel -= BIKE_CONTROLLER_CONFIG.brakeForce * 0.9 * brakeMul;
      } else {
        // Smooth reverse acceleration toward -maxReverseSpeedMs
        const revRatio = THREE.MathUtils.clamp(absSpeed / Math.max(1, maxReverseSpeed), 0, 1);
        const revCurve = Math.max(0.2, 1 - revRatio * 0.8);
        accel -= BIKE_CONTROLLER_CONFIG.reverseAcceleration * revCurve * accelMul;
      }
    } else if (BIKE_CONTROLLER_CONFIG.enableFriction && absSpeed > 0.01) {
      // Optional natural friction when no pedal button is held
      accel -= Math.sign(state.speedMs) * BIKE_CONTROLLER_CONFIG.naturalFriction;
    }

    // Playable cornering speed scrub on sharp hairpins when entering very fast forward
    if (inCurve && state.speedMs > 34 && !spinActive) {
      const diffPreset = roadCurve ? roadCurve.getDifficultyPreset() : null;
      const assistMul = diffPreset ? diffPreset.speedAssistMul : 1.0;
      const excessSpeed = Math.max(0, state.speedMs - 34);
      const scrub = absKappa * excessSpeed * 11.5 * TURN_CONFIG.speedAssistStrength * assistMul;
      accel -= Math.min(10.5, scrub);
      if (scrub > 1.2) state.cornerAssistActive = true;
    }

    // Optional rolling resistance & aerodynamic drag
    if (BIKE_CONTROLLER_CONFIG.enableFriction && absSpeed > 0.05) {
      const drag = state.speedMs * state.speedMs * BIKE_CONTROLLER_CONFIG.aeroDrag * (tuck ? 0.8 : 1.0);
      const rolling = PHYSICS_CONFIG.rollingFriction;
      accel -= Math.sign(state.speedMs) * (rolling + drag);
    }

    const prevSpeed = state.speedMs;
    const speedCap = maxSpeedBase * (tuck ? 1.037 : 1.0);
    state.speedMs = THREE.MathUtils.clamp(state.speedMs + accel * dt, -maxReverseSpeed, speedCap);

    // Prevent zero-crossing jitter when braking or coasting under friction
    if ((braking || (!raceHeld && !reverseHeld)) && prevSpeed !== 0 && Math.sign(prevSpeed) !== Math.sign(state.speedMs)) {
      state.speedMs = 0;
    }
    if (absSpeed < 0.05 && !raceHeld && !reverseHeld && Math.abs(state.speedMs) < 0.08) {
      state.speedMs = 0;
    }

    state.isReversing = state.speedMs < -0.15;

    // 4. Independent 360-Degree Yaw Rotation + Lateral Movement Projection
    if (spinActive) {
      // Holding LEFT rotates counter-clockwise (+yaw in Three.js Y-up), RIGHT rotates clockwise (-yaw)
      const targetYawVel =
        -steerInput *
        BIKE_CONTROLLER_CONFIG.yawRotationSpeedRad *
        BIKE_CONTROLLER_CONFIG.yawSpinInPlaceMul *
        sensitivity *
        steerMul;
      state.yawVel = THREE.MathUtils.damp(state.yawVel, targetYawVel, BIKE_CONTROLLER_CONFIG.yawDamping, dt);
      state.yawOffset = wrapAngleRad(state.yawOffset + state.yawVel * dt);

      // Optional gentle auto-align only if configured > 0 and no steer input
      if (BIKE_CONTROLLER_CONFIG.highwayAutoAlignRate > 0 && steerInput === 0 && state.speedMs > 12) {
        state.yawOffset = wrapAngleRad(
          THREE.MathUtils.damp(state.yawOffset, 0, BIKE_CONTROLLER_CONFIG.highwayAutoAlignRate, dt)
        );
      }

      // Move in ANY direction along the bike's actual rotated yaw vector (forward OR reverse OR spinning in place!)
      const moveAlongRoad = Math.cos(state.yawOffset) * state.speedMs;
      const moveAcrossRoad = -Math.sin(state.yawOffset) * state.speedMs;
      const dsDenom = Math.max(0.52, 1 - kappa * state.x);
      state.vx = moveAcrossRoad;
      state.x += moveAcrossRoad * dt;
      state.s = Math.max(-60, state.s + (moveAlongRoad * dt) / dsDenom);
      state.z = -state.s;
    } else {
      // Standard highway forward lane steering (with smooth counter-steer & centrifugal pull)
      state.yawVel = THREE.MathUtils.damp(state.yawVel, 0, BIKE_CONTROLLER_CONFIG.yawDamping, dt);
      state.yawOffset = wrapAngleRad(THREE.MathUtils.damp(state.yawOffset, 0, 10, dt));

      const lowSpeedFactor = THREE.MathUtils.clamp(state.speedMs / 9.5, 0.14, 1.0);
      const highSpeedDamp = 1 - 0.2 * (state.speedMs / Math.max(1, maxSpeedBase));
      const sharpMul = THREE.MathUtils.lerp(1.0, PHYSICS_CONFIG.sharpTurnSteerMul, state.sharpTurnRatio);
      let targetVx =
        steerInput *
        PHYSICS_CONFIG.maxSteerSpeed *
        sensitivity *
        steerMul *
        lowSpeedFactor *
        highSpeedDamp *
        sharpMul;

      if (inCurve && state.speedMs > 12) {
        const centForce = (kappa * state.speedMs * state.speedMs * TURN_CONFIG.centrifugalStrength) / Math.max(0.8, stabilityMul);
        targetVx += THREE.MathUtils.clamp(centForce, -8.5, 8.5);
      } else if (!roadCurve && zoneId === 'mountain' && state.speedMs > 18) {
        targetVx += Math.sin(state.z * 0.035) * 2.4 * Math.min(1, state.speedMs / 45);
      }

      state.vx = THREE.MathUtils.damp(state.vx, targetVx, state.sharpTurnRatio > 0.3 ? 11.5 : 8.2, dt);

      const dsDenom = Math.max(0.52, 1 - kappa * state.x);
      const ds = (state.speedMs * dt) / dsDenom;
      state.x += state.vx * dt;
      state.s = Math.max(-60, state.s + ds);
      state.z = -state.s;
    }

    state.isSpinning = Math.abs(state.yawVel) > 0.2;

    // 5. Highway Boundary Containment & Guardrail Scrape Response (Exact on Curved Roads!)
    const minX = ROAD_CONFIG.medianWidth / 2 + 0.88;
    const maxX = ROAD_CONFIG.totalRoadHalfWidth - 0.88;

    if (state.x < minX) {
      state.x = minX + 0.04;
      state.vx = Math.max(0, Math.abs(state.vx) * 0.35);
      if (absSpeed > 7) {
        state.speedMs *= 0.968;
        state.suspensionVel -= 0.45;
        state.scrapedEdge = true;
        state.scrapeSide = -1;
      }
    } else if (state.x > maxX) {
      state.x = maxX - 0.04;
      state.vx = Math.min(0, -Math.abs(state.vx) * 0.35);
      if (absSpeed > 7) {
        state.speedMs *= 0.968;
        state.suspensionVel -= 0.45;
        state.scrapedEdge = true;
        state.scrapeSide = 1;
      }
    }

    // 6. Visual Kinematics: Counter-Steer Roll Lean (subtle body roll for cars, deep lean for bikes)
    const maxLean = isCar
      ? 0.085
      : THREE.MathUtils.lerp(
          PHYSICS_CONFIG.maxLeanRad,
          PHYSICS_CONFIG.maxSharpLeanRad,
          state.sharpTurnRatio
        );
    const curveLeanHint = spinActive || isCar ? 0 : THREE.MathUtils.clamp(kappa * state.speedMs * 0.72, -0.58, 0.58);
    const leanFactor = spinActive ? THREE.MathUtils.clamp(absSpeed / 12, 0.08, 0.45) : THREE.MathUtils.clamp(state.speedMs / 15, 0.12, 1.0);
    const targetLean = THREE.MathUtils.clamp(
      isCar ? steerInput * maxLean * leanFactor : -steerInput * maxLean * leanFactor + curveLeanHint * 0.52,
      isCar ? -0.11 : -PHYSICS_CONFIG.maxSharpLeanRad,
      isCar ? 0.11 : PHYSICS_CONFIG.maxSharpLeanRad
    );
    state.leanAngle = THREE.MathUtils.damp(state.leanAngle, targetLean, state.sharpTurnRatio > 0.3 ? 11 : 9.2, dt);

    const targetSlipYaw = spinActive
      ? 0
      : THREE.MathUtils.clamp(-state.vx / Math.max(18, absSpeed), -0.26, 0.26);
    state.slipYaw = THREE.MathUtils.damp(state.slipYaw, targetSlipYaw, 10, dt);

    if (!isCar && Math.abs(state.leanAngle) > 0.7 && state.speedMs > 25) {
      state.kneeScrape = true;
    }

    const targetSteer = -steerInput * (absSpeed < 12 ? 0.28 : 0.095 + state.sharpTurnRatio * 0.055);
    state.steerAngle = THREE.MathUtils.damp(state.steerAngle, targetSteer, 12, dt);

    // 7. Spring-Damper Pitch Dynamics (fork dive under brake, squat/wheelie under launch)
    let targetPitch = 0;
    if (braking && absSpeed > 4) {
      targetPitch = state.speedMs > 0 ? -0.088 : 0.068;
    } else if (raceHeld && state.speedMs > 2) {
      targetPitch = tuck && state.gear <= 2 && state.speedMs < 26 ? 0.135 : 0.036;
    } else if (reverseHeld && state.speedMs < -0.5) {
      targetPitch = -0.03;
    }
    const pitchForce =
      (targetPitch - state.pitchAngle) * PHYSICS_CONFIG.pitchStiffness -
      state.pitchVel * PHYSICS_CONFIG.pitchDamping;
    state.pitchVel += pitchForce * dt;
    state.pitchAngle = THREE.MathUtils.clamp(state.pitchAngle + state.pitchVel * dt, -0.14, 0.18);

    // 8. Spring-Damper Vertical Suspension
    const roadMicroBump =
      absSpeed > 4
        ? (Math.sin(state.s * 0.65) * 0.6 + Math.sin(state.s * 1.9) * 0.4) *
          zoneBumpAmp *
          Math.min(1, absSpeed / 35)
        : 0;

    if (onExpansionJoint && absSpeed > 8 && state.jointCooldown <= 0) {
      state.jointCooldown = 0.22;
      state.hitJointThisFrame = true;
      state.suspensionVel -= 0.72 * Math.min(1.4, absSpeed / 35);
      state.pitchVel -= 0.18;
    }

    const suspForce =
      (roadMicroBump - state.suspensionY) * PHYSICS_CONFIG.suspensionStiffness -
      state.suspensionVel * PHYSICS_CONFIG.suspensionDamping;
    state.suspensionVel += suspForce * dt;
    state.suspensionY = THREE.MathUtils.clamp(state.suspensionY + state.suspensionVel * dt, -0.055, 0.055);

    // 9. Rider Aero Tuck & Wheel Rotation (rotates backward when reversing!)
    state.tuckRatio = THREE.MathUtils.damp(state.tuckRatio, tuck && state.speedMs > 10 ? 1 : 0, 6.5, dt);
    state.wheelSpinFront += (state.speedMs / 0.315) * dt;
    state.wheelSpinRear += (state.speedMs / 0.325) * dt;

    // 10. Distance, Top Speed & Score (forward travel counts toward distance & score)
    const distStep = Math.max(0, state.speedMs * dt);
    state.distanceM += distStep;
    const kmh = absSpeed * 3.6;
    if (state.speedMs > 0 && kmh > state.topSpeedKmh) state.topSpeedKmh = kmh;
    if (state.speedMs > 12) {
      const curveBonus = inCurve ? 1.25 : 1.0;
      state.score += distStep * (1 + kmh / 170) * curveBonus;
    }

    syncWorldPose();
    return state;
  }

  syncWorldPose();

  return {
    state,
    reset,
    applyDeflection,
    step,
    wrapAngleRad,
  };
}
