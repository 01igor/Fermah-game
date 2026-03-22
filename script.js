/* =====================================================================
   FERMAH JUMP  –  script.js
   A Doodle Jump-style HTML5 Canvas game themed around Fermah.
   ===================================================================== */

'use strict';

// ─────────────────────────────────────────────────────────────────────────────
// DOM REFERENCES
// ─────────────────────────────────────────────────────────────────────────────
const canvas        = document.getElementById('gameCanvas');
const ctx           = canvas.getContext('2d');
const startScreen   = document.getElementById('start-screen');
const gameoverScreen= document.getElementById('gameover-screen');
const startBtn      = document.getElementById('start-btn');
const restartBtn    = document.getElementById('restart-btn');
const finalScoreEl  = document.getElementById('final-score');

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS  –  feel free to tweak for gameplay balance
// ─────────────────────────────────────────────────────────────────────────────
const GRAVITY          =  0.38;   // pixels / frame²
const JUMP_VELOCITY    = -14.5;   // upward velocity on bounce
const PLAYER_SPEED     =  6.5;    // horizontal pixels / frame
const PLATFORM_W       =  90;     // platform width
const PLATFORM_H       =  14;     // platform height
const MOVING_SPEED     =  1.8;    // horizontal speed of moving platforms
const PLAYER_W         =  70;     // player draw width
const PLAYER_H         =  70;     // player draw height
const SCORE_SCALE      =  1;      // 1 point per BAND_H pixels of ascent (= 1 per platform step)

// ─────────────────────────────────────────────────────────────────────────────
// PLATFORM BAND SETTINGS
// The world is divided into vertical bands BAND_H pixels tall.
// Each band contains PLATS_PER_BAND platforms whose X positions are guaranteed
// to be within MAX_STEP_X of the nearest platform in the band below.
// This makes every gap physically reachable regardless of canvas width.
// ─────────────────────────────────────────────────────────────────────────────
const BAND_H         = 110;  // vertical height of each band – wider spacing, ~10 platforms on screen
const PLATS_PER_BAND =   2;  // platforms per band (primary + safety)
const MAX_STEP_X     = 180;  // max horizontal offset between consecutive anchor platforms

// ─────────────────────────────────────────────────────────────────────────────
// THEME PALETTE  (Fermah brand)
// ─────────────────────────────────────────────────────────────────────────────
const COLORS = {
  bgTop:      '#050a1a',
  bgBottom:   '#0c1630',
  gridLine:   'rgba(74,240,196,0.04)',
  platform: {
    normal:   { fill: '#1aefac', glow: 'rgba(26,239,172,0.6)'  },
    moving:   { fill: '#7b5cff', glow: 'rgba(123,92,255,0.6)'  },
    fragile:  { fill: '#ff9140', glow: 'rgba(255,145,64,0.6)'  },
  },
  score:      '#4af0c4',
  scoreGlow:  'rgba(74,240,196,0.7)',
  particleColors: ['#4af0c4','#7b5cff','#00d4ff','#fff'],
};

// ─────────────────────────────────────────────────────────────────────────────
// ASSET LOADING
// ─────────────────────────────────────────────────────────────────────────────
// Player character image (fermah-logo.png)
const playerImg = new Image();
playerImg.src   = 'fermah-logo.png';
let imgLoaded = false;
playerImg.onload  = () => { imgLoaded = true; };
playerImg.onerror = () => { imgLoaded = false; };

// Game canvas background image (game-bg.png)
const gameBgImg  = new Image();
gameBgImg.src    = 'game-bg.png';
let gameBgLoaded = false;
gameBgImg.onload  = () => { gameBgLoaded = true; };
gameBgImg.onerror = () => { gameBgLoaded = false; };

// ─────────────────────────────────────────────────────────────────────────────
// STATE VARIABLES
// ─────────────────────────────────────────────────────────────────────────────
let gameState = 'start';  // 'start' | 'playing' | 'gameover'
let animFrameId;          // requestAnimationFrame handle

// Player
let player;

// Camera
let cameraY;              // world Y offset (positive = scrolled up)

// Platforms
let platforms;

// Score
let score;
let startWorldY;          // world Y at game start (anchor for step scoring)
let maxPlayerWorldY;      // highest (lowest numeric) world Y reached

