/**
 * REAL BIKE SIMULATOR — Central Configuration & Persistence
 * Pure vanilla JavaScript module (zero external dependencies).
 */

export const STORAGE_KEY = 'real_bike_simulator_save_v1';

export const ROAD_CONFIG = {
  laneCount: 8, // 4 wide lanes per direction (divided highway)
  laneWidth: 3.85,
  shoulderWidth: 2.2,
  medianWidth: 2.2,
  halfCarriageWidth: 4 * 3.85 + 2.2, // 17.6m per direction from median edge
  segmentLength: 100,
  segmentCount: 8, // 800m looping corridor
  get totalRoadHalfWidth() {
    return this.medianWidth / 2 + this.halfCarriageWidth;
  },
  // Lane centers in world X (0..3 = oncoming left, 4..7 = forward right)
  get allLaneCenters() {
    const halfMed = this.medianWidth / 2;
    const lw = this.laneWidth;
    return [
      -(halfMed + lw * 3.5),
      -(halfMed + lw * 2.5),
      -(halfMed + lw * 1.5),
      -(halfMed + lw * 0.5),
      halfMed + lw * 0.5,
      halfMed + lw * 1.5,
      halfMed + lw * 2.5,
      halfMed + lw * 3.5,
    ];
  },
  get forwardLaneCenters() {
    return this.allLaneCenters.slice(4);
  },
};

/**
 * Modular Sharp Turn Configuration (tweak angle, radius, sharpness, frequency, difficulty).
 * Used by js/roadCurve.js, js/world.js, js/physics.js, and js/camera.js.
 */
export const TURN_DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    name: 'Easy',
    minAngleDeg: 55,
    maxAngleDeg: 95,
    sharpnessMul: 0.72,
    radiusMul: 1.38,
    frequencyMul: 1.25,
    speedAssistMul: 1.15,
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    minAngleDeg: 60,
    maxAngleDeg: 130,
    sharpnessMul: 1.0,
    radiusMul: 1.0,
    frequencyMul: 1.0,
    speedAssistMul: 1.0,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    minAngleDeg: 85,
    maxAngleDeg: 150,
    sharpnessMul: 1.22,
    radiusMul: 0.78,
    frequencyMul: 0.8,
    speedAssistMul: 0.82,
  },
};

export const TURN_CONFIG = {
  enabled: true,
  curveType: 'catmull', // 'catmull' | 'bezier'
  minAngleDeg: 60, // Minimum sharp turn angle (degrees)
  maxAngleDeg: 150, // Maximum hairpin angle (degrees)
  sharpness: 0.72, // 0 = wide sweeping bend, 1 = tight hairpin
  baseRadiusM: 58, // Centerline curve radius in meters before sharpness/difficulty scaling
  minSafeRadiusM: 32, // Hard floor (> totalRoadHalfWidth + 17m) so inner barriers never pinch
  maxRadiusM: 120,
  straightStartM: 145, // Clean straight expressway for Title & Garage showcases
  turnFrequencyM: 300, // Average straight distance between sharp turns (meters)
  intervalJitterM: 85, // Random +/- spacing offset (set 0 for fixed intervals)
  warningLeadMinM: 55, // Warning sign distance before curve entry (meters)
  warningLeadMaxM: 90,
  speedAssistStrength: 0.24, // Subtle aerodynamic cornering scrub on high-speed hairpins
  centrifugalStrength: 0.19, // Lateral outward pull force proportional to curvature * v^2
  cameraBankFactor: 0.34, // Extra camera horizon roll following sharp road curvature
  cameraLookAheadM: 18, // Forward spline distance camera looks into the corner apex
  difficulty: 'medium', // 'easy' | 'medium' | 'hard'
  seed: 2026, // Deterministic seed (change for a different layout)
};

