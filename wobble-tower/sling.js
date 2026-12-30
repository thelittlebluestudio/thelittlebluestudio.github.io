// Gravity Slingshot rules (19 Dec 2026). Pull back and let go to fling a ship past black holes into the blue ring.
// No drawing in here and no Math.sin/cos/random: only + - * / sqrt and floor/imul, so every phone and the dare page
// get bit-for-bit the same flight from the same seed and aim. Used by sling.html (window.SLING) and test-sling.js.
(function (root) {
  'use strict';
  const DT = 1 / 60, FW = 16, FH = 9, K = 0.12, G = 6, EPS = 0.25, MAXSTEPS = 900, ATTEMPTS = 4;
  const MINPULL = 8, MAXPULL = 100, GOAL_R = 0.75, STAR_R = 0.45, MAXSHOTS = 400;

  function rng(seed) {                       // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One flight. ax, ay are whole numbers (the pull, -100..100, y grows downwards). keep: record the path.
  // Returns { out: 'goal'|'hit'|'out'|'time', steps, stars, path }.
  function fly(L, ax, ay, keep, maxSteps) {
    let x = L.sx, y = L.sy, vx = ax * K, vy = ay * K, stars = 0, got = 0;
    const path = keep ? [x, y] : null, W = L.wells, lim = maxSteps || MAXSTEPS;
    for (let s = 1; s <= lim; s++) {
      let gx = 0, gy = 0;
      for (let i = 0; i < W.length; i++) {
        const w = W[i], dx = w.x - x, dy = w.y - y, d2 = dx * dx + dy * dy + EPS, inv = G * w.m / (d2 * Math.sqrt(d2));
        gx += dx * inv; gy += dy * inv;
      }
      vx += gx * DT; vy += gy * DT; x += vx * DT; y += vy * DT;
      if (keep) path.push(x, y);
      for (let i = 0; i < W.length; i++) { const dx = W[i].x - x, dy = W[i].y - y; if (dx * dx + dy * dy < W[i].r * W[i].r) return { out: 'hit', steps: s, stars, path }; }
      for (let i = 0; i < 3; i++) if (!(got & (1 << i))) { const dx = L.stars[i].x - x, dy = L.stars[i].y - y; if (dx * dx + dy * dy < STAR_R * STAR_R) { got |= 1 << i; stars++; } }
      { const dx = L.gx - x, dy = L.gy - y; if (dx * dx + dy * dy < L.gr * L.gr) return { out: 'goal', steps: s, stars, path }; }
      if (x < -1.5 || x > FW + 1.5 || y < -1.5 || y > FH + 1.5) return { out: 'out', steps: s, stars, path };
    }
    return { out: 'time', steps: lim, stars, path };
  }

  function build(seed, level, tries) {
    const r = rng((Math.imul(seed >>> 0, 7919) + Math.imul(level, 104729) + Math.imul(tries, 15485863) + 0x2545F491) >>> 0);
    const n = Math.min(7, 2 + Math.floor(level / 2));
    const L = { seed, level, sx: 1.3, sy: 2 + r() * 5, gx: 12.6 + r() * 2.2, gy: 1.4 + r() * 6.2, gr: Math.max(GOAL_R, 1.5 - 0.15 * level), wells: [], stars: [] };
    for (let k = 0, guard = 0; k < n && guard < 400; guard++) {
      const m = 2 + r() * 3, x = 3.4 + r() * (FW - 7), y = 1 + r() * (FH - 2), rad = 0.3 + 0.09 * m;
      let ok = true;
      for (const w of L.wells) if ((w.x - x) * (w.x - x) + (w.y - y) * (w.y - y) < 2.6 * 2.6) ok = false;
      if ((x - L.sx) * (x - L.sx) + (y - L.sy) * (y - L.sy) < 2.2 * 2.2) ok = false;
      if ((x - L.gx) * (x - L.gx) + (y - L.gy) * (y - L.gy) < 2.2 * 2.2) ok = false;
      if (ok) { L.wells.push({ x, y, m, r: rad }); k++; }
    }
    for (let k = 0, guard = 0; k < 3 && guard < 400; guard++) {
      const x = 2.5 + r() * (FW - 5), y = 0.8 + r() * (FH - 1.6); let ok = true;
      for (const w of L.wells) if ((w.x - x) * (w.x - x) + (w.y - y) * (w.y - y) < (w.r + 0.7) * (w.r + 0.7)) ok = false;
      if ((x - L.gx) * (x - L.gx) + (y - L.gy) * (y - L.gy) < 2 * 2) ok = false;
      for (const s of L.stars) if ((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < 2 * 2) ok = false;
      if (ok) { L.stars.push({ x, y }); k++; }
    }
    while (L.stars.length < 3) L.stars.push({ x: 8 + L.stars.length, y: 4.5 });
    return L;
  }
  // How many whole-number pulls on a coarse grid reach the ring? A level is only used if it can be solved but is not a doddle.
  function solutions(L) {
    let c = 0;
    for (let ax = -100; ax <= 100; ax += 6) for (let ay = -100; ay <= 100; ay += 6) {
      const m2 = ax * ax + ay * ay; if (m2 < MINPULL * MINPULL || m2 > MAXPULL * MAXPULL) continue;
      if (fly(L, ax, ay, false).out === 'goal') c++;
    }
    return c;
  }
  const cache = new Map();
  function makeLevel(seed, level) {
    const key = (seed >>> 0) + ':' + level;
    let L = cache.get(key); if (L) return L;
    let best = null, bestC = 0;
    for (let t = 0; t < 60; t++) {
      L = build(seed, level, t); const c = solutions(L); L.solutions = c;
      if (c >= 3 && c <= 140) { best = L; break; }
      if (c > bestC) { best = L; bestC = c; }
    }
    if (!best || best.solutions < 1) { best = build(seed, level, 999); best.wells = best.wells.slice(0, 1); best.solutions = solutions(best); }
    if (cache.size > 200) cache.clear();
    cache.set(key, best); return best;
  }

  function newRun(seed) { return { seed: seed >>> 0, level: 0, att: 0, score: 0, alive: true, shots: [], L: makeLevel(seed, 0), levels: 0 }; }
  // Fling. Returns the flight (with path) or null if the pull is too small, too big or the run is over.
  function shoot(run, ax, ay) {
    if (!run.alive || !Number.isInteger(ax) || !Number.isInteger(ay)) return null;
    const m2 = ax * ax + ay * ay; if (m2 < MINPULL * MINPULL || m2 > MAXPULL * MAXPULL + 60 || run.shots.length >= MAXSHOTS) return null;
    const res = fly(run.L, ax, ay, true); run.shots.push([ax, ay]); run.att++;
    res.won = res.out === 'goal';
    if (res.won) { run.score += 1000 - 200 * (run.att - 1) + 150 * res.stars; run.levels++; run.level++; run.att = 0; run.L = makeLevel(run.seed, run.level); }
    else if (run.att >= ATTEMPTS) run.alive = false;
    return res;
  }
  // The pull is clamped for hands: scale a raw pull down to length 100 and round to whole numbers.
  function clampPull(dx, dy) {
    const m = Math.sqrt(dx * dx + dy * dy); if (m > MAXPULL) { dx = dx / m * MAXPULL; dy = dy / m * MAXPULL; }
    return [Math.round(dx), Math.round(dy)];
  }
  function replay(seed, shots) {
    const run = newRun(seed);
    for (const s of shots) { if (!run.alive) return { score: run.score, levels: run.levels, bad: true }; if (!shoot(run, s[0], s[1])) return { score: run.score, levels: run.levels, bad: true }; }
    return { score: run.score, levels: run.levels, bad: false };
  }

  // Dare link text: g1~seed~score~shots, shots are "ax,ay" joined by ";".
  function packLink(seed, score, shots) { return 'g1~' + (seed >>> 0).toString(36) + '~' + score + '~' + shots.map(s => s[0] + ',' + s[1]).join(';'); }
  function readLink(text) {
    const p = String(text || '').split('~');
    if (p.length !== 4 || p[0] !== 'g1') return null;
    if (!/^[0-9a-z]{1,7}$/.test(p[1]) || !/^\d{1,7}$/.test(p[2]) || p[3].length > 6000) return null;
    const seed = parseInt(p[1], 36), claimed = +p[2], shots = [];
    if (p[3]) for (const m of p[3].split(';')) {
      if (shots.length >= MAXSHOTS || !/^-?\d{1,3},-?\d{1,3}$/.test(m)) return null;
      const q = m.split(','); shots.push([+q[0], +q[1]]);
    }
    const res = replay(seed, shots);
    if (res.bad) return null;
    return { seed, claimed, shots, score: res.score, ok: res.score === claimed };
  }

  const api = { DT, FW, FH, K, ATTEMPTS, MINPULL, MAXPULL, GOAL_R, STAR_R, rng, fly, makeLevel, newRun, shoot, clampPull, replay, packLink, readLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SLING = api;
})(typeof window !== 'undefined' ? window : globalThis);
