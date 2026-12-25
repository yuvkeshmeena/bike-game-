/**
 * REAL BIKE SIMULATOR — Procedural 3D Sports Motorcycle & Articulated Rider
 * Builds a high-detail composite 1000cc superbike with PBR clearcoat fairings,
 * inverted gold forks, drilled brake discs, twin-spar frame, selectable exhausts,
 * live cockpit TFT display, projector LED headlights, and dynamic leaning rider.
 *
 * Forward axis: -Z | Up: +Y | Right: +X | Ground flush at y = 0
 */

import * as THREE from 'three';
import { LIVERIES, RIM_FINISHES, HELMET_FINISHES } from './config.js';

function createTireGeometry(outerRadius, width, sectionRatio = 0.34) {
  const innerR = outerRadius * (1 - sectionRatio);
  const hw = width * 0.5;
  const pts = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = Math.PI * t; // 0 -> PI across tire profile
    const x = Math.cos(angle) * hw;
    // Slight crown curve for realistic sport tire profile
    const crown = Math.pow(Math.sin(angle), 0.72);
    const y = innerR + (outerRadius - innerR) * crown;
    pts.push(new THREE.Vector2(y, x));
  }
  // Close inner bead lip
  pts.push(new THREE.Vector2(innerR * 0.96, -hw * 0.72));
  pts.push(new THREE.Vector2(innerR * 0.96, hw * 0.72));
  pts.push(pts[0].clone());

  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(Math.PI / 2); // Align axle along X axis
  geo.computeVertexNormals();
  return geo;
}

