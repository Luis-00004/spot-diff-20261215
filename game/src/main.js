// Same Shape, Wrong Job — a spot-the-difference game where every difference
// is semantic: the object keeps its shape and place but changes its job.
// Canvas only, no assets, no network. Mouse + keyboard, WebAudio synth.
import { LEVELS, KINDS, SLOTS, PANEL_W, PANEL_H, HIT_R } from './levels.js';

const W = 1152, H = 720;
const PANELS = [{ x: 24, y: 104 }, { x: 600, y: 104 }];
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
const demo = params.get('demo'); // cover | start | play3 | win — screenshot states, real renders

// ---------- deterministic decor (seeded per level, same in both panels) ----------
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- audio: tiny synth, created on first gesture ----------
let audio = null, muted = false;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.12, when = 0) {
  if (muted) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + when;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch { /* audio is decoration */ }
}
const sfx = {
  found: (combo) => { beep(660 + combo * 60, .14, 'triangle'); beep(990 + combo * 60, .18, 'triangle', .1, .07); },
  wrong: () => beep(150, .22, 'sawtooth', .08),
  hint: () => beep(880, .2, 'sine', .08),
  clear: () => [523, 659, 784, 1046].forEach((f, i) => beep(f, .22, 'triangle', .11, i * .11)),
  over: () => [392, 330, 262].forEach((f, i) => beep(f, .3, 'triangle', .11, i * .16)),
};

// ---------- state ----------
const S = {
  mode: 'start', level: 0, found: new Set(), score: 0, combo: 0, bestCombo: 0,
  timeLeft: 0, hintsLeft: 0, wrongClicks: 0, toast: '', toastUntil: 0,
  flash: null, hintPulse: null, paused: false, lastTick: 0, shakeUntil: 0,
  cross: { panel: 0, x: PANEL_W / 2, y: PANEL_H / 2 }, showCross: false,
  foundOrder: [], levelStartScore: 0,
};
const level = () => LEVELS[S.level];
const remaining = () => level().diffs.length - S.found.size;

function startLevel(i, keepScore = true) {
  S.level = i; S.found = new Set(); S.foundOrder = [];
  S.timeLeft = level().time; S.hintsLeft = level().hints;
  S.combo = 0; S.paused = false; S.flash = null; S.hintPulse = null;
  if (!keepScore) { S.score = 0; S.wrongClicks = 0; S.bestCombo = 0; }
  S.levelStartScore = S.score;
  S.mode = 'playing';
  say(`${level().name}. Find ${level().diffs.length} objects doing the wrong job.`);
}
function say(msg) { if (statusEl) statusEl.textContent = msg; }
function toast(msg, ms = 2600) { S.toast = msg; S.toastUntil = performance.now() + ms; }

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function circ(x, y, r, fill, stroke) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
}
function line(x1, y1, x2, y2, color, w = 4) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();
}
function poly(pts, fill, stroke) {
  ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
}
function txt(s, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function waves(x, y, w, color = '#2e86c1') {
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath();
  for (let i = 0; i <= w; i += 4) ctx.lineTo(x - w / 2 + i, y + Math.sin(i / 9) * 3);
  ctx.stroke();
}
function steam(x, y, color = 'rgba(120,120,120,.75)') {
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const dx of [-9, 0, 9]) {
    ctx.beginPath(); ctx.moveTo(x + dx, y);
    ctx.quadraticCurveTo(x + dx - 5, y - 10, x + dx, y - 20); ctx.stroke();
  }
}
const INK = '#33302b';