export const LIVERIES = [
  { id: 'corsa-red', name: 'Corsa Red', primary: '#c81e1e', secondary: '#161a22', accent: '#f8fafc', swatch: '#c81e1e' },
  { id: 'apex-amber', name: 'Apex Amber', primary: '#d97706', secondary: '#14171d', accent: '#fef3c7', swatch: '#f59e0b' },
  { id: 'cobalt-gp', name: 'Cobalt GP', primary: '#1d4ed8', secondary: '#0f172a', accent: '#e2e8f0', swatch: '#2563eb' },
  { id: 'track-emerald', name: 'British Green', primary: '#0f766e', secondary: '#15181e', accent: '#fcd34d', swatch: '#0d9488' },
  { id: 'stealth-carbon', name: 'Stealth Black', primary: '#1c2028', secondary: '#0d1015', accent: '#ef4444', swatch: '#282f3a' },
  { id: 'pearl-white', name: 'Pearl White', primary: '#eef2f6', secondary: '#1e2430', accent: '#dc2626', swatch: '#e2e8f0' },
];

export const RIM_FINISHES = [
  { id: 'gold', name: 'Forged Gold', color: '#c9a24b', metalness: 0.92, roughness: 0.22, swatch: '#c9a24b' },
  { id: 'gloss-black', name: 'Gloss Black', color: '#1b1f26', metalness: 0.65, roughness: 0.24, swatch: '#1b1f26' },
  { id: 'bronze', name: 'Satin Bronze', color: '#8f6948', metalness: 0.88, roughness: 0.3, swatch: '#8f6948' },
  { id: 'silver', name: 'Brushed Alloy', color: '#cbd5e1', metalness: 0.94, roughness: 0.2, swatch: '#cbd5e1' },
  { id: 'red', name: 'Anodized Red', color: '#b91c1c', metalness: 0.82, roughness: 0.26, swatch: '#b91c1c' },
];

export const HELMET_FINISHES = [
  { id: 'obsidian', name: 'Obsidian', color: '#14171f', visor: '#1e293b', visorIridescent: false, swatch: '#1f2937' },
  { id: 'pearl', name: 'White Gold', color: '#f1f5f9', visor: '#b45309', visorIridescent: true, swatch: '#f1f5f9' },
  { id: 'crimson', name: 'Crimson', color: '#b91c1c', visor: '#0f172a', visorIridescent: true, swatch: '#b91c1c' },
  { id: 'cobalt', name: 'Cobalt', color: '#1e40af', visor: '#0284c7', visorIridescent: true, swatch: '#1e40af' },
  { id: 'amber', name: 'Hi-Vis Amber', color: '#d97706', visor: '#0f172a', visorIridescent: false, swatch: '#d97706' },
];

export const EXHAUST_STYLES = [
  { id: 'underbelly', name: 'Underbelly' },
  { id: 'akra', name: 'Side Cone' },
  { id: 'twin', name: 'Twin Race' },
];

