/**
 * REAL BIKE SIMULATOR — Live Interactive Mini Map
 *
 * Crisp HiDPI 2D canvas rendered on one side without covering touch buttons:
 *   - Shows curved highway layout & checkered finish line (in Racing Mode)
 *   - Player marker: blue directional arrow rotated to live `worldYaw`
 *   - Racing Mode: 7 opponents shown as yellow dots + live race rank (e.g. 3/8)
 *   - Mission of Enemies: ONLY enemy raiders shown as red dots (no ordinary traffic!)
 *   - Tap/click toggles compact <-> enlarged view
 */

export function createMiniMap(containerEl, canvasEl, badgeEl, roadCurve) {
  let enlarged = false;
  const ctx = canvasEl ? canvasEl.getContext('2d') : null;

  function resize() {
    if (!canvasEl || !ctx) return;
    const size = enlarged ? 210 : 118;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvasEl.width = Math.round(size * dpr);
    canvasEl.height = Math.round(size * dpr);
    canvasEl.style.width = `${size}px`;
    canvasEl.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toggleSize() {
    enlarged = !enlarged;
    if (containerEl) containerEl.classList.toggle('enlarged', enlarged);
    resize();
    return enlarged;
  }

  function setVisible(visible) {
    if (containerEl) containerEl.classList.toggle('hidden', !visible);
  }

  if (containerEl) {
    containerEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleSize();
    });
  }

  resize();

  /**
   * Renders one live frame of the mini map.
   * mode: 'ride' | 'race' | 'enemies'
   */
  function update({ mode, playerState, opponents = [], enemies = [], finishS = 0, rankText = '' }) {
    if (!ctx || !canvasEl || !containerEl || containerEl.classList.contains('hidden')) return;

    const size = enlarged ? 210 : 118;
    const cx = size / 2;
    const cy = size * 0.62;
    const worldRangeM = enlarged ? 240 : 170;
    const scale = (size * 0.44) / worldRangeM;

    const px = playerState.worldX;
    const pz = playerState.worldZ;
    // Rotate map north-up aligned with road heading so player always reads track naturally ahead
    const mapHeading = playerState.heading || 0;
    const cosH = Math.cos(mapHeading);
    const sinH = Math.sin(mapHeading);

    function toMap(wx, wz) {
      const dx = wx - px;
      const dz = wz - pz;
      const lx = dx * cosH - dz * sinH;
      const lz = dx * sinH + dz * cosH;
      return [cx + lx * scale, cy + lz * scale];
    }

    ctx.clearRect(0, 0, size, size);

    // Subtle radar rings
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Draw curved highway ribbon around player
    const sStart = playerState.s - worldRangeM * 0.65;
    const sEnd = playerState.s + worldRangeM * 1.45;
    const step = 12;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (let s = sStart; s <= sEnd; s += step) {
      const sm = roadCurve.sampleAt(s);
      const [mx, my] = toMap(sm.x, sm.z);
      if (!started) {
        ctx.moveTo(mx, my);
        started = true;
      } else {
        ctx.lineTo(mx, my);
      }
    }
    ctx.strokeStyle = 'rgba(148,163,184,0.34)';
    ctx.lineWidth = enlarged ? 15 : 10;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = enlarged ? 1.5 : 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.restore();

    // Finish line marker in Racing Mode
    if (mode === 'race' && finishS > 0 && finishS >= sStart && finishS <= sEnd) {
      const fm = roadCurve.sampleAt(finishS);
      const [fx, fy] = toMap(fm.x, fm.z);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx - 7, fy - 2.5, 14, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(fx - 7, fy - 2.5, 4.5, 5);
      ctx.fillRect(fx + 2.5, fy - 2.5, 4.5, 5);
      ctx.restore();
    }

    // Racing Mode: 7 opponents as YELLOW dots
    if (mode === 'race') {
      for (const opp of opponents) {
        if (!opp.mesh || !opp.mesh.root.visible) continue;
        const ox = opp.mesh.root.position.x;
        const oz = opp.mesh.root.position.z;
        const [mx, my] = toMap(ox, oz);
        if (mx < 4 || mx > size - 4 || my < 4 || my > size - 4) continue;
        ctx.beginPath();
        ctx.arc(mx, my, enlarged ? 5.2 : 3.9, 0, Math.PI * 2);
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();
      }
    }

    // Mission of Enemies: ONLY enemy raiders as RED dots (never ordinary traffic/cars!)
    if (mode === 'enemies') {
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const ex = enemy.mesh.root.position.x;
        const ez = enemy.mesh.root.position.z;
        const [mx, my] = toMap(ex, ez);
        if (mx < 4 || mx > size - 4 || my < 4 || my > size - 4) continue;
        ctx.beginPath();
        ctx.arc(mx, my, enlarged ? 5.8 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#fef2f2';
        ctx.stroke();
      }
    }

    // Player: BLUE directional arrow pointing along actual worldYaw relative to mapHeading
    const relYaw = (playerState.worldYaw || 0) - mapHeading;
    const arrowSize = enlarged ? 9.5 : 7.2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-relYaw);
    ctx.beginPath();
    ctx.moveTo(0, -arrowSize);
    ctx.lineTo(arrowSize * 0.72, arrowSize * 0.75);
    ctx.lineTo(0, arrowSize * 0.35);
    ctx.lineTo(-arrowSize * 0.72, arrowSize * 0.75);
    ctx.closePath();
    ctx.fillStyle = '#3b82f6';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#e0f2fe';
    ctx.stroke();
    ctx.restore();

    if (badgeEl) {
      if (mode === 'race' && rankText) {
        badgeEl.textContent = rankText;
        badgeEl.classList.remove('hidden');
      } else if (mode === 'enemies' && rankText) {
        badgeEl.textContent = rankText;
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    }
  }

  return {
    update,
    toggleSize,
    setVisible,
    isEnlarged: () => enlarged,
    resize,
  };
}
