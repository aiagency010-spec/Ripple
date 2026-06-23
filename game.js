const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

let ringIdCounter = 0;

const state = {
  bpm: 70,
  score: 0,
  combo: 0,
  bestCombo: 0,
  paused: false,
  started: false,
  hue: 200,
  saturation: 70,
  rings: [],
  blooms: [],
  lastBeatTime: 0,
  targetRadius: 180,
  pendingRings: [],
  flashRing: null,
  scoreFlashes: [],
  playStartTime: 0,
  lastBpmRampTime: 0,
  palettePhaseStart: 0,
  hueRotationSpeed: 0.03,
  palettePhase: 'ocean',
  scheduledSpawns: [],
};

const hintEl = document.getElementById('hint');
const pauseOverlay = document.getElementById('pause-overlay');
const bpmDisplay = document.getElementById('bpm-display');

function beatInterval() {
  return 60000 / state.bpm;
}

function ringSpeed() {
  return state.targetRadius / beatInterval();
}

function spawnRing(timestamp, speedOverride) {
  const speed = speedOverride ?? ringSpeed();
  const ring = {
    id: ringIdCounter++,
    radius: 0,
    opacity: 1,
    speed,
    hue: state.hue,
    hit: false,
    missed: false,
    birthTime: timestamp,
  };
  state.rings.push(ring);
  AudioEngine.playBeat(state.hue);
}

function maybeSpawnDoubleRing(timestamp) {
  if (state.score >= 100 && Math.random() < 0.25) {
    state.scheduledSpawns.push(timestamp + beatInterval() / 2);
  }
}

function spawnBloom(cx, cy) {
  const count = 12 + Math.floor(Math.random() * 5);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.3;
    const speed = 1.5 + Math.random() * 2;
    state.blooms.push({
      x: cx + Math.cos(angle) * state.targetRadius,
      y: cy + Math.sin(angle) * state.targetRadius,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1.0,
      hue: state.hue,
      size: Math.random() * 2 + 1,
    });
  }
  state.flashRing = { opacity: 1, hue: state.hue };
}

function addScoreFlash(text) {
  state.scoreFlashes.push({
    text,
    opacity: 1,
    y: 0,
    frames: 0,
  });
}

function updateScoreDisplay() {
  document.getElementById('score').textContent = state.score;
  const comboEl = document.getElementById('combo');
  if (state.combo >= 3) {
    comboEl.textContent = `${state.combo}× combo`;
  } else {
    comboEl.textContent = '';
  }
}

function updateBpmDisplay() {
  bpmDisplay.textContent = `${state.bpm} BPM`;
}

function changeBPM(delta) {
  state.bpm = Math.max(40, Math.min(160, state.bpm + delta));
  updateBpmDisplay();
}

function togglePause() {
  state.paused = !state.paused;
  if (state.paused) {
    pauseOverlay.classList.remove('hidden');
  } else {
    pauseOverlay.classList.add('hidden');
    state.lastBeatTime = performance.now();
  }
}

function getHitQuality(radius) {
  const diff = Math.abs(radius - state.targetRadius);
  const perfectWindow = state.targetRadius * 0.06;
  const goodWindow = state.targetRadius * 0.15;
  if (diff <= perfectWindow) return 'perfect';
  if (diff <= goodWindow) return 'good';
  return null;
}

function onHit() {
  AudioEngine.resume();

  if (!state.started) {
    state.started = true;
    state.lastBeatTime = performance.now();
    state.playStartTime = performance.now();
    state.lastBpmRampTime = performance.now();
    state.palettePhaseStart = performance.now();
  }

  if (state.paused) return;

  const candidates = state.rings.filter(
    (r) => !r.hit && !r.missed && getHitQuality(r.radius) !== null
  );

  if (candidates.length === 0) {
    AudioEngine.playHit('miss');
    state.combo = 0;
    state.saturation = Math.max(20, state.saturation - 10);
    updateScoreDisplay();
    hideHint();
    return;
  }

  candidates.sort(
    (a, b) =>
      Math.abs(a.radius - state.targetRadius) -
      Math.abs(b.radius - state.targetRadius)
  );

  const ring = candidates[0];
  const quality = getHitQuality(ring.radius);
  ring.hit = true;

  if (quality === 'perfect') {
    state.score += 10;
    state.combo++;
    state.saturation = Math.min(100, state.saturation + 15);
    AudioEngine.playHit('perfect');
    spawnBloom(canvas.width / 2, canvas.height / 2);
    addScoreFlash('+10');
  } else {
    state.score += 5;
    state.combo++;
    state.saturation = Math.min(100, state.saturation + 5);
    AudioEngine.playHit('good');
    addScoreFlash('+5');
  }

  if (state.combo > state.bestCombo) state.bestCombo = state.combo;
  updateScoreDisplay();
  hideHint();
}

function hideHint() {
  hintEl.classList.add('hidden');
}