export const BIKES = [
  {
    id: 'apex-rr',
    type: 'bike',
    name: 'Apex RR-1000',
    classTag: 'Superbike',
    price: 0,
    defaultLivery: 'corsa-red',
    desc: 'Full-faired 1000cc track machine with balanced aero and razor-sharp cornering.',
    stats: { topSpeedKmh: 299, accel: 86, handling: 88, braking: 85, health: 100 },
    physics: { maxSpeedMs: 83.05, accelMul: 1.08, steerMul: 1.12, brakeMul: 1.0, stabilityMul: 1.0, maxHealth: 100 },
    enginePitchMul: 1.0,
  },
  {
    id: 'streetfighter-vx',
    type: 'bike',
    name: 'Streetfighter V-X',
    classTag: 'Naked Torque',
    price: 450,
    defaultLivery: 'apex-amber',
    desc: 'Stripped trellis frame, upright bars, and explosive low-end pull for tight hairpins.',
    stats: { topSpeedKmh: 278, accel: 94, handling: 96, braking: 89, health: 95 },
    physics: { maxSpeedMs: 77.2, accelMul: 1.2, steerMul: 1.24, brakeMul: 1.08, stabilityMul: 0.96, maxHealth: 95 },
    enginePitchMul: 0.84,
  },
  {
    id: 'phantom-gtr',
    type: 'bike',
    name: 'Phantom GT-R',
    classTag: 'Hyper Aero',
    price: 950,
    defaultLivery: 'cobalt-gp',
    desc: 'Long-tail endurance hyperbike engineered for blistering highway speed and late braking.',
    stats: { topSpeedKmh: 332, accel: 96, handling: 90, braking: 94, health: 110 },
    physics: { maxSpeedMs: 92.2, accelMul: 1.24, steerMul: 1.15, brakeMul: 1.16, stabilityMul: 1.05, maxHealth: 110 },
    enginePitchMul: 1.14,
  },
  {
    id: 'volt-ninja',
    type: 'bike',
    name: 'Volt Edge EV',
    classTag: 'Electric Sport',
    price: 1400,
    defaultLivery: 'track-emerald',
    desc: 'Direct-drive electric superbike delivering instant torque and agile laser handling.',
    stats: { topSpeedKmh: 318, accel: 99, handling: 95, braking: 92, health: 105 },
    physics: { maxSpeedMs: 88.3, accelMul: 1.32, steerMul: 1.22, brakeMul: 1.14, stabilityMul: 1.02, maxHealth: 105 },
    enginePitchMul: 1.32,
  },
];

export const CARS = [
  {
    id: 'vortex-gt',
    type: 'car',
    name: 'Vortex GT Coupe',
    classTag: 'Sport Coupe',
    price: 0,
    defaultLivery: 'cobalt-gp',
    desc: 'Wide-body rear-drive coupe with planted grip, reinforced frame, and dual hood cannons.',
    stats: { topSpeedKmh: 282, accel: 76, handling: 78, braking: 84, health: 160 },
    physics: { maxSpeedMs: 78.3, accelMul: 0.96, steerMul: 0.88, brakeMul: 1.04, stabilityMul: 1.5, maxHealth: 160 },
    enginePitchMul: 0.62,
  },
  {
    id: 'titan-rs',
    type: 'car',
    name: 'Titan RS Muscle',
    classTag: 'Armored Muscle',
    price: 600,
    defaultLivery: 'stealth-carbon',
    desc: 'Heavy-duty V8 street brawler built to shrug off enemy fire and hold rock-steady lines.',
    stats: { topSpeedKmh: 295, accel: 82, handling: 74, braking: 86, health: 220 },
    physics: { maxSpeedMs: 81.9, accelMul: 1.02, steerMul: 0.82, brakeMul: 1.06, stabilityMul: 1.85, maxHealth: 220 },
    enginePitchMul: 0.52,
  },
  {
    id: 'zephyr-x',
    type: 'car',
    name: 'Zephyr X Aero',
    classTag: 'Track Supercar',
    price: 1100,
    defaultLivery: 'corsa-red',
    desc: 'Mid-engine carbon supercar combining razor aero stability with formidable armor.',
    stats: { topSpeedKmh: 326, accel: 88, handling: 85, braking: 94, health: 185 },
    physics: { maxSpeedMs: 90.6, accelMul: 1.12, steerMul: 0.94, brakeMul: 1.18, stabilityMul: 1.65, maxHealth: 185 },
    enginePitchMul: 0.72,
  },
  {
    id: 'valkyrie-ev',
    type: 'car',
    name: 'Valkyrie EV-R',
    classTag: 'Hyper Electric',
    price: 1600,
    defaultLivery: 'pearl-white',
    desc: 'Quad-motor armored hypercar with colossal top speed, relentless stability, and heavy plating.',
    stats: { topSpeedKmh: 342, accel: 94, handling: 86, braking: 96, health: 205 },
    physics: { maxSpeedMs: 95.0, accelMul: 1.18, steerMul: 0.96, brakeMul: 1.22, stabilityMul: 1.8, maxHealth: 205 },
    enginePitchMul: 0.92,
  },
];

