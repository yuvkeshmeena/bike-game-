/**
 * REAL BIKE SIMULATOR — Main Game Engine & UI Orchestrator
 * Pure HTML5 + CSS3 + Vanilla JavaScript + Three.js
 * Zero React, Zero TypeScript, Zero Backend, Zero External Paid Assets.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  LIVERIES,
  RIM_FINISHES,
  HELMET_FINISHES,
  EXHAUST_STYLES,
  TIME_PRESETS,
  CAMERA_MODES,
  BIKES,
  MISSIONS,
  TURN_DIFFICULTY_PRESETS,
  RACE_CONFIG,
  loadSaveData,
  persistSaveData,
  cloneDefaultSave,
} from './config.js';
import { createTextureLibrary } from './textures.js';
import { SoundEngine } from './audio.js';
import { createSportsBike } from './bike.js';
import { createRoadCurve } from './roadCurve.js';
import { createWorld } from './world.js';
import { createTrafficSystem } from './traffic.js';
import { createParticleSystem } from './particles.js';
import { createBikePhysics } from './physics.js';
import { createBikeInputController } from './controls.js';
import { createRaceMode } from './raceMode.js';
import { createCameraRig } from './camera.js';

// ---- Software WebGL Detection (Strictly for Rendering Cost & Pacing) ----
function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// ---- DOM Helper ----
const $ = (id) => document.getElementById(id);

function detectMobileDevice() {
  try {
    return (
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: none) and (pointer: coarse)').matches) ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    );
  } catch {
    return false;
  }
}

function boot() {
  const mount = $('canvas-mount');
  const fallback = $('webgl-fallback');
  const loadingScreen = $('loading-screen');
  const loadingFill = $('loading-bar-fill');
  const loadingText = $('loading-status');

  const setLoadProgress = (pct, msg) => {
    if (loadingFill) loadingFill.style.width = `${pct}%`;
    if (loadingText && msg) loadingText.textContent = msg;
  };
  const hideLoadingScreen = () => {
    if (!loadingScreen) return;
    loadingScreen.classList.add('fade-out');
    window.setTimeout(() => loadingScreen.classList.add('hidden'), 320);
  };

  setLoadProgress(18, 'Initializing 3D renderer...');

  // Check basic WebGL availability
  let renderer;
  const isSoftwareGl = detectSoftwareWebGL();
  const isMobile = detectMobileDevice();

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobile,
      powerPreference: 'high-performance',
    });
  } catch {
    hideLoadingScreen();
    fallback.classList.remove('hidden');
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const dprCap = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const initW = Math.max(1, window.innerWidth);
  const initH = Math.max(1, window.innerHeight);
  renderer.setSize(initW, initH);
  mount.appendChild(renderer.domElement);

  // WebGL context loss safety handlers
  let isContextLost = false;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    isContextLost = true;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    isContextLost = false;
  });

  // ---- Core Scene, Camera & Procedural Studio Environment Reflections ----
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, initW / initH, 0.15, 1100);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  // ---- Load Saved Garage, Settings & Records ----
  let hadSavedData = false;
  try {
    hadSavedData = Boolean(localStorage.getItem('real_bike_simulator_save_v1'));
  } catch {
    hadSavedData = false;
  }
  let saveData = loadSaveData();
  if (!hadSavedData && isMobile) {
    saveData.settings.quality = 'medium';
  }

  setLoadProgress(42, 'Generating procedural textures & audio...');

  // ---- Initialize Modular Subsystems ----
  const maxAniso = Math.min(isMobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy() || 1);
  const textures = createTextureLibrary(maxAniso);
  const sound = new SoundEngine();
  sound.setVolume(saveData.settings.volume);
  sound.setMuted(saveData.settings.muted);

  setLoadProgress(65, 'Building curved highway & motorcycles...');

  const roadCurve = createRoadCurve({ difficulty: saveData.settings.turnDifficulty });
  const world = createWorld(scene, textures, roadCurve);
  const bike = createSportsBike(textures, saveData.garage);
  scene.add(bike.root);

  setLoadProgress(84, 'Spawning highway traffic & physics...');

  const traffic = createTrafficSystem(scene, textures, roadCurve);
  const raceMode = createRaceMode(scene, roadCurve);
  const particles = createParticleSystem(scene);
  const physics = createBikePhysics(roadCurve);
  const cameraRig = createCameraRig(camera, renderer.domElement);

  const timeList = Object.values(TIME_PRESETS).map((t) => ({ id: t.id, name: t.name }));
  const unitList = [
    { id: 'kmh', name: 'KM/H' },
    { id: 'mph', name: 'MPH' },
  ];
  const qualityList = [
    { id: 'low', name: 'Low' },
    { id: 'medium', name: 'Med' },
    { id: 'high', name: 'High' },
  ];
  const touchControlsList = [
    { id: 'auto', name: 'Auto' },
    { id: 'on', name: 'On' },
    { id: 'off', name: 'Off' },
  ];
  const turnDifficultyList = Object.values(TURN_DIFFICULTY_PRESETS).map((p) => ({
    id: p.id,
    name: p.name,
  }));

  function applyTouchControls(mode = saveData.settings.touchControls) {
    const tc = $('touch-controls');
    const hud = $('hud-screen');
    if (!tc || !hud) return;
    const isCoarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    tc.classList.toggle('force-show', mode === 'on');
    tc.classList.toggle('force-hide', mode === 'off');
    const visible = mode === 'on' || (mode === 'auto' && isCoarse);
    hud.classList.toggle('controls-visible', visible);
  }

  // Apply initial visual & quality settings
  function applyTimePreset(presetId, syncUi = true, instant = false) {
    saveData.settings.timeOfDay = presetId;
    world.applyTimePreset(presetId, instant);
    if (instant) {
      const preset = TIME_PRESETS[presetId] || TIME_PRESETS.sunset;
      renderer.toneMappingExposure = preset.exposure;
      bike.setHeadlightIntensity(preset.headlightIntensity);
      traffic.setLightBoost(preset.headlightIntensity);
    }
    persistSaveData(saveData);
    if (syncUi) syncAllOptionHighlights();
  }

  function applyQuality(quality, syncUi = true) {
    saveData.settings.quality = quality;
    traffic.setQuality(quality);
    if (!isSoftwareGl) {
      const shadowsOn = quality !== 'low';
      renderer.shadowMap.enabled = shadowsOn;
      renderer.shadowMap.needsUpdate = true;
      world.setShadows(shadowsOn);
    }
    persistSaveData(saveData);
    if (syncUi) syncAllOptionHighlights();
  }

  applyQuality(saveData.settings.quality, false);
  applyTimePreset(saveData.settings.timeOfDay, false, true);

  // Reset bike and traffic around starting lane and frame camera cleanly before first render
  bike.root.position.set(physics.state.worldX, 0, physics.state.worldZ);
  bike.root.rotation.y = physics.state.heading;
  world.update(physics.state.z, saveData.settings.timeOfDay, 0.016, physics.state.worldX, physics.state.worldZ);
  traffic.resetAround(physics.state.z);
  cameraRig.update(0.016, 'title', saveData.settings.cameraMode, physics.state, bike, roadCurve);

  if (!isSoftwareGl && !isMobile) {
    renderer.compile(scene, camera);
  }
  setLoadProgress(100, 'Ready to ride');
  let loadingHidden = false;

  // ---- Game State Machine ----
  // Modes: 'title' | 'garage' | 'playing' | 'paused' | 'crashed'
  let gameMode = 'title';
  let prevScreenBeforeSettings = 'title';
  let previewBikeId = saveData.garage.selectedBikeId;
  let currentZoneId = 'city';
  let obstacleCooldown = 0;
  let crashTimeoutId = 0;
  let dashUpdateAccum = 0;
  let bannerTimer = 0;
  let flashTimer = 0;
  let frameId = 0;
  let lastTime = performance.now();
  let autoCycleTimer = 0;
  const cycleOrder = ['day', 'sunset', 'night'];

  // ---- Run Progression, Coins & Mission State ----
  let runCoins = 0;
  let lastCoinMilestone = 0;
  let missionElapsed = 0;
  let missionTimeLeft = 0;
  let checkpointsPassed = 0;
  let nextCheckpointZ = -260;
  let runEndReason = 'crash'; // 'crash' | 'timeout' | 'complete'

  function getBikeById(id) {
    return BIKES.find((b) => b.id === id) || BIKES[0];
  }

  function getActiveBike() {
    return getBikeById(saveData.garage.selectedBikeId);
  }

  function getActiveMission() {
    return MISSIONS.find((m) => m.id === saveData.progression.selectedMissionId) || MISSIONS[0];
  }

  function awardCoins(amount, playSound = false) {
    if (!amount || amount <= 0) return;
    runCoins += amount;
    saveData.progression.coins += amount;
    persistSaveData(saveData);
    updateRecordsDisplay();
    if (playSound) sound.playCoinChime();
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  // ---- Input Controller (Separated from Movement Physics & Remappable) ----
  const inputCtrl = createBikeInputController();
  const held = inputCtrl.state;

  inputCtrl.setIgnoreKeyboardPredicate((e) => {
    const code = e.code;
    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const isFormField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const settingsOpen = !$('settings-screen').classList.contains('hidden');
    if (code === 'Escape') return true; // Handled directly by UI modal listener below
    return isFormField || settingsOpen;
  });
  inputCtrl.setPreventDefaultPredicate(() => gameMode === 'playing');
  inputCtrl.on('hornPressed', () => sound.unlock());
  inputCtrl.on('freeSpinChanged', (enabled) => {
    const spinBtn = $('touch-spin-toggle');
    if (spinBtn) spinBtn.classList.toggle('active', enabled);
  });
  inputCtrl.on('command', ({ action }) => {
    if (action === 'camera' && gameMode === 'playing') {
      cycleCameraMode();
    } else if (action === 'time') {
      cycleTimeOfDay();
    } else if (action === 'mute') {
      toggleMute();
    } else if (action === 'restart' && gameMode === 'playing') {
      startRide();
    } else if (action === 'freeSpin' && gameMode === 'playing') {
      const on = inputCtrl.toggleFreeSpinMode();
      sound.playUiTick();
      showEventBanner(on ? '360° Free Spin ON' : 'Highway Steer Mode');
    } else if (action === 'confirm') {
      if (gameMode === 'title' || gameMode === 'crashed') startRide();
    }
  });

  function clearHeldInputs() {
    inputCtrl.releaseAll();
    sound.setHorn(false);
  }

  window.addEventListener('blur', clearHeldInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeldInputs();
  });
  document.addEventListener(
    'touchmove',
    (e) => {
      if (gameMode === 'playing') e.preventDefault();
    },
    { passive: false }
  );

  // ---- Screen Switching ----
  function clearCrashTimer() {
    if (crashTimeoutId) {
      clearTimeout(crashTimeoutId);
      crashTimeoutId = 0;
    }
  }

  let activeRideMode = 'mission'; // 'mission' | 'race'
  let countdownFlashTimer = 0;

  function formatRaceClock(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10);
    return `${m}:${String(whole).padStart(2, '0')}.${tenths}`;
  }

  function showCountdownText(text, isGo = false) {
    const el = $('race-countdown');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden', 'go');
    if (isGo) el.classList.add('go');
    countdownFlashTimer = isGo ? 0.78 : 0.92;
  }

  function setMode(nextMode) {
    if (nextMode !== 'crashed') clearCrashTimer();
    gameMode = nextMode;
    $('title-screen').classList.toggle('hidden', nextMode !== 'title');
    $('garage-screen').classList.toggle('hidden', nextMode !== 'garage');
    $('hud-screen').classList.toggle('hidden', nextMode !== 'playing');
    $('pause-screen').classList.toggle('hidden', nextMode !== 'paused');
    $('crash-screen').classList.toggle('hidden', nextMode !== 'crashed');
    const raceFinish = $('race-finish-screen');
    if (raceFinish) raceFinish.classList.toggle('hidden', nextMode !== 'race-finished');
    $('settings-screen').classList.add('hidden');

    const raceHud = $('race-hud');
    const missionHud = $('hud-mission-bar');
    const isRace = activeRideMode === 'race' && nextMode === 'playing';
    if (raceHud) raceHud.classList.toggle('hidden', !isRace);
    if (missionHud && isRace) missionHud.classList.add('hidden');
    const cd = $('race-countdown');
    if (cd && (!isRace || raceMode.state.phase !== 'countdown')) {
      cd.classList.add('hidden');
    }

    cameraRig.setAllowOrbit(nextMode === 'garage');
    updateRecordsDisplay();
    if (nextMode !== 'playing') {
      clearHeldInputs();
    }
    if (nextMode === 'title' || nextMode === 'garage') {
      activeRideMode = 'mission';
      raceMode.stopRace();
    }
  }

  function startRide() {
    clearCrashTimer();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    sound.unlock();
    sound.playUiTick();
    // Always ride the equipped unlocked motorcycle
    previewBikeId = saveData.garage.selectedBikeId;
    bike.setBikeModel(saveData.garage.selectedBikeId);
    physics.reset();
    roadCurve.reset({ difficulty: saveData.settings.turnDifficulty });
    world.resetRoad();
    bike.root.position.set(physics.state.worldX, 0, physics.state.worldZ);
    bike.root.rotation.y = physics.state.heading;
    bike.leanPivot.rotation.z = 0;
    bike.pitchPivot.position.y = 0.325;
    bike.pitchPivot.rotation.x = 0;
    bike.steerPivot.rotation.y = 0;
    traffic.resetAround(physics.state.z);
    world.update(physics.state.z, saveData.settings.timeOfDay, 0.016, physics.state.worldX, physics.state.worldZ);
    currentZoneId = world.getZoneAtZ(physics.state.z).id;
    obstacleCooldown = 0;

    // Reset coins & active mission
    runCoins = 0;
    lastCoinMilestone = 0;
    missionElapsed = 0;
    checkpointsPassed = 0;
    runEndReason = 'crash';

    const mission = getActiveMission();
    if (mission.type === 'checkpoints') {
      missionTimeLeft = mission.gateTimeSec;
      nextCheckpointZ = physics.state.z - 250;
      world.placeCheckpoint(nextCheckpointZ);
    } else if (mission.type === 'timed' || mission.type === 'survive') {
      missionTimeLeft = mission.timeLimitSec;
      world.hideCheckpoint();
    } else if (mission.type === 'free') {
      missionTimeLeft = 0;
      nextCheckpointZ = physics.state.z - 320;
      world.placeCheckpoint(nextCheckpointZ);
    } else {
      missionTimeLeft = 0;
      world.hideCheckpoint();
    }

    activeRideMode = 'mission';
    raceMode.stopRace();
    syncMissionHud();
    setMode('playing');
  }

  function startRaceMode() {
    clearCrashTimer();
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    sound.unlock();
    sound.playUiTick();
    activeRideMode = 'race';
    previewBikeId = saveData.garage.selectedBikeId;
    bike.setBikeModel(saveData.garage.selectedBikeId);
    physics.reset();
    // Player starts P8 on the right lane so all 7 colorful opponents line up ahead
    physics.state.x = 6.9;
    physics.state.worldX = 6.9;
    roadCurve.reset({ difficulty: 'easy', trackMode: 'race' });
    world.resetRoad();
    bike.root.position.set(physics.state.worldX, 0, physics.state.worldZ);
    bike.root.rotation.y = physics.state.heading;
    bike.leanPivot.rotation.z = 0;
    bike.pitchPivot.position.y = 0.325;
    bike.pitchPivot.rotation.x = 0;
    bike.steerPivot.rotation.y = 0;
    traffic.resetAround(physics.state.z + 9000); // Keep race track clean & fast on phones
    world.update(physics.state.z, saveData.settings.timeOfDay, 0.016, physics.state.worldX, physics.state.worldZ);
    currentZoneId = world.getZoneAtZ(physics.state.z).id;
    obstacleCooldown = 0;
    runCoins = 0;
    lastCoinMilestone = 0;

    raceMode.startRace();
    // Place glowing Start/Finish gate at the end of Lap 1
    world.placeCheckpoint(-RACE_CONFIG.lapLengthM);
    showCountdownText('3', false);
    setMode('playing');
  }

  function finishRaceMode() {
    const rank = raceMode.state.finishRank;
    const totalTime = raceMode.state.finishTimeSec;
    const reward = RACE_CONFIG.rewardsByRank[rank - 1] || 45;
    awardCoins(reward, true);
    sound.playMissionComplete();

    const posEl = $('race-finish-pos');
    const timeEl = $('race-finish-time');
    const coinsEl = $('race-finish-coins');
    const subEl = $('race-finish-sub');
    if (posEl) posEl.textContent = `${raceMode.getOrdinal(rank)} Place`;
    if (subEl) subEl.textContent = `Finished ${raceMode.getOrdinal(rank)} out of ${raceMode.state.totalRacers} riders`;
    if (timeEl) timeEl.textContent = formatRaceClock(totalTime);
    if (coinsEl) coinsEl.textContent = `+${reward}`;

    world.hideCheckpoint();
    setMode('race-finished');
  }

  function openGarage() {
    sound.unlock();
    sound.playUiTick();
    previewBikeId = saveData.garage.selectedBikeId;
    bike.setBikeModel(previewBikeId);
    syncAllOptionHighlights();
    setMode('garage');
  }

  function openSettings(fromMode) {
    sound.unlock();
    sound.playUiTick();
    prevScreenBeforeSettings = fromMode;
    $('settings-screen').classList.remove('hidden');
  }

  function closeSettings() {
    sound.playUiTick();
    $('settings-screen').classList.add('hidden');
    if (prevScreenBeforeSettings === 'paused') {
      $('pause-screen').classList.remove('hidden');
    }
  }

  function pauseGame() {
    if (gameMode !== 'playing') return;
    sound.playUiTick();
    const distKm = (physics.state.distanceM / 1000).toFixed(2);
    $('pause-summary').textContent = `Distance ${distKm} km · Score ${Math.floor(physics.state.score)}`;
    setMode('paused');
  }

  function resumeGame() {
    if (gameMode !== 'paused') return;
    sound.unlock();
    sound.playUiTick();
    if (physics.state.crashed) {
      setMode('crashed');
      return;
    }
    setMode('playing');
  }

  function cycleCameraMode() {
    const idx = CAMERA_MODES.findIndex((c) => c.id === saveData.settings.cameraMode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    saveData.settings.cameraMode = next.id;
    persistSaveData(saveData);
    syncAllOptionHighlights();
    sound.playUiTick();
  }

  function cycleTimeOfDay() {
    const keys = Object.keys(TIME_PRESETS);
    const idx = keys.indexOf(saveData.settings.timeOfDay);
    const nextKey = keys[(idx + 1) % keys.length];
    applyTimePreset(nextKey);
    sound.playUiTick();
  }

  function toggleMute() {
    sound.unlock();
    saveData.settings.muted = !saveData.settings.muted;
    sound.setMuted(saveData.settings.muted);
    persistSaveData(saveData);
    syncAudioUi();
  }

  function formatSpeed(kmh) {
    if (saveData.settings.unit === 'mph') {
      return { val: Math.round(kmh * 0.621371), label: 'MPH', suffix: 'mph' };
    }
    return { val: Math.round(kmh), label: 'KM/H', suffix: 'km/h' };
  }

  function showEventBanner(text) {
    const el = $('event-banner');
    el.textContent = text;
    el.classList.add('visible');
    bannerTimer = 1.15;
  }

  function triggerFlash(type) {
    const el = $('impact-flash');
    el.classList.remove('flash-red', 'flash-amber');
    void el.offsetWidth;
    el.classList.add(type === 'red' ? 'flash-red' : 'flash-amber');
    flashTimer = 0.22;
  }

  function finishRun(reason) {
    runEndReason = reason;
    physics.state.crashed = true;
    world.hideCheckpoint();
    sound.setHorn(false);

    const mission = getActiveMission();
    let bonusCoins = 0;

    if (reason === 'complete') {
      bonusCoins = mission.rewardCoins || 0;
      if (bonusCoins > 0) awardCoins(bonusCoins, false);
      if (!saveData.progression.completedMissions.includes(mission.id)) {
        saveData.progression.completedMissions.push(mission.id);
      }
      sound.playMissionComplete();
      triggerFlash('amber');
      showEventBanner(`Mission Complete +${bonusCoins} Coins`);
    } else if (reason === 'timeout') {
      cameraRig.addTrauma(0.35);
      sound.playScrape(0.9);
      triggerFlash('red');
      showEventBanner('Time Expired');
    } else {
      physics.state.hitstopTimer = 0.065;
      cameraRig.addTrauma(0.95);
      sound.playCrash();
      triggerFlash('red');
      particles.spawnSparkBurst(physics.state.worldX, 0.6, physics.state.worldZ, 28, physics.state.speedMs);
    }

    // Update persistent best records
    let isNewBest = false;
    const finalScore = Math.floor(physics.state.score);
    if (physics.state.distanceM > saveData.records.bestDistanceM) {
      saveData.records.bestDistanceM = physics.state.distanceM;
      isNewBest = true;
    }
    if (finalScore > saveData.records.bestScore) {
      saveData.records.bestScore = finalScore;
      isNewBest = true;
    }
    if (physics.state.topSpeedKmh > saveData.records.bestTopSpeedKmh) {
      saveData.records.bestTopSpeedKmh = physics.state.topSpeedKmh;
    }
    persistSaveData(saveData);

    const heading = $('crash-heading');
    heading.classList.remove('complete', 'timeout');
    if (reason === 'complete') {
      heading.textContent = 'Mission Complete';
      heading.classList.add('complete');
    } else if (reason === 'timeout') {
      heading.textContent = 'Time Expired';
      heading.classList.add('timeout');
    } else {
      heading.textContent = 'Impact Detected';
    }

    const spd = formatSpeed(physics.state.topSpeedKmh);
    $('crash-distance').textContent = `${(physics.state.distanceM / 1000).toFixed(2)} km`;
    $('crash-topspeed').textContent = `${spd.val} ${spd.suffix}`;
    $('crash-nearmiss').textContent = String(physics.state.nearMisses);
    $('crash-score').textContent = String(finalScore);
    $('crash-coins').textContent = `+${runCoins}`;
    $('crash-total-coins').textContent = String(saveData.progression.coins);
    $('crash-new-best').textContent =
      reason === 'complete'
        ? `${mission.name} cleared · +${bonusCoins} mission bonus coins.`
        : isNewBest
        ? 'New personal best recorded.'
        : 'Ready for another run on the highway.';

    const nextBtn = $('btn-crash-next');
    const canAdvance = reason === 'complete' && mission.type !== 'free';
    nextBtn.classList.toggle('hidden', !canAdvance);

    clearCrashTimer();
    const delayMs = reason === 'complete' ? 520 : reason === 'timeout' ? 420 : 680;
    crashTimeoutId = window.setTimeout(() => {
      crashTimeoutId = 0;
      if (physics.state.crashed) {
        setMode('crashed');
      }
    }, delayMs);
  }

  function handleCrash() {
    finishRun('crash');
  }

  function updateRecordsDisplay() {
    $('best-distance-val').textContent = `${(saveData.records.bestDistanceM / 1000).toFixed(1)} km`;
    $('best-score-val').textContent = String(Math.floor(saveData.records.bestScore));
    const coinsStr = String(saveData.progression.coins);
    $('title-coins-val').textContent = coinsStr;
    $('garage-coins').textContent = coinsStr;
    $('hud-coins').textContent = coinsStr;
  }

  function syncMissionHud() {
    const mission = getActiveMission();
    const bar = $('hud-mission-bar');
    if (mission.type === 'free') {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    $('hud-mission-name').textContent = mission.name;

    let progress = 0;
    let label = '';
    if (mission.type === 'distance') {
      progress = Math.min(1, physics.state.distanceM / mission.target);
      label = `${(physics.state.distanceM / 1000).toFixed(2)} / ${(mission.target / 1000).toFixed(1)} km`;
    } else if (mission.type === 'survive') {
      progress = Math.min(1, missionElapsed / mission.target);
      label = `${formatClock(missionTimeLeft)} left`;
    } else if (mission.type === 'checkpoints') {
      progress = Math.min(1, checkpointsPassed / mission.target);
      label = `${checkpointsPassed}/${mission.target} · ${Math.ceil(Math.max(0, missionTimeLeft))}s`;
    } else if (mission.type === 'timed') {
      progress = Math.min(1, physics.state.distanceM / mission.target);
      label = `${(physics.state.distanceM / 1000).toFixed(1)}/${(mission.target / 1000).toFixed(1)} km · ${formatClock(missionTimeLeft)}`;
    }
    $('hud-mission-fill').style.width = `${Math.round(progress * 100)}%`;
    $('hud-mission-progress').textContent = label;
  }

  function syncAudioUi() {
    const muted = saveData.settings.muted;
    $('icon-audio-on').classList.toggle('hidden', muted);
    $('icon-audio-off').classList.toggle('hidden', !muted);
    const btn = $('setting-mute-btn');
    btn.setAttribute('aria-pressed', String(muted));
    btn.textContent = muted ? 'Muted' : 'Enabled';
    $('setting-volume').value = String(saveData.settings.volume);
    $('setting-volume-val').textContent = `${Math.round(saveData.settings.volume * 100)}%`;

    const autoBtn = $('setting-auto-cycle-btn');
    const autoOn = saveData.settings.autoDayNight;
    autoBtn.setAttribute('aria-pressed', String(!autoOn));
    autoBtn.textContent = autoOn ? 'On' : 'Off';
  }

  // ---- Build Interactive Garage Swatches & Settings Controls ----
  function renderSwatches(containerId, items, activeId, onSelect) {
    const el = $(containerId);
    el.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${item.id === activeId ? ' active' : ''}`;
      btn.style.backgroundColor = item.swatch;
      btn.title = item.name;
      btn.setAttribute('aria-label', item.name);
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(item.id === activeId));
      btn.addEventListener('click', () => {
        sound.unlock();
        sound.playUiTick();
        onSelect(item.id);
      });
      el.appendChild(btn);
    });
  }

  function renderSegmented(containerId, items, activeId, onSelect) {
    const el = $(containerId);
    el.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `seg-btn${item.id === activeId ? ' active' : ''}`;
      btn.textContent = item.name;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(item.id === activeId));
      btn.addEventListener('click', () => {
        sound.unlock();
        sound.playUiTick();
        onSelect(item.id);
      });
      el.appendChild(btn);
    });
  }

  function renderMissionSelector() {
    const activeMission = getActiveMission();
    const shortLabels = {
      'free-ride': 'Free Ride',
      'distance-25': 'Distance',
      'survive-60': 'Survive',
      'checkpoints-8': 'Checkpoints',
      'timed-20': 'Timed',
    };
    renderSegmented(
      'title-mission-list',
      MISSIONS.map((m) => ({
        id: m.id,
        name: shortLabels[m.id] || m.name,
      })),
      activeMission.id,
      (id) => {
        saveData.progression.selectedMissionId = id;
        persistSaveData(saveData);
        renderMissionSelector();
      }
    );
    $('title-mission-desc').textContent = activeMission.desc;
    const rewardEl = $('title-mission-reward');
    if (activeMission.type === 'free') {
      rewardEl.textContent = 'Endless Coins';
    } else {
      const done = saveData.progression.completedMissions.includes(activeMission.id);
      rewardEl.textContent = done ? `Cleared · +${activeMission.rewardCoins}` : `+${activeMission.rewardCoins} Coins`;
    }
  }

  function renderGarageBikes() {
    const list = $('garage-bike-list');
    list.innerHTML = '';
    BIKES.forEach((b) => {
      const owned = saveData.garage.unlockedBikes.includes(b.id);
      const active = previewBikeId === b.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bike-select-btn${active ? ' active' : ''}`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(active));

      const left = document.createElement('div');
      const nameDiv = document.createElement('div');
      nameDiv.className = 'bike-btn-name';
      nameDiv.textContent = b.name;
      const classDiv = document.createElement('div');
      classDiv.className = 'bike-btn-class';
      classDiv.textContent = b.classTag;
      left.append(nameDiv, classDiv);

      const priceDiv = document.createElement('div');
      priceDiv.className = `bike-btn-price${owned ? ' owned' : ''}`;
      priceDiv.textContent =
        saveData.garage.selectedBikeId === b.id
          ? 'Equipped'
          : owned
          ? 'Owned'
          : `${b.price} Coins`;

      btn.append(left, priceDiv);
      btn.addEventListener('click', () => {
        sound.unlock();
        sound.playUiTick();
        previewBikeId = b.id;
        bike.setBikeModel(b.id);
        renderGarageBikes();
      });
      list.appendChild(btn);
    });

    const cur = getBikeById(previewBikeId);
    const owned = saveData.garage.unlockedBikes.includes(cur.id);
    const equipped = saveData.garage.selectedBikeId === cur.id;
    const spdFmt = formatSpeed(cur.stats.topSpeedKmh);

    $('spec-bike-name').textContent = cur.name;
    $('spec-bike-class').textContent = cur.classTag;
    $('spec-bike-desc').textContent = cur.desc;

    const statusEl = $('spec-bike-status');
    statusEl.classList.toggle('locked', !owned);
    statusEl.textContent = equipped ? 'Equipped' : owned ? 'Owned' : `${cur.price} Coins`;

    $('spec-bar-speed').style.width = `${Math.min(100, Math.round((cur.stats.topSpeedKmh / 350) * 100))}%`;
    $('spec-val-speed').textContent = String(spdFmt.val);
    $('spec-bar-accel').style.width = `${cur.stats.accel}%`;
    $('spec-val-accel').textContent = String(cur.stats.accel);
    $('spec-bar-handling').style.width = `${cur.stats.handling}%`;
    $('spec-val-handling').textContent = String(cur.stats.handling);
    $('spec-bar-braking').style.width = `${cur.stats.braking}%`;
    $('spec-val-braking').textContent = String(cur.stats.braking);

    const actionBtn = $('btn-garage-action');
    if (equipped) {
      actionBtn.textContent = 'Ride Now';
      actionBtn.disabled = false;
    } else if (owned) {
      actionBtn.textContent = 'Equip & Ride';
      actionBtn.disabled = false;
    } else if (saveData.progression.coins >= cur.price) {
      actionBtn.textContent = `Unlock · ${cur.price}`;
      actionBtn.disabled = false;
    } else {
      actionBtn.textContent = `Need ${cur.price - saveData.progression.coins} More`;
      actionBtn.disabled = true;
    }
  }

  function syncAllOptionHighlights() {
    renderMissionSelector();
    renderGarageBikes();

    renderSwatches('livery-swatches', LIVERIES, saveData.garage.liveryId, (id) => {
      saveData.garage.liveryId = id;
      bike.setLivery(id);
      persistSaveData(saveData);
      syncAllOptionHighlights();
    });

    renderSwatches('rim-swatches', RIM_FINISHES, saveData.garage.rimId, (id) => {
      saveData.garage.rimId = id;
      bike.setRimFinish(id);
      persistSaveData(saveData);
      syncAllOptionHighlights();
    });

    renderSwatches('helmet-swatches', HELMET_FINISHES, saveData.garage.helmetId, (id) => {
      saveData.garage.helmetId = id;
      bike.setHelmetFinish(id);
      persistSaveData(saveData);
      syncAllOptionHighlights();
    });

    renderSegmented('exhaust-options', EXHAUST_STYLES, saveData.garage.exhaustId, (id) => {
      saveData.garage.exhaustId = id;
      bike.setExhaustStyle(id);
      persistSaveData(saveData);
      syncAllOptionHighlights();
    });

    renderSegmented('time-options', timeList, saveData.settings.timeOfDay, (id) => {
      saveData.settings.autoDayNight = false;
      applyTimePreset(id);
    });

    renderSegmented('setting-time', timeList, saveData.settings.timeOfDay, (id) => {
      saveData.settings.autoDayNight = false;
      applyTimePreset(id);
    });

    renderSegmented('setting-camera', CAMERA_MODES, saveData.settings.cameraMode, (id) => {
      saveData.settings.cameraMode = id;
      persistSaveData(saveData);
      syncAllOptionHighlights();
    });

    renderSegmented('setting-unit', unitList, saveData.settings.unit, (id) => {
      saveData.settings.unit = id;
      persistSaveData(saveData);
      const spdNow = formatSpeed(physics.state.speedMs * 3.6);
      textures.updateDashTexture(spdNow.val, spdNow.label, physics.state.gear, physics.state.rpmRatio);
      syncAllOptionHighlights();
    });

    renderSegmented('setting-quality', qualityList, saveData.settings.quality, (id) => {
      applyQuality(id);
    });

    renderSegmented('setting-touch', touchControlsList, saveData.settings.touchControls, (id) => {
      saveData.settings.touchControls = id;
      persistSaveData(saveData);
      applyTouchControls(id);
      syncAllOptionHighlights();
    });

    renderSegmented('setting-turn-difficulty', turnDifficultyList, saveData.settings.turnDifficulty, (id) => {
      saveData.settings.turnDifficulty = id;
      persistSaveData(saveData);
      roadCurve.reset({ difficulty: id });
      world.resetRoad();
      if (gameMode === 'playing') {
        startRide();
      } else {
        world.update(physics.state.z, saveData.settings.timeOfDay, 0.016, physics.state.worldX, physics.state.worldZ);
        traffic.resetAround(physics.state.z);
      }
      syncAllOptionHighlights();
    });

    applyTouchControls(saveData.settings.touchControls);

    const activeCam = CAMERA_MODES.find((c) => c.id === saveData.settings.cameraMode) || CAMERA_MODES[0];
    $('hud-cam-label').textContent = activeCam.name;
    $('setting-sensitivity').value = String(saveData.settings.sensitivity);
    $('setting-sensitivity-val').textContent = `${saveData.settings.sensitivity.toFixed(2)}x`;
    syncAudioUi();
  }

  syncAllOptionHighlights();
  updateRecordsDisplay();

  // ---- Wire Button Events (Every Button Real & Functional) ----
  $('btn-play').addEventListener('click', startRide);
  $('btn-open-garage').addEventListener('click', openGarage);
  $('btn-open-settings').addEventListener('click', () => openSettings('title'));

  $('btn-garage-back').addEventListener('click', () => {
    sound.playUiTick();
    previewBikeId = saveData.garage.selectedBikeId;
    bike.setBikeModel(saveData.garage.selectedBikeId);
    setMode('title');
  });

  $('btn-garage-action').addEventListener('click', () => {
    sound.unlock();
    const cur = getBikeById(previewBikeId);
    const owned = saveData.garage.unlockedBikes.includes(cur.id);

    if (!owned) {
      if (saveData.progression.coins < cur.price) return;
      saveData.progression.coins -= cur.price;
      saveData.garage.unlockedBikes.push(cur.id);
      saveData.garage.selectedBikeId = cur.id;
      persistSaveData(saveData);
      sound.playUnlock();
      updateRecordsDisplay();
      syncAllOptionHighlights();
      return;
    }

    saveData.garage.selectedBikeId = cur.id;
    persistSaveData(saveData);
    startRide();
  });

  $('btn-garage-toggle').addEventListener('click', () => {
    const wrap = document.querySelector('.garage-dock-wrap');
    if (!wrap) return;
    const isCollapsed = wrap.classList.toggle('collapsed');
    $('btn-garage-toggle').setAttribute('aria-expanded', String(!isCollapsed));
    $('garage-toggle-label').textContent = isCollapsed ? 'Show Controls' : 'Hide Controls';
    sound.playUiTick();
  });

  $('btn-close-settings').addEventListener('click', closeSettings);
  $('btn-settings-done').addEventListener('click', closeSettings);

  $('setting-auto-cycle-btn').addEventListener('click', () => {
    sound.unlock();
    sound.playUiTick();
    saveData.settings.autoDayNight = !saveData.settings.autoDayNight;
    autoCycleTimer = 0;
    persistSaveData(saveData);
    syncAudioUi();
  });

  $('setting-sensitivity').addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    saveData.settings.sensitivity = val;
    $('setting-sensitivity-val').textContent = `${val.toFixed(2)}x`;
    persistSaveData(saveData);
  });

  $('setting-volume').addEventListener('input', (e) => {
    sound.unlock();
    const val = parseFloat(e.target.value);
    saveData.settings.volume = val;
    saveData.settings.muted = val === 0;
    sound.setVolume(val);
    sound.setMuted(saveData.settings.muted);
    persistSaveData(saveData);
    syncAudioUi();
  });

  $('setting-mute-btn').addEventListener('click', toggleMute);

  $('btn-reset-records').addEventListener('click', () => {
    sound.unlock();
    sound.playUiTick();
    saveData = cloneDefaultSave();
    previewBikeId = saveData.garage.selectedBikeId;
    persistSaveData(saveData);
    bike.setBikeModel(saveData.garage.selectedBikeId);
    bike.setLivery(saveData.garage.liveryId);
    bike.setRimFinish(saveData.garage.rimId);
    bike.setHelmetFinish(saveData.garage.helmetId);
    bike.setExhaustStyle(saveData.garage.exhaustId);
    applyTimePreset(saveData.settings.timeOfDay, false);
    applyQuality(saveData.settings.quality, false);
    roadCurve.reset({ difficulty: saveData.settings.turnDifficulty });
    world.resetRoad();
    sound.setVolume(saveData.settings.volume);
    sound.setMuted(saveData.settings.muted);
    updateRecordsDisplay();
    syncAllOptionHighlights();
  });

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreenUi() {
    const active = isFullscreenActive();
    for (const id of ['btn-hud-fullscreen', 'btn-title-fullscreen']) {
      const btn = $(id);
      if (btn) btn.setAttribute('aria-pressed', String(active));
    }
  }

  function toggleFullscreen() {
    sound.unlock();
    sound.playUiTick();
    try {
      const docEl = document.documentElement;
      if (isFullscreenActive()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
      } else {
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        if (req) Promise.resolve(req.call(docEl)).catch(() => {});
      }
    } catch {
      // Ignore if blocked by embedded iframe permissions (e.g., Blogger sandbox)
    }
  }

  document.addEventListener('fullscreenchange', syncFullscreenUi);
  document.addEventListener('webkitfullscreenchange', syncFullscreenUi);

  const titleFsBtn = $('btn-title-fullscreen');
  if (titleFsBtn) titleFsBtn.addEventListener('click', toggleFullscreen);
  const hudFsBtn = $('btn-hud-fullscreen');
  if (hudFsBtn) hudFsBtn.addEventListener('click', toggleFullscreen);

  $('btn-hud-camera').addEventListener('click', cycleCameraMode);
  $('btn-hud-time').addEventListener('click', () => {
    saveData.settings.autoDayNight = false;
    cycleTimeOfDay();
  });
  $('btn-hud-mute').addEventListener('click', toggleMute);
  $('btn-hud-pause').addEventListener('click', pauseGame);

  const raceModeBtn = $('btn-race-mode');
  if (raceModeBtn) raceModeBtn.addEventListener('click', startRaceMode);
  const raceRestartBtn = $('btn-race-restart');
  if (raceRestartBtn) raceRestartBtn.addEventListener('click', startRaceMode);
  const raceMenuBtn = $('btn-race-menu');
  if (raceMenuBtn) {
    raceMenuBtn.addEventListener('click', () => {
      sound.playUiTick();
      raceMode.stopRace();
      world.hideCheckpoint();
      setMode('title');
    });
  }

  $('btn-resume').addEventListener('click', resumeGame);
  $('btn-restart').addEventListener('click', () => {
    if (activeRideMode === 'race') startRaceMode();
    else startRide();
  });
  $('btn-pause-garage').addEventListener('click', openGarage);
  $('btn-pause-settings').addEventListener('click', () => {
    $('pause-screen').classList.add('hidden');
    openSettings('paused');
  });
  $('btn-pause-menu').addEventListener('click', () => {
    sound.playUiTick();
    raceMode.stopRace();
    world.hideCheckpoint();
    setMode('title');
  });

  $('btn-crash-next').addEventListener('click', () => {
    const idx = MISSIONS.findIndex((m) => m.id === saveData.progression.selectedMissionId);
    const nextIdx = (idx + 1) % MISSIONS.length;
    saveData.progression.selectedMissionId = MISSIONS[nextIdx].id;
    persistSaveData(saveData);
    syncAllOptionHighlights();
    startRide();
  });
  $('btn-crash-retry').addEventListener('click', startRide);
  $('btn-crash-garage').addEventListener('click', openGarage);
  $('btn-crash-menu').addEventListener('click', () => {
    sound.playUiTick();
    world.hideCheckpoint();
    setMode('title');
  });

  // ---- Escape / Modal Key Handling (Gameplay keys live in js/controls.js) ----
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) {
      const settingsOpen = !$('settings-screen').classList.contains('hidden');
      if (settingsOpen) {
        closeSettings();
      } else if (gameMode === 'playing') {
        pauseGame();
      } else if (gameMode === 'paused') {
        resumeGame();
      } else if (gameMode === 'garage') {
        setMode('title');
      }
    }
  });

  // ---- Touch & Mouse On-Screen Controls Binding ----
  const unlockSound = () => sound.unlock();
  inputCtrl.bindButton($('touch-steer-left'), 'left', unlockSound);
  inputCtrl.bindButton($('touch-steer-right'), 'right', unlockSound);
  inputCtrl.bindButton($('touch-gas'), 'race', unlockSound);
  inputCtrl.bindButton($('touch-brake'), 'brake', unlockSound);
  inputCtrl.bindButton($('touch-reverse'), 'reverse', unlockSound);
  inputCtrl.bindButton($('touch-horn'), 'horn', unlockSound);
  inputCtrl.bindButton($('touch-handbrake'), 'handbrake', unlockSound);

  const spinToggleBtn = $('touch-spin-toggle');
  if (spinToggleBtn) {
    spinToggleBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    spinToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      sound.unlock();
      sound.playUiTick();
      const on = inputCtrl.toggleFreeSpinMode();
      showEventBanner(on ? '360° Free Spin ON' : 'Highway Steer Mode');
    });
  }

  // ---- Responsive Resize ----
  window.addEventListener('resize', () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    applyTouchControls(saveData.settings.touchControls);
  });

  // ---- Software WebGL Fence Sync Pacing (Keeps Main Thread Responsive) ----
  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  // ---- Main Real-Time Game Loop ----
  function tick(now) {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const bs = physics.state;
    const activeBike = getActiveBike();

    // Optional smooth continuous Auto Day/Night Cycle
    if (saveData.settings.autoDayNight && gameMode !== 'paused') {
      autoCycleTimer += dt;
      if (autoCycleTimer >= 22) {
        autoCycleTimer = 0;
        const idx = cycleOrder.indexOf(saveData.settings.timeOfDay);
        const nextPreset = cycleOrder[(idx + 1) % cycleOrder.length];
        saveData.settings.timeOfDay = nextPreset;
        world.applyTimePreset(nextPreset, false);
      }
    }

    if (gameMode === 'playing') {
      if (obstacleCooldown > 0) obstacleCooldown = Math.max(0, obstacleCooldown - dt);

      const zone = world.getZoneAtZ(bs.z);
      const onJoint = world.isOnExpansionJoint(bs.z);
      const mission = getActiveMission();

      const isRace = activeRideMode === 'race';
      const inCountdown = isRace && raceMode.state.phase === 'countdown';

      if (!inCountdown) {
        physics.step(
          dt,
          held,
          saveData.settings.sensitivity,
          zone.bumpAmp,
          onJoint,
          zone.id,
          activeBike.physics
        );
      } else {
        // Hold bike steady on grid while allowing gentle launch rev visual feedback
        bs.speedMs = 0;
        bs.rpmRatio = THREE.MathUtils.damp(bs.rpmRatio, held.race ? 0.62 : 0.14, 10, dt);
      }

      if (countdownFlashTimer > 0) {
        countdownFlashTimer -= dt;
        if (countdownFlashTimer <= 0 && (!isRace || raceMode.state.phase !== 'countdown')) {
          const cd = $('race-countdown');
          if (cd) cd.classList.add('hidden');
        }
      }

      if (isRace) {
        const rev = raceMode.update(dt, bs);
        if (rev.countdownFired) {
          sound.playUiTick();
          showCountdownText(rev.countdownText, false);
        } else if (rev.goFired) {
          sound.playCoinChime();
          showCountdownText('GO!', true);
        }
        if (rev.collision) {
          // Racing Mode collisions slow the bike down — NEVER end the race!
          physics.applyDeflection(rev.collision.pushDir, RACE_CONFIG.playerSlowdownRetain, -0.95);
          cameraRig.addTrauma(0.4);
          sound.playScrape(0.9);
          triggerFlash('amber');
          particles.spawnSparkBurst(
            rev.collision.hitPoint.x,
            rev.collision.hitPoint.y,
            rev.collision.hitPoint.z,
            10,
            Math.max(10, Math.abs(bs.speedMs))
          );
          showEventBanner(`Bump · ${rev.collision.opponentName}`);
        }
        if (rev.lapAdvanced) {
          sound.playCoinChime();
          world.placeCheckpoint(-(rev.newLap * RACE_CONFIG.lapLengthM));
          showEventBanner(rev.newLap === RACE_CONFIG.totalLaps ? 'FINAL LAP!' : `Lap ${rev.newLap} / ${RACE_CONFIG.totalLaps}`);
        }
        // Update live Race HUD (Position, Lap, Timer)
        const rPos = $('race-pos-val');
        const rLap = $('race-lap-val');
        const rTime = $('race-timer-val');
        if (rPos) rPos.textContent = `${raceMode.getOrdinal(raceMode.state.rank)} / ${raceMode.state.totalRacers}`;
        if (rLap) rLap.textContent = `${raceMode.state.lap} / ${raceMode.state.totalLaps}`;
        if (rTime) rTime.textContent = formatRaceClock(raceMode.state.raceTimeSec);

        if (rev.finished) {
          finishRaceMode();
        }
      } else if (!bs.crashed) {
        // Distance coin milestone rewards (+10 coins per 250m)
        const milestone = Math.floor(bs.distanceM / 250);
        if (milestone > lastCoinMilestone) {
          lastCoinMilestone = milestone;
          awardCoins(10, true);
        }

        // Mission timers, checkpoint passes & completion checks
        missionElapsed += dt;
        if (mission.type === 'distance' && bs.distanceM >= mission.target) {
          finishRun('complete');
        } else if (mission.type === 'survive') {
          missionTimeLeft = Math.max(0, mission.timeLimitSec - missionElapsed);
          if (missionTimeLeft <= 0) {
            finishRun('complete');
          }
        } else if (mission.type === 'timed') {
          missionTimeLeft = Math.max(0, mission.timeLimitSec - missionElapsed);
          if (bs.distanceM >= mission.target) {
            finishRun('complete');
          } else if (missionTimeLeft <= 0) {
            finishRun('timeout');
          }
        } else if (mission.type === 'checkpoints') {
          missionTimeLeft -= dt;
          if (world.checkCheckpointPass(bs.z)) {
            checkpointsPassed += 1;
            awardCoins(25, true);
            bs.score += 200;
            showEventBanner(`Checkpoint ${checkpointsPassed}/${mission.target} +25 Coins`);
            if (checkpointsPassed >= mission.target) {
              finishRun('complete');
            } else {
              missionTimeLeft = mission.gateTimeSec;
              nextCheckpointZ = bs.z - 255;
              world.placeCheckpoint(nextCheckpointZ);
            }
          } else if (missionTimeLeft <= 0) {
            finishRun('timeout');
          }
        } else if (mission.type === 'free') {
          if (world.checkCheckpointPass(bs.z)) {
            awardCoins(25, true);
            bs.score += 120;
            showEventBanner('Gate Bonus +25 Coins');
            nextCheckpointZ = bs.z - 320;
            world.placeCheckpoint(nextCheckpointZ);
          }
        }
      }

      if (zone.id !== currentZoneId && !bs.crashed && !isRace) {
        currentZoneId = zone.id;
        showEventBanner(zone.name);
      }

      if (bs.shiftedUpThisFrame) {
        sound.playShiftPop();
        cameraRig.addTrauma(0.14);
      }

      if (bs.hitJointThisFrame) {
        cameraRig.addTrauma(0.08);
      }

      if (bs.kneeScrape && !bs.crashed) {
        cameraRig.addTrauma(0.04);
        const kneeW = roadCurve.toWorld(bs.s - 0.1, bs.x - Math.sign(bs.leanAngle) * 0.42);
        particles.spawnSparkBurst(kneeW.x, 0.14, kneeW.z, 2, bs.speedMs);
      }

      if (bs.scrapedEdge) {
        cameraRig.addTrauma(0.28);
        sound.playScrape(0.6);
        const edgeW = roadCurve.toWorld(bs.s + 0.3, bs.x + bs.scrapeSide * 0.45);
        particles.spawnSparkBurst(edgeW.x, 0.55, edgeW.z, 5, bs.speedMs);
      }

      // Roadside warning cone obstacle collision response (non-fatal slowdown in Racing Mode)
      if (!bs.crashed && obstacleCooldown <= 0 && !inCountdown) {
        const obsHit = world.checkRoadObstacleCollision(bs.x, bs.z);
        if (obsHit && obsHit.hit) {
          obstacleCooldown = 0.4;
          const pushDir = bs.x < obsHit.x ? -1 : 1;
          physics.applyDeflection(pushDir, isRace ? RACE_CONFIG.playerSlowdownRetain : 0.86, -0.75);
          cameraRig.addTrauma(0.32);
          sound.playScrape(0.75);
          particles.spawnSparkBurst(obsHit.x, 0.45, obsHit.z, 8, Math.abs(bs.speedMs));
          showEventBanner('Obstacle Contact');
        }
      }

      // Traffic AI update (hidden & skipped during Racing Mode for smooth mobile FPS!)
      if (!isRace) {
        const traf = traffic.update(dt, bs.x, bs.z, bs.speedMs, !bs.crashed);
        if (traf.collision && !bs.crashed) {
          const c = traf.collision;
          if (c.type === 'crash') {
            handleCrash();
          } else {
            physics.applyDeflection(c.pushDir, 0.72, -1.25);
            cameraRig.addTrauma(0.48);
            sound.playScrape(1.0);
            triggerFlash('amber');
            particles.spawnSparkBurst(c.hitPoint.x, c.hitPoint.y, c.hitPoint.z, 14, bs.speedMs);
            showEventBanner('Side Swipe');
          }
        } else if (traf.nearMissCount > 0 && !bs.crashed) {
          bs.nearMisses += traf.nearMissCount;
          const bonus = Math.round(150 * traf.nearMissIntensity * traf.nearMissCount);
          bs.score += bonus;
          awardCoins(15 * traf.nearMissCount, true);
          sound.playNearMiss(traf.nearMissIntensity);
          cameraRig.addTrauma(0.2);
          triggerFlash('amber');
          showEventBanner(`Near Miss +${bonus} · +${15 * traf.nearMissCount} Coins`);
        }
      }

      particles.update(dt, bs.worldX, bs.worldZ, Math.max(0, bs.speedMs), !bs.crashed, bs.worldYaw);

      // Update bike visual rig on curved highway surface with full 360° yaw rotation
      bike.root.position.set(bs.worldX, 0, bs.worldZ);
      bike.root.rotation.y = bs.worldYaw;
      bike.leanPivot.rotation.z = bs.leanAngle;
      bike.pitchPivot.position.y = 0.325 + bs.suspensionY;
      bike.pitchPivot.rotation.x = bs.pitchAngle;
      bike.steerPivot.rotation.y = bs.steerAngle;
      bike.frontWheel.rotation.x = -bs.wheelSpinFront;
      bike.rearWheel.rotation.x = -bs.wheelSpinRear;
      bike.torsoPivot.rotation.x = -bs.tuckRatio * 0.24;
      bike.riderGroup.position.x = -bs.leanAngle * 0.14;
      bike.setBrakingLight(bs.isBraking || bs.isReversing);

      const liveEnv = world.update(bs.z, saveData.settings.timeOfDay, dt, bs.worldX, bs.worldZ);
      renderer.toneMappingExposure = liveEnv.exposure;
      bike.setHeadlightIntensity(liveEnv.headlightIntensity);
      traffic.setLightBoost(liveEnv.headlightIntensity);

      // Update sound & dual-tone horn with distinct per-bike engine pitch
      const absSpeedMs = Math.abs(bs.speedMs);
      sound.update({
        active: true,
        speedRatio: absSpeedMs / activeBike.physics.maxSpeedMs,
        rpmRatio: bs.rpmRatio,
        throttle: held.race || held.reverse ? 1 : 0,
        braking: bs.isBraking,
        idleMode: false,
        enginePitchMul: activeBike.enginePitchMul,
      });
      sound.setHorn(held.horn && !bs.crashed);

      // Update HUD DOM
      const kmh = absSpeedMs * 3.6;
      const spd = formatSpeed(kmh);
      const limitInfo = formatSpeed(zone.speedLimitKmh);
      $('hud-speed').textContent = String(spd.val);
      $('hud-unit').textContent = bs.isReversing ? `REV ${spd.label}` : spd.label;
      $('hud-speed-arc').style.strokeDashoffset = String(
        150.8 * (1 - Math.min(1, absSpeedMs / Math.max(86, activeBike.physics.maxSpeedMs)))
      );
      $('hud-gear').textContent = bs.displayGear || String(bs.gear);
      $('hud-rpm-fill').style.width = `${Math.round(bs.rpmRatio * 100)}%`;
      const leanDeg = Math.round(Math.abs((bs.leanAngle * 180) / Math.PI));
      const leanValEl = $('hud-lean-val');
      if (held.freeSpinMode || bs.isSpinning || Math.abs(bs.yawOffset) > 0.08) {
        leanValEl.textContent = `${bs.yawDeg}\u00B0`;
        leanValEl.classList.toggle('sharp', true);
        $('hud-lean-label').textContent = 'Yaw';
      } else {
        leanValEl.textContent = `${leanDeg}\u00B0`;
        leanValEl.classList.toggle('sharp', bs.sharpTurnActive);
        $('hud-lean-label').textContent = bs.sharpTurnActive ? 'Sharp' : 'Lean';
      }
      $('hud-score').textContent = String(Math.floor(bs.score));
      $('hud-coins').textContent = String(saveData.progression.coins);
      $('hud-distance').textContent = `${(bs.distanceM / 1000).toFixed(2)} km`;
      $('hud-nearmiss').textContent = String(bs.nearMisses);
      $('hud-zone-name').textContent = zone.name;
      $('hud-zone-limit').textContent = `Limit ${limitInfo.val}`;
      syncMissionHud();

      // Update Sharp Turn warning badge (within 115m or inside a curve)
      const turnInfo = roadCurve.getNextTurnInfo(bs.s, 115);
      const turnEl = $('hud-turn-warning');
      if (turnInfo.visible && !bs.crashed) {
        turnEl.classList.remove('hidden');
        turnEl.classList.toggle('in-turn', turnInfo.inTurn);
        $('hud-turn-arrow').classList.toggle('right', turnInfo.dir < 0);
        $('hud-turn-label').textContent = `${turnInfo.label} ${turnInfo.angleDeg}\u00B0`;
        $('hud-turn-dist').textContent = turnInfo.inTurn ? 'APEX' : `${turnInfo.distM}m`;
      } else {
        turnEl.classList.add('hidden');
      }

      // Update cockpit TFT screen at ~15 Hz
      dashUpdateAccum += dt;
      if (dashUpdateAccum >= 0.066) {
        dashUpdateAccum = 0;
        textures.updateDashTexture(spd.val, spd.label, bs.displayGear || bs.gear, bs.rpmRatio);
      }
    } else if (gameMode === 'title' || gameMode === 'garage') {
      const liveEnv = world.update(bs.z, saveData.settings.timeOfDay, dt, bs.worldX, bs.worldZ);
      renderer.toneMappingExposure = liveEnv.exposure;
      bike.setHeadlightIntensity(liveEnv.headlightIntensity);
      traffic.setLightBoost(liveEnv.headlightIntensity);
      traffic.update(dt, bs.x, bs.z, 0, false);
      particles.update(dt, bs.worldX, bs.worldZ, 0, false, bs.heading);
      bike.root.position.set(bs.worldX, 0, bs.worldZ);
      bike.root.rotation.y = bs.heading;
      bike.leanPivot.rotation.z = THREE.MathUtils.damp(bike.leanPivot.rotation.z, 0, 5, dt);
      bike.pitchPivot.rotation.x = THREE.MathUtils.damp(bike.pitchPivot.rotation.x, 0, 5, dt);
      bike.torsoPivot.rotation.x = Math.sin(now * 0.0018) * 0.018;
      bike.setBrakingLight(false);
      sound.setHorn(false);
      sound.update({
        active: true,
        speedRatio: 0,
        rpmRatio: 0.1,
        throttle: 0,
        braking: false,
        idleMode: true,
        enginePitchMul: getBikeById(gameMode === 'garage' ? previewBikeId : saveData.garage.selectedBikeId).enginePitchMul,
      });
    } else {
      const liveEnv = world.update(bs.z, saveData.settings.timeOfDay, dt, bs.worldX, bs.worldZ);
      renderer.toneMappingExposure = liveEnv.exposure;
      sound.setHorn(false);
      sound.update({ active: false, speedRatio: 0, rpmRatio: 0, throttle: 0, braking: false, idleMode: false });
    }

    // Banner / flash decay
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) $('event-banner').classList.remove('visible');
    }
    if (flashTimer > 0) {
      flashTimer -= dt;
      if (flashTimer <= 0) $('impact-flash').classList.remove('flash-red', 'flash-amber');
    }

    cameraRig.update(dt, gameMode, saveData.settings.cameraMode, bs, bike, roadCurve);
    if (!isContextLost) {
      renderer.render(scene, camera);
      if (!loadingHidden) {
        loadingHidden = true;
        hideLoadingScreen();
      }
    }

    if (isSoftwareGl && !isContextLost) {
      afterDraw(() => tick(performance.now()));
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  frameId = requestAnimationFrame(tick);
}

// Start once DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