// ---------- object painters: (x, y, wrong) — drawn in a ~96px box ----------
// Normal = the object doing its real job. Wrong = same silhouette, wrong job.
const PAINT = {
  umbrella(x, y, wrong) {
    if (!wrong) {
      ctx.beginPath(); ctx.arc(x, y + 6, 42, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#c0392b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      for (const dx of [-28, 0, 28]) line(x, y - 36, x + dx, y + 6, 'rgba(255,255,255,.55)', 3);
      line(x, y - 42, x, y + 30, INK, 4);
      ctx.beginPath(); ctx.arc(x + 8, y + 30, 8, Math.PI, 0, true); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
      for (const dx of [-36, -18, 18, 36]) line(x + dx, y - 22, x + dx - 4, y - 10, '#2e86c1', 3);
    } else {
      waves(x, y + 34, 92); waves(x, y + 44, 76, '#5dade2');
      ctx.beginPath(); ctx.arc(x, y + 2, 42, 0, Math.PI); ctx.closePath();
      ctx.fillStyle = '#c0392b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      line(x, y + 4, x, y - 44, INK, 4);
      poly([[x, y - 44], [x, y - 8], [x + 30, y - 8]], '#fdf6e3', INK);
      circ(x - 18, y + 16, 5, '#fff', INK);
    }
  },
  clock(x, y, wrong) {
    circ(x, y, 40, '#fffdf5', INK);
    if (!wrong) {
      txt('12', x, y - 26, 15, INK); txt('3', x + 27, y, 15, INK);
      txt('6', x, y + 27, 15, INK); txt('9', x - 27, y, 15, INK);
    } else {
      txt('SPR', x, y - 25, 11, '#4d7c0f'); txt('SUM', x + 22, y, 11, '#d97706');
      txt('AUT', x, y + 26, 11, '#b45309'); txt('WIN', x - 22, y, 11, '#2563eb');
    }
    line(x, y, x + 16, y - 18, INK, 5); line(x, y, x - 22, y + 6, INK, 4);
    circ(x, y, 5, '#c0392b');
  },
  key(x, y, wrong) {
    if (!wrong) {
      circ(x - 22, y, 17, null, '#b8860b');
      line(x - 6, y, x + 38, y, '#b8860b', 7);
      line(x + 26, y, x + 26, y + 15, '#b8860b', 6);
      line(x + 38, y, x + 38, y + 19, '#b8860b', 6);
    } else {
      ctx.beginPath(); ctx.ellipse(x - 24, y, 19, 14, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#d7dde3'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x - 24, y, 11, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e67e22'; ctx.fill();
      line(x - 6, y, x + 40, y, '#aab4bd', 7);
      steam(x - 24, y - 20);
    }
  },
  lamp(x, y, wrong) {
    if (!wrong) {
      circ(x, y - 8, 34, 'rgba(255,214,90,.45)');
      poly([[x - 30, y - 6], [x + 30, y - 6], [x + 17, y - 40], [x - 17, y - 40]], '#f1c40f', INK);
      circ(x, y + 2, 8, '#fff3b0', INK);
    } else {
      poly([[x - 30, y - 6], [x + 30, y - 6], [x + 17, y - 40], [x - 17, y - 40]], '#b5651d', INK);
      line(x, y - 40, x, y - 58, '#4d7c0f', 4);
      for (const [dx, dy] of [[-14, -52], [14, -52], [0, -64]]) {
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy, 11, 6, dx / 20, 0, Math.PI * 2);
        ctx.fillStyle = '#58a05c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    line(x, y + 6, x, y + 34, INK, 5); line(x - 20, y + 38, x + 20, y + 38, INK, 6);
  },
  book(x, y, wrong) {
    if (!wrong) {
      poly([[x, y - 28], [x - 40, y - 38], [x - 40, y + 30], [x, y + 20]], '#fffdf5', INK);
      poly([[x, y - 28], [x + 40, y - 38], [x + 40, y + 30], [x, y + 20]], '#fdf6e3', INK);
      line(x, y - 28, x, y + 20, INK, 3);
      for (let i = 0; i < 4; i++) {
        line(x - 32, y - 22 + i * 12, x - 8, y - 16 + i * 12, '#9a948a', 3);
        line(x + 8, y - 16 + i * 12, x + 32, y - 22 + i * 12, '#9a948a', 3);
      }
    } else {
      rr(x - 30, y - 44, 60, 88, 4); ctx.fillStyle = '#7c4a21'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      rr(x - 20, y - 34, 40, 30, 3); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.stroke();
      rr(x - 20, y + 4, 40, 30, 3); ctx.stroke();
      circ(x + 19, y, 5, '#f1c40f', INK);
      circ(x + 19, y + 13, 3, INK);
      txt('EXIT', x, y - 52, 12, '#c0392b');
    }
  },
  fishbowl(x, y, wrong) {
    ctx.beginPath(); ctx.arc(x, y + 4, 38, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.closePath(); ctx.fillStyle = 'rgba(140,200,235,.55)'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    line(x - 30, y - 24, x + 30, y - 24, INK, 4);
    if (!wrong) {
      ctx.beginPath(); ctx.ellipse(x - 4, y + 8, 18, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e67e22'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      poly([[x + 12, y + 8], [x + 28, y - 2], [x + 28, y + 18]], '#e67e22', INK);
      circ(x - 14, y + 5, 3, INK);
      circ(x + 16, y - 8, 4, 'rgba(255,255,255,.8)'); circ(x + 24, y - 16, 3, 'rgba(255,255,255,.8)');
    } else {
      circ(x - 6, y + 4, 16, '#5dade2', INK);
      circ(x + 10, y - 10, 10, '#5dade2', INK);
      poly([[x + 18, y - 12], [x + 32, y - 8], [x + 18, y - 4]], '#f39c12', INK);
      circ(x + 12, y - 12, 3, INK);
      ctx.beginPath(); ctx.ellipse(x - 10, y + 4, 11, 6, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2e86c1'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      line(x - 4, y + 20, x - 4, y + 32, '#d97706', 3); line(x + 6, y + 20, x + 6, y + 32, '#d97706', 3);
    }
  },
  candle(x, y, wrong) {
    rr(x - 13, y - 8, 26, 48, 4); ctx.fillStyle = wrong ? '#cfe8f5' : '#fdf6e3'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    if (!wrong) {
      circ(x, y - 26, 22, 'rgba(255,180,60,.35)');
      ctx.beginPath(); ctx.moveTo(x, y - 44);
      ctx.quadraticCurveTo(x + 11, y - 24, x, y - 12);
      ctx.quadraticCurveTo(x - 11, y - 24, x, y - 44);
      ctx.fillStyle = '#f39c12'; ctx.fill(); ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2; ctx.stroke();
    } else {
      poly([[x, y - 48], [x + 12, y - 14], [x - 12, y - 14]], '#a8d8f0', '#5dade2');
      txt('*', x - 26, y - 34, 22, '#5dade2'); txt('*', x + 27, y - 22, 18, '#5dade2');
      txt('*', x + 24, y - 44, 14, '#a8d8f0');
    }
    line(x - 24, y + 42, x + 24, y + 42, INK, 5);
  },
  plant(x, y, wrong) {
    poly([[x - 20, y + 6], [x + 20, y + 6], [x + 14, y + 42], [x - 14, y + 42]], '#b5651d', INK);
    line(x - 22, y + 6, x + 22, y + 6, INK, 5);
    for (const dx of [-22, 0, 22]) {
      line(x, y + 6, x + dx, y - 22, '#4d7c0f', 4);
      if (!wrong) {
        ctx.beginPath(); ctx.ellipse(x + dx, y - 30, 13, 8, dx / 28, 0, Math.PI * 2);
        ctx.fillStyle = '#58a05c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x + dx, y - 24, 15, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = ['#c0392b', '#2e86c1', '#f1c40f'][(dx + 22) / 22]; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      }
    }
  },
  mug(x, y, wrong) {
    rr(x - 24, y - 16, 48, 52, 6); ctx.fillStyle = '#2e86c1'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 32, y + 10, 13, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    if (!wrong) {
      ctx.beginPath(); ctx.ellipse(x, y - 16, 24, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#6f4e37'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      steam(x, y - 28);
    } else {
      for (const [dx, c] of [[-14, '#f1c40f'], [0, '#c0392b'], [14, '#58a05c']]) {
        line(x + dx, y - 14, x + dx * 1.5, y - 46, c, 6);
        poly([[x + dx * 1.5 - 4, y - 46], [x + dx * 1.5 + 4, y - 46], [x + dx * 1.5, y - 56]], '#f5deb3', INK);
      }
    }
  },
  scissors(x, y, wrong) {
    if (!wrong) {
      line(x - 8, y + 22, x + 30, y - 38, '#aab4bd', 6);
      line(x + 14, y + 22, x - 24, y - 38, '#aab4bd', 6);
      circ(x - 14, y + 34, 11, null, '#c0392b'); circ(x + 20, y + 34, 11, null, '#c0392b');
      circ(x + 3, y - 6, 4, INK);
    } else {
      circ(x - 22, y - 4, 20, 'rgba(180,220,245,.5)', '#c0392b');
      circ(x + 22, y - 4, 20, 'rgba(180,220,245,.5)', '#c0392b');
      line(x - 3, y - 10, x + 3, y - 10, '#c0392b', 5);
      line(x - 42, y - 10, x - 52, y - 22, '#c0392b', 4);
      line(x + 42, y - 10, x + 52, y - 22, '#c0392b', 4);
      circ(x - 22, y - 4, 4, INK); circ(x + 22, y - 4, 4, INK);
      ctx.beginPath(); ctx.arc(x, y + 26, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
    }
  },
  hat(x, y, wrong) {
    if (!wrong) {
      ctx.beginPath(); ctx.ellipse(x, y + 16, 44, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5d4630'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      rr(x - 26, y - 30, 52, 46, 8); ctx.fillStyle = '#7a5c3e'; ctx.fill(); ctx.stroke();
      rr(x - 26, y + 2, 52, 10, 3); ctx.fillStyle = '#c0392b'; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(x, y - 2, 38, 0, Math.PI); ctx.closePath();
      ctx.fillStyle = '#7a5c3e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y - 2, 38, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e67e22'; ctx.fill(); ctx.stroke();
      circ(x - 12, y - 4, 5, '#58a05c'); circ(x + 10, y - 2, 5, '#f1c40f');
      line(x + 18, y - 6, x + 40, y - 34, '#aab4bd', 6);
      steam(x - 8, y - 18);
    }
  },
  shoe(x, y, wrong) {
    poly([[x - 42, y + 24], [x - 42, y - 6], [x - 14, y - 14], [x + 8, y + 4],
      [x + 38, y + 10], [x + 42, y + 24]], '#c0392b', INK);
    line(x - 44, y + 30, x + 44, y + 30, '#fff', 8);
    if (!wrong) {
      for (let i = 0; i < 3; i++) line(x - 24 + i * 12, y - 6 + i * 4, x - 14 + i * 12, y + 2 + i * 4, '#fff', 3);
    } else {
      line(x - 6, y - 10, x - 6, y - 34, '#4d7c0f', 4);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        circ(x - 6 + Math.cos(a) * 11, y - 42 + Math.sin(a) * 11, 8, '#f48fb1', INK);
      }
      circ(x - 6, y - 42, 7, '#f1c40f', INK);
      circ(x + 22, y + 2, 6, '#5d4630');
    }
  },
  guitar(x, y, wrong) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.6);
    circ(-8, 16, 26, '#d29a4b', INK); circ(6, -6, 19, '#d29a4b', INK);
    circ(0, 2, 10, '#5d3a1a');
    rr(12, -52, 11, 52, 3); ctx.fillStyle = '#7a5c3e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    if (!wrong) {
      txt('♪', x + 34, y - 34, 26, INK); txt('♫', x - 40, y - 26, 20, INK);
    } else {
      waves(x, y + 44, 92);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x + 30, y - 44); ctx.quadraticCurveTo(x + 46, y, x + 34, y + 30); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + 30, y + 38, 13, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5dade2'; ctx.fill(); ctx.strokeStyle = INK; ctx.stroke();
      poly([[x + 42, y + 38], [x + 54, y + 31], [x + 54, y + 45]], '#5dade2', INK);
      circ(x + 24, y + 36, 2.5, INK);
    }
  },
  wateringcan(x, y, wrong) {
    rr(x - 26, y - 14, 52, 48, 8); ctx.fillStyle = '#58a05c'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    line(x - 26, y - 4, x - 48, y - 26, '#58a05c', 9);
    circ(x - 50, y - 28, 8, '#4d7c0f', INK);
    ctx.beginPath(); ctx.arc(x + 30, y + 8, 15, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    if (!wrong) {
      for (const dx of [-58, -48, -38]) line(x + dx, y - 14, x + dx - 3, y + 2, '#2e86c1', 3);
      circ(x - 50, y + 22, 9, '#58a05c', INK);
    } else {
      for (const [dx, dy, c] of [[-56, -8, '#e67e22'], [-46, -2, '#f39c12'], [-38, -10, '#c0392b']]) {
        ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 14);
        ctx.quadraticCurveTo(x + dx + 7, y + dy, x + dx, y + dy + 8);
        ctx.quadraticCurveTo(x + dx - 7, y + dy, x + dx, y + dy - 14);
        ctx.fillStyle = c; ctx.fill();
      }
    }
  },
  mirror(x, y, wrong) {
    ctx.beginPath(); ctx.ellipse(x, y - 6, 30, 42, 0, 0, Math.PI * 2);
    ctx.fillStyle = wrong ? '#3b2f2f' : '#cfe8f5'; ctx.fill();
    ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 6; ctx.stroke();
    if (!wrong) {
      circ(x, y - 16, 13, '#f5deb3', INK);
      ctx.beginPath(); ctx.arc(x, y + 22, 17, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#2e86c1'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      circ(x - 5, y - 18, 2.5, INK); circ(x + 5, y - 18, 2.5, INK);
    } else {
      poly([[x - 16, y + 30], [x - 16, y - 34], [x + 14, y - 26], [x + 14, y + 30]], '#f7dc6f', INK);
      circ(x + 7, y, 4, '#b8860b', INK);
      line(x - 16, y + 30, x + 20, y + 38, '#fff', 4);
    }
    line(x, y + 36, x, y + 46, INK, 5);
  },
  ladder(x, y, wrong) {
    if (!wrong) {
      line(x - 22, y - 46, x - 22, y + 46, '#8a5a2b', 7);
      line(x + 22, y - 46, x + 22, y + 46, '#8a5a2b', 7);
      for (let i = 0; i < 5; i++) line(x - 22, y - 32 + i * 19, x + 22, y - 32 + i * 19, '#b5793f', 6);
    } else {
      poly([[x - 26, y - 46], [x + 34, y + 34], [x + 34, y + 46], [x - 26, y - 32]], '#e67e22', INK);
      line(x - 26, y - 46, x - 26, y + 46, '#8a5a2b', 7);
      circ(x - 6, y - 34, 11, '#f5deb3', INK);
      line(x - 6, y - 23, x + 8, y - 6, '#2e86c1', 7);
      txt('WHEE', x + 8, y + 26, 13, '#7c2d12');
    }
  },
  basket(x, y, wrong) {
    poly([[x - 38, y - 8], [x + 38, y - 8], [x + 28, y + 40], [x - 28, y + 40]], '#c98f4e', INK);
    for (let i = 0; i < 3; i++) line(x - 34 + i * 3, y + 6 + i * 13, x + 34 - i * 3, y + 6 + i * 13, 'rgba(90,55,20,.5)', 3);
    ctx.beginPath(); ctx.arc(x, y - 8, 30, Math.PI, 0);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; ctx.stroke();
    if (!wrong) {
      for (const [dx, c] of [[-18, '#c0392b'], [0, '#e74c3c'], [18, '#c0392b']]) {
        circ(x + dx, y - 16, 13, c, INK); line(x + dx, y - 28, x + dx + 3, y - 36, '#4d7c0f', 3);
      }
    } else {
      for (const [dx, dy] of [[-20, -30], [6, -40], [26, -24]]) {
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy, 9, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#f1c40f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
        line(x + dx - 2, y + dy - 6, x + dx - 2, y + dy + 6, INK, 3);
        ctx.beginPath(); ctx.ellipse(x + dx, y + dy - 10, 7, 4, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,230,255,.8)'; ctx.fill();
      }
      line(x + 30, y - 6, x + 30, y + 16, '#f39c12', 5);
    }
  },
  balloon(x, y, wrong) {
    if (!wrong) {
      ctx.beginPath(); ctx.ellipse(x, y - 20, 27, 33, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e74c3c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + 14);
      ctx.quadraticCurveTo(x - 12, y + 30, x, y + 46);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      circ(x - 10, y - 32, 6, 'rgba(255,255,255,.6)');
    } else {
      waves(x, y - 40, 92);
      ctx.beginPath(); ctx.ellipse(x, y + 6, 27, 33, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e74c3c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      line(x, y + 38, x, y + 48, INK, 3);
      txt('⚓', x + 32, y + 28, 36, '#1f2d3d');
      circ(x - 30, y - 18, 4, 'rgba(140,200,235,.9)'); circ(x + 28, y - 6, 3, 'rgba(140,200,235,.9)');
    }
  },
  toaster(x, y, wrong) {
    rr(x - 38, y - 8, 76, 46, 10); ctx.fillStyle = '#bdc3c7'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    line(x - 24, y - 8, x + 24, y - 8, INK, 5);
    circ(x + 26, y + 14, 5, '#c0392b', INK);
    if (!wrong) {
      rr(x - 24, y - 38, 48, 32, 12); ctx.fillStyle = '#f5deb3'; ctx.fill();
      ctx.strokeStyle = '#b5793f'; ctx.lineWidth = 4; ctx.stroke();
      steam(x, y - 46);
    } else {
      rr(x - 26, y - 44, 52, 36, 3); ctx.fillStyle = '#fffdf5'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      poly([[x - 26, y - 44], [x + 26, y - 44], [x, y - 22]], null, INK);
      rr(x + 12, y - 40, 10, 12, 1); ctx.fillStyle = '#c0392b'; ctx.fill();
    }
  },
  teapot(x, y, wrong) {
    ctx.beginPath(); ctx.ellipse(x, y + 8, 36, 27, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#7d5ba6'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    poly([[x - 32, y], [x - 52, y - 18], [x - 38, y + 12]], '#7d5ba6', INK);
    ctx.beginPath(); ctx.arc(x + 40, y + 4, 14, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    circ(x, y - 22, 7, '#5b4380', INK);
    if (!wrong) steam(x - 50, y - 26);
    else {
      line(x - 50, y - 18, x - 56, y - 38, '#4d7c0f', 4);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        circ(x - 56 + Math.cos(a) * 9, y - 46 + Math.sin(a) * 9, 7, '#f48fb1', INK);
      }
      circ(x - 56, y - 46, 6, '#f1c40f', INK);
      circ(x + 6, y - 34, 5, '#f48fb1', INK);
    }
  },
  kite(x, y, wrong) {
    if (!wrong) {
      poly([[x, y - 44], [x + 30, y - 10], [x, y + 30], [x - 30, y - 10]], '#f39c12', INK);
      line(x, y - 44, x, y + 30, INK, 2); line(x - 30, y - 10, x + 30, y - 10, INK, 2);
      ctx.beginPath(); ctx.moveTo(x, y + 30);
      ctx.quadraticCurveTo(x + 18, y + 44, x + 4, y + 54);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    } else {
      waves(x, y + 36, 92); waves(x, y - 44, 76, '#5dade2');
      poly([[x - 38, y], [x + 6, y - 28], [x + 34, y], [x + 6, y + 28]], '#f39c12', INK);
      poly([[x + 34, y], [x + 52, y - 16], [x + 52, y + 16]], '#e67e22', INK);
      circ(x - 20, y - 4, 4, INK);
      ctx.beginPath(); ctx.arc(x - 30, y + 6, 7, 0.2, Math.PI - 0.6);
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    }
  },
  snowglobe(x, y, wrong) {
    circ(x, y - 8, 38, wrong ? 'rgba(255,236,180,.65)' : 'rgba(200,230,250,.65)', INK);
    poly([[x - 30, y + 40], [x + 30, y + 40], [x + 22, y + 24], [x - 22, y + 24]], '#7c4a21', INK);
    if (!wrong) {
      circ(x, y + 12, 13, '#fff', INK); circ(x, y - 10, 9, '#fff', INK);
      poly([[x, y - 10], [x + 14, y - 6], [x, y - 3]], '#e67e22');
      for (const [dx, dy] of [[-24, -30], [20, -36], [-28, 2], [26, -8], [0, -40]])
        txt('*', x + dx, y + dy, 16, '#5dade2');
    } else {
      circ(x + 18, y - 32, 10, '#f1c40f', '#d97706');
      line(x - 6, y + 22, x - 6, y - 14, INK, 4);
      ctx.beginPath(); ctx.arc(x - 6, y - 14, 26, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#e74c3c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      waves(x + 8, y + 20, 52);
    }
  },
  chair(x, y, wrong) {
    if (!wrong) {
      rr(x - 28, y - 44, 56, 40, 6); ctx.fillStyle = '#a0522d'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      rr(x - 32, y - 2, 64, 12, 4); ctx.fillStyle = '#c98f4e'; ctx.fill(); ctx.stroke();
      line(x - 26, y + 10, x - 26, y + 44, INK, 6); line(x + 26, y + 10, x + 26, y + 44, INK, 6);
    } else {
      line(x - 26, y - 44, x - 26, y - 6, INK, 6); line(x + 26, y - 44, x + 26, y - 6, INK, 6);
      rr(x - 32, y - 6, 64, 12, 4); ctx.fillStyle = '#c98f4e'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      rr(x - 28, y + 8, 56, 36, 6); ctx.fillStyle = '#a0522d'; ctx.fill(); ctx.stroke();
      rr(x - 10, y - 24, 20, 18, 3); ctx.fillStyle = '#2e86c1'; ctx.fill(); ctx.stroke();
      steam(x, y - 32);
    }
  },
  bananaPhone(x, y, wrong) {
    if (!wrong) {
      rr(x - 34, y + 8, 68, 30, 8); ctx.fillStyle = '#34495e'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      circ(x, y + 23, 10, '#ecf0f1', INK);
      ctx.beginPath(); ctx.arc(x, y - 6, 36, Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = '#34495e'; ctx.lineWidth = 13; ctx.stroke();
      rr(x - 44, y - 22, 18, 22, 5); ctx.fillStyle = '#2c3e50'; ctx.fill();
      rr(x + 26, y - 22, 18, 22, 5); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(x, y - 16, 40, Math.PI * 0.12, Math.PI * 0.88);
      ctx.strokeStyle = '#f7dc6f'; ctx.lineWidth = 20; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y - 16, 40, Math.PI * 0.12, Math.PI * 0.88);
      ctx.strokeStyle = 'rgba(180,140,0,.5)'; ctx.lineWidth = 3; ctx.stroke();
      line(x + 38, y + 2, x + 46, y - 12, '#4d7c0f', 6);
      txt('♪', x - 38, y - 36, 24, INK);
      txt('ring!', x + 22, y - 40, 14, '#c0392b');
    }
  },
  globe(x, y, wrong) {
    line(x, y + 34, x, y + 46, INK, 5); line(x - 24, y + 48, x + 24, y + 48, INK, 6);
    if (!wrong) {
      circ(x, y - 4, 38, '#5dade2', INK);
      ctx.beginPath(); ctx.ellipse(x - 14, y - 16, 15, 10, 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#58a05c'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 14, y + 10, 13, 9, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 18, y - 22, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      circ(x, y - 4, 38, '#f39c12', INK);
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        line(x, y - 4, x + Math.cos(a) * 36, y - 4 + Math.sin(a) * 36, 'rgba(255,255,255,.75)', 4);
      }
      line(x, y - 42, x + 4, y - 54, '#4d7c0f', 5);
      ctx.beginPath(); ctx.ellipse(x + 16, y - 52, 13, 6, -0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#58a05c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    }
  },
  camera(x, y, wrong) {
    rr(x - 42, y - 22, 84, 52, 9); ctx.fillStyle = '#34495e'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    rr(x - 14, y - 36, 28, 14, 4); ctx.fillStyle = '#2c3e50'; ctx.fill(); ctx.stroke();
    circ(x + 30, y - 12, 5, '#f7dc6f', INK);
    if (!wrong) {
      circ(x, y + 4, 19, '#1a252f', '#ecf0f1');
      circ(x, y + 4, 9, '#2e86c1'); circ(x - 4, y, 3, '#fff');
    } else {
      ctx.beginPath(); ctx.ellipse(x, y + 4, 24, 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      circ(x + 7, y + 4, 9, '#7d5ba6', INK); circ(x + 7, y + 4, 4, INK);
      for (const dx of [-14, 0, 14]) line(x + dx, y - 9, x + dx * 1.3, y - 18, INK, 3);
    }
  },
  backpack(x, y, wrong) {
    rr(x - 30, y - 34, 60, 72, 18); ctx.fillStyle = '#2e86c1'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    rr(x - 18, y + 2, 36, 30, 8); ctx.fillStyle = '#5dade2'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 34, 13, Math.PI, 0);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
    if (wrong) {
      circ(x + 42, y - 18, 12, '#58a05c', INK);
      circ(x + 46, y - 21, 3, INK);
      ctx.beginPath(); ctx.arc(x + 48, y - 13, 6, 0.2, Math.PI * 0.8);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      for (const dx of [-22, 22]) {
        ctx.beginPath(); ctx.ellipse(x + dx, y + 44, 12, 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#58a05c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      }
      txt('slow…', x - 6, y - 52, 13, '#4d7c0f');
    }
  },
  fan(x, y, wrong) {
    line(x, y + 18, x, y + 42, INK, 6); line(x - 22, y + 46, x + 22, y + 46, INK, 6);
    if (!wrong) {
      circ(x, y - 12, 36, 'rgba(220,230,240,.6)', INK);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2 + 0.5;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 17, y - 12 + Math.sin(a) * 17, 15, 9, a, 0, Math.PI * 2);
        ctx.fillStyle = '#aab4bd'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      }
      circ(x, y - 12, 7, '#34495e', INK);
    } else {
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * 27, y - 12 + Math.sin(a) * 27, 13, 7, a, 0, Math.PI * 2);
        ctx.fillStyle = '#f7dc6f'; ctx.fill(); ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2; ctx.stroke();
      }
      circ(x, y - 12, 18, '#7c4a21', INK);
      for (const [dx, dy] of [[-7, -18], [6, -8], [-2, -4], [8, -20]]) circ(x + dx, y + dy, 2.5, '#5d3a1a');
    }
  },
  hourglass(x, y, wrong) {
    line(x - 28, y - 46, x + 28, y - 46, '#8a5a2b', 7);
    line(x - 28, y + 46, x + 28, y + 46, '#8a5a2b', 7);
    poly([[x - 22, y - 42], [x + 22, y - 42], [x + 5, y], [x - 5, y]],
      wrong ? 'rgba(140,200,235,.75)' : 'rgba(240,220,180,.8)', INK);
    poly([[x - 5, y], [x + 5, y], [x + 22, y + 42], [x - 22, y + 42]],
      wrong ? 'rgba(140,200,235,.75)' : 'rgba(240,220,180,.8)', INK);
    if (!wrong) {
      poly([[x - 14, y + 42], [x + 14, y + 42], [x, y + 22]], '#e67e22');
      line(x, y, x, y + 22, '#e67e22', 3);
    } else {
      ctx.beginPath(); ctx.ellipse(x, y - 24, 12, 7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e67e22'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      poly([[x + 10, y - 24], [x + 20, y - 31], [x + 20, y - 17]], '#e67e22', INK);
      circ(x - 6, y - 26, 2.5, INK);
      circ(x - 10, y + 24, 4, 'rgba(255,255,255,.9)'); circ(x + 8, y + 32, 3, 'rgba(255,255,255,.9)');
    }
  },
  piggy(x, y, wrong) {
    ctx.beginPath(); ctx.ellipse(x, y + 4, 38, 27, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f8bbd0'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + 36, y + 2, 11, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f48fb1'; ctx.fill(); ctx.stroke();
    circ(x + 18, y - 8, 3.5, INK);
    poly([[x + 8, y - 24], [x + 20, y - 34], [x + 24, y - 20]], '#f48fb1', INK);
    if (!wrong) {
      line(x - 8, y - 22, x + 10, y - 22, INK, 4);
      circ(x + 1, y - 36, 11, '#f1c40f', '#b8860b'); txt('$', x + 1, y - 36, 14, '#7d6608');
      line(x - 20, y + 28, x - 20, y + 40, INK, 6); line(x + 20, y + 28, x + 20, y + 40, INK, 6);
    } else {
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(x - 6, y - 30, 24, 10, s * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,230,255,.9)'; ctx.fill(); ctx.strokeStyle = '#5dade2'; ctx.lineWidth = 2; ctx.stroke();
      }
      txt('bye $!', x - 6, y - 52, 14, '#c0392b');
    }
  },
  microscope(x, y, wrong) {
    line(x - 30, y + 44, x + 30, y + 44, INK, 7);
    if (!wrong) {
      line(x - 6, y + 40, x - 6, y - 6, '#34495e', 8);
      ctx.save(); ctx.translate(x + 4, y - 16); ctx.rotate(0.5);
      rr(-9, -34, 18, 52, 5); ctx.fillStyle = '#5d6d7e'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
      rr(x - 26, y + 14, 52, 8, 3); ctx.fillStyle = '#2c3e50'; ctx.fill();
      circ(x, y + 10, 5, '#f48fb1', INK);
    } else {
      line(x - 16, y + 40, x + 2, y + 2, '#34495e', 7);
      line(x + 20, y + 40, x + 2, y + 2, '#34495e', 7);
      ctx.save(); ctx.translate(x + 8, y - 18); ctx.rotate(-0.75);
      rr(-11, -40, 22, 62, 6); ctx.fillStyle = '#7d5ba6'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      circ(0, -40, 11, '#a8d8f0', INK); ctx.restore();
      txt('★', x - 36, y - 40, 20, '#f1c40f'); txt('★', x + 40, y - 48, 15, '#f1c40f');
      txt('☾', x - 42, y - 12, 20, '#f7dc6f');
    }
  },
  mailbox(x, y, wrong) {
    rr(x - 6, y + 10, 12, 36, 3); ctx.fillStyle = '#7a5c3e'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 12, 34, Math.PI, 0);
    ctx.lineTo(x + 34, y + 14); ctx.lineTo(x - 34, y + 14); ctx.closePath();
    ctx.fillStyle = '#c0392b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
    circ(x, y - 4, 17, '#a93226', INK);
    if (!wrong) {
      rr(x - 18, y - 34, 36, 24, 3); ctx.fillStyle = '#fffdf5'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
      poly([[x - 18, y - 34], [x + 18, y - 34], [x, y - 18]], null, INK);
      line(x + 34, y - 20, x + 34, y - 44, INK, 4);
      poly([[x + 34, y - 44], [x + 50, y - 38], [x + 34, y - 32]], '#f1c40f', INK);
    } else {
      circ(x, y - 16, 13, '#5dade2', INK);
      poly([[x + 11, y - 18], [x + 24, y - 14], [x + 11, y - 10]], '#f39c12', INK);
      circ(x + 4, y - 19, 3, INK);
      for (const dx of [-16, -6, 6, 16]) line(x + dx, y + 2, x + dx * 1.3, y + 14, '#b5793f', 4);
      txt('♪', x - 34, y - 40, 20, INK);
    }
  },
};

// ---------- scene ----------
function drawPanel(panelIdx, now) {
  const p = PANELS[panelIdx], L = level();
  const shake = now < S.shakeUntil ? Math.sin(now / 18) * 4 : 0;
  ctx.save();
  ctx.translate(p.x + shake, p.y);
  rr(0, 0, PANEL_W, PANEL_H, 18);
  const grad = ctx.createLinearGradient(0, 0, 0, PANEL_H);
  grad.addColorStop(0, L.wall); grad.addColorStop(0.72, L.wall2); grad.addColorStop(0.721, L.floor); grad.addColorStop(1, L.floor);
  ctx.fillStyle = grad; ctx.fill();
  ctx.clip();
  // seeded wallpaper dots — identical both panels
  const rnd = mulberry32(1000 + S.level * 77);
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.arc(rnd() * PANEL_W, rnd() * 350, 3, 0, Math.PI * 2); ctx.fill(); }
  // window + sun/moon, bunting: shared set dressing
  rr(408, 18, 96, 84, 8); ctx.fillStyle = '#bfe3f5'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke();
  line(456, 18, 456, 102, '#fff', 5); line(408, 60, 504, 60, '#fff', 5);
  circ(478, 40, 13, '#f7dc6f', '#d97706');
  for (let i = 0; i < 8; i++) {
    const bx = 26 + i * 46, by = 16 + Math.sin(i / 7 * Math.PI) * 14;
    poly([[bx, by], [bx + 30, by + 3], [bx + 15, by + 26]],
      ['#e74c3c', '#f39c12', '#58a05c', '#2e86c1'][i % 4]);
  }
  // shelves under each row of objects
  for (const rowY of [150, 296, 442]) {
    rr(18, rowY, PANEL_W - 36, 12, 5); ctx.fillStyle = L.shelf; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(18, rowY, PANEL_W - 36, 4);
  }
  // floorboards
  ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 2;
  for (let i = 1; i < 6; i++) line(i * 88, 362, i * 88 - 30, PANEL_H, 'rgba(0,0,0,.16)', 2);
  // objects
  L.objects.forEach((kind, i) => {
    const slot = SLOTS[i];
    const wrong = panelIdx === 1 && L.diffs.includes(kind);
    // soft shadow on the shelf
    ctx.beginPath(); ctx.ellipse(slot.x, slot.y + 52, 42, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fill();
    PAINT[kind](slot.x, slot.y, wrong);
  });
  // found markers: numbered rings on BOTH panels
  S.foundOrder.forEach((kind, n) => {
    const slot = SLOTS[L.objects.indexOf(kind)];
    circ(slot.x, slot.y, 56, null, '#16a34a');
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(slot.x, slot.y, 61, 0, Math.PI * 2); ctx.stroke();
    circ(slot.x + 44, slot.y - 44, 15, '#16a34a', '#fff');
    txt(String(n + 1), slot.x + 44, slot.y - 43, 17, '#fff');
  });
  // hint pulse
  if (S.hintPulse && now < S.hintPulse.until) {
    const slot = SLOTS[L.objects.indexOf(S.hintPulse.kind)];
    const r = 34 + Math.sin(now / 130) * 12;
    circ(slot.x, slot.y, r, null, '#f59e0b');
    txt('?', slot.x, slot.y - 72, 30, '#b45309');
  }
  // wrong-click flash
  if (S.flash && S.flash.panel === panelIdx && now < S.flash.until) {
    const { x, y } = S.flash;
    line(x - 16, y - 16, x + 16, y + 16, '#dc2626', 8);
    line(x + 16, y - 16, x - 16, y + 16, '#dc2626', 8);
    txt('-5s', x, y - 34, 24, '#dc2626');
  }
  // keyboard crosshair
  if (S.showCross && S.cross.panel === panelIdx && S.mode === 'playing') {
    const { x, y } = S.cross;
    circ(x, y, 26, null, '#111827');
    line(x - 36, y, x - 12, y, '#111827', 4); line(x + 12, y, x + 36, y, '#111827', 4);
    line(x, y - 36, x, y - 12, '#111827', 4); line(x, y + 12, x, y + 36, '#111827', 4);
  }
  ctx.restore();
  rr(p.x + shake, p.y, PANEL_W, PANEL_H, 18);
  ctx.strokeStyle = panelIdx === 0 ? '#334155' : level().accent; ctx.lineWidth = 5; ctx.stroke();
  // panel label
  const label = panelIdx === 0 ? 'LEFT · doing its job' : 'RIGHT · wrong job?';
  const lw = panelIdx === 0 ? 196 : 172;
  rr(p.x + (PANEL_W - lw) / 2, p.y + 8, lw, 30, 15);
  ctx.fillStyle = 'rgba(17,24,39,.82)'; ctx.fill();
  txt(label, p.x + PANEL_W / 2, p.y + 24, 15, '#fff');
}

// ---------- HUD ----------
function drawHUD(now) {
  ctx.fillStyle = '#17202e'; ctx.fillRect(0, 0, W, H);
  txt('SAME SHAPE, WRONG JOB', 26, 34, 31, '#f8fafc', 'left');
  txt('Spot the objects that changed jobs — not colours.', 26, 66, 16, '#a8b6c8', 'left', 'normal');
  txt(level().name, 556, 30, 19, '#fbbf24', 'left');
  txt(`Score ${S.score} · Combo ×${S.combo} · Hints ${S.hintsLeft}`, 556, 58, 16, '#e2e8f0', 'left');
  // big remaining counter — the number a player (and a screenshot) reads first
  rr(928, 12, 200, 76, 14); ctx.fillStyle = remaining() ? '#b91c1c' : '#15803d'; ctx.fill();
  txt(`${remaining()} LEFT`, 1028, 38, 34, '#fff');
  txt('TO FIND', 1028, 68, 16, '#fecaca');
  // timer bar
  const frac = Math.max(0, S.timeLeft / level().time);
  rr(24, 614, 1104, 20, 10); ctx.fillStyle = '#2b3648'; ctx.fill();
  if (frac > 0) {
    rr(24, 614, 1104 * frac, 20, 10);
    ctx.fillStyle = S.timeLeft < 15 ? '#ef4444' : S.timeLeft < 30 ? '#f59e0b' : '#22c55e'; ctx.fill();
  }
  txt(`${Math.ceil(Math.max(0, S.timeLeft))}s`, 576, 625, 16, '#fff');
  if (!(S.toast && now < S.toastUntil)) {
    txt('Click either panel · wrong click = −5s and −50 · H hint · arrows + Enter · P pause · M mute',
      24, 662, 16, '#a8b6c8', 'left', 'normal');
  }
  txt(`Found ${S.found.size}/${level().diffs.length}`, 1128, 662, 17, '#e2e8f0', 'right');
  if (S.toast && now < S.toastUntil) {
    ctx.font = 'bold 19px system-ui, sans-serif';
    const w = Math.min(1060, ctx.measureText(S.toast).width + 44);
    rr((W - w) / 2, 640, w, 40, 20); ctx.fillStyle = 'rgba(21,101,52,.94)'; ctx.fill();
    txt(S.toast, W / 2, 661, 19, '#fff');
  }
}

function overlay(title, lines, button) {
  ctx.fillStyle = 'rgba(10,15,26,.78)'; ctx.fillRect(0, 0, W, H);
  rr(276, 128, 600, 452, 24); ctx.fillStyle = '#fffdf5'; ctx.fill();
  ctx.strokeStyle = '#b45309'; ctx.lineWidth = 4; ctx.stroke();
  let titleSize = 42;
  ctx.font = `bold ${titleSize}px system-ui, sans-serif`;
  while (ctx.measureText(title).width > 540 && titleSize > 24) {
    titleSize -= 2; ctx.font = `bold ${titleSize}px system-ui, sans-serif`;
  }
  txt(title, W / 2, 192, titleSize, '#17202e');
  lines.forEach((l, i) => txt(l, W / 2, 248 + i * 34, 20, '#3f4756', 'center', i === 0 ? 'bold' : 'normal'));
  rr(W / 2 - 150, 496, 300, 56, 28); ctx.fillStyle = '#b91c1c'; ctx.fill();
  txt(button, W / 2, 525, 23, '#fff');
}

function draw(now) {
  drawHUD(now);
  drawPanel(0, now); drawPanel(1, now);
  if (S.mode === 'start') {
    overlay('SAME SHAPE, WRONG JOB', [
      'A spot-the-difference game with a twist:',
      'nothing changed colour. Everything changed jobs.',
      'The umbrella sails. The key stirs soup.',
      'The clock tells the season, not the time.',
      '',
      '5 levels · 5→9 wrong jobs · wrong click −5s',
      'Click either panel. Keyboard: arrows + Enter.',
    ], '▶  START LEVEL 1');
  } else if (S.mode === 'levelclear') {
    const names = S.foundOrder.map((k) => KINDS[k][1]).join(' · ');
    overlay(`${level().name} — CLEAR!`, [
      `All ${level().diffs.length} wrong jobs found.`,
      `Score ${S.score} · best combo ×${S.bestCombo} · wrong clicks ${S.wrongClicks}`,
      '',
      'You caught:',
      ...wrap(names, 52),
    ], S.level < LEVELS.length - 1 ? '▶  NEXT LEVEL' : '▶  FINISH');
  } else if (S.mode === 'gameover') {
    overlay("TIME'S UP!", [
      `${remaining()} wrong job${remaining() === 1 ? '' : 's'} still hiding in ${level().name}.`,
      `Score ${S.score} · found ${S.found.size}/${level().diffs.length}`,
      '',
      'Hint: ask what each object is FOR.',
      'If the answer sounds silly, click it.',
    ], '↻  RETRY LEVEL');
  } else if (S.mode === 'win') {
    overlay('🏆 MASTER OF WRONG JOBS', [
      'All 5 levels clear — 35 objects caught',
      'working jobs they were never hired for.',
      '',
      `Final score ${S.score}`,
      `Best combo ×${S.bestCombo} · wrong clicks ${S.wrongClicks}`,
    ], '↻  PLAY AGAIN');
  } else if (S.paused) {
    overlay('PAUSED', ['Take a breath. The umbrella-boat waits.'], '▶  RESUME (P)');
  }
}
function wrap(s, n) {
  const out = []; let cur = '';
  for (const w of s.split(' ')) {
    if ((cur + ' ' + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += ' ' + w;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.slice(0, 3);
}

// ---------- gameplay ----------
function guess(panelIdx, px, py) {
  if (S.mode !== 'playing' || S.paused) return;
  const L = level();
  const hit = L.diffs.find((kind) => {
    if (S.found.has(kind)) return false;
    const slot = SLOTS[L.objects.indexOf(kind)];
    return Math.hypot(px - slot.x, py - slot.y) <= HIT_R;
  });
  if (hit) {
    S.found.add(hit); S.foundOrder.push(hit);
    S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
    const gained = 100 + (S.combo - 1) * 25;
    S.score += gained;
    sfx.found(S.combo);
    toast(`✓ ${KINDS[hit][0]} → ${KINDS[hit][1]} (+${gained}) — ${KINDS[hit][2]}`);
    say(`Found ${KINDS[hit][1]}. ${remaining()} left.`);
    if (remaining() === 0) {
      S.score += Math.ceil(S.timeLeft) * 5; // time bonus
      S.mode = 'levelclear'; sfx.clear();
      say(`${level().name} clear. Score ${S.score}.`);
    }
  } else {
    S.wrongClicks++; S.combo = 0;
    S.timeLeft = Math.max(0, S.timeLeft - 5);
    S.score = Math.max(S.levelStartScore, S.score - 50);
    S.flash = { panel: panelIdx, x: px, y: py, until: performance.now() + 650 };
    S.shakeUntil = performance.now() + 260;
    sfx.wrong();
    toast('✗ That one is doing its real job. −5s, −50', 1500);
    say(`Wrong click. Minus five seconds. ${remaining()} left.`);
    if (S.timeLeft <= 0) { S.mode = 'gameover'; sfx.over(); }
  }
}
function useHint() {
  if (S.mode !== 'playing' || S.paused || S.hintsLeft <= 0) return;
  const left = level().diffs.filter((k) => !S.found.has(k));
  if (!left.length) return;
  S.hintsLeft--; S.score = Math.max(S.levelStartScore, S.score - 30);
  S.hintPulse = { kind: left[0], until: performance.now() + 2200 };
  sfx.hint();
  toast(`Hint: one wrong job is pulsing. −30 · ${S.hintsLeft} hints left`, 1800);
}
function primaryAction() {
  if (S.mode === 'start') startLevel(0, false);
  else if (S.mode === 'levelclear') {
    if (S.level < LEVELS.length - 1) startLevel(S.level + 1);
    else { S.mode = 'win'; sfx.clear(); }
  } else if (S.mode === 'gameover') { S.score = S.levelStartScore; startLevel(S.level); }
  else if (S.mode === 'win') startLevel(0, false);
  else if (S.paused) S.paused = false;
}

// ---------- input ----------
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointerdown', (e) => {
  const { x, y } = toGame(e);
  if (S.mode !== 'playing' || S.paused) { primaryAction(); return; }
  for (let i = 0; i < 2; i++) {
    const p = PANELS[i];
    if (x >= p.x && x <= p.x + PANEL_W && y >= p.y && y <= p.y + PANEL_H) {
      S.showCross = false;
      guess(i, x - p.x, y - p.y);
      return;
    }
  }
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; toast(muted ? 'Sound off' : 'Sound on', 900); return; }
  if (k === 'h') { useHint(); return; }
  if (k === 'p' && S.mode === 'playing') { S.paused = !S.paused; return; }
  if (k === 'r' && (S.mode === 'playing' || S.mode === 'gameover')) {
    S.score = S.levelStartScore; startLevel(S.level); return;
  }
  if (S.mode !== 'playing' || S.paused) {
    if (k === 'enter' || k === ' ') { e.preventDefault(); primaryAction(); }
    return;
  }
  const step = e.shiftKey ? 42 : 18;
  if (k.startsWith('arrow')) {
    e.preventDefault(); S.showCross = true;
    if (k === 'arrowleft') S.cross.x -= step;
    if (k === 'arrowright') S.cross.x += step;
    if (k === 'arrowup') S.cross.y -= step;
    if (k === 'arrowdown') S.cross.y += step;
    if (S.cross.x < 0 && S.cross.panel === 1) { S.cross.panel = 0; S.cross.x += PANEL_W; }
    if (S.cross.x > PANEL_W && S.cross.panel === 0) { S.cross.panel = 1; S.cross.x -= PANEL_W; }
    S.cross.x = Math.max(8, Math.min(PANEL_W - 8, S.cross.x));
    S.cross.y = Math.max(8, Math.min(PANEL_H - 8, S.cross.y));
  } else if (k === 'tab') {
    e.preventDefault(); S.showCross = true; S.cross.panel = 1 - S.cross.panel;
  } else if (k === 'enter' || k === ' ') {
    e.preventDefault(); guess(S.cross.panel, S.cross.x, S.cross.y);
  }
});

// ---------- main loop ----------
function frame(now) {
  const dt = Math.min(0.1, (now - S.lastTick) / 1000 || 0);
  S.lastTick = now;
  if (S.mode === 'playing' && !S.paused && !demo) {
    S.timeLeft -= dt;
    if (S.timeLeft <= 0) { S.timeLeft = 0; S.mode = 'gameover'; sfx.over(); }
  }
  draw(now);
  requestAnimationFrame(frame);
}

// ---------- screenshot / demo states (real game renders, pre-played) ----------
function demoState() {
  if (demo === 'cover') {
    startLevel(0, false);
    S.score = 375; S.combo = 3; S.bestCombo = 3; S.timeLeft = 62; S.hintsLeft = 2;
    for (const kind of ['clock', 'key', 'umbrella']) { S.found.add(kind); S.foundOrder.push(kind); }
    toast('✓ Umbrella → umbrella-boat (+150) — it flipped over and went sailing.', 1e9);
  } else if (demo === 'play3') {
    startLevel(2, false);
    S.score = 1240; S.combo = 2; S.bestCombo = 5; S.timeLeft = 47; S.hintsLeft = 1;
    for (const kind of ['wateringcan', 'kite']) { S.found.add(kind); S.foundOrder.push(kind); }
    toast('✓ Kite → kite-fish (+125) — the kite learned to swim.', 1e9);
  } else if (demo === 'win') {
    startLevel(4, false);
    S.score = 3985; S.bestCombo = 8; S.wrongClicks = 4;
    for (const kind of level().diffs) { S.found.add(kind); S.foundOrder.push(kind); }
    S.mode = 'win';
  } else if (demo === 'clear') {
    startLevel(1, false);
    S.score = 1710; S.bestCombo = 6; S.wrongClicks = 1; S.timeLeft = 31;
    for (const kind of level().diffs) { S.found.add(kind); S.foundOrder.push(kind); }
    S.mode = 'levelclear';
  } else {
    S.mode = 'start'; S.timeLeft = LEVELS[0].time; S.hintsLeft = LEVELS[0].hints;
  }
}
demoState();
requestAnimationFrame(frame);