export const VEHICLES = [...BIKES, ...CARS];

export const ENEMY_MISSION_CONFIG = {
  targetKills: 10,
  spawnIntervalSec: 3.1,
  maxActiveEnemies: 6,
  playerFireCooldownSec: 0.17,
  playerBulletSpeedMs: 145,
  playerBulletDamage: 34,
  enemyMaxHealth: 100,
  enemyFireCooldownSec: 1.85,
  enemyBulletSpeedMs: 78,
  enemyBulletDamage: 12,
  enemyCollisionDamage: 20,
  coinPerKill: 35,
  completionBonusCoins: 350,
};

export const MISSIONS = [
  {
    id: 'free-ride',
    name: 'Free Ride',
    type: 'free',
    desc: 'Endless open highway. Collect coins from distance, near misses, and checkpoints.',
    target: 0,
    timeLimitSec: 0,
    gateTimeSec: 0,
    rewardCoins: 0,
  },
  {
    id: 'distance-25',
    name: 'Distance Target',
    type: 'distance',
    desc: 'Reach 2.5 km along the highway corridor.',
    target: 2500, // meters
    timeLimitSec: 0,
    gateTimeSec: 0,
    rewardCoins: 180,
  },
  {
    id: 'survive-60',
    name: 'Survive Traffic',
    type: 'survive',
    desc: 'Stay upright through heavy highway traffic for 60 seconds.',
    target: 60, // seconds
    timeLimitSec: 60,
    gateTimeSec: 0,
    rewardCoins: 220,
  },
  {
    id: 'checkpoints-8',
    name: 'Checkpoint Run',
    type: 'checkpoints',
    desc: 'Pass through 8 glowing highway gates before the gate timer expires.',
    target: 8, // gates
    timeLimitSec: 0,
    gateTimeSec: 18,
    rewardCoins: 280,
  },
  {
    id: 'timed-20',
    name: 'Timed Ride',
    type: 'timed',
    desc: 'Blast 2.0 km before the 42-second countdown hits zero.',
    target: 2000, // meters
    timeLimitSec: 42,
    gateTimeSec: 0,
    rewardCoins: 320,
  },
];

export const TIME_PRESETS = {
  sunset: {
    id: 'sunset',
    name: 'Sunset',
    skyTop: 0x1d2b53,
    skyMid: 0x6b4e71,
    skyHorizon: 0xf4a261,
    sunColor: 0xffd2a1,
    sunIntensity: 3.1,
    sunDir: [0.55, 0.26, -0.8],
    hemiSky: 0x7ea8d8,
    hemiGround: 0x4b3b32,
    hemiIntensity: 1.05,
    rimColor: 0xffb36b,
    rimIntensity: 1.1,
    fogColor: 0xd98f64,
    fogNear: 90,
    fogFar: 520,
    exposure: 1.12,
    streetLightIntensity: 1.6,
    windowEmissive: 0.65,
    headlightIntensity: 1.2,
  },
  day: {
    id: 'day',
    name: 'Daylight',
    skyTop: 0x2563a8,
    skyMid: 0x6fa8dc,
    skyHorizon: 0xd8ecfa,
    sunColor: 0xfff6e5,
    sunIntensity: 3.2,
    sunDir: [0.45, 0.72, -0.52],
    hemiSky: 0xbfe2ff,
    hemiGround: 0x5c5b4f,
    hemiIntensity: 1.2,
    rimColor: 0xdbeafe,
    rimIntensity: 0.6,
    fogColor: 0xc5dff2,
    fogNear: 110,
    fogFar: 580,
    exposure: 1.02,
    streetLightIntensity: 0.0,
    windowEmissive: 0.05,
    headlightIntensity: 0.25,
  },
  night: {
    id: 'night',
    name: 'Night',
    skyTop: 0x050814,
    skyMid: 0x0d152a,
    skyHorizon: 0x1e2c4a,
    sunColor: 0xa5c4ff,
    sunIntensity: 0.85,
    sunDir: [-0.45, 0.55, -0.7],
    hemiSky: 0x2c4270,
    hemiGround: 0x151821,
    hemiIntensity: 0.85,
    rimColor: 0xf59e0b,
    rimIntensity: 0.9,
    fogColor: 0x111a2e,
    fogNear: 75,
    fogFar: 460,
    exposure: 1.18,
    streetLightIntensity: 3.2,
    windowEmissive: 1.15,
    headlightIntensity: 2.8,
  },
};

