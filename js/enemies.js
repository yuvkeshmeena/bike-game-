/**
 * REAL BIKE SIMULATOR — Mission of Enemies & Mounted Vehicle Weapons
 *
 * Works seamlessly with both motorcycles and cars:
 *   - Fires twin energy/tracer rounds along the player's actual worldYaw heading
 *   - Spawns armored crimson raider vehicles with glowing red beacons & HP bars
 *   - Enemies weave, shoot back, and collide with the player
 *   - Vehicle health scales from garage specs (cars absorb far more damage than bikes)
 *   - Mini map reads ONLY `enemies` array for red dots (never ordinary traffic cars)
 */

import * as THREE from 'three';
import { ROAD_CONFIG, ENEMY_MISSION_CONFIG } from './config.js';

function createEnemyRaiderMesh(shared) {
  const root = new THREE.Group();

  const body = new THREE.Mesh(shared.bodyGeo, shared.bodyMat);
  body.position.set(0, 0.56, 0);
  body.castShadow = true;
  root.add(body);

  const hood = new THREE.Mesh(shared.hoodGeo, shared.armorMat);
  hood.position.set(0, 0.72, -1.52);
  root.add(hood);

  const cabin = new THREE.Mesh(shared.cabinGeo, shared.glassMat);
  cabin.position.set(0, 1.04, 0.16);
  root.add(cabin);

  // Glowing red roof beacon (makes enemies unmistakable on road)
  const beacon = new THREE.Mesh(shared.beaconGeo, shared.beaconMat);
  beacon.position.set(0, 1.38, 0.16);
  root.add(beacon);

  // Floating slim health bar above roof
  const hpBg = new THREE.Mesh(shared.hpBgGeo, shared.hpBgMat);
  hpBg.position.set(0, 1.68, 0.16);
  root.add(hpBg);

  const hpFill = new THREE.Mesh(shared.hpFillGeo, shared.hpFillMat);
  hpFill.position.set(0, 1.68, 0.18);
  root.add(hpFill);

  // Headlights / taillights
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(shared.hlGeo, shared.hlMat);
    hl.position.set(s * 0.64, 0.62, -2.28);
    root.add(hl);
    const tl = new THREE.Mesh(shared.tlGeo, shared.beaconMat);
    tl.position.set(s * 0.64, 0.64, 2.28);
    root.add(tl);
    for (const sz of [-1.38, 1.38]) {
      const w = new THREE.Mesh(shared.wheelGeo, shared.tireMat);
      w.position.set(s * 0.98, 0.35, sz);
      root.add(w);
    }
  }

  root.visible = false;
  return { root, beacon, hpFill };
}

