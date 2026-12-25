/**
 * REAL BIKE SIMULATOR — Endless Curved Multi-Biome 3D Highway World Engine
 *
 * Dynamically builds seamless spline-extruded highway chunks around the player
 * from js/roadCurve.js, supporting sharp 60°–150° turns across 4 biomes:
 *   - City Expressway (skyscrapers, plazas, street lights, gantries)
 *   - Harbor Bridge (cable-stayed pylons, tension cables, deck trusses, bay water)
 *   - Mountain Pass (stepped granite cliff walls, stone retaining walls, alpine pines)
 *   - Pacific Highway (scenic open corridor, rolling embankments, distant skyline)
 *
 * Sharp-Turn Landmarks:
 *   - Painted red/white apex curbs on both inside and outside edges of every turn
 *   - Continuous steel guardrails & high-visibility amber/black outer chevron boards
 *   - Approach warning arrow signs placed 55m–90m ahead of each sharp turn
 *   - Accurate (s, d) curved-road obstacle collision & rotated 3D checkpoint gates
 */

import * as THREE from 'three';
import { ROAD_CONFIG, TIME_PRESETS, WORLD_ZONES } from './config.js';

function createRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createSkyDome() {
  const geo = new THREE.SphereGeometry(980, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x1d2b53) },
      midColor: { value: new THREE.Color(0x6b4e71) },
      horizonColor: { value: new THREE.Color(0xf4a261) },
      sunDir: { value: new THREE.Vector3(0.55, 0.26, -0.8).normalize() },
      sunColor: { value: new THREE.Color(0xffd2a1) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.26, h));
        sky = mix(sky, topColor, smoothstep(0.22, 0.85, h));

        float sunAmt = max(dot(d, normalize(sunDir)), 0.0);
        sky += sunColor * pow(sunAmt, 10.0) * 0.35;
        sky += sunColor * pow(sunAmt, 160.0) * 1.15;

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createMountainRange(colorHex, radius, heightMin, heightMax, seed) {
  const rng = createRng(seed);
  const group = new THREE.Group();
  const segments = 56;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  const positions = [];
  const indices = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const wave =
      Math.sin(angle * 5 + seed) * 0.35 +
      Math.sin(angle * 11 + seed * 0.7) * 0.2 +
      (rng() - 0.5) * 0.35;
    const h = heightMin + (heightMax - heightMin) * Math.max(0.08, 0.5 + wave);
    positions.push(x, -16, z);
    positions.push(x, h, z);
  }
  for (let i = 0; i < segments; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, t0, b1, b1, t0, t1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  group.add(new THREE.Mesh(geo, mat));
  return { group, mat };
}

/**
 * Generates procedural canvas texture for sharp-turn outer chevron arrow boards.
 */
