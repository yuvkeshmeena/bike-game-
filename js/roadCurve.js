/**
 * REAL BIKE SIMULATOR — Endless Spline-Based Curved Highway Spine
 *
 * Generates a continuous, C1-smooth highway centerline with configurable
 * sharp turns (60°–150° hairpins) using either Catmull-Rom splines or
 * symmetric Cubic Bezier arcs.
 *
 * Coordinate System (Right-Handed Three.js XZ Plane):
 *   - Forward at heading h: (-sin(h), -cos(h))
 *   - Right   at heading h: ( cos(h), -sin(h))
 *   - Positive heading h turns LEFT (CCW around +Y).
 *   - Positive curvature (dh/ds > 0) = LEFT turn; negative = RIGHT turn.
 *
 * Every game system (road mesh, curbs, guardrails, warning signs, motorcycle,
 * AI traffic, obstacles, checkpoints, camera) samples this exact same spine so
 * positioning and collisions stay 100% accurate on any curved road.
 */

import * as THREE from 'three';
import { ROAD_CONFIG, TURN_CONFIG, TURN_DIFFICULTY_PRESETS, WORLD_ZONES } from './config.js';

function createRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Repeating zone cycle matching the simulator's 4 biomes (200m per biome = 800m cycle)
const ZONE_CYCLE = ['city', 'city', 'bridge', 'bridge', 'mountain', 'mountain', 'highway', 'highway'];
const ZONE_SEG_LEN = 100;