// Stars (static background twinklers)
let stars;

// Particles (on fragile platform break)
let particles;

// Input state
const keys = { left: false, right: false };

// ─────────────────────────────────────────────────────────────────────────────
// CANVAS SIZING  –  fills the browser window
// ─────────────────────────────────────────────────────────────────────────────
function resizeCanvas() {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', () => { resizeCanvas(); });
resizeCanvas();

// ─────────────────────────────────────────────────────────────────────────────
// STAR FIELD  –  generated once, rendered every frame for parallax depth
// ─────────────────────────────────────────────────────────────────────────────
function generateStars(count = 160) {
  stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x:       Math.random() * canvas.width,
      y:       Math.random() * canvas.height,
      r:       Math.random() * 1.5 + 0.3,
      opacity: Math.random() * 0.6 + 0.15,
      speed:   Math.random() * 0.12 + 0.02,  // parallax coefficient
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PARTICLES
// ─────────────────────────────────────────────────────────────────────────────
function spawnParticles(wx, wy) {
  for (let i = 0; i < 10; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 3 + 1;
    particles.push({
      x:      wx,
      y:      wy,
      vx:     Math.cos(angle) * speed,
      vy:     Math.sin(angle) * speed - 2,
      r:      Math.random() * 4 + 2,
      alpha:  1,
      color:  COLORS.particleColors[Math.floor(Math.random() * COLORS.particleColors.length)],
    });
  }
}

function updateAndDrawParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x    += p.vx;
    p.vy   += 0.12;
    p.y    += p.vy;
    p.alpha-= 0.028;
    p.r    -= 0.05;
    if (p.alpha <= 0 || p.r <= 0) { particles.splice(i, 1); continue; }

    // Convert world Y → screen Y
    const screenY = p.y + cameraY;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle   = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur  = 6;
    ctx.beginPath();
    ctx.arc(p.x, screenY, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PLATFORM FACTORY  –  returns a new platform object
// ─────────────────────────────────────────────────────────────────────────────
function makePlatform(x, y, type) {
  return {
    x,
    y,                // world Y coordinate
    w:     PLATFORM_W,
    h:     PLATFORM_H,
    type,             // 'normal' | 'moving' | 'fragile'
    dir:   1,         // for moving platforms
    alive: true,      // fragile platforms set to false after first hit
    hit:   false,     // fragile: already hit this frame?
  };
}

function randomType() {
  const r = Math.random();
  if (r < 0.70) return 'normal';   // 70% normal
  if (r < 0.90) return 'moving';   // 20% moving
  return 'fragile';                 // 10% fragile (rare, so game stays fun)
}

// ─────────────────────────────────────────────────────────────────────────────
// PROCEDURAL PLATFORM GENERATION  –  band-based layout
//
// The world is sliced into vertical bands of BAND_H pixels each.
// Inside each band we place PLATS_PER_BAND platforms.
// Platform 0 in a band chains (MAX_STEP_X) from the anchor of the band below,
// so the gap is never unreachable. Platform 1 is placed in the opposite canvas
// half as extra coverage.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate one band of platforms starting at world-Y = bandTopY.
 * anchorCX  –  center-X of the reference platform in the previous band.
 * Returns { platforms: [...], anchorCX: <cx of the first platform in this band> }
 */
function generateBand(bandTopY, anchorCX, isEarlyGame) {
  const result = [];

  // ── Primary platform: chain within MAX_STEP_X of anchor ──────────────────
  const dx1 = (Math.random() * 2 - 1) * MAX_STEP_X;
  let cx1   = anchorCX + dx1;
  cx1 = ((cx1 % canvas.width) + canvas.width) % canvas.width;
  const x1  = Math.max(0, Math.min(canvas.width - PLATFORM_W, cx1 - PLATFORM_W / 2));
  // Place primary in the UPPER half of the band (50-90% from bandTopY)
  const y1  = bandTopY - (BAND_H * 0.50 + Math.random() * BAND_H * 0.40);
  const type1 = isEarlyGame ? 'normal' : (Math.random() < 0.75 ? 'normal' : (Math.random() < 0.6 ? 'moving' : 'fragile'));
  result.push(makePlatform(x1, y1, type1));
  const newAnchorCX = x1 + PLATFORM_W / 2;

  // ── Secondary platform: opposite canvas half, LOWER portion of band ───────
  // Placed in the lower 10-50% of the band so it is visually separated from
  // the primary and never overlaps it (minimum ~BAND_H*0.10 = 11px gap).
  const halfW      = canvas.width / 2;
  const secondHalf = (x1 < halfW) ? halfW : 0;
  const x2   = secondHalf + Math.random() * (halfW - PLATFORM_W);
  const y2   = bandTopY - (BAND_H * 0.05 + Math.random() * BAND_H * 0.40); // lower half
  result.push(makePlatform(x2, y2, 'normal'));

  return { platforms: result, anchorCX: newAnchorCX };
}

function generateInitialPlatforms() {
  platforms = [];

  // Ground platform right under the player
  const ground = makePlatform(canvas.width / 2 - PLATFORM_W / 2, 100, 'normal');
  platforms.push(ground);
  let anchorCX = ground.x + PLATFORM_W / 2;
  let topY     = ground.y;

  // Populate enough bands to fill two screen-heights above the start
  const bandsNeeded = Math.ceil((canvas.height * 2) / BAND_H) + 4;
  for (let i = 0; i < bandsNeeded; i++) {
    const band = generateBand(topY, anchorCX, i < 3);
    band.platforms.forEach(p => platforms.push(p));
    anchorCX = band.anchorCX;
    topY    -= BAND_H;
  }
}

// Extend platforms above the current highest one as the player ascends
function extendPlatforms() {
  // World-Y coordinate system:
  //   screenY = worldY + cameraY
  //   Top of viewport in world coords = -cameraY

  // Find the topmost alive platform and chain from there  – never stale.
  const alive = platforms.filter(p => p.alive !== false);
  if (!alive.length) return;

  const topPlatform  = alive.reduce((best, p) => p.y < best.y ? p : best, alive[0]);
  let   topY         = topPlatform.y;
  let   anchorCX     = topPlatform.x + PLATFORM_W / 2;

  const viewportTop  = -cameraY;
  const targetTop    = viewportTop - canvas.height; // one full screen ahead of viewport

  while (topY > targetTop) {
    const band = generateBand(topY, anchorCX, false);
    band.platforms.forEach(p => platforms.push(p));
    anchorCX = band.anchorCX;
    topY    -= BAND_H;
  }

  // Remove platforms that have scrolled well below the visible area
  const bottomCutoff = canvas.height - cameraY + 400;
  platforms = platforms.filter(p => p.y < bottomCutoff);
}

// ─────────────────────────────────────────────────────────────────────────────
// INITIALISE / RESET GAME STATE
// ─────────────────────────────────────────────────────────────────────────────
function initGame() {
  // Camera sits so world-Y 0 is at canvas bottom; we scroll upward
  // We define: screenY = worldY + cameraY
  // Player starts at center-ish vertically
  cameraY = canvas.height * 0.6;  // initial camera offset

  // Player starts standing on the ground platform (worldY ≈ 100)
  // Screen Y of starting platform = 100 + cameraY ≈ canvas.height * 0.6 + 100
  // That's near the bottom third – looks natural.
  player = {
    x:   canvas.width  / 2 - PLAYER_W / 2,
    y:   100 - PLAYER_H,   // world Y, just above starting platform
    vx:  0,
    vy:  0,
    w:   PLAYER_W,
    h:   PLAYER_H,
  };

  score           = 0;
  startWorldY     = player.y;  // anchor for step-based scoring
  maxPlayerWorldY = player.y;

  particles = [];

  generateStars();
  generateInitialPlatforms();
}

// ─────────────────────────────────────────────────────────────────────────────
// INPUT  –  uses e.code (physical key position) so controls work on ANY
//           keyboard layout (English, Ukrainian, Russian, etc.)
// ─────────────────────────────────────────────────────────────────────────────
window.addEventListener('keydown', e => {
  if (e.code === 'ArrowLeft'  || e.code === 'KeyA') keys.left  = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
});
window.addEventListener('keyup', e => {
  if (e.code === 'ArrowLeft'  || e.code === 'KeyA') keys.left  = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});

// ── On-screen A / D buttons (mouse + touch) ─────────────────────────
(function wireOnScreenButtons() {
  const btnLeft  = document.getElementById('ctrl-left');
  const btnRight = document.getElementById('ctrl-right');
  if (!btnLeft || !btnRight) return;

  function press(dir, state) {
    keys[dir] = state;
    const btn = dir === 'left' ? btnLeft : btnRight;
    btn.classList.toggle('pressed', state);
  }

  // Mouse
  btnLeft.addEventListener('mousedown',  () => press('left',  true));
  btnLeft.addEventListener('mouseup',    () => press('left',  false));
  btnLeft.addEventListener('mouseleave', () => press('left',  false));
  btnRight.addEventListener('mousedown',  () => press('right', true));
  btnRight.addEventListener('mouseup',    () => press('right', false));
  btnRight.addEventListener('mouseleave', () => press('right', false));

  // Touch (mobile / tablet)
  btnLeft.addEventListener('touchstart',  e => { e.preventDefault(); press('left',  true);  }, { passive: false });
  btnLeft.addEventListener('touchend',    e => { e.preventDefault(); press('left',  false); }, { passive: false });
  btnRight.addEventListener('touchstart', e => { e.preventDefault(); press('right', true);  }, { passive: false });
  btnRight.addEventListener('touchend',   e => { e.preventDefault(); press('right', false); }, { passive: false });
})();


// ─────────────────────────────────────────────────────────────────────────────
// SOUND  –  synthesised via Web Audio API (no external files needed)
// AudioContext is created lazily on first user gesture (browser policy).
// ─────────────────────────────────────────────────────────────────────────────
let audioCtx    = null;
let menuMusicEnabled = true;  // controls ONLY the menu music, not the jump sounds

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  // Resume if suspended (e.g. tab was hidden)
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/**
 * Plays a short "boing" bounce sound.
 * type: 'normal' | 'moving' | 'fragile'
 */
function playBounceSound(type) {
  try {
    const ctx  = getAudioCtx();
    const now  = ctx.currentTime;

    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'fragile') {
      // Low crunch – two noise bursts
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'moving') {
      // Purple platform – slightly higher boing
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      // Normal – bright boing
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    }
  } catch (_) { /* silently ignore if audio not available */ }
}

function playGameOverSound() {
  if (!menuMusicEnabled) return;
  try {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;

    // 1. Falling synth (sine sweeping down)
    const fallOsc = ctx.createOscillator();
    const fallGain = ctx.createGain();
    fallOsc.type = 'triangle';
    fallOsc.frequency.setValueAtTime(400, now);
    fallOsc.frequency.exponentialRampToValueAtTime(40, now + 0.6);
    fallGain.gain.setValueAtTime(0.3, now);
    fallGain.gain.linearRampToValueAtTime(0, now + 0.6);
    fallOsc.connect(fallGain);
    fallGain.connect(ctx.destination);
    fallOsc.start(now);
    fallOsc.stop(now + 0.6);

    // 2. Heavy thud/crash at the end
    const crashOsc = ctx.createOscillator();
    const crashGain = ctx.createGain();
    crashOsc.type = 'square';
    crashOsc.frequency.setValueAtTime(100, now + 0.5);
    crashOsc.frequency.exponentialRampToValueAtTime(20, now + 0.8);
    crashGain.gain.setValueAtTime(0, now);
    crashGain.gain.setValueAtTime(0.4, now + 0.5);
    crashGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    crashOsc.connect(crashGain);
    crashGain.connect(ctx.destination);
    crashOsc.start(now + 0.5);
    crashOsc.stop(now + 0.9);
  } catch (_) { }
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE  –  called every animation frame while playing
// ─────────────────────────────────────────────────────────────────────────────
function update() {
  // ── Horizontal input ────────────────────────────────────────────
  if (keys.left)  player.vx = -PLAYER_SPEED;
  else if (keys.right) player.vx = PLAYER_SPEED;
  else player.vx = 0;

  player.x += player.vx;

  // ── Screen wrap ─────────────────────────────────────────────────
  if (player.x + player.w < 0) player.x = canvas.width;
  if (player.x > canvas.width)  player.x = -player.w;

  // ── Gravity ─────────────────────────────────────────────────────
  player.vy += GRAVITY;
  player.y  += player.vy;

  // ── Platform collision  (only while falling) ─────────────────────
  if (player.vy > 0) {
    for (const plat of platforms) {
      if (!plat.alive) continue;

      // Player's feet land on top of the platform
      const prevBottom = player.y + player.h - player.vy;  // feet last frame
      const currBottom = player.y + player.h;               // feet this frame

      const withinX = player.x + player.w > plat.x &&
                      player.x            < plat.x + plat.w;
      const crossedTop = prevBottom <= plat.y && currBottom >= plat.y;

      if (withinX && crossedTop) {
        // Bounce!
        player.vy = JUMP_VELOCITY;
        player.y  = plat.y - player.h;
        playBounceSound(plat.type);   // ← play sound matching platform type

        // Handle fragile platform
        if (plat.type === 'fragile') {
          spawnParticles(plat.x + plat.w / 2, plat.y);
          plat.alive = false;
        }
      }
    }
  }

  // ── Update moving platforms ──────────────────────────────────────
  for (const plat of platforms) {
    if (!plat.alive || plat.type !== 'moving') continue;
    plat.x += MOVING_SPEED * plat.dir;
    if (plat.x + plat.w > canvas.width || plat.x < 0) {
      plat.dir *= -1;
    }
  }

  // ── Camera follows player upward  ────────────────────────────────
  // We scroll the camera up so the player stays above the lower half.
  const playerScreenY = player.y + cameraY;
  if (playerScreenY < canvas.height * 0.45) {
    const diff = canvas.height * 0.45 - playerScreenY;
    cameraY += diff;
  }

  // ── Score: 1 point per platform step (BAND_H pixels) climbed ───────
  if (player.y < maxPlayerWorldY) {
    maxPlayerWorldY = player.y;
    score = Math.floor((startWorldY - maxPlayerWorldY) / BAND_H);
  }

  // ── Extend platforms above ───────────────────────────────────────
  extendPlatforms();

  // ── Game Over detection  ─────────────────────────────────────────
  // Player's top edge drops below the canvas bottom
  if (player.y + cameraY > canvas.height + 20) {
    endGame();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DRAWING HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/** Background: image (game-bg.png) or gradient fallback + grid lines + stars */
function drawBackground() {
  if (gameBgLoaded) {
    // Draw the background image scaled to fill the entire canvas
    ctx.drawImage(gameBgImg, 0, 0, canvas.width, canvas.height);
    // Dark overlay so platforms and player stay readable
    ctx.fillStyle = 'rgba(5,10,26,0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    // Fallback: dark gradient
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Subtle circuit-board grid
  ctx.strokeStyle = COLORS.gridLine;
  ctx.lineWidth   = 1;
  const gridSize  = 48;
  const offsetX   = 0;
  const offsetY   = (cameraY * 0.08) % gridSize;  // slow parallax scrolling
  for (let x = offsetX; x < canvas.width; x += gridSize) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = -gridSize + offsetY; y < canvas.height; y += gridSize) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }

  // Stars with gentle parallax
  for (const s of stars) {
    const sy = ((s.y + cameraY * s.speed) % (canvas.height + 10) + canvas.height + 10) % (canvas.height + 10);
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.fillStyle   = '#c0d8ff';
    ctx.shadowColor = '#fff';
    ctx.shadowBlur  = 4;
    ctx.beginPath();
    ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Draw a single platform with glow */
function drawPlatform(plat) {
  if (!plat.alive) return;

  const screenY = plat.y + cameraY;
  // Skip if off-screen
  if (screenY > canvas.height + 20 || screenY + plat.h < -20) return;

  const theme = COLORS.platform[plat.type];

  ctx.save();

  // Glow
  ctx.shadowColor = theme.glow;
  ctx.shadowBlur  = 14;

  // Body – rounded rect
  ctx.fillStyle = theme.fill;
  roundRect(ctx, plat.x, screenY, plat.w, plat.h, plat.h / 2);
  ctx.fill();

  // Lighter top edge highlight
  ctx.shadowBlur  = 0;
  ctx.fillStyle   = 'rgba(255,255,255,0.25)';
  roundRect(ctx, plat.x + 2, screenY + 1, plat.w - 4, 4, 2);
  ctx.fill();

  ctx.restore();

  // For fragile: draw crack lines as warning
  if (plat.type === 'fragile') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth   = 1;
    // Two zigzag cracks in the middle
    const cx = plat.x + plat.w / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, screenY + 2);
    ctx.lineTo(cx - 2, screenY + 8);
    ctx.lineTo(cx - 8, screenY + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 8, screenY + 2);
    ctx.lineTo(cx + 2, screenY + 8);
    ctx.lineTo(cx + 8, screenY + 12);
    ctx.stroke();
    ctx.restore();
  }
}

/** Tiny helper: canvas rounded-rectangle path */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Draw the player, preserving aspect ratio of the loaded image */
function drawPlayer() {
  const screenY = player.y + cameraY;

  ctx.save();
  ctx.shadowColor = 'rgba(74,240,196,0.7)';
  ctx.shadowBlur  = 22;

  if (imgLoaded) {
    // Preserve the actual image aspect ratio
    const aspect = playerImg.naturalWidth / playerImg.naturalHeight;
    let drawW = player.w;
    let drawH = player.h;
    if (aspect > 1) { drawH = drawW / aspect; }      // wider  image
    else             { drawW = drawH * aspect; }       // taller image

    const offX = (player.w  - drawW) / 2;
    const offY = (player.h  - drawH) / 2;
    ctx.drawImage(playerImg, player.x + offX, screenY + offY, drawW, drawH);
  } else {
    // Fallback: glowing teal hexagon (Fermah branding stand-in)
    drawFallbackPlayer(player.x, screenY);
  }

  ctx.restore();
}

/** Draws a hexagon with "F" inside when the image is unavailable */
function drawFallbackPlayer(x, y) {
  const cx = x + PLAYER_W / 2;
  const cy = y + PLAYER_H / 2;
  const r  = PLAYER_W / 2 - 2;

  ctx.fillStyle   = '#4af0c4';
  ctx.strokeStyle = '#7b5cff';
  ctx.lineWidth   = 2;

  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + r * Math.cos(angle);
    const py = cy + r * Math.sin(angle);
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle  = '#050a1a';
  ctx.font       = `bold ${Math.round(PLAYER_W * 0.4)}px Outfit, sans-serif`;
  ctx.textAlign  = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('F', cx, cy + 1);
}

/** HUD: score display top-left */
function drawHUD() {
  const s     = Math.floor(score);
  const text  = String(s).padStart(6, '0');
  const padding = 14;

  ctx.save();

  // Background pill
  ctx.fillStyle = 'rgba(5,10,26,0.65)';
  ctx.strokeStyle = 'rgba(74,240,196,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, padding - 8, padding - 4, 140, 40, 10);
  ctx.fill();
  ctx.stroke();

  // Score text
  ctx.fillStyle  = COLORS.score;
  ctx.shadowColor = COLORS.scoreGlow;
  ctx.shadowBlur  = 12;
  ctx.font        = 'bold 24px Outfit, sans-serif';
  ctx.textAlign   = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(text, padding, padding + 2);

  ctx.restore();
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN LOOP
// ─────────────────────────────────────────────────────────────────────────────
function gameLoop() {
  if (gameState !== 'playing') return;

  update();

  // ── Render ─────────────────────────────────────────────────────
  drawBackground();

  for (const plat of platforms) drawPlatform(plat);

  updateAndDrawParticles();

  drawPlayer();

  drawHUD();

  animFrameId = requestAnimationFrame(gameLoop);
}

// ─────────────────────────────────────────────────────────────────────────────
// MENU MUSIC  –  looping melody synthesised with Web Audio (no files needed)
// ─────────────────────────────────────────────────────────────────────────────
let menuMusicNodes = [];   // keep refs so we can stop them
let menuMusicTimer = null; // setTimeout handle for the repeating loop

// Note frequencies (Hz) – fun upbeat pentatonic-ish sequence
const MELODY = [
  523.25,  // C5
  659.25,  // E5
  783.99,  // G5
  880.00,  // A5
  783.99,  // G5
  659.25,  // E5
  587.33,  // D5
  523.25,  // C5
];
const NOTE_DUR   = 0.18;  // seconds per note
const LOOP_GAP   = 0.30;  // pause before repeating

function playMenuMusic() {
  stopMenuMusic();
  if (!menuMusicEnabled) return; // respect mute setting
  try {
    const ctx = getAudioCtx();
    const totalDur = MELODY.length * NOTE_DUR + LOOP_GAP;

    // Soft ambient pad (low sine + slight detune)
    const padOsc  = ctx.createOscillator();
    const padGain = ctx.createGain();
    padOsc.type = 'sine';
    padOsc.frequency.value = 130.81;   // C3 drone
    padGain.gain.setValueAtTime(0.06, ctx.currentTime);
    padOsc.connect(padGain);
    padGain.connect(ctx.destination);
    padOsc.start();
    menuMusicNodes.push(padOsc, padGain);

    // Schedule melody notes
    MELODY.forEach((freq, i) => {
      const t    = ctx.currentTime + i * NOTE_DUR;
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.setValueAtTime(0.18, t + NOTE_DUR * 0.7);
      gain.gain.linearRampToValueAtTime(0, t + NOTE_DUR);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + NOTE_DUR + 0.02);
      menuMusicNodes.push(osc, gain);
    });

    // Loop after the sequence + gap
    menuMusicTimer = setTimeout(() => {
      if (gameState !== 'playing') playMenuMusic();
    }, totalDur * 1000);

  } catch (_) { /* audio unavailable – silent fallback */ }
}

function stopMenuMusic() {
  if (menuMusicTimer) { clearTimeout(menuMusicTimer); menuMusicTimer = null; }
  menuMusicNodes.forEach(n => {
    try {
      if (n.stop) n.stop();
      n.disconnect();
    } catch (_) {}
  });
  menuMusicNodes = [];
}

// ─────────────────────────────────────────────────────────────────────────────
// GAME FLOW
// ─────────────────────────────────────────────────────────────────────────────
function startGame() {
  stopMenuMusic();           // ← silence menu music
  gameState = 'playing';
  startScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');

  if (animFrameId) cancelAnimationFrame(animFrameId);

  initGame();
  gameLoop();
}

function endGame() {
  gameState = 'gameover';
  cancelAnimationFrame(animFrameId);
  finalScoreEl.textContent = Math.floor(score).toLocaleString();
  gameoverScreen.classList.remove('hidden');
  playGameOverSound();
}


// ─────────────────────────────────────────────────────────────────────────────
// BUTTON LISTENERS
// ─────────────────────────────────────────────────────────────────────────────
startBtn.addEventListener('click',   startGame);
restartBtn.addEventListener('click', startGame);

// Mute / unmute toggle
(function() {
  const btn = document.getElementById('mute-btn');
  if (!btn) return;
  btn.addEventListener('click', () => {
    menuMusicEnabled = !menuMusicEnabled;
    btn.textContent = menuMusicEnabled ? '\uD83D\uDD0A' : '\uD83D\uDD07';
    btn.classList.toggle('muted', !menuMusicEnabled);
    if (!menuMusicEnabled) {
      stopMenuMusic();
    } else if (gameState !== 'playing') {
      playMenuMusic();
    }
  });
})();

document.getElementById('menu-btn').addEventListener('click', () => {
  gameState = 'gameover';          // keep gameover state so music doesn't restart
  gameoverScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
  gameState = 'start';
  // music is already playing from endGame() — nothing to do
});

// Also allow pressing Space or Enter to start / restart
window.addEventListener('keydown', e => {
  if ((e.key === ' ' || e.key === 'Enter') && gameState !== 'playing') {
    startGame();
  }
});

// Start menu music on the very first user interaction (browser autoplay policy
// prevents AudioContext from running before a user gesture).
(function waitForFirstGesture() {
  function onFirstGesture() {
    if (gameState !== 'playing') playMenuMusic();
    window.removeEventListener('click',   onFirstGesture);
    window.removeEventListener('keydown', onFirstGesture);
    window.removeEventListener('touchstart', onFirstGesture);
  }
  window.addEventListener('click',      onFirstGesture, { once: true });
  window.addEventListener('keydown',    onFirstGesture, { once: true });
  window.addEventListener('touchstart', onFirstGesture, { once: true });
})();

// ─────────────────────────────────────────────────────────────────────────────
// INITIAL CANVAS DRAW  (show background behind start screen)
// ─────────────────────────────────────────────────────────────────────────────
(function initialDraw() {
  resizeCanvas();
  // Draw a nice background before the game loop starts
  cameraY = 0;
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, COLORS.bgTop);
  grad.addColorStop(1, COLORS.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
})();