function createChevronTexture(dir) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14171d';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#f59e0b';
  // Draw bold chevron pointing LEFT (dir > 0) or RIGHT (dir < 0)
  ctx.beginPath();
  if (dir > 0) {
    ctx.moveTo(188, 12);
    ctx.lineTo(116, 12);
    ctx.lineTo(44, 64);
    ctx.lineTo(116, 116);
    ctx.lineTo(188, 116);
    ctx.lineTo(116, 64);
  } else {
    ctx.moveTo(68, 12);
    ctx.lineTo(140, 12);
    ctx.lineTo(212, 64);
    ctx.lineTo(140, 116);
    ctx.lineTo(68, 116);
    ctx.lineTo(140, 64);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates procedural canvas texture for roadside sharp-turn warning signs.
 */
function createTurnWarningTexture(dir, angleDeg, label) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Amber diamond warning panel
  ctx.fillStyle = '#1a1e26';
  ctx.fillRect(0, 0, 256, 320);

  ctx.save();
  ctx.translate(128, 126);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-84, -84, 168, 168);
  ctx.strokeStyle = '#111419';
  ctx.lineWidth = 9;
  ctx.strokeRect(-72, -72, 144, 144);
  ctx.restore();

  // Curved arrow silhouette inside diamond
  ctx.strokeStyle = '#111419';
  ctx.fillStyle = '#111419';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const s = dir > 0 ? -1 : 1; // Visual left/right
  ctx.beginPath();
  ctx.moveTo(128 - s * 18, 180);
  if (angleDeg >= 120) {
    // Hairpin U-bend arrow
    ctx.lineTo(128 - s * 18, 98);
    ctx.arc(128 + s * 12, 98, 30, Math.PI, s > 0 ? 0 : Math.PI * 2, s < 0);
    ctx.lineTo(128 + s * 42, 142);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128 + s * 42, 164);
    ctx.lineTo(128 + s * 20, 128);
    ctx.lineTo(128 + s * 64, 128);
    ctx.closePath();
    ctx.fill();
  } else {
    // Sharp 60°–119° angled bend arrow
    ctx.lineTo(128 - s * 16, 124);
    ctx.quadraticCurveTo(128 - s * 16, 86, 128 + s * 28, 86);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128 + s * 56, 86);
    ctx.lineTo(128 + s * 18, 60);
    ctx.lineTo(128 + s * 18, 112);
    ctx.closePath();
    ctx.fill();
  }

  // Lower black plate showing turn severity & exact angle
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(20, 232, 216, 70);
  ctx.strokeStyle = '#111419';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 236, 208, 62);

  ctx.fillStyle = '#111419';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${angleDeg}° ${label}`, 128, 277);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates repeating red/white painted rumble curb texture for turn apexes.
 */
function createApexCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 64, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a flat ribbon BufferGeometry following roadCurve samples.
 */
function buildFlatRibbon(samples, dLeft, dRight, y, uvScaleV = 0.08, uvAcross = 1) {
  const n = samples.length;
  const pos = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  const idx = [];
  const s0 = samples[0].s;

  for (let i = 0; i < n; i++) {
    const sm = samples[i];
    const lx = sm.x + sm.rx * dLeft;
    const lz = sm.z + sm.rz * dLeft;
    const rx = sm.x + sm.rx * dRight;
    const rz = sm.z + sm.rz * dRight;

    const vi = i * 6;
    pos[vi] = lx;
    pos[vi + 1] = y;
    pos[vi + 2] = lz;
    pos[vi + 3] = rx;
    pos[vi + 4] = y;
    pos[vi + 5] = rz;

    const vCoord = (sm.s - s0) * uvScaleV;
    const ti = i * 4;
    uv[ti] = 0;
    uv[ti + 1] = vCoord;
    uv[ti + 2] = uvAcross;
    uv[ti + 3] = vCoord;

    if (i < n - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a 3D extruded rectangular wall/barrier/curb ribbon along roadCurve samples.
 */
function buildBoxRibbon(samples, dCenter, width, yBottom, yTop, uvScaleV = 0.2) {
  const n = samples.length;
  const hw = width * 0.5;
  const dL = dCenter - hw;
  const dR = dCenter + hw;

  // 4 faces per ring (left, top, right, each with crisp normals) -> 8 verts/ring (2 per face corner)
  // Actually use separate quads so flat normals are sharp and lighting looks solid!
  const pos = [];
  const uv = [];
  const idx = [];
  const s0 = samples[0].s;

  function addQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, vA, vB) {
    const base = pos.length / 3;
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    uv.push(0, vA, 1, vA, 0, vB, 1, vB);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  for (let i = 0; i < n - 1; i++) {
    const sA = samples[i];
    const sB = samples[i + 1];
    const vA = (sA.s - s0) * uvScaleV;
    const vB = (sB.s - s0) * uvScaleV;

    const aLx = sA.x + sA.rx * dL;
    const aLz = sA.z + sA.rz * dL;
    const aRx = sA.x + sA.rx * dR;
    const aRz = sA.z + sA.rz * dR;

    const bLx = sB.x + sB.rx * dL;
    const bLz = sB.z + sB.rz * dL;
    const bRx = sB.x + sB.rx * dR;
    const bRz = sB.z + sB.rz * dR;

    // Top face
    addQuad(aLx, yTop, aLz, aRx, yTop, aRz, bLx, yTop, bLz, bRx, yTop, bRz, vA, vB);
    // Left side wall (faces -right)
    addQuad(bLx, yBottom, bLz, aLx, yBottom, aLz, bLx, yTop, bLz, aLx, yTop, aLz, vB, vA);
    // Right side wall (faces +right)
    addQuad(aRx, yBottom, aRz, bRx, yBottom, bRz, aRx, yTop, aRz, bRx, yTop, bRz, vA, vB);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function createWorld(scene, textures, roadCurve) {
  const halfRoad = ROAD_CONFIG.totalRoadHalfWidth;
  const halfMed = ROAD_CONFIG.medianWidth / 2;
  const lw = ROAD_CONFIG.laneWidth;

  const CHUNK_LEN = 80;
  const CHUNKS_BEHIND = 1; // covers s - 80m behind bike
  const CHUNKS_AHEAD = 7; // covers s + 560m ahead of bike

  // ---- Sky Dome & Fog ----
  const skyDome = createSkyDome();
  scene.add(skyDome);

  const fog = new THREE.Fog(0xd98f64, 90, 520);
  scene.fog = fog;
  scene.background = new THREE.Color(0xd98f64);

  // ---- Lighting Rig ----
  const sunLight = new THREE.DirectionalLight(0xffd2a1, 3.1);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 160;
  sunLight.shadow.camera.left = -36;
  sunLight.shadow.camera.right = 36;
  sunLight.shadow.camera.top = 42;
  sunLight.shadow.camera.bottom = -32;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x7ea8d8, 0x4b3b32, 1.05);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0xffb36b, 1.1);
  rimLight.position.set(-20, 14, 30);
  scene.add(rimLight);

  // ---- Distant Mountain Rings (Track Player World XZ) ----
  const horizonGroup = new THREE.Group();
  const nearMountains = createMountainRange(0x3f4c63, 460, 28, 108, 17);
  const farMountains = createMountainRange(0x525e78, 670, 58, 172, 42);
  horizonGroup.add(nearMountains.group, farMountains.group);
  scene.add(horizonGroup);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x164a6c,
    roughness: 0.14,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  // Vast ground / water base plane following player XZ so tight hairpins never reveal empty void
  const worldFloorMat = new THREE.MeshStandardMaterial({
    map: textures.grassAlbedo,
    roughness: 0.96,
    metalness: 0.0,
  });
  const worldFloorGeo = new THREE.PlaneGeometry(1800, 1800);
  worldFloorGeo.rotateX(-Math.PI / 2);
  const worldFloor = new THREE.Mesh(worldFloorGeo, waterMat);
  worldFloor.position.y = -11.8;
  worldFloor.receiveShadow = true;
  scene.add(worldFloor);

  // ---- Shared Materials ----
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltAlbedo,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.86,
    metalness: 0.04,
  });

  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b58,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });

  const rockDarkMat = new THREE.MeshStandardMaterial({
    color: 0x43464b,
    roughness: 0.92,
    metalness: 0.05,
    flatShading: true,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x8e959e,
    roughness: 0.9,
    metalness: 0.04,
  });

  const bridgeSteelMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1e8,
    metalness: 0.72,
    roughness: 0.34,
  });

  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x9aa5b4,
    metalness: 0.82,
    roughness: 0.28,
  });

  const guardrailMat = new THREE.MeshStandardMaterial({
    color: 0xb4bcc6,
    metalness: 0.76,
    roughness: 0.35,
  });

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x3b424d,
    metalness: 0.75,
    roughness: 0.4,
  });

  const apexCurbTex = createApexCurbTexture();
  const apexCurbMat = new THREE.MeshStandardMaterial({
    map: apexCurbTex,
    roughness: 0.65,
    metalness: 0.06,
  });

  const chevronLeftTex = createChevronTexture(1);
  const chevronRightTex = createChevronTexture(-1);
  const chevronLeftMat = new THREE.MeshStandardMaterial({
    map: chevronLeftTex,
    emissiveMap: chevronLeftTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.15,
  });
  const chevronRightMat = new THREE.MeshStandardMaterial({
    map: chevronRightTex,
    emissiveMap: chevronRightTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.15,
  });

  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.55,
    metalness: 0.05,
  });

  const coneStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffd28a,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: 0xe6ebf2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const yellowLineMat = new THREE.MeshBasicMaterial({
    color: 0xeab308,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    metalness: 0.72,
    roughness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4f3b2b,
    roughness: 0.95,
    metalness: 0.02,
  });

  const foliageMats = [0x2f5a33, 0x3d6d37, 0x2a4e2f, 0x4c7338].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, metalness: 0.02 })
  );

  const buildingMats = textures.facades.map(
    (f) =>
      new THREE.MeshStandardMaterial({
        map: f.map,
        emissiveMap: f.emissiveMap,
        emissive: new THREE.Color(0xffe4b5),
        emissiveIntensity: 0.65,
        roughness: 0.55,
        metalness: 0.25,
      })
  );

  const roofTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2b313b,
    roughness: 0.72,
    metalness: 0.35,
  });

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Shared primitive geometries (never disposed during chunk churn)
  const sharedGeos = {
    coneBase: new THREE.BoxGeometry(0.56, 0.06, 0.56),
    coneBody: new THREE.ConeGeometry(0.26, 0.72, 10),
    coneBand: new THREE.CylinderGeometry(0.15, 0.19, 0.16, 10),
    post: new THREE.BoxGeometry(0.15, 0.94, 0.15),
    chevronBoard: new THREE.BoxGeometry(2.1, 1.05, 0.12),
    chevronPost: new THREE.BoxGeometry(0.12, 1.35, 0.12),
    lampMast: new THREE.CylinderGeometry(0.1, 0.17, 9.2, 8),
    lampArm: new THREE.BoxGeometry(2.6, 0.12, 0.14),
    lampHead: new THREE.BoxGeometry(0.7, 0.1, 0.28),
    signPost: new THREE.CylinderGeometry(0.12, 0.15, 3.8, 8),
    signPanel: new THREE.BoxGeometry(2.55, 3.15, 0.14),
    dashQuad: new THREE.PlaneGeometry(0.18, 4.4),
    jointStrip: new THREE.PlaneGeometry(halfRoad * 2, 0.55),
    trunkPine: new THREE.CylinderGeometry(0.16, 0.29, 3.2, 7),
    trunkBroad: new THREE.CylinderGeometry(0.16, 0.29, 3.6, 7),
    pineTier0: new THREE.ConeGeometry(2.1, 3.1, 8),
    pineTier1: new THREE.ConeGeometry(1.68, 2.75, 8),
    pineTier2: new THREE.ConeGeometry(1.26, 2.4, 8),
    crownMain: new THREE.DodecahedronGeometry(2.15, 1),
    crownPuff: new THREE.DodecahedronGeometry(1.3, 0),
    rockUnit: new THREE.DodecahedronGeometry(1, 1),
    unitBox: new THREE.BoxGeometry(1, 1, 1),
    beaconSphere: new THREE.SphereGeometry(0.32, 8, 8),
    towerBeacon: new THREE.SphereGeometry(0.42, 8, 8),
    gantryLeg: new THREE.CylinderGeometry(0.28, 0.34, 8.6, 8),
    gantryBeam: new THREE.BoxGeometry(halfRoad * 2 + 2.4, 0.65, 0.7),
    gantryPanel: new THREE.BoxGeometry(10.8, 3.2, 0.22),
  };
  sharedGeos.dashQuad.rotateX(-Math.PI / 2);
  sharedGeos.jointStrip.rotateX(-Math.PI / 2);

  // Cache warning sign textures per (dir, angleDeg) so they're created once
  const warningTexCache = new Map();
  function getWarningSignMat(dir, angleDeg, label) {
    const key = `${dir}_${angleDeg}_${label}`;
    if (warningTexCache.has(key)) return warningTexCache.get(key);
    const tex = createTurnWarningTexture(dir, angleDeg, label);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.1,
    });
    warningTexCache.set(key, mat);
    return mat;
  }

  // ---- Reusable Procedural Prop Builders ----
  function createTree(rng, forcePine = false) {
    const tree = new THREE.Group();
    const scale = 0.85 + rng() * 0.45;
    const isPine = forcePine || rng() > 0.45;
    const fMat = foliageMats[Math.floor(rng() * foliageMats.length)];

    const trunkH = isPine ? 3.2 : 3.6;
    const trunk = new THREE.Mesh(isPine ? sharedGeos.trunkPine : sharedGeos.trunkBroad, trunkMat);
    trunk.position.y = trunkH * 0.5;
    trunk.castShadow = true;
    tree.add(trunk);

    if (isPine) {
      const tiers = [sharedGeos.pineTier0, sharedGeos.pineTier1, sharedGeos.pineTier2];
      for (let i = 0; i < 3; i++) {
        const tier = new THREE.Mesh(tiers[i], fMat);
        tier.position.y = trunkH + i * 1.45 + 0.5;
        tier.castShadow = true;
        tree.add(tier);
      }
    } else {
      const mainCrown = new THREE.Mesh(sharedGeos.crownMain, fMat);
      mainCrown.position.y = trunkH + 1.5;
      mainCrown.scale.set(1.05, 0.88, 1.0);
      mainCrown.castShadow = true;
      tree.add(mainCrown);

      for (let i = 0; i < 2; i++) {
        const puff = new THREE.Mesh(sharedGeos.crownPuff, fMat);
        puff.position.set(
          (i === 0 ? -1 : 1) * (0.95 + rng() * 0.35),
          trunkH + 0.9 + rng() * 0.5,
          (rng() - 0.5) * 1.2
        );
        tree.add(puff);
      }
    }

    tree.scale.setScalar(scale);
    tree.rotation.y = rng() * Math.PI * 2;
    return tree;
  }

  function createBuilding(rng, heightTier) {
    const bGroup = new THREE.Group();
    const w = 12 + rng() * 14;
    const d = 12 + rng() * 14;
    const h = heightTier === 'tall' ? 42 + rng() * 56 : 16 + rng() * 24;
    const mat = buildingMats[Math.floor(rng() * buildingMats.length)];

    const base = new THREE.Mesh(sharedGeos.unitBox, mat);
    base.scale.set(w, h, d);
    base.position.y = h * 0.5;
    base.receiveShadow = true;
    bGroup.add(base);

    const trim = new THREE.Mesh(sharedGeos.unitBox, roofTrimMat);
    trim.scale.set(w + 0.7, 1.1, d + 0.7);
    trim.position.y = h + 0.35;
    bGroup.add(trim);

    if (heightTier === 'tall' && rng() > 0.35) {
      const tw = w * (0.58 + rng() * 0.18);
      const td = d * (0.58 + rng() * 0.18);
      const th = 8 + rng() * 16;
      const top = new THREE.Mesh(sharedGeos.unitBox, mat);
      top.scale.set(tw, th, td);
      top.position.y = h + th * 0.5;
      bGroup.add(top);

      if (rng() > 0.5) {
        const beacon = new THREE.Mesh(sharedGeos.beaconSphere, beaconMat);
        beacon.position.y = h + th + 1.2;
        bGroup.add(beacon);
      }
    }
    return bGroup;
  }

  function createStreetLight() {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(sharedGeos.lampMast, poleMat);
    mast.position.y = 4.6;
    g.add(mast);

    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(sharedGeos.lampArm, poleMat);
      arm.position.set(s * 1.25, 9.0, 0);
      arm.rotation.z = s * 0.14;
      g.add(arm);

      const lamp = new THREE.Mesh(sharedGeos.lampHead, lampGlowMat);
      lamp.position.set(s * 2.4, 9.12, 0);
      g.add(lamp);
    }
    return g;
  }

  function createHighwayGantry(signTex) {
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(sharedGeos.gantryLeg, poleMat);
      leg.position.set(s * (halfRoad + 1.1), 4.3, 0);
      g.add(leg);
    }
    const beam = new THREE.Mesh(sharedGeos.gantryBeam, poleMat);
    beam.position.set(0, 8.2, 0);
    g.add(beam);

    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.45,
      metalness: 0.1,
    });
    const signPanel = new THREE.Mesh(sharedGeos.gantryPanel, [
      poleMat,
      poleMat,
      poleMat,
      poleMat,
      signMat,
      poleMat,
    ]);
    signPanel.position.set(halfMed + lw * 1.5, 8.3, 0.48);
    g.add(signPanel);
    g.userData.disposeMats = [signMat];
    return g;
  }

  function createCableBridgePylon() {
    const g = new THREE.Group();
    const towerH = 38;
    const localGeos = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(sharedGeos.unitBox, bridgeSteelMat);
      leg.scale.set(2.1, towerH, 2.8);
      leg.position.set(s * (halfRoad + 2.2), towerH * 0.5 - 6, 0);
      leg.castShadow = true;
      g.add(leg);

      const tipBeacon = new THREE.Mesh(sharedGeos.towerBeacon, beaconMat);
      tipBeacon.position.set(s * (halfRoad + 2.2), towerH - 5.4, 0);
      g.add(tipBeacon);

      for (const dir of [-1, 1]) {
        for (let k = 1; k <= 4; k++) {
          const topY = 15 + k * 3.6;
          const deckZ = dir * (k * 7.2);
          const curve = new THREE.LineCurve3(
            new THREE.Vector3(s * (halfRoad + 1.8), topY, 0),
            new THREE.Vector3(s * (halfRoad + 1.5), 1.4, deckZ)
          );
          const tGeo = new THREE.TubeGeometry(curve, 1, 0.09, 5, false);
          localGeos.push(tGeo);
          g.add(new THREE.Mesh(tGeo, cableMat));
        }
      }
    }
    const upperBeam = new THREE.Mesh(sharedGeos.unitBox, bridgeSteelMat);
    upperBeam.scale.set(halfRoad * 2 + 5.6, 2.2, 2.2);
    upperBeam.position.set(0, 26.5, 0);
    g.add(upperBeam);

    const midBeam = new THREE.Mesh(sharedGeos.unitBox, bridgeSteelMat);
    midBeam.scale.set(halfRoad * 2 + 5.6, 1.5, 1.8);
    midBeam.position.set(0, 14.5, 0);
    g.add(midBeam);

    g.userData.disposeGeos = localGeos;
    return g;
  }

  function createWarningCone() {
    const c = new THREE.Group();
    const base = new THREE.Mesh(sharedGeos.coneBase, poleMat);
    base.position.y = 0.03;
    const body = new THREE.Mesh(sharedGeos.coneBody, coneMat);
    body.position.y = 0.4;
    body.castShadow = true;
    const band = new THREE.Mesh(sharedGeos.coneBand, coneStripeMat);
    band.position.y = 0.45;
    c.add(base, body, band);
    return c;
  }

  function createTurnWarningSign(dir, angleDeg, label) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(sharedGeos.signPost, poleMat);
    post.position.y = 1.9;
    g.add(post);

    const faceMat = getWarningSignMat(dir, angleDeg, label);
    const panel = new THREE.Mesh(sharedGeos.signPanel, [
      poleMat,
      poleMat,
      poleMat,
      poleMat,
      faceMat, // +Z faces oncoming player traveling along -Z!
      poleMat,
    ]);
    panel.position.set(0, 3.65, 0.08);
    g.add(panel);
    return g;
  }

  function createChevronBoard(dir) {
    const g = new THREE.Group();
    const post = new THREE.Mesh(sharedGeos.chevronPost, poleMat);
    post.position.y = 0.675;
    g.add(post);

    const faceMat = dir > 0 ? chevronLeftMat : chevronRightMat;
    const board = new THREE.Mesh(sharedGeos.chevronBoard, [
      poleMat,
      poleMat,
      poleMat,
      poleMat,
      faceMat, // +Z faces approaching rider
      poleMat,
    ]);
    board.position.set(0, 1.52, 0.08);
    g.add(board);
    return g;
  }

  function placeOnCurve(obj, sample, d, y = 0, yawOffset = 0) {
    obj.position.set(sample.x + sample.rx * d, y, sample.z + sample.rz * d);
    obj.rotation.y = sample.heading + yawOffset;
  }

  // ---- Dynamic Chunk Registry ----
  const activeChunks = new Map(); // chunkIdx -> { group, disposeGeos, disposeMats, obstacles }
  const warningSignsPlaced = new Set(); // turn.id

  function disposeChunk(chunk) {
    scene.remove(chunk.group);
    for (let i = 0; i < chunk.disposeGeos.length; i++) {
      chunk.disposeGeos[i].dispose();
    }
    for (let i = 0; i < chunk.disposeMats.length; i++) {
      chunk.disposeMats[i].dispose();
    }
    chunk.group.traverse((child) => {
      if (child.userData && child.userData.disposeGeos) {
        for (const g of child.userData.disposeGeos) g.dispose();
      }
      if (child.userData && child.userData.disposeMats) {
        for (const m of child.userData.disposeMats) m.dispose();
      }
    });
  }

  function buildChunk(chunkIdx) {
    const sStart = chunkIdx * CHUNK_LEN;
    const sEnd = sStart + CHUNK_LEN;
    const rng = createRng(1400 + Math.abs(chunkIdx) * 131 + (chunkIdx < 0 ? 777 : 0));

    roadCurve.ensureGeneratedUpTo(sEnd + 220);

    const group = new THREE.Group();
    const disposeGeos = [];
    const disposeMats = [];
    const obstacles = []; // { s, d, radius }

    // Sample chunk densely inside sharp turns (2.2m), moderately on straights (4.5m)
    const samples = [];
    let curS = sStart;
    while (curS < sEnd) {
      const sm = roadCurve.sampleAt(curS);
      samples.push(sm);
      const step = sm.isSharpTurn || Math.abs(sm.curvature) > 0.002 ? 2.4 : 4.5;
      curS += step;
    }
    samples.push(roadCurve.sampleAt(sEnd));

    const midSample = roadCurve.sampleAt((sStart + sEnd) * 0.5);
    const zoneId = midSample.zoneId;

    // 1. Curved Asphalt Road Deck
    const roadGeo = buildFlatRibbon(samples, -halfRoad, halfRoad, 0, 0.08, 1);
    disposeGeos.push(roadGeo);
    const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);

    // 2. Curved Concrete Median Jersey Barrier
    const medGeo = buildBoxRibbon(samples, 0, ROAD_CONFIG.medianWidth, 0, 0.88, 0.15);
    disposeGeos.push(medGeo);
    const medMesh = new THREE.Mesh(medGeo, concreteMat);
    medMesh.receiveShadow = true;
    medMesh.castShadow = true;
    group.add(medMesh);

    // 3. Outer Guardrails / Bridge Parapets & Inside/Outside Turn Curbs
    const railH = zoneId === 'bridge' ? 1.15 : 0.82;
    const railY0 = zoneId === 'bridge' ? 0.0 : 0.42;
    const railW = zoneId === 'bridge' ? 0.65 : 0.24;
    const railMat = zoneId === 'bridge' ? concreteMat : guardrailMat;

    for (const side of [-1, 1]) {
      const dRail = side * (halfRoad + (zoneId === 'bridge' ? 0.35 : 0.22));
      const railGeo = buildBoxRibbon(samples, dRail, railW, railY0, railY0 + railH, 0.2);
      disposeGeos.push(railGeo);
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.castShadow = true;
      group.add(railMesh);

      // Shoulder concrete verge / curb ribbon
      const curbGeo = buildBoxRibbon(
        samples,
        side * (halfRoad + 1.05),
        1.5,
        -0.08,
        0.18,
        0.25
      );
      disposeGeos.push(curbGeo);
      const curbMesh = new THREE.Mesh(curbGeo, concreteMat);
      curbMesh.receiveShadow = true;
      group.add(curbMesh);

      // Guardrail support posts every 8m
      if (zoneId !== 'bridge') {
        for (let ps = sStart + 4; ps < sEnd; ps += 8) {
          const sm = roadCurve.sampleAt(ps);
          const post = new THREE.Mesh(sharedGeos.post, poleMat);
          placeOnCurve(post, sm, side * (halfRoad + 0.28), 0.45);
          group.add(post);
        }
      }
    }

    // 4. Painted Red/White Apex Rumble Curbs on INSIDE & OUTSIDE of every sharp turn
    let runStart = -1;
    for (let i = 0; i < samples.length; i++) {
      const inCurve = samples[i].isSharpTurn || Math.abs(samples[i].curvature) > 0.004;
      if (inCurve && runStart < 0) runStart = i;
      const isLast = i === samples.length - 1;
      if (runStart >= 0 && (!inCurve || isLast)) {
        const runEnd = isLast && inCurve ? i + 1 : i;
        const sub = samples.slice(runStart, runEnd);
        if (sub.length >= 2) {
          for (const side of [-1, 1]) {
            const apexGeo = buildBoxRibbon(
              sub,
              side * (halfRoad - 0.35),
              0.72,
              0.01,
              0.14,
              0.38
            );
            disposeGeos.push(apexGeo);
            const apexMesh = new THREE.Mesh(apexGeo, apexCurbMat);
            apexMesh.receiveShadow = true;
            group.add(apexMesh);
          }
        }
        runStart = -1;
      }
    }

    // 5. Crisp Yellow Inner & White Outer Continuous Lane Lines + Dashed Dividers
    for (const side of [-1, 1]) {
      const yGeo = buildFlatRibbon(
        samples,
        side * (halfMed + 0.24) - 0.11,
        side * (halfMed + 0.24) + 0.11,
        0.032,
        0.2,
        1
      );
      disposeGeos.push(yGeo);
      group.add(new THREE.Mesh(yGeo, yellowLineMat));

      const wGeo = buildFlatRibbon(
        samples,
        side * (halfMed + lw * 3) - 0.11,
        side * (halfMed + lw * 3) + 0.11,
        0.032,
        0.2,
        1
      );
      disposeGeos.push(wGeo);
      group.add(new THREE.Mesh(wGeo, whiteLineMat));

      for (const laneDiv of [1, 2, 3]) {
        for (let ds = sStart + 5; ds < sEnd; ds += 10) {
          const sm = roadCurve.sampleAt(ds);
          const dash = new THREE.Mesh(sharedGeos.dashQuad, whiteLineMat);
          placeOnCurve(dash, sm, side * (halfMed + lw * laneDiv), 0.032);
          group.add(dash);
        }
      }
    }

    // 6. High-Visibility Outer Chevron Arrow Boards along sharp turns
    for (let cs = sStart + 6; cs < sEnd; cs += 11) {
      const sm = roadCurve.sampleAt(cs);
      if (sm.isSharpTurn && Math.abs(sm.curvature) > 0.005) {
        // Outside edge of a LEFT turn (+1) is RIGHT (+1); outside of a RIGHT turn (-1) is LEFT (-1)
        const outsideSide = sm.turnDir > 0 ? 1 : -1;
        const board = createChevronBoard(sm.turnDir);
        placeOnCurve(board, sm, outsideSide * (halfRoad + 0.95), 0);
        group.add(board);
      }
    }

    // 7. Median Street Lights
    for (let ls = sStart + 12.5; ls < sEnd; ls += 26) {
      const sm = roadCurve.sampleAt(ls);
      const lamp = createStreetLight();
      placeOnCurve(lamp, sm, 0, 0.85);
      group.add(lamp);
    }

    // 8. Zone-Specific Curved Scenery (Kept outside curved road clearance!)
    if (zoneId === 'bridge') {
      const waterGeo = buildFlatRibbon(samples, -180, 180, -11.5, 0.02, 1);
      disposeGeos.push(waterGeo);
      group.add(new THREE.Mesh(waterGeo, waterMat));

      const girderGeo = buildBoxRibbon(samples, 0, halfRoad * 2 + 2.8, -2.0, -0.05, 0.05);
      disposeGeos.push(girderGeo);
      group.add(new THREE.Mesh(girderGeo, bridgeSteelMat));

      for (let js = sStart + 12.5; js < sEnd; js += 25) {
        const sm = roadCurve.sampleAt(js);
        const joint = new THREE.Mesh(sharedGeos.jointStrip, jointMat);
        placeOnCurve(joint, sm, 0, 0.036);
        group.add(joint);
      }

      const pylon = createCableBridgePylon();
      placeOnCurve(pylon, midSample, 0, 0);
      group.add(pylon);
    } else if (zoneId === 'mountain') {
      for (const side of [-1, 1]) {
        const gGeo = side < 0
          ? buildFlatRibbon(samples, -260, -halfRoad - 0.4, -0.16, 0.04, 10)
          : buildFlatRibbon(samples, halfRoad + 0.4, 260, -0.16, 0.04, 10);
        disposeGeos.push(gGeo);
        const gMesh = new THREE.Mesh(gGeo, worldFloorMat);
        gMesh.receiveShadow = true;
        group.add(gMesh);

        const wallGeo = buildBoxRibbon(samples, side * (halfRoad + 3.2), 1.8, -0.1, 2.5, 0.1);
        disposeGeos.push(wallGeo);
        const wallMesh = new THREE.Mesh(wallGeo, rockDarkMat);
        wallMesh.receiveShadow = true;
        group.add(wallMesh);
      }

      // Procedural arched Highway Tunnel on alternating mountain chunks (wide 4-lane clearance!)
      if (chunkIdx % 2 === 1) {
        const tunnelWallH = 7.4;
        for (let ts = sStart + 8; ts <= sEnd - 8; ts += 16) {
          const sm = roadCurve.sampleAt(ts);
          const arch = new THREE.Group();
          const leftP = new THREE.Mesh(sharedGeos.unitBox, concreteMat);
          leftP.scale.set(1.6, tunnelWallH, 16.4);
          leftP.position.set(-(halfRoad + 1.4), tunnelWallH * 0.5, 0);
          arch.add(leftP);

          const rightP = new THREE.Mesh(sharedGeos.unitBox, concreteMat);
          rightP.scale.set(1.6, tunnelWallH, 16.4);
          rightP.position.set(halfRoad + 1.4, tunnelWallH * 0.5, 0);
          arch.add(rightP);

          const roof = new THREE.Mesh(sharedGeos.unitBox, rockDarkMat);
          roof.scale.set(halfRoad * 2 + 5.6, 1.8, 16.4);
          roof.position.set(0, tunnelWallH + 0.6, 0);
          arch.add(roof);

          // Glowing overhead tunnel ceiling light strip
          const stripMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
          for (const lx of [-halfRoad * 0.45, halfRoad * 0.45]) {
            const strip = new THREE.Mesh(sharedGeos.unitBox, stripMat);
            strip.scale.set(0.42, 0.14, 7.2);
            strip.position.set(lx, tunnelWallH - 0.18, 0);
            arch.add(strip);
          }

          placeOnCurve(arch, sm, 0, 0);
          group.add(arch);
        }
      }

      for (let rs = sStart + 10; rs < sEnd; rs += 18) {
        const sm = roadCurve.sampleAt(rs);
        for (const side of [-1, 1]) {
          // Place cliffs & pines comfortably outside sharp turn inner clearance
          const clearance = sm.isSharpTurn && side === -sm.turnDir ? 26 : 16;
          const rock = new THREE.Mesh(sharedGeos.rockUnit, rng() > 0.5 ? rockMat : rockDarkMat);
          const h = 14 + rng() * 24;
          const w = 14 + rng() * 12;
          rock.scale.set(w * 0.55, h * 0.55, w * 0.6);
          placeOnCurve(rock, sm, side * (halfRoad + clearance + rng() * 12), h * 0.3, rng() * Math.PI);
          rock.receiveShadow = true;
          group.add(rock);

          const pine = createTree(rng, true);
          placeOnCurve(pine, sm, side * (halfRoad + 6.5 + (sm.isSharpTurn ? 5 : 0) + rng() * 6), 0);
          group.add(pine);
        }
      }
    } else {
      // City Expressway & Pacific Highway — curved grass embankments extending into fog
      for (const side of [-1, 1]) {
        const gGeo = side < 0
          ? buildFlatRibbon(samples, -260, -halfRoad - 0.4, -0.16, 0.04, 10)
          : buildFlatRibbon(samples, halfRoad + 0.4, 260, -0.16, 0.04, 10);
        disposeGeos.push(gGeo);
        const gMesh = new THREE.Mesh(gGeo, worldFloorMat);
        gMesh.receiveShadow = true;
        group.add(gMesh);
      }
      const treeStep = zoneId === 'city' ? 18 : 13;
      for (let ts = sStart + 8; ts < sEnd; ts += treeStep) {
        const sm = roadCurve.sampleAt(ts);
        for (const side of [-1, 1]) {
          if (sm.isSharpTurn && side === -sm.turnDir) continue; // Keep inside sightline crisp!
          if (rng() > 0.18) {
            const tree = createTree(rng, false);
            placeOnCurve(tree, sm, side * (halfRoad + 7 + rng() * 10), 0);
            group.add(tree);
          }
        }
      }

      // Buildings (skip right inside hairpin apexes so road never passes through a tower!)
      const bldgStep = zoneId === 'city' ? 28 : 44;
      for (let bs = sStart + 16; bs < sEnd; bs += bldgStep) {
        const sm = roadCurve.sampleAt(bs);
        for (const side of [-1, 1]) {
          if (sm.isSharpTurn) {
            // Only place far back on the outside of sharp turns so curves have great sightlines
            if (side === -sm.turnDir) continue;
            const farBldg = createBuilding(rng, 'tall');
            placeOnCurve(farBldg, sm, side * (halfRoad + 46 + rng() * 24), 0);
            group.add(farBldg);
            continue;
          }
          const bldg = createBuilding(rng, zoneId === 'city' && rng() > 0.35 ? 'tall' : 'mid');
          placeOnCurve(bldg, sm, side * (halfRoad + 30 + rng() * 22), 0);
          group.add(bldg);
        }
      }
    }

    // 9. Overhead Highway Gantry Sign on straight sections
    if (chunkIdx >= 0 && chunkIdx % 2 === 0 && !midSample.isSharpTurn) {
      const signTex = textures.highwaySigns[Math.abs(chunkIdx / 2) % textures.highwaySigns.length];
      const gantry = createHighwayGantry(signTex);
      placeOnCurve(gantry, midSample, 0, 0);
      group.add(gantry);
    }

    // 10. Sharp Turn Warning Arrow Signs (55m–90m before each turn entry!)
    const nearbyTurns = roadCurve.getTurnsInRange(sStart - 20, sEnd + 20);
    for (let i = 0; i < nearbyTurns.length; i++) {
      const tr = nearbyTurns[i];
      if (tr.warningS >= sStart && tr.warningS < sEnd) {
        const sm = roadCurve.sampleAt(tr.warningS);
        const sign = createTurnWarningSign(tr.dir, tr.angleDeg, tr.label);
        const signOffsetD = sm.zoneId === 'bridge' ? halfRoad + 0.85 : halfRoad + 1.9;
        placeOnCurve(sign, sm, signOffsetD, sm.zoneId === 'bridge' ? 0.55 : 0);
        group.add(sign);
        warningSignsPlaced.add(tr.id);
      }
    }

    // 11. Roadside Warning Cones on outer shoulder of straight segments (stored in exact s, d!)
    if (chunkIdx >= 2 && chunkIdx % 2 === 1 && !midSample.isSharpTurn) {
      const sideD = halfRoad - 1.15;
      for (let c = 0; c < 3; c++) {
        const os = sStart + 24 + c * 7.5;
        const sm = roadCurve.sampleAt(os);
        if (sm.isSharpTurn) continue;
        const cone = createWarningCone();
        placeOnCurve(cone, sm, sideD, 0);
        group.add(cone);
        obstacles.push({ s: os, d: sideD, radius: 0.48 });
      }
    }

    scene.add(group);
    activeChunks.set(chunkIdx, { group, disposeGeos, disposeMats, obstacles });
  }

  function rebuildChunksAround(playerS) {
    const centerIdx = Math.floor(playerS / CHUNK_LEN);
    const minIdx = Math.max(-1, centerIdx - CHUNKS_BEHIND);
    const maxIdx = centerIdx + CHUNKS_AHEAD;

    // Dispose old chunks behind player
    for (const [idx, chunk] of activeChunks) {
      if (idx < minIdx || idx > maxIdx) {
        disposeChunk(chunk);
        activeChunks.delete(idx);
      }
    }

    // Build missing chunks ahead
    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!activeChunks.has(idx)) {
        buildChunk(idx);
      }
    }
  }

  function resetRoad() {
    for (const chunk of activeChunks.values()) {
      disposeChunk(chunk);
    }
    activeChunks.clear();
    warningSignsPlaced.clear();
    rebuildChunksAround(0);
  }

  // ---- Zone, Expansion Joint & Curved-Road Obstacle Queries ----
  function getZoneAtZ(playerZ) {
    return roadCurve.getZoneAtS(-playerZ);
  }

  function getZoneAtS(playerS) {
    return roadCurve.getZoneAtS(playerS);
  }

  function isOnExpansionJoint(playerZ) {
    const s = -playerZ;
    const zone = roadCurve.getZoneAtS(s);
    if (zone.id !== 'bridge') return false;
    const mod = Math.abs((((s % 25) + 25) % 25) - 12.5);
    return mod < 0.75;
  }

  /**
   * Checks collision with roadside obstacles directly in curved road (s, d) space!
   * Works with 100% accuracy on straightaways AND tight 150° hairpins.
   */
  function checkRoadObstacleCollision(playerD, playerZ) {
    const playerS = -playerZ;
    const centerIdx = Math.floor(playerS / CHUNK_LEN);
    for (let idx = centerIdx - 1; idx <= centerIdx + 1; idx++) {
      const chunk = activeChunks.get(idx);
      if (!chunk) continue;
      for (let i = 0; i < chunk.obstacles.length; i++) {
        const o = chunk.obstacles[i];
        const ds = playerS - o.s;
        if (Math.abs(ds) < 1.25) {
          const dd = playerD - o.d;
          if (dd * dd + ds * ds < (o.radius + 0.36) * (o.radius + 0.36)) {
            const w = roadCurve.toWorld(o.s, o.d);
            return { hit: true, d: o.d, s: o.s, x: w.x, z: w.z };
          }
        }
      }
    }
    return null;
  }

  // ---- 3D Checkpoint Gate Arch (Aligned to Curved Highway Tangent!) ----
  const checkpointGroup = new THREE.Group();
  const cpWidth = lw * 3 + 1.2;
  const cpCenterD = halfMed + lw * 1.5;
  const cpGlowMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.88,
  });
  const cpBeamMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), bridgeSteelMat);
    pillar.position.set(s * (cpWidth * 0.5), 3.6, 0);
    checkpointGroup.add(pillar);

    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.8, 0.52), cpGlowMat);
    glowStrip.position.set(s * (cpWidth * 0.5), 3.6, 0);
    checkpointGroup.add(glowStrip);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(cpWidth + 0.6, 0.55, 0.55), bridgeSteelMat);
  topBar.position.set(0, 7.1, 0);
  checkpointGroup.add(topBar);

  const topGlow = new THREE.Mesh(new THREE.BoxGeometry(cpWidth - 0.6, 0.26, 0.6), cpGlowMat);
  topGlow.position.set(0, 6.85, 0);
  checkpointGroup.add(topGlow);

  const gateCurtain = new THREE.Mesh(new THREE.PlaneGeometry(cpWidth - 0.5, 6.7), cpBeamMat);
  gateCurtain.position.set(0, 3.4, 0);
  checkpointGroup.add(gateCurtain);

  checkpointGroup.visible = false;
  scene.add(checkpointGroup);

  let checkpointActive = false;
  let checkpointS = 200;

  function placeCheckpoint(zPos) {
    checkpointS = -zPos;
    const sm = roadCurve.sampleAt(checkpointS);
    placeOnCurve(checkpointGroup, sm, cpCenterD, 0);
    checkpointGroup.visible = true;
    checkpointActive = true;
  }

  function hideCheckpoint() {
    checkpointActive = false;
    checkpointGroup.visible = false;
  }

  function checkCheckpointPass(playerZ) {
    if (!checkpointActive) return false;
    const playerS = -playerZ;
    return playerS >= checkpointS - 1.2;
  }

  // ---- Smooth Day/Night Lighting Interpolation ----
  const targetEnv = {
    skyTop: new THREE.Color(),
    skyMid: new THREE.Color(),
    skyHorizon: new THREE.Color(),
    sunColor: new THREE.Color(),
    sunDir: new THREE.Vector3(0.55, 0.26, -0.8).normalize(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    rimColor: new THREE.Color(),
    fogColor: new THREE.Color(),
    waterColor: new THREE.Color(),
    nearMountainColor: new THREE.Color(),
    farMountainColor: new THREE.Color(),
    sunIntensity: 3.1,
    hemiIntensity: 1.05,
    rimIntensity: 1.1,
    fogNear: 90,
    fogFar: 520,
    exposure: 1.12,
    streetLightIntensity: 1.6,
    windowEmissive: 0.65,
    headlightIntensity: 1.2,
  };

  const liveEnv = {
    exposure: 1.12,
    headlightIntensity: 1.2,
    streetLightIntensity: 1.6,
    windowEmissive: 0.65,
    sunDir: new THREE.Vector3(0.55, 0.26, -0.8).normalize(),
  };

  function waterHexFor(presetId) {
    return presetId === 'night' ? 0x0c2136 : presetId === 'sunset' ? 0x264866 : 0x16648f;
  }

  function applyTimePreset(presetId, instant = false) {
    const p = TIME_PRESETS[presetId] || TIME_PRESETS.sunset;
    targetEnv.skyTop.setHex(p.skyTop);
    targetEnv.skyMid.setHex(p.skyMid);
    targetEnv.skyHorizon.setHex(p.skyHorizon);
    targetEnv.sunColor.setHex(p.sunColor);
    targetEnv.sunDir.set(p.sunDir[0], p.sunDir[1], p.sunDir[2]).normalize();
    targetEnv.hemiSky.setHex(p.hemiSky);
    targetEnv.hemiGround.setHex(p.hemiGround);
    targetEnv.rimColor.setHex(p.rimColor);
    targetEnv.fogColor.setHex(p.fogColor);
    targetEnv.waterColor.setHex(waterHexFor(p.id));
    targetEnv.nearMountainColor.setHex(p.fogColor).lerp(new THREE.Color(p.skyTop), 0.45);
    targetEnv.farMountainColor.setHex(p.fogColor).lerp(new THREE.Color(p.skyTop), 0.22);

    targetEnv.sunIntensity = p.sunIntensity;
    targetEnv.hemiIntensity = p.hemiIntensity;
    targetEnv.rimIntensity = p.rimIntensity;
    targetEnv.fogNear = p.fogNear;
    targetEnv.fogFar = p.fogFar;
    targetEnv.exposure = p.exposure;
    targetEnv.streetLightIntensity = p.streetLightIntensity;
    targetEnv.windowEmissive = p.windowEmissive;
    targetEnv.headlightIntensity = p.headlightIntensity;

    if (instant) {
      skyDome.material.uniforms.topColor.value.copy(targetEnv.skyTop);
      skyDome.material.uniforms.midColor.value.copy(targetEnv.skyMid);
      skyDome.material.uniforms.horizonColor.value.copy(targetEnv.skyHorizon);
      skyDome.material.uniforms.sunColor.value.copy(targetEnv.sunColor);
      skyDome.material.uniforms.sunDir.value.copy(targetEnv.sunDir);
      liveEnv.sunDir.copy(targetEnv.sunDir);

      sunLight.color.copy(targetEnv.sunColor);
      sunLight.intensity = targetEnv.sunIntensity;
      hemiLight.color.copy(targetEnv.hemiSky);
      hemiLight.groundColor.copy(targetEnv.hemiGround);
      hemiLight.intensity = targetEnv.hemiIntensity;
      rimLight.color.copy(targetEnv.rimColor);
      rimLight.intensity = targetEnv.rimIntensity;

      fog.color.copy(targetEnv.fogColor);
      fog.near = targetEnv.fogNear;
      fog.far = targetEnv.fogFar;
      scene.background.copy(targetEnv.fogColor);
      waterMat.color.copy(targetEnv.waterColor);
      nearMountains.mat.color.copy(targetEnv.nearMountainColor);
      farMountains.mat.color.copy(targetEnv.farMountainColor);

      liveEnv.exposure = targetEnv.exposure;
      liveEnv.headlightIntensity = targetEnv.headlightIntensity;
      liveEnv.streetLightIntensity = targetEnv.streetLightIntensity;
      liveEnv.windowEmissive = targetEnv.windowEmissive;

      lampGlowMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.9;
      chevronLeftMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.28;
      chevronRightMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.28;
      for (let i = 0; i < buildingMats.length; i++) {
        buildingMats[i].emissiveIntensity = liveEnv.windowEmissive;
      }
    }

    return p;
  }

  const sunOffset = new THREE.Vector3();

  function update(playerZ, _presetId, dt = 0.016, playerWorldX = null, playerWorldZ = null) {
    const playerS = -playerZ;
    const sm = roadCurve.sampleAt(playerS);
    const wx = playerWorldX !== null ? playerWorldX : sm.x;
    const wz = playerWorldZ !== null ? playerWorldZ : sm.z;

    const k = 1 - Math.exp(-Math.min(0.1, dt) * 2.2);

    skyDome.material.uniforms.topColor.value.lerp(targetEnv.skyTop, k);
    skyDome.material.uniforms.midColor.value.lerp(targetEnv.skyMid, k);
    skyDome.material.uniforms.horizonColor.value.lerp(targetEnv.skyHorizon, k);
    skyDome.material.uniforms.sunColor.value.lerp(targetEnv.sunColor, k);
    liveEnv.sunDir.lerp(targetEnv.sunDir, k).normalize();
    skyDome.material.uniforms.sunDir.value.copy(liveEnv.sunDir);

    sunLight.color.lerp(targetEnv.sunColor, k);
    sunLight.intensity += (targetEnv.sunIntensity - sunLight.intensity) * k;
    hemiLight.color.lerp(targetEnv.hemiSky, k);
    hemiLight.groundColor.lerp(targetEnv.hemiGround, k);
    hemiLight.intensity += (targetEnv.hemiIntensity - hemiLight.intensity) * k;
    rimLight.color.lerp(targetEnv.rimColor, k);
    rimLight.intensity += (targetEnv.rimIntensity - rimLight.intensity) * k;

    fog.color.lerp(targetEnv.fogColor, k);
    fog.near += (targetEnv.fogNear - fog.near) * k;
    fog.far += (targetEnv.fogFar - fog.far) * k;
    scene.background.copy(fog.color);
    waterMat.color.lerp(targetEnv.waterColor, k);
    nearMountains.mat.color.lerp(targetEnv.nearMountainColor, k);
    farMountains.mat.color.lerp(targetEnv.farMountainColor, k);

    liveEnv.exposure += (targetEnv.exposure - liveEnv.exposure) * k;
    liveEnv.headlightIntensity += (targetEnv.headlightIntensity - liveEnv.headlightIntensity) * k;
    liveEnv.streetLightIntensity += (targetEnv.streetLightIntensity - liveEnv.streetLightIntensity) * k;
    liveEnv.windowEmissive += (targetEnv.windowEmissive - liveEnv.windowEmissive) * k;

    lampGlowMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.9;
    chevronLeftMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.28;
    chevronRightMat.emissiveIntensity = 0.25 + liveEnv.streetLightIntensity * 0.28;
    for (let i = 0; i < buildingMats.length; i++) {
      buildingMats[i].emissiveIntensity = liveEnv.windowEmissive;
    }

    // Track actual player world XZ so sharp 150° turns never leave the sky dome, bay water, or sun
    skyDome.position.set(wx, 0, wz);
    horizonGroup.position.set(wx, 0, wz);
    worldFloor.position.set(wx, -11.8, wz);

    sunOffset.copy(liveEnv.sunDir).multiplyScalar(72);
    sunLight.position.set(wx + sunOffset.x, Math.max(20, sunOffset.y), wz + sunOffset.z);
    sunLight.target.position.set(wx + sm.fx * 10, 0, wz + sm.fz * 10);
    sunLight.target.updateMatrixWorld();

    rebuildChunksAround(playerS);

    return liveEnv;
  }

  resetRoad();
  applyTimePreset('sunset', true);

  return {
    applyTimePreset,
    update,
    resetRoad,
    getZoneAtZ,
    getZoneAtS,
    isOnExpansionJoint,
    checkRoadObstacleCollision,
    placeCheckpoint,
    hideCheckpoint,
    checkCheckpointPass,
    setShadows(enabled) {
      sunLight.castShadow = !!enabled;
    },
    dispose() {
      for (const chunk of activeChunks.values()) {
        disposeChunk(chunk);
      }
      activeChunks.clear();
    },
  };
}