function updatePalettePhase(timestamp) {
  const phaseDuration = 180000;
  const elapsed = timestamp - state.palettePhaseStart;

  if (elapsed >= phaseDuration) {
    state.palettePhaseStart = timestamp;
    const phases = [
      { name: 'ocean', min: 180, max: 240 },
      { name: 'cosmos', min: 260, max: 300 },
      { name: 'ember', min: 0, max: 40 },
    ];
    const next = phases[Math.floor(Math.random() * phases.length)];
    state.palettePhase = next.name;
    state.hue = next.min + Math.random() * (next.max - next.min);
    state.hueRotationSpeed = 0.12;
  } else if (elapsed > 5000 && state.hueRotationSpeed > 0.03) {
    state.hueRotationSpeed = Math.max(0.03, state.hueRotationSpeed - 0.001);
  }
}

function updateBpmRamp(timestamp) {
  if (!state.started) return;
  const rampInterval = 60000;
  if (timestamp - state.lastBpmRampTime >= rampInterval) {
    state.lastBpmRampTime = timestamp;
    if (state.bpm < 120) {
      state.bpm = Math.min(120, state.bpm + 2);
      updateBpmDisplay();
    }
  }
}

function update(delta, timestamp) {
  if (!state.started) {
    state.hue = (state.hue + state.hueRotationSpeed) % 360;
    return;
  }

  const interval = beatInterval();
  while (timestamp - state.lastBeatTime >= interval) {
    state.lastBeatTime += interval;
    spawnRing(timestamp);
    maybeSpawnDoubleRing(timestamp);
  }

  state.scheduledSpawns = state.scheduledSpawns.filter((t) => {
    if (timestamp >= t) {
      spawnRing(timestamp);
      return false;
    }
    return true;
  });

  for (const ring of state.rings) {
    ring.radius += ring.speed * delta;
  }

  for (const bloom of state.blooms) {
    bloom.x += bloom.vx;
    bloom.y += bloom.vy;
    bloom.life -= 0.025;
  }
  state.blooms = state.blooms.filter((b) => b.life > 0);

  if (state.flashRing) {
    state.flashRing.opacity -= 0.28;
    if (state.flashRing.opacity <= 0) state.flashRing = null;
  }

  for (const ring of state.rings) {
    if (!ring.hit && !ring.missed && ring.radius > state.targetRadius * 1.2) {
      ring.missed = true;
      state.combo = 0;
      state.saturation = Math.max(20, state.saturation - 5);
      updateScoreDisplay();
    }
  }

  for (const ring of state.rings) {
    if (ring.hit || ring.missed) {
      ring.opacity -= 0.04;
    }
  }
  state.rings = state.rings.filter((r) => r.opacity > 0);

  state.hue = (state.hue + state.hueRotationSpeed) % 360;

  if (state.saturation < 70) {
    state.saturation = Math.min(70, state.saturation + 0.1);
  }

  for (const flash of state.scoreFlashes) {
    flash.frames++;
    flash.y -= 0.4;
    flash.opacity = Math.max(0, 1 - flash.frames / 40);
  }
  state.scoreFlashes = state.scoreFlashes.filter((f) => f.opacity > 0);

  updatePalettePhase(timestamp);
  updateBpmRamp(timestamp);
}

function draw(timestamp) {
  ctx.fillStyle = 'rgba(10, 10, 15, 0.18)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const pulse =
    Math.sin((Date.now() / beatInterval()) * Math.PI * 2) * 0.15 + 1;

  ctx.beginPath();
  ctx.arc(cx, cy, 6 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${state.hue}, ${state.saturation}%, 75%, 0.9)`;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 18 * pulse, 0, Math.PI * 2);
  ctx.fillStyle = `hsla(${state.hue}, ${state.saturation}%, 60%, 0.15)`;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, state.targetRadius, 0, Math.PI * 2);
  ctx.strokeStyle = `hsla(${state.hue}, 30%, 60%, 0.25)`;
  ctx.lineWidth = 1;
  ctx.setLineDash([6, 10]);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const ring of state.rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${ring.hue}, ${state.saturation}%, 65%, ${ring.opacity * 0.7})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (state.flashRing) {
    ctx.beginPath();
    ctx.arc(cx, cy, state.targetRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${state.flashRing.hue}, ${state.saturation}%, 80%, ${state.flashRing.opacity * 0.9})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  for (const bloom of state.blooms) {
    ctx.beginPath();
    ctx.arc(bloom.x, bloom.y, bloom.size, 0, Math.PI * 2);
    ctx.fillStyle = `hsla(${bloom.hue}, ${state.saturation}%, 75%, ${bloom.life * 0.8})`;
    ctx.fill();
  }

  for (const flash of state.scoreFlashes) {
    ctx.font = '300 2rem Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `hsla(${state.hue}, ${state.saturation}%, 85%, ${flash.opacity})`;
    ctx.fillText(flash.text, cx, cy - 40 + flash.y);
  }
}

function saveCanvasImage() {
  const link = document.createElement('a');
  link.download = 'ripple.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    AudioEngine.init();
    onHit();
  }
  if (e.key === 'p' || e.key === 'P') togglePause();
  if (e.key === '+' || e.key === '=') changeBPM(5);
  if (e.key === '-') changeBPM(-5);
  if (e.key === 's' || e.key === 'S') saveCanvasImage();
});

canvas.addEventListener('click', () => {
  AudioEngine.init();
  onHit();
});

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  AudioEngine.init();
  onHit();
});

let lastTime = 0;

function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const delta = timestamp - lastTime;
  lastTime = timestamp;

  if (!state.paused) {
    update(delta, timestamp);
  }
  draw(timestamp);

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