export const CAMERA_MODES = [
  { id: 'chase', name: 'Chase' },
  { id: 'front', name: 'Front' },
  { id: 'cockpit', name: 'Cockpit' },
];

export const WORLD_ZONES = [
  { id: 'city', name: 'City Expressway', speedLimitKmh: 100, bumpAmp: 0.008, surfaceColor: 0x30343b },
  { id: 'bridge', name: 'Harbor Bridge', speedLimitKmh: 110, bumpAmp: 0.018, surfaceColor: 0x3b4048 },
  { id: 'mountain', name: 'Mountain Pass', speedLimitKmh: 90, bumpAmp: 0.022, surfaceColor: 0x33373d },
  { id: 'highway', name: 'Pacific Highway', speedLimitKmh: 120, bumpAmp: 0.01, surfaceColor: 0x2d3138 },
];

export const RACE_CONFIG = {
  totalLaps: 3,
  lapLengthM: 1200, // 1.2 km per lap × 3 laps = 3.6 km race
  countdownSec: 3,
  minCollisionCooldown: 0.55,
  playerSlowdownRetain: 0.68, // Collisions slow you down, never end the race
  opponentSlowdownRetain: 0.72,
  rewardsByRank: [250, 180, 130, 95, 75, 65, 55, 45],
  opponents: [
    {
      id: 'opp-crimson',
      name: 'Viper Red',
      color: 0xe11d48,
      accent: 0xfda4af,
      suitColor: 0x261216,
      baseSpeedMs: 56.5,
      accelMs2: 11.4,
      style: 'apex-hunter',
      preferredLaneIdx: 3,
      overtakeMarginM: 28,
      weaveAmp: 0.25,
      startRow: 0,
      startSide: 0,
    },
    {
      id: 'opp-cobalt',
      name: 'Apex Blue',
      color: 0x2563eb,
      accent: 0x93c5fd,
      suitColor: 0x0f172a,
      baseSpeedMs: 54.8,
      accelMs2: 11.0,
      style: 'smooth-rider',
      preferredLaneIdx: 4,
      overtakeMarginM: 26,
      weaveAmp: 0.14,
      startRow: 0,
      startSide: 1,
    },
    {
      id: 'opp-lime',
      name: 'Volt Lime',
      color: 0x65a30d,
      accent: 0xd9f99d,
      suitColor: 0x172010,
      baseSpeedMs: 53.2,
      accelMs2: 10.8,
      style: 'aggressive-weaver',
      preferredLaneIdx: 5,
      overtakeMarginM: 22,
      weaveAmp: 0.42,
      startRow: 1,
      startSide: 0,
    },
    {
      id: 'opp-orange',
      name: 'Blaze GT',
      color: 0xea580c,
      accent: 0xfdba74,
      suitColor: 0x23140b,
      baseSpeedMs: 51.6,
      accelMs2: 10.4,
      style: 'draft-climber',
      preferredLaneIdx: 3,
      overtakeMarginM: 25,
      weaveAmp: 0.22,
      startRow: 1,
      startSide: 1,
    },
    {
      id: 'opp-pearl',
      name: 'Ghost White',
      color: 0xe2e8f0,
      accent: 0x38bdf8,
      suitColor: 0x1e293b,
      baseSpeedMs: 50.0,
      accelMs2: 10.1,
      style: 'late-braker',
      preferredLaneIdx: 4,
      overtakeMarginM: 27,
      weaveAmp: 0.18,
      startRow: 2,
      startSide: 0,
    },
    {
      id: 'opp-violet',
      name: 'Pulse Purple',
      color: 0x9333ea,
      accent: 0xe9d5ff,
      suitColor: 0x1e102a,
      baseSpeedMs: 48.2,
      accelMs2: 9.8,
      style: 'top-speed-demon',
      preferredLaneIdx: 5,
      overtakeMarginM: 24,
      weaveAmp: 0.28,
      startRow: 2,
      startSide: 1,
    },
    {
      id: 'opp-gold',
      name: 'Solar Gold',
      color: 0xd97706,
      accent: 0xfef08a,
      suitColor: 0x1f190c,
      baseSpeedMs: 46.5,
      accelMs2: 9.5,
      style: 'steady-cruiser',
      preferredLaneIdx: 4,
      overtakeMarginM: 26,
      weaveAmp: 0.12,
      startRow: 3,
      startSide: 0,
    },
  ],
};