export function createRoadCurve(overrides = {}) {
  const config = { ...TURN_CONFIG, ...overrides };
  let rng = createRng(config.seed);

  // Sampled arc-length nodes: each node holds exact world XZ, heading, curvature, turn info
  // Kept sorted by ascending s >= -80 so Title/Garage cameras behind s=0 always work.
  const nodes = [];
  const turns = []; // { startS, endS, apexS, warningS, dir, angleDeg, radiusM, severity, label }

  let headX = 0;
  let headZ = 0;
  let headH = 0;
  let headS = 0;
  let lastTurnDir = 1;
  let sameDirStreak = 0;
  let turnIndex = 0;
  let raceSeqIdx = 0;

  // Phone-friendly Racing Mode track pattern:
  // Mixes straights, wide gentle turns, and occasional sharp turns (NEVER back-to-back!)
  const RACE_TRACK_PATTERN = [
    { straight: 195, angleDeg: 28, dir: 1, radiusM: 135, isSharp: false },
    { straight: 170, angleDeg: 34, dir: -1, radiusM: 120, isSharp: false },
    { straight: 210, angleDeg: 78, dir: 1, radiusM: 76, isSharp: true },
    { straight: 200, angleDeg: 26, dir: -1, radiusM: 140, isSharp: false },
    { straight: 165, angleDeg: 38, dir: 1, radiusM: 112, isSharp: false },
    { straight: 220, angleDeg: 86, dir: -1, radiusM: 72, isSharp: true },
  ];

  function getDifficultyPreset() {
    return TURN_DIFFICULTY_PRESETS[config.difficulty] || TURN_DIFFICULTY_PRESETS.medium;
  }

  function getZoneForS(s) {
    if (s < 0) return WORLD_ZONES[0];
    const idx = Math.floor(s / ZONE_SEG_LEN) % ZONE_CYCLE.length;
    const id = ZONE_CYCLE[idx];
    return WORLD_ZONES.find((z) => z.id === id) || WORLD_ZONES[0];
  }

  function forwardX(h) {
    return -Math.sin(h);
  }
  function forwardZ(h) {
    return -Math.cos(h);
  }
  function rightX(h) {
    return Math.cos(h);
  }
  function rightZ(h) {
    return -Math.sin(h);
  }

  function pushNode(x, z, h, curvature, turnRef) {
    const prev = nodes[nodes.length - 1];
    let s = headS;
    if (prev) {
      const ds = Math.hypot(x - prev.x, z - prev.z);
      if (ds < 0.01) return;
      s = prev.s + ds;
    }
    const zone = getZoneForS(s);
    const node = {
      s,
      x,
      z,
      heading: h,
      fx: forwardX(h),
      fz: forwardZ(h),
      rx: rightX(h),
      rz: rightZ(h),
      curvature,
      zoneId: zone.id,
      zoneMeta: zone,
      isSharpTurn: Boolean(turnRef),
      turnDir: turnRef ? turnRef.dir : 0,
      turnAngleDeg: turnRef ? turnRef.angleDeg : 0,
      turnRadiusM: turnRef ? turnRef.radiusM : Infinity,
    };
    nodes.push(node);
    headX = x;
    headZ = z;
    headH = h;
    headS = s;
  }

  function appendStraight(length, step = 5.0) {
    const steps = Math.max(1, Math.round(length / step));
    const ds = length / steps;
    const fx = forwardX(headH);
    const fz = forwardZ(headH);
    for (let i = 1; i <= steps; i++) {
      pushNode(headX + fx * ds, headZ + fz * ds, headH, 0, null);
    }
  }

  /**
   * Append a smooth sharp turn using either:
   *  - 'catmull': Centripetal Catmull-Rom spline anchored on circular arc control points
   *  - 'bezier':  Exact symmetric Cubic Bezier arc (split for hairpins > 95°)
   */
  function appendSharpTurn(angleDeg, dir, radiusM, forceSharpMeta = null) {
    const angleRad = THREE.MathUtils.degToRad(angleDeg);
    const safeMinR = Math.max(config.minSafeRadiusM, ROAD_CONFIG.totalRoadHalfWidth + 16);
    const R = THREE.MathUtils.clamp(radiusM, safeMinR, Math.max(config.maxRadiusM, 180));

    const startS = headS;
    const startX = headX;
    const startZ = headZ;
    const startH = headH;

    // Estimated arc length for smooth high-res sampling (~2.4m per sample inside corners)
    const approxArcLen = R * angleRad;
    const sampleCount = Math.max(16, Math.round(approxArcLen / 2.4));
    const endS = startS + approxArcLen;

    const isSharpCorner = forceSharpMeta === null ? angleDeg >= 55 : forceSharpMeta;
    const leadMin = config.warningLeadMinM;
    const leadMax = Math.max(leadMin + 5, config.warningLeadMaxM);
    const warnLead = Math.min(startS - 30, leadMin + rng() * (leadMax - leadMin));
    const warningS = Math.max(40, startS - Math.max(leadMin * 0.7, warnLead));

    const severity = isSharpCorner ? THREE.MathUtils.clamp((angleDeg - 55) / 95, 0.25, 1.0) : 0.1;
    const label = !isSharpCorner
      ? 'SWEEP'
      : angleDeg >= 120
        ? 'HAIRPIN'
        : angleDeg >= 85
          ? 'SHARP'
          : 'CURVE';

    const turnMeta = {
      id: turnIndex++,
      startS,
      endS,
      apexS: startS + approxArcLen * 0.5,
      warningS,
      dir, // +1 = left, -1 = right
      angleDeg: Math.round(angleDeg),
      radiusM: Math.round(R),
      severity,
      label,
      isGentle: !isSharpCorner,
      warningPlaced: !isSharpCorner, // Only place sharp-turn warning signs before actual sharp turns
    };

    // Circle center sits to the LEFT (-right) for left turns (+1), or RIGHT (+right) for right turns (-1)
    const cX = startX - dir * rightX(startH) * R;
    const cZ = startZ - dir * rightZ(startH) * R;

    const rawPts = [];

    if (config.curveType === 'bezier') {
      // Split tight hairpins (> 93°) into 2 symmetric cubic Bezier arcs so radius stays crisp & true
      const subCount = angleDeg > 93 ? 2 : 1;
      const subAngle = angleRad / subCount;
      const handleLen = R * (4 / 3) * Math.tan(subAngle / 4);
      const stepsPerSub = Math.max(10, Math.round(sampleCount / subCount));

      for (let k = 0; k < subCount; k++) {
        const h0 = startH + dir * subAngle * k;
        const h1 = startH + dir * subAngle * (k + 1);
        const p0 = new THREE.Vector3(cX + dir * rightX(h0) * R, 0, cZ + dir * rightZ(h0) * R);
        const p3 = new THREE.Vector3(cX + dir * rightX(h1) * R, 0, cZ + dir * rightZ(h1) * R);
        const p1 = p0.clone().add(new THREE.Vector3(forwardX(h0) * handleLen, 0, forwardZ(h0) * handleLen));
        const p2 = p3.clone().add(new THREE.Vector3(-forwardX(h1) * handleLen, 0, -forwardZ(h1) * handleLen));
        const bez = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
        const startI = k === 0 ? 1 : 1;
        for (let i = startI; i <= stepsPerSub; i++) {
          rawPts.push(bez.getPoint(i / stepsPerSub));
        }
      }
    } else {
      // Centripetal Catmull-Rom spline anchored on exact circular arc points + gentle lead handles
      const arcAnchors = Math.max(6, Math.round(angleDeg / 22));
      const controlPts = [];
      for (let i = 0; i <= arcAnchors; i++) {
        const t = i / arcAnchors;
        const h = startH + dir * angleRad * t;
        controlPts.push(new THREE.Vector3(cX + dir * rightX(h) * R, 0, cZ + dir * rightZ(h) * R));
      }
      const spline = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.5);
      for (let i = 1; i <= sampleCount; i++) {
        rawPts.push(spline.getPoint(i / sampleCount));
      }
    }

    // Compute smooth C1-continuous heading & eased curvature along the turn
    let prevX = startX;
    let prevZ = startZ;
    let prevH = startH;

    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      const nextP = i < rawPts.length - 1 ? rawPts[i + 1] : null;
      const dx = nextP ? nextP.x - prevX : p.x - prevX;
      const dz = nextP ? nextP.z - prevZ : p.z - prevZ;

      // Exact tangent angle in our XZ frame where forward = (-sin(h), -cos(h))
      let segH = Math.atan2(-dx, -dz);
      // Unwrap heading relative to prevH so it never jumps at ±PI
      let diff = segH - prevH;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const h = i === rawPts.length - 1 ? startH + dir * angleRad : prevH + diff;

      const t = (i + 1) / rawPts.length;
      // Smooth bell-shaped curvature profile eases entry & exit like a real road clothoid
      const easeProfile = Math.sin(Math.min(1, t) * Math.PI);
      const kappa = (dir / R) * (0.45 + 0.55 * easeProfile);

      pushNode(p.x, p.z, h, kappa, turnMeta);
      prevX = p.x;
      prevZ = p.z;
      prevH = h;
    }

    turnMeta.endS = headS;
    turnMeta.apexS = (startS + headS) * 0.5;
    turns.push(turnMeta);
  }

  function pickNextTurn() {
    const preset = getDifficultyPreset();
    const minA = Math.max(config.minAngleDeg, preset.minAngleDeg);
    const maxA = Math.min(config.maxAngleDeg, preset.maxAngleDeg);
    const lo = Math.min(minA, maxA);
    const hi = Math.max(minA, maxA);

    // Sample angle biased slightly sharper on harder presets
    const r = rng();
    const angleDeg = lo + (hi - lo) * Math.pow(r, 0.92);

    // Effective sharpness combines base sharpness with difficulty multiplier
    const effSharpness = THREE.MathUtils.clamp(config.sharpness * preset.sharpnessMul, 0.2, 1.0);

    // Tighter radius for higher sharpness & larger hairpin angle
    const angleTighten = THREE.MathUtils.lerp(1.12, 0.72, (angleDeg - 55) / 95);
    const sharpScale = THREE.MathUtils.lerp(1.45, 0.62, effSharpness);
    const radiusM = config.baseRadiusM * preset.radiusMul * sharpScale * angleTighten;

    // Alternate turn direction naturally (avoid >2 turns same way in a row)
    let dir = rng() > 0.5 ? 1 : -1;
    if (sameDirStreak >= 2) {
      dir = -lastTurnDir;
    } else if (rng() < 0.64) {
      dir = -lastTurnDir;
    }
    if (dir === lastTurnDir) sameDirStreak += 1;
    else sameDirStreak = 1;
    lastTurnDir = dir;

    const jitter = (rng() * 2 - 1) * config.intervalJitterM;
    const straightLen = Math.max(135, config.turnFrequencyM * preset.frequencyMul + jitter);

    return { straightLen, angleDeg, dir, radiusM };
  }

  function ensureGeneratedUpTo(targetS) {
    while (headS < targetS) {
      if (!config.enabled) {
        appendStraight(200, 6);
        continue;
      }
      if (config.trackMode === 'race') {
        const seg = RACE_TRACK_PATTERN[raceSeqIdx % RACE_TRACK_PATTERN.length];
        raceSeqIdx += 1;
        appendStraight(seg.straight, 5.5);
        appendSharpTurn(seg.angleDeg, seg.dir, seg.radiusM, seg.isSharp);
        continue;
      }
      const next = pickNextTurn();
      appendStraight(next.straightLen, 5.5);
      appendSharpTurn(next.angleDeg, next.dir, next.radiusM, true);
    }
  }

  function reset(newOverrides = {}) {
    config.trackMode = 'highway';
    Object.assign(config, newOverrides);
    rng = createRng(config.seed);
    nodes.length = 0;
    turns.length = 0;
    lastTurnDir = 1;
    sameDirStreak = 0;
    turnIndex = 0;
    raceSeqIdx = 0;

    // Start with a negative-S runway behind s=0 so Title/Garage orbit & traffic behind never clip
    headX = 0;
    headZ = 80;
    headH = 0;
    headS = -80;
    pushNode(0, 80, 0, 0, null);
    appendStraight(80 + Math.max(90, config.straightStartM), 5.0);

    // Pre-generate 1,200m of curved highway right from boot
    ensureGeneratedUpTo(1200);
  }

  // Binary search for interpolated sample at arbitrary arc-length s
  function sampleAt(s, out = null) {
    if (nodes.length === 0) reset();
    if (s > headS - 450) {
      ensureGeneratedUpTo(s + 950);
    }

    const res = out || {
      s: 0,
      x: 0,
      z: 0,
      heading: 0,
      fx: 0,
      fz: -1,
      rx: 1,
      rz: 0,
      curvature: 0,
      zoneId: 'city',
      zoneMeta: WORLD_ZONES[0],
      isSharpTurn: false,
      turnDir: 0,
      turnAngleDeg: 0,
      turnRadiusM: Infinity,
    };

    const clampedS = THREE.MathUtils.clamp(s, nodes[0].s, nodes[nodes.length - 1].s);

    let lo = 0;
    let hi = nodes.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (nodes[mid].s <= clampedS) lo = mid;
      else hi = mid;
    }

    const a = nodes[lo];
    const b = nodes[hi];
    const span = b.s - a.s;
    const t = span > 1e-5 ? THREE.MathUtils.clamp((clampedS - a.s) / span, 0, 1) : 0;

    const h = a.heading + (b.heading - a.heading) * t;
    res.s = clampedS;
    res.x = a.x + (b.x - a.x) * t;
    res.z = a.z + (b.z - a.z) * t;
    res.heading = h;
    res.fx = forwardX(h);
    res.fz = forwardZ(h);
    res.rx = rightX(h);
    res.rz = rightZ(h);
    res.curvature = a.curvature + (b.curvature - a.curvature) * t;
    res.zoneId = t < 0.5 ? a.zoneId : b.zoneId;
    res.zoneMeta = t < 0.5 ? a.zoneMeta : b.zoneMeta;
    res.isSharpTurn = a.isSharpTurn || b.isSharpTurn;
    res.turnDir = res.isSharpTurn ? (a.turnDir || b.turnDir) : 0;
    res.turnAngleDeg = res.isSharpTurn ? (a.turnAngleDeg || b.turnAngleDeg) : 0;
    res.turnRadiusM = res.isSharpTurn ? Math.min(a.turnRadiusM, b.turnRadiusM) : Infinity;
    return res;
  }

  /**
   * Maps road-local (s, lateralOffset d) to exact world XZ coordinates and tangent heading.
   */
  function toWorld(s, d = 0, out = null) {
    const sm = sampleAt(s);
    const res = out || { x: 0, z: 0, heading: 0, fx: 0, fz: -1, rx: 1, rz: 0, curvature: 0 };
    res.x = sm.x + sm.rx * d;
    res.z = sm.z + sm.rz * d;
    res.heading = sm.heading;
    res.fx = sm.fx;
    res.fz = sm.fz;
    res.rx = sm.rx;
    res.rz = sm.rz;
    res.curvature = sm.curvature;
    return res;
  }

  /**
   * Returns active or upcoming sharp turn within warningDistanceM for HUD arrows & camera assist.
   */
  function getNextTurnInfo(s, warningDistanceM = 115) {
    for (let i = 0; i < turns.length; i++) {
      const tr = turns[i];
      if (tr.isGentle) continue; // Only show sharp-turn warning badge before actual sharp turns
      if (tr.endS < s - 6) continue;
      const inTurn = s >= tr.startS && s <= tr.endS;
      const distToStart = tr.startS - s;
      if (inTurn || distToStart <= warningDistanceM) {
        return {
          visible: true,
          inTurn,
          distM: Math.max(0, Math.round(distToStart)),
          dir: tr.dir, // +1 left, -1 right
          angleDeg: tr.angleDeg,
          radiusM: tr.radiusM,
          severity: tr.severity,
          label: tr.label,
          turnId: tr.id,
        };
      }
      break;
    }
    return {
      visible: false,
      inTurn: false,
      distM: Infinity,
      dir: 0,
      angleDeg: 0,
      radiusM: Infinity,
      severity: 0,
      label: '',
      turnId: -1,
    };
  }

  function getTurnsInRange(sMin, sMax) {
    const out = [];
    for (let i = 0; i < turns.length; i++) {
      const tr = turns[i];
      if (tr.endS >= sMin && tr.warningS <= sMax) {
        out.push(tr);
      }
    }
    return out;
  }

  function setDifficulty(difficultyId) {
    if (!TURN_DIFFICULTY_PRESETS[difficultyId]) return;
    config.difficulty = difficultyId;
  }

  function getConfig() {
    return { ...config };
  }

  reset();

  return {
    config,
    reset,
    setDifficulty,
    getDifficultyPreset,
    getConfig,
    ensureGeneratedUpTo,
    sampleAt,
    toWorld,
    getZoneAtS: getZoneForS,
    getNextTurnInfo,
    getTurnsInRange,
    getTotalGeneratedS: () => headS,
  };
}
