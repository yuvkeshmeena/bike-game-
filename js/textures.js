/**
 * REAL BIKE SIMULATOR — Procedural PBR Canvas Texture Library
 * Generates all surface textures in code with zero external file dependencies.
 */

import * as THREE from 'three';

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finishTexture(canvas, { colorSpace = THREE.NoColorSpace, anisotropy = 8, repeat = [1, 1], wrap = THREE.RepeatWrapping } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createTextureLibrary(maxAnisotropy = 8) {
  const textures = [];
  const register = (t) => {
    textures.push(t);
    return t;
  };

  // 1. Highway Asphalt (Albedo + Bump/Roughness)
  const asphaltAlbedo = (() => {
    const { canvas, ctx } = createCanvas(512, 512);
    const rand = seededRand(101);
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle aggregate grain
    for (let i = 0; i < 16000; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const v = 34 + Math.floor(rand() * 34);
      const a = 0.25 + rand() * 0.4;
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${a})`;
      ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
    }

    // Dark tire wear streaks along Z axis (4 lanes per carriageway)
    ctx.fillStyle = 'rgba(18,20,24,0.22)';
    for (let lane = 0; lane < 4; lane++) {
      const cx = (lane + 0.5) * (512 / 4);
      ctx.fillRect(cx - 22, 0, 12, 512);
      ctx.fillRect(cx + 10, 0, 12, 512);
    }

    // Fine longitudinal sealing cracks
    ctx.strokeStyle = 'rgba(16,18,22,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      let cx = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      for (let y = 0; y <= 512; y += 32) {
        cx += (rand() - 0.5) * 14;
        ctx.lineTo(cx, y);
      }
      ctx.stroke();
    }

    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [1, 8] }));
  })();

  const asphaltRoughness = (() => {
    const { canvas, ctx } = createCanvas(256, 256);
    const rand = seededRand(202);
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = 160 + Math.floor(rand() * 80);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    // Slightly smoother polished tire tracks (4 lanes per carriageway)
    ctx.fillStyle = 'rgba(120,120,120,0.45)';
    for (let lane = 0; lane < 4; lane++) {
      const cx = (lane + 0.5) * (256 / 4);
      ctx.fillRect(cx - 12, 0, 7, 256);
      ctx.fillRect(cx + 5, 0, 7, 256);
    }
    return register(finishTexture(canvas, { colorSpace: THREE.NoColorSpace, anisotropy: maxAnisotropy, repeat: [1, 8] }));
  })();

  // 2. Carbon Fiber Weave (Bike bodywork, fenders, exhaust shields)
  const carbonAlbedo = (() => {
    const { canvas, ctx } = createCanvas(128, 128);
    ctx.fillStyle = '#14171d';
    ctx.fillRect(0, 0, 128, 128);
    const step = 8;
    for (let y = 0; y < 128; y += step) {
      for (let x = 0; x < 128; x += step) {
        const checker = ((x + y) / step) % 2 === 0;
        const grad = ctx.createLinearGradient(x, y, x + step, y + step);
        if (checker) {
          grad.addColorStop(0, '#2a303b');
          grad.addColorStop(0.5, '#171b22');
          grad.addColorStop(1, '#2d3440');
        } else {
          grad.addColorStop(0, '#101318');
          grad.addColorStop(0.5, '#252a34');
          grad.addColorStop(1, '#12151b');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, step, step);
      }
    }
    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [6, 6] }));
  })();

  // 3. Sport Tire Tread
  const tireTread = (() => {
    const { canvas, ctx } = createCanvas(256, 256);
    ctx.fillStyle = '#16181c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#090a0c';
    ctx.lineWidth = 6;
    for (let y = -32; y < 288; y += 32) {
      ctx.beginPath();
      ctx.moveTo(128, y + 10);
      ctx.lineTo(74, y - 6);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(128, y + 18);
      ctx.lineTo(182, y + 2);
      ctx.stroke();
    }
    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [2, 10] }));
  })();

  // 4. Grass / Earth Terrain
  const grassAlbedo = (() => {
    const { canvas, ctx } = createCanvas(512, 512);
    const rand = seededRand(303);
    ctx.fillStyle = '#3b4e31';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const r = 45 + Math.floor(rand() * 35);
      const g = 65 + Math.floor(rand() * 42);
      const b = 36 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgba(${r},${g},${b},0.42)`;
      ctx.fillRect(rand() * 512, rand() * 512, 3 + rand() * 4, 3 + rand() * 4);
    }
    // Warm dry patches
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = `rgba(110,98,64,${0.08 + rand() * 0.1})`;
      ctx.beginPath();
      ctx.arc(rand() * 512, rand() * 512, 10 + rand() * 26, 0, Math.PI * 2);
      ctx.fill();
    }
    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [24, 24] }));
  })();

  // 5. Building Facades (4 architectural varieties + matching emissive maps for dusk/night)
  function buildFacadeSet(seed, wallHex, trimHex, cols, rows, litChance) {
    const rand = seededRand(seed);
    const albedo = createCanvas(256, 512);
    const emissive = createCanvas(256, 512);

    albedo.ctx.fillStyle = wallHex;
    albedo.ctx.fillRect(0, 0, 256, 512);
    emissive.ctx.fillStyle = '#000000';
    emissive.ctx.fillRect(0, 0, 256, 512);

    const cellW = 256 / cols;
    const cellH = 512 / rows;
    const padX = cellW * 0.18;
    const padY = cellH * 0.24;

    // Horizontal architectural spandrel bands
    albedo.ctx.fillStyle = trimHex;
    for (let r = 0; r < rows; r++) {
      albedo.ctx.fillRect(0, r * cellH, 256, Math.max(2, cellH * 0.1));
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellW + padX;
        const y = r * cellH + padY;
        const w = cellW - padX * 2;
        const h = cellH - padY * 1.45;

        const tint = rand();
        if (tint > 0.5) {
          albedo.ctx.fillStyle = '#243447';
        } else {
          albedo.ctx.fillStyle = '#1b2636';
        }
        albedo.ctx.fillRect(x, y, w, h);

        // Subtle vertical glass reflection gradient
        const g = albedo.ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, 'rgba(180,210,240,0.22)');
        g.addColorStop(1, 'rgba(20,30,45,0.18)');
        albedo.ctx.fillStyle = g;
        albedo.ctx.fillRect(x, y, w, h);

        // Random lit interior office/apartment windows
        if (rand() < litChance) {
          const warm = rand();
          const col = warm > 0.35 ? '#ffd699' : warm > 0.1 ? '#b8d9ff' : '#ffedd5';
          emissive.ctx.fillStyle = col;
          emissive.ctx.globalAlpha = 0.55 + rand() * 0.45;
          emissive.ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
          emissive.ctx.globalAlpha = 1;
        }
      }
    }

    return {
      map: register(finishTexture(albedo.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [1, 1] })),
      emissiveMap: register(finishTexture(emissive.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, repeat: [1, 1] })),
    };
  }

  const facades = [
    buildFacadeSet(401, '#4f5866', '#3c434f', 6, 14, 0.34),
    buildFacadeSet(402, '#626870', '#484d54', 5, 12, 0.28),
    buildFacadeSet(403, '#384659', '#2b3646', 8, 16, 0.42),
    buildFacadeSet(404, '#6e655b', '#524b43', 4, 10, 0.24),
  ];

  // 6. Highway Overhead Sign Texture
  function createHighwaySignTexture(title, subtitle, exitLabel) {
    const { canvas, ctx } = createCanvas(512, 160);
    ctx.fillStyle = '#0e5a3a';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 140);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, 34, 70);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 26px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subtitle, 34, 114);

    if (exitLabel) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(380, 26, 106, 40);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(exitLabel, 433, 53);
    }

    // Downward lane arrows
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(433, 130);
    ctx.lineTo(415, 102);
    ctx.lineTo(426, 102);
    ctx.lineTo(426, 82);
    ctx.lineTo(440, 82);
    ctx.lineTo(440, 102);
    ctx.lineTo(451, 102);
    ctx.closePath();
    ctx.fill();

    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, wrap: THREE.ClampToEdgeWrapping }));
  }

  const highwaySigns = [
    createHighwaySignTexture('DOWNTOWN', 'PACIFIC LOOP NORTH', 'EXIT 14'),
    createHighwaySignTexture('HARBOR VIEW', 'CITY CENTER 2 KM', 'EXIT 18'),
    createHighwaySignTexture('COASTAL PKWY', 'SCENIC BAY ROUTE', 'EXIT 22'),
  ];

  // 7. Radial Soft Contact Shadow Texture
  const contactShadow = (() => {
    const { canvas, ctx } = createCanvas(256, 256);
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0,0,0,0.82)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    return register(finishTexture(canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: 4, wrap: THREE.ClampToEdgeWrapping }));
  })();

  // 8. Live Bike Cockpit TFT Dash Texture
  const dashCanvasObj = createCanvas(256, 128);
  const dashTexture = register(finishTexture(dashCanvasObj.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy: maxAnisotropy, wrap: THREE.ClampToEdgeWrapping }));

  function updateDashTexture(speedDisplay, unitLabel, gear, rpmRatio) {
    const ctx = dashCanvasObj.ctx;
    ctx.fillStyle = '#090c12';
    ctx.fillRect(0, 0, 256, 128);

    // Frame
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 120);

    // RPM bar across top
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(16, 16, 224, 16);
    const fillW = Math.max(6, Math.min(224, 224 * rpmRatio));
    const grad = ctx.createLinearGradient(16, 0, 240, 0);
    grad.addColorStop(0, '#22c55e');
    grad.addColorStop(0.7, '#f59e0b');
    grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    ctx.fillRect(16, 16, fillW, 16);

    // Gear badge
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(String(gear), 24, 96);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('GEAR', 24, 114);

    // Digital speed
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 62px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(speedDisplay)), 236, 94);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(unitLabel.toUpperCase(), 236, 114);

    dashTexture.needsUpdate = true;
  }
  updateDashTexture(0, 'KM/H', 1, 0.1);

  return {
    asphaltAlbedo,
    asphaltRoughness,
    carbonAlbedo,
    tireTread,
    grassAlbedo,
    facades,
    highwaySigns,
    contactShadow,
    dashTexture,
    updateDashTexture,
    dispose() {
      textures.forEach((t) => t.dispose());
    },
  };
}