export const BIKE_CONTROLLER_CONFIG = {
  // Forward / Reverse Speed Limits (m/s — multiply by 3.6 for km/h)
  maxSpeedMs: 83.05, // ~299 km/h forward cap
  maxReverseSpeedMs: 12.5, // ~45 km/h reverse cap (lower than forward)

  // Smooth Acceleration Curve & Braking Forces (m/s²)
  baseAcceleration: 14.5, // Initial launch acceleration when holding RACE
  accelerationCurve: 0.78, // Exponent controlling ramp-up curve vs. speed ratio
  reverseAcceleration: 9.5, // Backward acceleration when holding REVERSE
  brakeForce: 30.0, // Strong braking force when holding BRAKE (stronger than friction)
  handbrakeForce: 38.0, // Extra sharp drift / stop force

  // Optional Natural Friction & Aerodynamic Drag
  enableFriction: true, // Set false for coasting with zero rolling/engine drag
  naturalFriction: 3.2, // Smooth slow-down rate when no pedal button is held (m/s²)
  aeroDrag: 0.00056, // Quadratic air resistance at high speeds

  // Independent 360-Degree Yaw Rotation (Horizontal Spin)
  allowFree360Yaw: true, // Enable full continuous 360° yaw rotation
  yawRotationSpeedRad: 2.65, // ~152 deg/s continuous horizontal spin speed
  yawSpinInPlaceMul: 1.0, // Spin speed multiplier when stationary or reversing
  yawDamping: 9.5, // Smooth angular ramp-up and settle (prevents instant snapping)
  highwayAutoAlignRate: 0.0, // 0 = keep exact rotated heading until player turns back

  // Remappable Keyboard Bindings (action -> array of KeyboardEvent.code)
  keyBindings: {
    race: ['KeyW', 'ArrowUp'],
    brake: ['KeyS', 'ArrowDown'],
    reverse: ['KeyX', 'KeyZ'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    handbrake: ['Space'],
    tuck: ['ShiftLeft', 'ShiftRight'],
    sharpTurn: ['KeyQ', 'KeyE'],
    horn: ['KeyH'],
    fire: ['KeyF'],
    freeSpin: ['KeyB'],
    camera: ['KeyC'],
    time: ['KeyL'],
    mute: ['KeyM'],
    restart: ['KeyR'],
    confirm: ['Enter'],
  },
};

export const PHYSICS_CONFIG = {
  maxSpeedMs: BIKE_CONTROLLER_CONFIG.maxSpeedMs,
  maxReverseMs: BIKE_CONTROLLER_CONFIG.maxReverseSpeedMs,
  accelerationGains: [13.5, 11.8, 9.8, 8.1, 6.6, 5.4], // Gradual, realistic sportbike pull per gear
  gearSpeedsMs: [18, 31, 45, 58, 71, 84],
  brakingDecel: BIKE_CONTROLLER_CONFIG.brakeForce,
  engineBrake: BIKE_CONTROLLER_CONFIG.naturalFriction,
  rollingFriction: 1.15, // Tire-to-asphalt rolling resistance (m/s^2 baseline)
  aeroDrag: BIKE_CONTROLLER_CONFIG.aeroDrag,
  maxSteerSpeed: 12.8,
  sharpTurnSteerMul: 1.55, // Sharp knee-down carving multiplier
  maxLeanRad: 0.64, // ~36.6 deg normal lean angle
  maxSharpLeanRad: 0.84, // ~48 deg knee-down sharp turn lean
  suspensionStiffness: 110, // Spring-damper vertical chassis stiffness
  suspensionDamping: 14,
  pitchStiffness: 68,
  pitchDamping: 11,
  sideSwipeSpeedRetain: 0.72,
  crashImpactThresholdMs: 26,
  idleRpm: 1450,
  redlineRpm: 14000,
};

export const DEFAULT_SAVE = {
  garage: {
    selectedVehicleId: 'apex-rr',
    selectedVehicleType: 'bike',
    selectedBikeId: 'apex-rr',
    unlockedBikes: ['apex-rr'],
    unlockedCars: ['vortex-gt'],
    liveryId: 'corsa-red',
    rimId: 'gold',
    helmetId: 'obsidian',
    exhaustId: 'akra',
  },
  settings: {
    timeOfDay: 'sunset',
    autoDayNight: false,
    cameraMode: 'chase',
    unit: 'kmh',
    quality: 'high',
    touchControls: 'auto', // 'auto' | 'on' | 'off'
    turnDifficulty: 'medium', // 'easy' | 'medium' | 'hard'
    sensitivity: 1.0,
    volume: 0.65,
    muted: false,
  },
  progression: {
    coins: 100,
    selectedMissionId: 'distance-25',
    completedMissions: [],
  },
  records: {
    bestDistanceM: 0,
    bestScore: 0,
    bestTopSpeedKmh: 0,
  },
};

export function cloneDefaultSave() {
  return {
    garage: {
      ...DEFAULT_SAVE.garage,
      unlockedBikes: [...DEFAULT_SAVE.garage.unlockedBikes],
      unlockedCars: [...DEFAULT_SAVE.garage.unlockedCars],
    },
    settings: { ...DEFAULT_SAVE.settings },
    progression: {
      ...DEFAULT_SAVE.progression,
      completedMissions: [...DEFAULT_SAVE.progression.completedMissions],
    },
    records: { ...DEFAULT_SAVE.records },
  };
}

export function loadSaveData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultSave();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return cloneDefaultSave();
    const g = parsed.garage && typeof parsed.garage === 'object' ? parsed.garage : {};
    const s = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    const p = parsed.progression && typeof parsed.progression === 'object' ? parsed.progression : {};
    const r = parsed.records && typeof parsed.records === 'object' ? parsed.records : {};

    const validBikeIds = new Set(BIKES.map((b) => b.id));
    const validCarIds = new Set(CARS.map((c) => c.id));
    const validVehicleIds = new Set(VEHICLES.map((v) => v.id));

    const unlockedRaw = Array.isArray(g.unlockedBikes)
      ? g.unlockedBikes.filter((id) => validBikeIds.has(id))
      : [];
    if (!unlockedRaw.includes('apex-rr')) unlockedRaw.unshift('apex-rr');
    const unlockedUnique = [...new Set(unlockedRaw)];

    const unlockedCarsRaw = Array.isArray(g.unlockedCars)
      ? g.unlockedCars.filter((id) => validCarIds.has(id))
      : [];
    if (!unlockedCarsRaw.includes('vortex-gt')) unlockedCarsRaw.unshift('vortex-gt');
    const unlockedCarsUnique = [...new Set(unlockedCarsRaw)];

    const allUnlocked = new Set([...unlockedUnique, ...unlockedCarsUnique]);
    const rawSel = g.selectedVehicleId || g.selectedBikeId;
    const selectedVehicleId =
      validVehicleIds.has(rawSel) && allUnlocked.has(rawSel) ? rawSel : 'apex-rr';
    const selectedVehicleType = validCarIds.has(selectedVehicleId) ? 'car' : 'bike';

    const validMissionIds = new Set(MISSIONS.map((m) => m.id));
    const completedRaw = Array.isArray(p.completedMissions)
      ? [...new Set(p.completedMissions.filter((id) => validMissionIds.has(id)))]
      : [];

    return {
      garage: {
        selectedVehicleId,
        selectedVehicleType,
        selectedBikeId: selectedVehicleId,
        unlockedBikes: unlockedUnique,
        unlockedCars: unlockedCarsUnique,
        liveryId: LIVERIES.some((x) => x.id === g.liveryId) ? g.liveryId : DEFAULT_SAVE.garage.liveryId,
        rimId: RIM_FINISHES.some((x) => x.id === g.rimId) ? g.rimId : DEFAULT_SAVE.garage.rimId,
        helmetId: HELMET_FINISHES.some((x) => x.id === g.helmetId) ? g.helmetId : DEFAULT_SAVE.garage.helmetId,
        exhaustId: EXHAUST_STYLES.some((x) => x.id === g.exhaustId) ? g.exhaustId : DEFAULT_SAVE.garage.exhaustId,
      },
      settings: {
        timeOfDay: TIME_PRESETS[s.timeOfDay] ? s.timeOfDay : DEFAULT_SAVE.settings.timeOfDay,
        autoDayNight: Boolean(s.autoDayNight),
        cameraMode: CAMERA_MODES.some((x) => x.id === s.cameraMode) ? s.cameraMode : DEFAULT_SAVE.settings.cameraMode,
        unit: s.unit === 'mph' ? 'mph' : 'kmh',
        quality: ['low', 'medium', 'high'].includes(s.quality) ? s.quality : DEFAULT_SAVE.settings.quality,
        touchControls: ['auto', 'on', 'off'].includes(s.touchControls) ? s.touchControls : 'auto',
        turnDifficulty: ['easy', 'medium', 'hard'].includes(s.turnDifficulty) ? s.turnDifficulty : DEFAULT_SAVE.settings.turnDifficulty,
        sensitivity: Number.isFinite(Number(s.sensitivity)) ? Math.min(1.6, Math.max(0.6, Number(s.sensitivity))) : DEFAULT_SAVE.settings.sensitivity,
        volume: Number.isFinite(Number(s.volume)) ? Math.min(1, Math.max(0, Number(s.volume))) : DEFAULT_SAVE.settings.volume,
        muted: Boolean(s.muted),
      },
      progression: {
        coins: Number.isFinite(Number(p.coins)) ? Math.max(0, Math.floor(Number(p.coins))) : DEFAULT_SAVE.progression.coins,
        selectedMissionId: validMissionIds.has(p.selectedMissionId)
          ? p.selectedMissionId
          : DEFAULT_SAVE.progression.selectedMissionId,
        completedMissions: completedRaw,
      },
      records: {
        bestDistanceM: Number.isFinite(Number(r.bestDistanceM)) ? Math.max(0, Number(r.bestDistanceM)) : 0,
        bestScore: Number.isFinite(Number(r.bestScore)) ? Math.max(0, Number(r.bestScore)) : 0,
        bestTopSpeedKmh: Number.isFinite(Number(r.bestTopSpeedKmh)) ? Math.max(0, Number(r.bestTopSpeedKmh)) : 0,
      },
    };
  } catch {
    return cloneDefaultSave();
  }
}

export function persistSaveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}
