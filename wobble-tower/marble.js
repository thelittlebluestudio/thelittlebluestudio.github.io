// Marble Run 3D, rules version 2 (6 Dec 2026): faster, obstacles (blocks to steer round or jump, gaps to jump) and a jump.
// No drawing in here and no Math.sin/cos/random: only + - * / and Math.floor/imul, so every phone (and the dare page)
// gets bit-for-bit the same run from the same seed, steering and jumps. Used by marble3d-v3.html (window.MARBLE) and test-marble3.js.
(function (root) {
  'use strict';
  const DT = 1 / 60, SEG = 10, R_BALL = 0.5, MAXF = 60 * 1200, GRAV = 50, JUMP_V = 14.5, STEPZ = 1.5;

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

  // The track: waypoints every SEG metres (middle line and width), eased with smoothstep. Obstacles come from their own stream.
  function makeTrack(seed) {
    const r = rng(seed), wx = [0, 0], ww = [6.4, 6.4], obs = [], or = rng((seed ^ 0x5bd1e995) >>> 0);
    let oz = 45, prev = 'none';
    function extend(n) {
      while (wx.length < n) {
        const i = wx.length;
        const reach = Math.min(5, 2.5 + i * 0.07), step = Math.min(3.6, 2.2 + i * 0.03);
        let nx = wx[i - 1] + (r() * 2 - 1) * step;
        if (nx > reach) nx = reach;
        if (nx < -reach) nx = -reach;
        wx.push(nx);
        ww.push(Math.max(3, 6.4 - i * 0.04));
      }
    }
    function at(z) {
      if (z < 0) z = 0;
      const i = Math.floor(z / SEG);
      extend(i + 3);
      const t = (z - i * SEG) / SEG, s = t * t * (3 - 2 * t);
      return { cx: wx[i] + (wx[i + 1] - wx[i]) * s, w: ww[i] + (ww[i + 1] - ww[i]) * t };
    }
    // Blocks (a low wall across part of the track: steer round or jump) and gaps (a hole across all of it: jump).
    function obstacles(zmax) {
      while (oz < zmax) {
        const roll = or(), pos = or(), sp = 15 + Math.min(13, oz * 0.02);
        let kind = roll < 0.55 ? 'block' : roll < 0.78 ? 'gap' : 'none';
        if (prev === 'gap') kind = 'none';                        // never two jumps back to back
        if (kind === 'block') {
          const z = Math.round(oz / STEPZ) * STEPZ, t = at(z + 0.6), bw = t.w * 0.42;
          obs.push({ z, kind, x: t.cx + (pos * 2 - 1) * (t.w / 2 - bw / 2 - 0.3), bw, len: 1.2, h: 1.1 });
          oz += 1.2 + sp;
        } else if (kind === 'gap') {
          const z = Math.round(oz / STEPZ) * STEPZ, len = 3 + STEPZ * Math.min(2, Math.floor(oz / 200));
          obs.push({ z, kind, x: 0, bw: 0, len, h: 0 });
          oz += len + sp;
        } else oz += sp * 0.6;
        prev = kind;
      }
    }
    return { at, wx, ww, obs, obstacles };
  }

  const speedAt = z => 13 + Math.min(14, z * 0.016);

  function newRun(seed) {
    return { seed, track: makeTrack(seed), f: 0, z: 0, x: 0, vx: 0, y: 0, vy: 0, d: 0, oi: 0, alive: true, cause: '' };
  }

  // One 1/60 s step. dir: -1 (left), 0, 1 (right). jump: true on the frame a jump is asked for.
  function step(run, dir, jump) {
    if (!run.alive) return;
    const sp = speedAt(run.z);
    run.vx += (dir * 44 - run.vx * 3) * DT;
    run.x += run.vx * DT;
    run.z += sp * DT;
    if (jump && run.y === 0 && run.vy === 0) run.vy = JUMP_V;     // only from the ground
    if (run.y > 0 || run.vy > 0) {
      run.vy -= GRAV * DT; run.y += run.vy * DT;
      if (run.y <= 0) { run.y = 0; run.vy = 0; }
    }
    run.f++;
    const tr = run.track, t = tr.at(run.z);
    run.d = run.x - t.cx;
    if (Math.abs(run.d) + R_BALL * 0.55 > t.w / 2) { run.alive = false; run.cause = 'edge'; return; }
    tr.obstacles(run.z + 80);
    const obs = tr.obs;
    while (run.oi < obs.length && obs[run.oi].z + obs[run.oi].len < run.z - R_BALL) run.oi++;
    for (let k = run.oi; k < obs.length && obs[k].z < run.z + R_BALL; k++) {
      const o = obs[k];
      if (o.kind === 'block') {
        if (run.z > o.z - R_BALL * 0.5 && run.z < o.z + o.len + R_BALL * 0.5 && Math.abs(run.x - o.x) < o.bw / 2 + R_BALL * 0.7 && run.y < o.h - 0.1) { run.alive = false; run.cause = 'block'; return; }
      } else if (run.z > o.z + 0.3 && run.z < o.z + o.len - 0.3 && run.y === 0) { run.alive = false; run.cause = 'gap'; return; }
    }
  }

  // changes: [{f, d}] (from frame f the thumb is d) and [{f, j: 1}] (a jump asked for on frame f), sorted by frame.
  function replay(seed, changes) {
    const run = newRun(seed);
    let idx = 0, dir = 0;
    while (run.alive && run.f < MAXF) {
      let jump = false;
      while (idx < changes.length && changes[idx].f <= run.f) { const c = changes[idx++]; if (c.j) jump = true; else dir = c.d; }
      step(run, dir, jump);
    }
    return { score: Math.floor(run.z), frames: run.f, alive: run.alive, cause: run.cause };
  }

  // Dare link text: m2~seed~score~moves, moves are "<frames since the last move in base 36><l|r|n|j>" joined by ",".
  const CH = { '-1': 'l', '1': 'r', '0': 'n' }, DI = { l: -1, r: 1, n: 0 };
  function packLink(seed, score, changes) {
    let last = 0;
    const moves = changes.map(c => { const s = (c.f - last).toString(36) + (c.j ? 'j' : CH[c.d]); last = c.f; return s; }).join(',');
    return 'm2~' + (seed >>> 0).toString(36) + '~' + score + '~' + moves;
  }
  // Reads a link as hostile text. Returns { seed, claimed, changes, score, ok } or null.
  function readLink(text) {
    const p = String(text || '').split('~');
    if (p.length !== 4 || p[0] !== 'm2') return null;
    if (!/^[0-9a-z]{1,7}$/.test(p[1]) || !/^\d{1,6}$/.test(p[2]) || p[3].length > 20000) return null;
    const seed = parseInt(p[1], 36), claimed = +p[2], changes = [];
    let f = 0;
    if (p[3]) for (const m of p[3].split(',')) {
      if (changes.length >= 3000 || !/^[0-9a-z]{1,5}[lrnj]$/.test(m)) return null;
      f += parseInt(m.slice(0, -1), 36);
      changes.push(m.slice(-1) === 'j' ? { f, j: 1 } : { f, d: DI[m.slice(-1)] });
    }
    if (f > MAXF) return null;
    const res = replay(seed, changes);
    return { seed, claimed, changes, score: res.score, ok: res.score === claimed };
  }

  const api = { DT, SEG, R_BALL, MAXF, GRAV, JUMP_V, rng, makeTrack, speedAt, newRun, step, replay, packLink, readLink };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MARBLE = api;
})(typeof window !== 'undefined' ? window : globalThis);