export function createEnemyMissionSystem(scene, roadCurve) {
  const lanes = ROAD_CONFIG.forwardLaneCenters;
  const minD = ROAD_CONFIG.medianWidth / 2 + 1.15;
  const maxD = ROAD_CONFIG.totalRoadHalfWidth - 1.15;

  const group = new THREE.Group();
  scene.add(group);

  const shared = {
    bodyGeo: new THREE.BoxGeometry(1.98, 0.56, 4.5),
    hoodGeo: new THREE.BoxGeometry(1.88, 0.24, 1.2),
    cabinGeo: new THREE.BoxGeometry(1.62, 0.48, 2.0),
    beaconGeo: new THREE.BoxGeometry(0.95, 0.16, 0.28),
    hpBgGeo: new THREE.PlaneGeometry(1.7, 0.14),
    hpFillGeo: new THREE.PlaneGeometry(1.62, 0.1),
    hlGeo: new THREE.BoxGeometry(0.42, 0.12, 0.08),
    tlGeo: new THREE.BoxGeometry(0.44, 0.12, 0.08),
    wheelGeo: new THREE.CylinderGeometry(0.35, 0.35, 0.26, 12),
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x3b0f14, roughness: 0.42, metalness: 0.55 }),
    armorMat: new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.5, metalness: 0.7 }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.14, metalness: 0.85 }),
    tireMat: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 }),
    beaconMat: new THREE.MeshBasicMaterial({ color: 0xff2222 }),
    hlMat: new THREE.MeshBasicMaterial({ color: 0xff6b6b }),
    hpBgMat: new THREE.MeshBasicMaterial({ color: 0x0b0f17, side: THREE.DoubleSide }),
    hpFillMat: new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
  };
  shared.wheelGeo.rotateZ(Math.PI / 2);

  // Pool of enemy raiders
  const enemies = [];
  for (let i = 0; i < ENEMY_MISSION_CONFIG.maxActiveEnemies; i++) {
    const mesh = createEnemyRaiderMesh(shared);
    group.add(mesh.root);
    enemies.push({
      active: false,
      s: 0,
      d: lanes[1],
      targetD: lanes[1],
      targetOffsetS: 34,
      speedMs: 0,
      hp: ENEMY_MISSION_CONFIG.enemyMaxHealth,
      maxHp: ENEMY_MISSION_CONFIG.enemyMaxHealth,
      fireTimer: 1.5,
      hitCooldown: 0,
      weavePhase: Math.random() * Math.PI * 2,
      mesh,
    });
  }

  // Player projectile pool (bright cyan-gold tracer bolts)
  const playerBulletGeo = new THREE.BoxGeometry(0.14, 0.12, 1.45);
  const playerBulletMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const playerBullets = [];
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(playerBulletGeo, playerBulletMat);
    m.visible = false;
    group.add(m);
    playerBullets.push({ active: false, x: 0, y: 0.78, z: 0, vx: 0, vz: 0, life: 0 });
  }

  // Enemy projectile pool (bright crimson plasma bolts)
  const enemyBulletGeo = new THREE.SphereGeometry(0.2, 8, 6);
  const enemyBulletMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  const enemyBullets = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(enemyBulletGeo, enemyBulletMat);
    m.visible = false;
    group.add(m);
    enemyBullets.push({ active: false, x: 0, y: 0.85, z: 0, vx: 0, vz: 0, life: 0 });
  }

  const state = {
    active: false,
    phase: 'idle', // 'idle' | 'playing' | 'won' | 'lost'
    kills: 0,
    targetKills: ENEMY_MISSION_CONFIG.targetKills,
    health: 100,
    maxHealth: 100,
    coinsEarned: 0,
    spawnTimer: 0.8,
    fireCooldown: 0,
    barrelSide: 1,
    elapsedSec: 0,
    pulsePhase: 0,
  };

  function clearProjectiles() {
    for (const b of playerBullets) {
      b.active = false;
      b.m = null;
    }
    playerBullets.forEach((b, idx) => {
      // keep mesh references via array index below
      b.active = false;
    });
  }

  // Store mesh refs cleanly on bullet objects
  group.children
    .filter((c) => c.geometry === playerBulletGeo)
    .forEach((mesh, i) => {
      playerBullets[i].mesh = mesh;
    });
  group.children
    .filter((c) => c.geometry === enemyBulletGeo)
    .forEach((mesh, i) => {
      enemyBullets[i].mesh = mesh;
    });

  function hideAllBullets() {
    for (const b of playerBullets) {
      b.active = false;
      b.mesh.visible = false;
    }
    for (const b of enemyBullets) {
      b.active = false;
      b.mesh.visible = false;
    }
  }

  function spawnEnemy(playerS, preferOffsetS = null) {
    const slot = enemies.find((e) => !e.active);
    if (!slot) return false;
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    slot.active = true;
    slot.targetOffsetS = preferOffsetS !== null ? preferOffsetS : 28 + Math.random() * 44;
    slot.s = playerS + (preferOffsetS !== null ? preferOffsetS : 68 + Math.random() * 35);
    slot.d = lane;
    slot.targetD = lane;
    slot.speedMs = 28 + Math.random() * 16;
    slot.maxHp = ENEMY_MISSION_CONFIG.enemyMaxHealth;
    slot.hp = slot.maxHp;
    slot.fireTimer = 1.2 + Math.random() * 1.1;
    slot.hitCooldown = 0;
    slot.mesh.root.visible = true;
    slot.mesh.hpFill.scale.x = 1;
    slot.mesh.hpFill.position.x = 0;
    syncEnemyMesh(slot);
    return true;
  }

  function syncEnemyMesh(e) {
    const sm = roadCurve.sampleAt(e.s);
    e.mesh.root.position.set(sm.x + sm.rx * e.d, 0, sm.z + sm.rz * e.d);
    e.mesh.root.rotation.y = sm.heading;
    const ratio = Math.max(0.01, e.hp / e.maxHp);
    e.mesh.hpFill.scale.x = ratio;
    e.mesh.hpFill.position.x = -(1 - ratio) * 0.81;
  }

  function start(maxHealth = 100, playerS = 0) {
    state.active = true;
    state.phase = 'playing';
    state.kills = 0;
    state.targetKills = ENEMY_MISSION_CONFIG.targetKills;
    state.maxHealth = Math.max(50, maxHealth);
    state.health = state.maxHealth;
    state.coinsEarned = 0;
    state.spawnTimer = 1.8;
    state.fireCooldown = 0;
    state.elapsedSec = 0;
    hideAllBullets();
    for (const e of enemies) {
      e.active = false;
      e.mesh.root.visible = false;
    }
    // Spawn 3 initial enemy raiders visible down the 4-lane highway right away
    spawnEnemy(playerS, 40);
    spawnEnemy(playerS, 62);
    spawnEnemy(playerS, 84);
  }

  function stop() {
    state.active = false;
    state.phase = 'idle';
    hideAllBullets();
    for (const e of enemies) {
      e.active = false;
      e.mesh.root.visible = false;
    }
  }

  function firePlayerShot(playerState, isCar) {
    const slot = playerBullets.find((b) => !b.active);
    if (!slot) return false;
    const yaw = playerState.worldYaw || 0;
    // In Three.js forward is (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const side = state.barrelSide;
    state.barrelSide *= -1;
    const muzzleOffsetSide = isCar ? 0.62 * side : 0.25 * side;
    const muzzleOffsetFwd = isCar ? 2.15 : 1.05;

    slot.active = true;
    slot.x = playerState.worldX + fwdX * muzzleOffsetFwd + rightX * muzzleOffsetSide;
    slot.y = isCar ? 0.8 : 0.72;
    slot.z = playerState.worldZ + fwdZ * muzzleOffsetFwd + rightZ * muzzleOffsetSide;
    const baseSpeed = Math.max(0, playerState.speedMs) + ENEMY_MISSION_CONFIG.playerBulletSpeedMs;
    slot.vx = fwdX * baseSpeed;
    slot.vz = fwdZ * baseSpeed;
    slot.life = 1.65;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.rotation.y = yaw;
    slot.mesh.visible = true;
    return true;
  }

  function spawnEnemyShot(enemy, playerState) {
    const slot = enemyBullets.find((b) => !b.active);
    if (!slot) return;
    const ex = enemy.mesh.root.position.x;
    const ez = enemy.mesh.root.position.z;
    const dx = playerState.worldX - ex;
    const dz = playerState.worldZ - ez;
    const dist = Math.hypot(dx, dz) || 1;
    const nx = dx / dist;
    const nz = dz / dist;
    slot.active = true;
    slot.x = ex + nx * 2.4;
    slot.y = 0.88;
    slot.z = ez + nz * 2.4;
    slot.vx = nx * ENEMY_MISSION_CONFIG.enemyBulletSpeedMs;
    slot.vz = nz * ENEMY_MISSION_CONFIG.enemyBulletSpeedMs;
    slot.life = 2.0;
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.visible = true;
  }

  function update(dt, playerState, wantsFire, isCar) {
    const events = {
      playerFired: false,
      enemyHit: false,
      enemyDestroyed: false,
      enemyHitPoint: null,
      playerDamaged: false,
      damageAmount: 0,
      won: false,
      lost: false,
    };
    if (!state.active || state.phase !== 'playing') return events;

    state.elapsedSec += dt;
    state.pulsePhase += dt * 10;
    if (state.fireCooldown > 0) state.fireCooldown = Math.max(0, state.fireCooldown - dt);

    // Fire mounted weapons when player presses F / FIRE button
    if (wantsFire && state.fireCooldown <= 0) {
      if (firePlayerShot(playerState, isCar)) {
        state.fireCooldown = ENEMY_MISSION_CONFIG.playerFireCooldownSec;
        events.playerFired = true;
      }
    }

    // Spawn new enemy raiders until mission target kills reached
    const activeCount = enemies.reduce((acc, e) => acc + (e.active ? 1 : 0), 0);
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && activeCount < ENEMY_MISSION_CONFIG.maxActiveEnemies && state.kills + activeCount < state.targetKills + 2) {
      spawnEnemy(playerState.s);
      state.spawnTimer = ENEMY_MISSION_CONFIG.spawnIntervalSec;
    }

    // Update pulsing red roof beacons
    const beaconBright = 0.5 + 0.5 * Math.sin(state.pulsePhase);
    shared.beaconMat.color.setRGB(1.0, beaconBright * 0.25, beaconBright * 0.15);

    // Update enemy raiders
    for (const e of enemies) {
      if (!e.active) continue;
      if (e.hitCooldown > 0) e.hitCooldown = Math.max(0, e.hitCooldown - dt);

      const desiredS = playerState.s + e.targetOffsetS + Math.sin(state.elapsedSec * 0.5 + e.weavePhase) * 10;
      const gap = desiredS - e.s;
      const targetSpeed = THREE.MathUtils.clamp(playerState.speedMs + gap * 1.15, 16, 78);
      e.speedMs = THREE.MathUtils.damp(e.speedMs, targetSpeed, 3.2, dt);

      const sm = roadCurve.sampleAt(e.s);
      const dsDenom = Math.max(0.55, 1 - sm.curvature * e.d);
      e.s += (e.speedMs * dt) / dsDenom;

      // Keep drifting menacingly toward highway lanes
      e.targetD = THREE.MathUtils.clamp(
        lanes[Math.floor((Math.sin(state.elapsedSec * 0.35 + e.weavePhase) * 0.5 + 0.5) * (lanes.length - 0.01))],
        minD,
        maxD
      );
      e.d = THREE.MathUtils.damp(e.d, e.targetD, 1.8, dt);

      syncEnemyMesh(e);

      // Recycle if enemy somehow fell far behind
      if (e.s < playerState.s - 45) {
        e.s = playerState.s + 72;
        syncEnemyMesh(e);
      }

      // Enemy shoots at player when within engagement range
      const distPlayer = Math.hypot(e.mesh.root.position.x - playerState.worldX, e.mesh.root.position.z - playerState.worldZ);
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && distPlayer < 95 && e.s > playerState.s + 8) {
        spawnEnemyShot(e, playerState);
        e.fireTimer = ENEMY_MISSION_CONFIG.enemyFireCooldownSec + Math.random() * 0.9;
      }

      // Direct ram collision with player
      const ds = Math.abs(e.s - playerState.s);
      const dd = Math.abs(e.d - playerState.x);
      if (ds < 3.1 && dd < (isCar ? 1.85 : 1.25) && e.hitCooldown <= 0) {
        e.hitCooldown = 0.75;
        state.health = Math.max(0, state.health - ENEMY_MISSION_CONFIG.enemyCollisionDamage);
        events.playerDamaged = true;
        events.damageAmount = ENEMY_MISSION_CONFIG.enemyCollisionDamage;
      }
    }

    // Update player bullets & check hits on enemies
    for (const b of playerBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      for (const e of enemies) {
        if (!e.active) continue;
        const ex = e.mesh.root.position.x;
        const ez = e.mesh.root.position.z;
        if (Math.hypot(b.x - ex, b.z - ez) < 2.2) {
          b.active = false;
          b.mesh.visible = false;
          e.hp -= ENEMY_MISSION_CONFIG.playerBulletDamage;
          events.enemyHit = true;
          events.enemyHitPoint = { x: ex, y: 0.9, z: ez };
          if (e.hp <= 0) {
            e.active = false;
            e.mesh.root.visible = false;
            state.kills += 1;
            state.coinsEarned += ENEMY_MISSION_CONFIG.coinPerKill;
            events.enemyDestroyed = true;
            if (state.kills >= state.targetKills) {
              state.phase = 'won';
              state.coinsEarned += ENEMY_MISSION_CONFIG.completionBonusCoins;
              events.won = true;
            }
          }
          break;
        }
      }
    }

    // Update enemy bullets & check hits on player
    const hitRadius = isCar ? 1.55 : 1.0;
    for (const b of enemyBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, b.y, b.z);
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      if (Math.hypot(b.x - playerState.worldX, b.z - playerState.worldZ) < hitRadius) {
        b.active = false;
        b.mesh.visible = false;
        state.health = Math.max(0, state.health - ENEMY_MISSION_CONFIG.enemyBulletDamage);
        events.playerDamaged = true;
        events.damageAmount = ENEMY_MISSION_CONFIG.enemyBulletDamage;
      }
    }

    if (state.health <= 0 && state.phase === 'playing') {
      state.phase = 'lost';
      events.lost = true;
    }

    return events;
  }

  return {
    state,
    enemies,
    start,
    stop,
    update,
  };
}