function createExtrudedProfile(coords, depth, bevel = 0.015) {
  const shape = new THREE.Shape();
  shape.moveTo(coords[0][0], coords[0][1]);
  for (let i = 1; i < coords.length; i++) {
    shape.lineTo(coords[i][0], coords[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

export function createSportsBike(textures, initialCustom = {}) {
  const root = new THREE.Group();
  root.name = 'sports_bike_root';

  // ---- Shared PBR Material Library ----
  const paintPrimary = new THREE.MeshPhysicalMaterial({
    color: 0xc81e1e,
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const paintSecondary = new THREE.MeshPhysicalMaterial({
    color: 0x161a22,
    metalness: 0.35,
    roughness: 0.34,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });

  const paintAccent = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.25,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: textures.carbonAlbedo,
    metalness: 0.35,
    roughness: 0.38,
    clearcoat: 0.75,
    clearcoatRoughness: 0.16,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    map: textures.tireTread,
    color: 0x202328,
    roughness: 0.88,
    metalness: 0.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xc9a24b,
    metalness: 0.92,
    roughness: 0.22,
  });

  const aluminumFrameMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    metalness: 0.86,
    roughness: 0.3,
  });

  const darkEngineMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    metalness: 0.65,
    roughness: 0.45,
  });

  const bronzeCoverMat = new THREE.MeshStandardMaterial({
    color: 0x8d6e4a,
    metalness: 0.82,
    roughness: 0.32,
  });

  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd4a644,
    metalness: 0.94,
    roughness: 0.18,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    metalness: 0.98,
    roughness: 0.08,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x9e9589,
    metalness: 0.9,
    roughness: 0.24,
  });

  const heatBlueTipMat = new THREE.MeshStandardMaterial({
    color: 0x4b74b8,
    metalness: 0.95,
    roughness: 0.2,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xadb5bd,
    metalness: 0.92,
    roughness: 0.28,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xd1a036,
    metalness: 0.78,
    roughness: 0.26,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.9,
    metalness: 0.04,
  });

  const windscreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x121822,
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff5e0,
    emissiveIntensity: 2.6,
    roughness: 0.1,
    metalness: 0.1,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xeef6ff,
    emissive: 0xdbeafe,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x880000,
    emissive: 0xff2222,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const dashMat = new THREE.MeshStandardMaterial({
    map: textures.dashTexture,
    emissiveMap: textures.dashTexture,
    emissive: 0xffffff,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f27,
    roughness: 0.65,
    metalness: 0.08,
  });

  const suitAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc81e1e,
    roughness: 0.5,
    metalness: 0.12,
  });

  const gloveBootMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    roughness: 0.58,
    metalness: 0.12,
  });

  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0x14171f,
    metalness: 0.35,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.08,
    clearcoat: 1.0,
    iridescence: 0.0,
    iridescenceIOR: 1.35,
  });

  // ---- Grounded Soft Contact Shadow ----
  const shadowGeo = new THREE.PlaneGeometry(1.75, 2.9);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, 0.02, 0.02);
  root.add(contactShadow);

  // ---- Articulation Pivots ----
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  const pitchPivot = new THREE.Group();
  pitchPivot.position.set(0, 0.325, 0.72); // Pivot around rear axle for natural wheelie / dive
  leanPivot.add(pitchPivot);

  // Inner chassis offset so coordinates remain bike-centered with y=0 at ground
  const bikeBody = new THREE.Group();
  bikeBody.position.set(0, -0.325, -0.72);
  pitchPivot.add(bikeBody);

  // Helper to build a detailed wheel assembly
  function buildWheel(outerR, tireW, isFront) {
    const wg = new THREE.Group();

    const tire = new THREE.Mesh(createTireGeometry(outerR, tireW, isFront ? 0.32 : 0.36), tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wg.add(tire);

    const rimRadius = outerR * 0.68;
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimRadius, rimRadius, tireW * 0.72, 28, 1, true),
      rimMat
    );
    barrel.rotation.z = Math.PI / 2;
    wg.add(barrel);

    // Rim lip rings
    for (const s of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.014, 10, 32), rimMat);
      lip.rotation.y = Math.PI / 2;
      lip.position.x = s * tireW * 0.34;
      wg.add(lip);
    }

    // Center hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, tireW * 0.78, 18), darkEngineMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);

    // 6 Y-Spokes (12 angled spokes)
    const spokeGeo = new THREE.BoxGeometry(0.018, rimRadius * 0.92, 0.016);
    for (let i = 0; i < 6; i++) {
      const baseAngle = (i / 6) * Math.PI * 2;
      for (const offset of [-0.14, 0.14]) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        const a = baseAngle + offset * 0.55;
        const midR = rimRadius * 0.5;
        spoke.position.set(0, Math.cos(a) * midR, Math.sin(a) * midR);
        spoke.rotation.x = a - offset * 0.45;
        spoke.castShadow = true;
        wg.add(spoke);
      }
    }

    // Brake rotors
    const rotorRadius = isFront ? 0.165 : 0.125;
    const sides = isFront ? [-1, 1] : [1];
    for (const s of sides) {
      const disc = new THREE.Mesh(new THREE.RingGeometry(rotorRadius * 0.62, rotorRadius, 28), rotorMat);
      disc.rotation.y = Math.PI / 2;
      disc.position.x = s * (tireW * 0.39 + 0.018);
      wg.add(disc);

      const carrier = new THREE.Mesh(
        new THREE.CylinderGeometry(rotorRadius * 0.62, rotorRadius * 0.62, 0.008, 12),
        goldForkMat
      );
      carrier.rotation.z = Math.PI / 2;
      carrier.position.x = s * (tireW * 0.39 + 0.016);
      wg.add(carrier);
    }

    // Rear sprocket on left side (-X)
    if (!isFront) {
      const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 24), titaniumMat);
      sprocket.rotation.z = Math.PI / 2;
      sprocket.position.x = -(tireW * 0.39 + 0.025);
      wg.add(sprocket);
    }

    return wg;
  }

  // ---- Rear Wheel & Swingarm ----
  const rearWheel = buildWheel(0.325, 0.21, false);
  rearWheel.position.set(0, 0.325, 0.72);
  bikeBody.add(rearWheel);

  // Rear brake caliper
  const rearCaliper = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.075, 0.09), caliperMat);
  rearCaliper.position.set(0.135, 0.43, 0.66);
  bikeBody.add(rearCaliper);

  // Dual-sided aluminum swingarm
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.088, 0.56), aluminumFrameMat);
    arm.position.set(s * 0.145, 0.365, 0.46);
    arm.rotation.x = 0.14;
    arm.castShadow = true;
    bikeBody.add(arm);
  }
  // Carbon rear hugger fender
  const huggerGeo = new THREE.CylinderGeometry(0.355, 0.355, 0.21, 16, 1, true, Math.PI * 0.62, Math.PI * 0.42);
  huggerGeo.rotateZ(Math.PI / 2);
  const hugger = new THREE.Mesh(huggerGeo, carbonMat);
  hugger.position.set(0, 0.325, 0.72);
  hugger.material.side = THREE.DoubleSide;
  bikeBody.add(hugger);

  // Visible yellow/red monoshock coil spring
  const shockGroup = new THREE.Group();
  shockGroup.position.set(0, 0.52, 0.34);
  shockGroup.rotation.x = -0.6;
  shockGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 12), chromeMat));
  const springMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.18, 12), caliperMat);
  shockGroup.add(springMesh);
  bikeBody.add(shockGroup);

  // ---- Engine Block & Twin-Spar Frame ----
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.48), darkEngineMat);
  engineBlock.position.set(0, 0.46, 0.0);
  engineBlock.castShadow = true;
  bikeBody.add(engineBlock);

  const cylinderBank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), darkEngineMat);
  cylinderBank.position.set(0, 0.61, -0.11);
  cylinderBank.rotation.x = 0.35;
  bikeBody.add(cylinderBank);

  // Clutch & stator engine covers
  for (const s of [-1, 1]) {
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.05, 18), bronzeCoverMat);
    cover.rotation.z = Math.PI / 2;
    cover.position.set(s * 0.185, 0.43, 0.06);
    bikeBody.add(cover);
  }

  // Twin-spar perimeter aluminum frame rails
  for (const s of [-1, 1]) {
    const sparCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.17, 0.48, 0.22),
      new THREE.Vector3(s * 0.195, 0.69, 0.02),
      new THREE.Vector3(s * 0.13, 0.81, -0.35),
    ]);
    const sparGeo = new THREE.TubeGeometry(sparCurve, 14, 0.032, 8, false);
    const spar = new THREE.Mesh(sparGeo, aluminumFrameMat);
    spar.castShadow = true;
    bikeBody.add(spar);
  }

  // Rear subframe tubes
  for (const s of [-1, 1]) {
    const subCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.135, 0.66, 0.16),
      new THREE.Vector3(s * 0.115, 0.82, 0.52),
      new THREE.Vector3(s * 0.07, 0.9, 0.82),
    ]);
    bikeBody.add(new THREE.Mesh(new THREE.TubeGeometry(subCurve, 10, 0.017, 8, false), aluminumFrameMat));
  }

  // Radiator core behind front wheel
  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.27, 0.05), darkEngineMat);
  radiator.position.set(0, 0.51, -0.36);
  radiator.rotation.x = 0.26;
  bikeBody.add(radiator);

  // ---- Sculpted Bodywork & Fairings ----
  // Fuel tank (sleek beveled extruded profile)
  const tankProfile = [
    [-0.28, 0.0],
    [-0.22, 0.15],
    [-0.08, 0.24],
    [0.09, 0.22],
    [0.24, 0.11],
    [0.29, 0.01],
  ];
  const tankGeo = createExtrudedProfile(tankProfile, 0.34, 0.045);
  tankGeo.rotateY(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, paintPrimary);
  tank.position.set(0, 0.84, -0.04);
  tank.castShadow = true;
  tank.receiveShadow = true;
  bikeBody.add(tank);

  // Fuel cap accent
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.016, 16), aluminumFrameMat);
  fuelCap.position.set(0, 0.995, -0.08);
  bikeBody.add(fuelCap);

  // Rider saddle & pillion tail
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.36), seatMat);
  seat.position.set(0, 0.77, 0.32);
  seat.rotation.x = -0.1;
  bikeBody.add(seat);

  // ---- Model-Specific Bodywork Groups (3 Visually Distinct Motorcycles) ----
  const modelGroups = {
    'apex-rr': new THREE.Group(),
    'streetfighter-vx': new THREE.Group(),
    'phantom-gtr': new THREE.Group(),
  };
  Object.values(modelGroups).forEach((mg) => bikeBody.add(mg));

  // ==================== MODEL 1: APEX RR-1000 (Full-Faired Superbike) ====================
  const apexGroup = modelGroups['apex-rr'];

  // Upswept aerodynamic tail cowl
  const tailProfile = [
    [-0.18, -0.04],
    [0.05, 0.09],
    [0.34, 0.19],
    [0.44, 0.17],
    [0.26, 0.01],
    [0.02, -0.07],
  ];
  const tailGeo = createExtrudedProfile(tailProfile, 0.22, 0.032);
  tailGeo.rotateY(Math.PI / 2);
  const tailCowl = new THREE.Mesh(tailGeo, paintPrimary);
  tailCowl.position.set(0, 0.92, 0.67);
  tailCowl.castShadow = true;
  apexGroup.add(tailCowl);

  // Tail accent racing stripe
  const tailStripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.42), paintAccent);
  tailStripe.position.set(0, 1.015, 0.71);
  tailStripe.rotation.x = -0.32;
  apexGroup.add(tailStripe);

  // Glowing LED taillight blade
  const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.026), taillightMat);
  taillight.position.set(0, 0.985, 0.96);
  apexGroup.add(taillight);

  // License plate bracket / short tail tidy
  const tidy = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.015), carbonMat);
  tidy.position.set(0, 0.87, 0.97);
  tidy.rotation.x = 0.55;
  apexGroup.add(tidy);

  // Side Fairings (left & right layered aero cowls)
  const fairingProfile = [
    [-0.42, 0.1],
    [-0.22, 0.3],
    [0.08, 0.32],
    [0.28, 0.12],
    [0.36, -0.18],
    [0.05, -0.25],
    [-0.3, -0.18],
  ];
  const fairingGeo = createExtrudedProfile(fairingProfile, 0.05, 0.025);
  fairingGeo.rotateY(Math.PI / 2);

  for (const s of [-1, 1]) {
    const fairing = new THREE.Mesh(fairingGeo, paintPrimary);
    fairing.position.set(s * 0.215, 0.61, -0.24);
    fairing.rotation.y = s * -0.06;
    fairing.castShadow = true;
    apexGroup.add(fairing);

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.15, 0.58), paintSecondary);
    belly.position.set(s * 0.175, 0.33, -0.06);
    belly.rotation.x = 0.08;
    apexGroup.add(belly);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.42), paintAccent);
    stripe.position.set(s * 0.252, 0.67, -0.23);
    stripe.rotation.x = 0.38;
    apexGroup.add(stripe);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.18), carbonMat);
    wing.position.set(s * 0.285, 0.68, -0.45);
    wing.rotation.set(0.16, s * 0.18, s * -0.12);
    apexGroup.add(wing);
  }

  // Aggressive Shark-Nose Front Cowl
  const noseProfile = [
    [-0.24, 0.0],
    [-0.12, 0.18],
    [0.14, 0.2],
    [0.24, 0.05],
    [0.14, -0.1],
    [-0.2, -0.08],
  ];
  const noseGeo = createExtrudedProfile(noseProfile, 0.38, 0.032);
  noseGeo.rotateY(Math.PI / 2);
  const noseCowl = new THREE.Mesh(noseGeo, paintPrimary);
  noseCowl.position.set(0, 0.82, -0.58);
  noseCowl.castShadow = true;
  apexGroup.add(noseCowl);

  // Center ram-air intake duct
  const intake = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.065, 0.1), darkEngineMat);
  intake.position.set(0, 0.77, -0.78);
  apexGroup.add(intake);

  // Twin LED Projector Headlights + DRL Eyebrows
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.048, 0.03), headlightMat);
    lens.position.set(s * 0.115, 0.815, -0.78);
    lens.rotation.y = s * -0.15;
    apexGroup.add(lens);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.014, 0.025), drlMat);
    drl.position.set(s * 0.115, 0.85, -0.775);
    drl.rotation.z = s * -0.16;
    drl.rotation.y = s * -0.14;
    apexGroup.add(drl);
  }

  // Forward headlight SpotLight (shared, dynamic intensity with time of day)
  const headlightSpot = new THREE.SpotLight(0xfff4d6, 1.2, 55, Math.PI / 5, 0.55, 1.4);
  headlightSpot.position.set(0, 0.82, -0.82);
  headlightSpot.target.position.set(0, 0.0, -18);
  bikeBody.add(headlightSpot);
  bikeBody.add(headlightSpot.target);

  // Smoked Double-Bubble Windscreen
  const screenGeo = new THREE.CylinderGeometry(0.185, 0.215, 0.36, 18, 1, true, -Math.PI * 0.32, Math.PI * 0.64);
  screenGeo.rotateY(Math.PI);
  screenGeo.rotateX(0.68);
  const windscreen = new THREE.Mesh(screenGeo, windscreenMat);
  windscreen.position.set(0, 0.99, -0.52);
  windscreen.renderOrder = 3;
  apexGroup.add(windscreen);

  // Mirrors on front fairing stay
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.16, 8), paintSecondary);
    stalk.position.set(s * 0.22, 0.99, -0.56);
    stalk.rotation.z = s * -0.78;
    apexGroup.add(stalk);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.052, 0.032), paintSecondary);
    mirrorHousing.position.set(s * 0.295, 1.045, -0.56);
    mirrorHousing.rotation.z = s * -0.14;
    apexGroup.add(mirrorHousing);
  }

  // ==================== MODEL 2: STREETFIGHTER V-X (Naked Trellis Roadster) ====================
  const sfGroup = modelGroups['streetfighter-vx'];

  // Exposed steel lattice trellis tubes flanking the engine
  for (const s of [-1, 1]) {
    const latticePts = [
      [new THREE.Vector3(s * 0.185, 0.56, 0.18), new THREE.Vector3(s * 0.2, 0.78, -0.04)],
      [new THREE.Vector3(s * 0.2, 0.78, -0.04), new THREE.Vector3(s * 0.175, 0.58, -0.26)],
      [new THREE.Vector3(s * 0.175, 0.58, -0.26), new THREE.Vector3(s * 0.15, 0.84, -0.34)],
      [new THREE.Vector3(s * 0.185, 0.56, 0.18), new THREE.Vector3(s * 0.175, 0.58, -0.26)],
    ];
    for (const [p0, p1] of latticePts) {
      sfGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(p0, p1), 1, 0.017, 6, false),
          paintPrimary
        )
      );
    }

    // Muscular angular radiator shrouds
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.34), paintPrimary);
    shroud.position.set(s * 0.23, 0.72, -0.3);
    shroud.rotation.set(0.32, s * -0.18, s * 0.08);
    shroud.castShadow = true;
    sfGroup.add(shroud);

    // Compact carbon engine belly spoiler
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.32), carbonMat);
    chin.position.set(s * 0.14, 0.32, -0.22);
    chin.rotation.x = 0.24;
    sfGroup.add(chin);

    // Frame slider crash bobbins
    const bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 10), paintAccent);
    bobbin.rotation.z = Math.PI / 2;
    bobbin.position.set(s * 0.24, 0.54, -0.06);
    sfGroup.add(bobbin);

    // Wide bar-end streetfighter mirrors
    const barEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8), paintSecondary);
    barEnd.position.set(s * 0.34, 0.96, -0.4);
    barEnd.rotation.z = s * -0.2;
    sfGroup.add(barEnd);

    const roundMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.016, 14), paintSecondary);
    roundMirror.rotation.x = Math.PI / 2;
    roundMirror.position.set(s * 0.36, 1.03, -0.4);
    sfGroup.add(roundMirror);
  }

  // Wide upright streetfighter flat handlebar bridge
  const wideBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 12), aluminumFrameMat);
  wideBar.rotation.z = Math.PI / 2;
  wideBar.position.set(0, 0.92, -0.41);
  sfGroup.add(wideBar);

  // Iconic round LED halo streetfighter headlight + dark bucket
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.12, 20), paintSecondary);
  bucket.rotation.x = Math.PI / 2;
  bucket.position.set(0, 0.84, -0.58);
  bucket.castShadow = true;
  sfGroup.add(bucket);

  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 10, 28), drlMat);
  haloRing.position.set(0, 0.84, -0.642);
  sfGroup.add(haloRing);

  const roundLens = new THREE.Mesh(new THREE.CircleGeometry(0.088, 22), headlightMat);
  roundLens.rotation.y = Math.PI;
  roundLens.position.set(0, 0.84, -0.641);
  sfGroup.add(roundLens);

  // Compact smoked flyscreen
  const flyscreen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.02), windscreenMat);
  flyscreen.position.set(0, 0.98, -0.55);
  flyscreen.rotation.x = -0.58;
  sfGroup.add(flyscreen);

  // Aggressive short bobtail street rear + twin-blade taillight
  const sfTail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.36), paintPrimary);
  sfTail.position.set(0, 0.89, 0.56);
  sfTail.rotation.x = -0.22;
  sfTail.castShadow = true;
  sfGroup.add(sfTail);

  const sfTailAccent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.18), carbonMat);
  sfTailAccent.position.set(0, 0.92, 0.66);
  sfTailAccent.rotation.x = -0.22;
  sfGroup.add(sfTailAccent);

  for (const s of [-1, 1]) {
    const sfTl = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.028, 0.024), taillightMat);
    sfTl.position.set(s * 0.065, 0.92, 0.74);
    sfGroup.add(sfTl);
  }

  // ==================== MODEL 3: PHANTOM GT-R (Hyper Aero Endurance) ====================
  const gtGroup = modelGroups['phantom-gtr'];

  // Extended sculpted full-enclosure aero fairings with broad shoulder vents
  const gtFairingProfile = [
    [-0.5, 0.12],
    [-0.25, 0.34],
    [0.14, 0.35],
    [0.42, 0.14],
    [0.46, -0.22],
    [0.06, -0.28],
    [-0.38, -0.22],
  ];
  const gtFairingGeo = createExtrudedProfile(gtFairingProfile, 0.065, 0.032);
  gtFairingGeo.rotateY(Math.PI / 2);

  for (const s of [-1, 1]) {
    const sideShell = new THREE.Mesh(gtFairingGeo, paintPrimary);
    sideShell.position.set(s * 0.235, 0.6, -0.22);
    sideShell.castShadow = true;
    gtGroup.add(sideShell);

    const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.17, 0.84), carbonMat);
    lowerSkirt.position.set(s * 0.2, 0.31, -0.02);
    gtGroup.add(lowerSkirt);

    // Wide sweeping aero flank wing
    const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.026, 0.3), paintAccent);
    sideWing.position.set(s * 0.31, 0.66, -0.44);
    sideWing.rotation.set(0.12, s * 0.26, s * -0.08);
    gtGroup.add(sideWing);

    // Sculpted rear hyper-tourer aero pods
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.52), paintSecondary);
    pod.position.set(s * 0.22, 0.86, 0.68);
    pod.rotation.x = -0.14;
    pod.castShadow = true;
    gtGroup.add(pod);

    const podAccent = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.05, 0.42), paintPrimary);
    podAccent.position.set(s * 0.295, 0.88, 0.68);
    podAccent.rotation.x = -0.14;
    gtGroup.add(podAccent);

    // Sleek integrated fairing mirrors
    const gtMirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), paintPrimary);
    gtMirror.position.set(s * 0.31, 1.0, -0.58);
    gtMirror.rotation.z = s * -0.12;
    gtGroup.add(gtMirror);
  }

  // Broad futuristic prow + chin splitter
  const gtNoseGeo = createExtrudedProfile(
    [
      [-0.36, 0.0],
      [-0.18, 0.22],
      [0.18, 0.24],
      [0.32, 0.04],
      [0.2, -0.12],
      [-0.32, -0.1],
    ],
    0.48,
    0.036
  );
  gtNoseGeo.rotateY(Math.PI / 2);
  const gtNose = new THREE.Mesh(gtNoseGeo, paintPrimary);
  gtNose.position.set(0, 0.82, -0.62);
  gtNose.castShadow = true;
  gtGroup.add(gtNose);

  const chinSplitter = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.028, 0.24), carbonMat);
  chinSplitter.position.set(0, 0.7, -0.82);
  gtGroup.add(chinSplitter);

  // Full-width visor LED lightbar headlight
  const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.036, 0.03), headlightMat);
  lightBar.position.set(0, 0.815, -0.92);
  gtGroup.add(lightBar);

  const upperDrl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.025), drlMat);
  upperDrl.position.set(0, 0.855, -0.9);
  gtGroup.add(upperDrl);

  // Tall endurance touring windscreen
  const gtScreenGeo = new THREE.CylinderGeometry(0.22, 0.255, 0.46, 20, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
  gtScreenGeo.rotateY(Math.PI);
  gtScreenGeo.rotateX(0.58);
  const gtWindscreen = new THREE.Mesh(gtScreenGeo, windscreenMat);
  gtWindscreen.position.set(0, 1.07, -0.53);
  gtWindscreen.renderOrder = 3;
  gtGroup.add(gtWindscreen);

  // Extended low-slung hyper tail + dorsal shark fin + wide LED strip
  const gtTail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.68), paintPrimary);
  gtTail.position.set(0, 0.92, 0.74);
  gtTail.rotation.x = -0.14;
  gtTail.castShadow = true;
  gtGroup.add(gtTail);

  const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.34), carbonMat);
  sharkFin.position.set(0, 1.09, 0.88);
  sharkFin.rotation.x = -0.25;
  gtGroup.add(sharkFin);

  const gtTaillight = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.034, 0.028), taillightMat);
  gtTaillight.position.set(0, 0.92, 1.08);
  gtGroup.add(gtTaillight);

  // Cockpit TFT Digital Dash
  const dashHousing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.025), darkEngineMat);
  dashHousing.position.set(0, 0.955, -0.45);
  dashHousing.rotation.x = -0.55;
  bikeBody.add(dashHousing);

  const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.168, 0.082), dashMat);
  dashScreen.position.set(0, 0.958, -0.435);
  dashScreen.rotation.x = -0.55;
  bikeBody.add(dashScreen);

  // ---- Exhaust Header & Selectable Muffler Styles ----
  const headerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.09, 0.45, -0.18),
    new THREE.Vector3(0.13, 0.26, -0.15),
    new THREE.Vector3(0.14, 0.24, 0.15),
    new THREE.Vector3(0.18, 0.28, 0.36),
  ]);
  const headerMesh = new THREE.Mesh(new THREE.TubeGeometry(headerCurve, 18, 0.026, 8, false), titaniumMat);
  bikeBody.add(headerMesh);

  const exhaustGroups = {
    underbelly: new THREE.Group(),
    akra: new THREE.Group(),
    twin: new THREE.Group(),
  };

  // Style 1: Underbelly shorty carbon
  {
    const can = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.3), carbonMat);
    can.position.set(0.12, 0.25, 0.32);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.09, 14), heatBlueTipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0.16, 0.26, 0.49);
    exhaustGroups.underbelly.add(can, tip);
  }

  // Style 2: Side-mounted Akra-style Titanium Cone
  {
    const midPipe = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.17, 0.28, 0.34),
      new THREE.Vector3(0.22, 0.36, 0.48),
    ]);
    exhaustGroups.akra.add(new THREE.Mesh(new THREE.TubeGeometry(midPipe, 10, 0.026, 8, false), titaniumMat));
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.44, 16), titaniumMat);
    can.rotation.x = Math.PI / 2 - 0.38;
    can.position.set(0.24, 0.47, 0.67);
    can.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.09, 16), carbonMat);
    cap.rotation.x = Math.PI / 2 - 0.38;
    cap.position.set(0.24, 0.565, 0.89);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.05, 14), heatBlueTipMat);
    tip.rotation.x = Math.PI / 2 - 0.38;
    tip.position.set(0.24, 0.585, 0.94);
    exhaustGroups.akra.add(can, cap, tip);
  }

  // Style 3: Twin Under-Tail Race Pipes
  {
    for (const s of [-1, 1]) {
      const pipe = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.12, 0.42, 0.38),
        new THREE.Vector3(s * 0.12, 0.72, 0.68),
        new THREE.Vector3(s * 0.095, 0.86, 0.86),
      ]);
      exhaustGroups.twin.add(new THREE.Mesh(new THREE.TubeGeometry(pipe, 12, 0.02, 8, false), titaniumMat));
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 14), carbonMat);
      can.rotation.x = Math.PI / 2 - 0.24;
      can.position.set(s * 0.095, 0.885, 0.9);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.05, 12), heatBlueTipMat);
      tip.rotation.x = Math.PI / 2 - 0.24;
      tip.position.set(s * 0.095, 0.915, 1.03);
      exhaustGroups.twin.add(can, tip);
    }
  }

  Object.values(exhaustGroups).forEach((g) => bikeBody.add(g));

  // ---- Front Steering Assembly (Forks, Fender, Clip-ons, Front Wheel) ----
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 0.861, -0.44);
  bikeBody.add(steerPivot);

  const forkGroup = new THREE.Group();
  forkGroup.rotation.x = 0.39; // ~22.3 deg forward rake (bottom extends forward toward -Z)
  steerPivot.add(forkGroup);

  // Upper & lower triple clamps
  for (const ty of [0.02, -0.14]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.032, 0.09), darkEngineMat);
    clamp.position.set(0, ty, 0);
    forkGroup.add(clamp);
  }

  // Inverted USD Gold Fork tubes + Chrome stanchions
  for (const s of [-1, 1]) {
    const outerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.42, 14), goldForkMat);
    outerTube.position.set(s * 0.115, -0.19, 0);
    outerTube.castShadow = true;
    forkGroup.add(outerTube);

    const innerStanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.24, 14), chromeMat);
    innerStanchion.position.set(s * 0.115, -0.46, 0);
    forkGroup.add(innerStanchion);

    // Radial front brake caliper (mounted on rear +Z side of lower fork leg)
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.065), caliperMat);
    caliper.position.set(s * 0.115, -0.5, 0.1);
    forkGroup.add(caliper);
  }

  // Clip-on handlebars, grips, and levers
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.19, 10), aluminumFrameMat);
    bar.rotation.z = Math.PI / 2 + s * 0.16;
    bar.rotation.y = s * -0.22;
    bar.position.set(s * 0.2, 0.025, 0.03);
    forkGroup.add(bar);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 10), seatMat);
    grip.rotation.z = Math.PI / 2 + s * 0.16;
    grip.rotation.y = s * -0.22;
    grip.position.set(s * 0.245, 0.017, 0.042);
    forkGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.009, 0.016), chromeMat);
    lever.position.set(s * 0.22, 0.018, -0.01);
    lever.rotation.y = s * -0.2;
    forkGroup.add(lever);
  }

  // Front wheel placed cleanly at world y=0.315 (flush with y=0 asphalt)
  const frontWheel = buildWheel(0.315, 0.125, true);
  frontWheel.position.set(0, -0.59, 0);
  forkGroup.add(frontWheel);

  // Front mudguard / fender
  const frontFenderGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.15, 16, 1, true, Math.PI * 0.26, Math.PI * 0.48);
  frontFenderGeo.rotateZ(Math.PI / 2);
  const frontFender = new THREE.Mesh(frontFenderGeo, carbonMat);
  frontFender.position.set(0, -0.59, 0);
  frontFender.material.side = THREE.DoubleSide;
  forkGroup.add(frontFender);

  // ---- Articulated Sportbike Rider ----
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 0.8, 0.32); // Hip pivot near seat
  bikeBody.add(riderGroup);

  // Pelvis / lower suit
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.12, 6, 12), suitMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.set(0, 0.04, 0.0);
  pelvis.castShadow = true;
  riderGroup.add(pelvis);

  // Upper torso (pivots forward for speed aero tuck!)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.08, 0.0);
  riderGroup.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.32, 6, 14), suitMat);
  torso.position.set(0, 0.24, -0.18);
  torso.rotation.x = 0.84; // Forward sport crouch
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Aero speed hump on back of racing suit
  const aeroHump = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.18, 6, 10), suitAccentMat);
  aeroHump.position.set(0, 0.34, -0.11);
  aeroHump.rotation.x = 1.12;
  torsoPivot.add(aeroHump);

  // Shoulders, upper arms, forearms, gloves gripping clip-ons
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), suitAccentMat);
    shoulder.position.set(s * 0.165, 0.38, -0.34);
    torsoPivot.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.22, 5, 10), suitMat);
    upperArm.position.set(s * 0.22, 0.28, -0.45);
    upperArm.rotation.set(0.6, 0, s * -0.22);
    torsoPivot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.21, 5, 10), suitMat);
    forearm.position.set(s * 0.245, 0.16, -0.58);
    forearm.rotation.set(1.22, 0, s * 0.15);
    torsoPivot.add(forearm);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), gloveBootMat);
    glove.position.set(s * 0.245, 0.085, -0.71);
    torsoPivot.add(glove);
  }

  // Helmet + tinted visor
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.49, -0.46);
  helmetGroup.rotation.x = 0.22;
  torsoPivot.add(helmetGroup);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.138, 22, 18), helmetMat);
  shell.scale.set(0.92, 0.96, 1.12);
  shell.castShadow = true;
  helmetGroup.add(shell);

  // Rear aero helmet spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.09), suitAccentMat);
  spoiler.position.set(0, 0.045, 0.13);
  spoiler.rotation.x = -0.22;
  helmetGroup.add(spoiler);

  // Curved visor shield
  const visorGeo = new THREE.SphereGeometry(0.139, 18, 12, Math.PI * 0.65, Math.PI * 0.7, Math.PI * 0.34, Math.PI * 0.26);
  visorGeo.scale(0.93, 0.96, 1.13);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  helmetGroup.add(visor);

  // Rider legs tucked against tank knee cutouts & boots on rearsets
  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.28, 5, 10), suitMat);
    thigh.position.set(s * 0.175, -0.05, -0.14);
    thigh.rotation.set(1.18, s * 0.12, 0);
    thigh.castShadow = true;
    riderGroup.add(thigh);

    const kneePuck = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.075, 0.09), suitAccentMat);
    kneePuck.position.set(s * 0.23, -0.1, -0.25);
    riderGroup.add(kneePuck);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.27, 5, 10), suitMat);
    shin.position.set(s * 0.195, -0.24, -0.11);
    shin.rotation.set(-0.55, 0, s * -0.06);
    riderGroup.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.07, 0.22), gloveBootMat);
    boot.position.set(s * 0.195, -0.37, 0.01);
    boot.rotation.x = 0.22;
    riderGroup.add(boot);
  }

  // ---- Customization API ----
  function setLivery(id) {
    const livery = LIVERIES.find((l) => l.id === id) || LIVERIES[0];
    paintPrimary.color.set(livery.primary);
    paintSecondary.color.set(livery.secondary);
    paintAccent.color.set(livery.accent);
    suitAccentMat.color.set(livery.primary);
  }

  function setRimFinish(id) {
    const rim = RIM_FINISHES.find((r) => r.id === id) || RIM_FINISHES[0];
    rimMat.color.set(rim.color);
    rimMat.metalness = rim.metalness;
    rimMat.roughness = rim.roughness;
  }

  function setHelmetFinish(id) {
    const helm = HELMET_FINISHES.find((h) => h.id === id) || HELMET_FINISHES[0];
    helmetMat.color.set(helm.color);
    visorMat.color.set(helm.visor);
    visorMat.iridescence = helm.visorIridescent ? 0.9 : 0.0;
  }

  function setExhaustStyle(id) {
    Object.entries(exhaustGroups).forEach(([key, group]) => {
      group.visible = key === id;
    });
  }

  function setHeadlightIntensity(intensity) {
    headlightSpot.intensity = intensity;
    headlightMat.emissiveIntensity = 1.4 + intensity * 0.8;
    drlMat.emissiveIntensity = 1.1 + intensity * 0.6;
  }

  function setBrakingLight(isBraking) {
    taillightMat.emissiveIntensity = isBraking ? 4.2 : 1.5;
  }

  function setBikeModel(id) {
    const valid = modelGroups[id] ? id : 'apex-rr';
    Object.entries(modelGroups).forEach(([key, group]) => {
      group.visible = key === valid;
    });
  }

  // Apply initial customization
  setBikeModel(initialCustom.selectedBikeId || 'apex-rr');
  setLivery(initialCustom.liveryId || 'corsa-red');
  setRimFinish(initialCustom.rimId || 'gold');
  setHelmetFinish(initialCustom.helmetId || 'obsidian');
  setExhaustStyle(initialCustom.exhaustId || 'akra');

  return {
    root,
    leanPivot,
    pitchPivot,
    steerPivot,
    frontWheel,
    rearWheel,
    torsoPivot,
    riderGroup,
    headlightSpot,
    setBikeModel,
    setLivery,
    setRimFinish,
    setHelmetFinish,
    setExhaustStyle,
    setHeadlightIntensity,
    setBrakingLight,
  };
}
