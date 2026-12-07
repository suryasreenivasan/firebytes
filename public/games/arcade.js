// Firebytes Arcade: shared helpers for the robotics games.
// Each game calls Arcade.game({...}) with its own start/update/draw and input handlers.
(function () {
  var A = window.Arcade = {};
  var FIRE = '#ff5a1f', EMBER = '#ffb020', BYTE = '#38bdf8';
  A.colors = { fire: FIRE, ember: EMBER, byte: BYTE, field: '#2a2f3a', tile: '#323845', line: '#454c5c', bg: '#0b0e15', text: '#e9edf6' };

  function best(key) { try { return +localStorage.getItem('fb-arcade-' + key) || 0; } catch (e) { return 0; } }
  function saveBest(key, v) { try { localStorage.setItem('fb-arcade-' + key, v); } catch (e) {} }

  // cfg: key, width, height, title, intro, start(g), update(g, dt), draw(g, ctx), key(g, name), tap(g, x, y), swipe(g, dir), lowerIsBetter
  A.game = function (cfg) {
    var stage = document.getElementById('stage');
    var canvas = document.createElement('canvas');
    var W = cfg.width, H = cfg.height, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    stage.insertBefore(canvas, stage.firstChild);
    var ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    var overlay = document.getElementById('overlay');
    var scoreEl = document.getElementById('score'), bestEl = document.getElementById('best');
    var g = { W: W, H: H, ctx: ctx, canvas: canvas, running: false, score: 0, time: 0, data: {} };
    var bestScore = best(cfg.key);
    function showBest() { if (bestEl) bestEl.textContent = bestScore ? bestScore : '–'; }
    showBest();

    g.setScore = function (n) { g.score = n; if (scoreEl) scoreEl.textContent = n; };
    g.end = function (title, text) {
      if (!g.running) return;
      g.running = false;
      var better = cfg.lowerIsBetter ? (g.score > 0 && (!bestScore || g.score < bestScore)) : g.score > bestScore;
      if (better) { bestScore = g.score; saveBest(cfg.key, g.score); showBest(); }
      overlayShow(title || 'Game over', (text || ('Score: ' + g.score)) + (better ? ' · New best!' : ''), 'Play again');
    };
    function overlayShow(title, text, button) {
      overlay.innerHTML = '';
      var h = document.createElement('h2'); h.textContent = title; overlay.appendChild(h);
      var p = document.createElement('p'); p.textContent = text; overlay.appendChild(p);
      var b = document.createElement('button'); b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = button;
      b.addEventListener('click', start); overlay.appendChild(b);
      overlay.hidden = false;
      setTimeout(function () { b.focus(); }, 30);
    }
    function start() {
      overlay.hidden = true; g.time = 0; g.data = {}; g.setScore(0); g.running = true;
      cfg.start(g); last = performance.now();
    }
    g.start = start;

    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (g.running) { g.time += dt; cfg.update(g, dt); }
      cfg.draw(g, ctx);
      requestAnimationFrame(frame);
    }

    // Input: keyboard, taps/clicks (in game coordinates), swipes.
    var KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'action', Enter: 'enter' };
    document.addEventListener('keydown', function (e) {
      var k = KEYS[e.code]; if (!k) return;
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      e.preventDefault();
      if (!g.running) { if ((k === 'action' || k === 'enter') && !e.repeat && !overlay.hidden) start(); return; }
      if (cfg.keyDown) cfg.keyDown(g, k, e.repeat);
    });
    document.addEventListener('keyup', function (e) { var k = KEYS[e.code]; if (k && g.running && cfg.keyUp) cfg.keyUp(g, k); });
    function point(e) {
      var r = canvas.getBoundingClientRect(), t = e.changedTouches ? e.changedTouches[0] : e;
      return { x: (t.clientX - r.left) * W / r.width, y: (t.clientY - r.top) * H / r.height };
    }
    var down = null;
    canvas.addEventListener('pointerdown', function (e) {
      down = point(e); down.t = performance.now();
      if (g.running && cfg.press) cfg.press(g, down.x, down.y);
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!down) return;
      var p = point(e), dx = p.x - down.x, dy = p.y - down.y;
      if (g.running) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 28 && cfg.swipe) cfg.swipe(g, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        else if (cfg.tap) cfg.tap(g, p.x, p.y);
        if (cfg.release) cfg.release(g);
      }
      down = null;
    });
    document.querySelectorAll('[data-pad]').forEach(function (b) {
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); if (g.running && cfg.keyDown) cfg.keyDown(g, b.getAttribute('data-pad'), false); });
      b.addEventListener('pointerup', function () { if (g.running && cfg.keyUp) cfg.keyUp(g, b.getAttribute('data-pad')); });
    });

    if (cfg.idle) cfg.idle(g);
    overlayShow(cfg.title, cfg.intro, 'Play');
    requestAnimationFrame(frame);
    return g;
  };

  A.rand = function (a, b) { return a + Math.random() * (b - a); };
  A.pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
  A.rr = function (ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };

  // Top-down FTC robot: chassis, four wheels, intake at the front (facing +x before rotation).
  A.robot = function (ctx, x, y, size, angle, opt) {
    opt = opt || {};
    var s = size / 2;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.fillStyle = '#15181f';
    [[-s * 0.75, -s - 2], [s * 0.25, -s - 2], [-s * 0.75, s - 5], [s * 0.25, s - 5]].forEach(function (w) { A.rr(ctx, w[0], w[1], s * 0.5, 7, 2); ctx.fill(); });
    ctx.fillStyle = opt.color || FIRE; A.rr(ctx, -s, -s + 3, size, size - 6, 5); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; A.rr(ctx, -s + 5, -s + 8, size - 10, size - 16, 3); ctx.fill();
    ctx.fillStyle = '#c9ced8'; ctx.fillRect(s - 3, -s * 0.7, 5, s * 1.4);
    ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(-s * 0.2, 0, s * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b0e15'; ctx.font = 'bold ' + Math.round(size * 0.2) + 'px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (opt.label !== false) { ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillStyle = '#fff'; ctx.fillText(opt.label || '32734', 0, s * 0.55); ctx.restore(); }
    ctx.restore();
  };

  // Side view robot with a thruster flame underneath.
  // The Phoenix (our 2026-27 robot) seen from above, front facing up: silver goBILDA channel frame,
  // black gecko-wheel intake at the front, white 3D-printed transfer, black shooter box at the back,
  // yellow motor on the left and the Control Hub on the right.
  A.phoenix = function (ctx, x, y, s, angle, spin) {
    var h = s / 2, t = spin || 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; A.rr(ctx, -h + 4, -h + 6, s, s, 8); ctx.fill();
    // Mecanum wheels peeking out at the corners
    ctx.fillStyle = '#121418';
    [[-h - 5, -h * 0.72], [h - 4, -h * 0.72], [-h - 5, h * 0.3], [h - 4, h * 0.3]].forEach(function (w) { A.rr(ctx, w[0], w[1], 9, s * 0.3, 3); ctx.fill(); });
    ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 1.5;
    [[-h - 5, -h * 0.72], [h - 4, -h * 0.72], [-h - 5, h * 0.3], [h - 4, h * 0.3]].forEach(function (w) {
      for (var r = 4; r < s * 0.3; r += 6) { ctx.beginPath(); ctx.moveTo(w[0] + 1, w[1] + r + ((t * 40) % 6)); ctx.lineTo(w[0] + 8, w[1] + r - 3 + ((t * 40) % 6)); ctx.stroke(); }
    });
    // Black base plate
    ctx.fillStyle = '#1c1e23'; A.rr(ctx, -h, -h * 0.82, s, s * 0.91, 6); ctx.fill();
    // White 3D-printed transfer down the middle
    ctx.fillStyle = '#e9e5dc'; A.rr(ctx, -h * 0.42, -h * 0.5, s * 0.42, s * 0.62, 5); ctx.fill();
    ctx.fillStyle = '#cfcac0'; ctx.fillRect(-h * 0.08, -h * 0.45, s * 0.08, s * 0.52);
    // Shooter box at the back with a ball of pollen loaded
    ctx.fillStyle = '#0d0e11'; A.rr(ctx, -h * 0.5, h * 0.18, s * 0.5, s * 0.36, 5); ctx.fill();
    ctx.fillStyle = '#26282e'; ctx.beginPath(); ctx.arc(0, h * 0.53, s * 0.13, 0, Math.PI * 2); ctx.fill();
    A.pollen(ctx, 0, h * 0.53, s * 0.09);
    // Yellow goBILDA motor on the left, Control Hub with its green light on the right
    ctx.fillStyle = '#f2c21b'; A.rr(ctx, -h * 0.9, -h * 0.25, s * 0.14, s * 0.3, 3); ctx.fill();
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(-h * 0.9, h * 0.25, s * 0.14, s * 0.06);
    ctx.fillStyle = '#17191d'; A.rr(ctx, h * 0.55, -h * 0.35, s * 0.2, s * 0.42, 3); ctx.fill();
    ctx.fillStyle = '#3ddc6b'; ctx.beginPath(); ctx.arc(h * 0.75, -h * 0.25, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e04848'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(h * 0.55, 0); ctx.quadraticCurveTo(h * 0.35, h * 0.1, h * 0.45, h * 0.35); ctx.stroke();
    ctx.strokeStyle = '#3b82f6'; ctx.beginPath(); ctx.moveTo(h * 0.6, h * 0.1); ctx.quadraticCurveTo(h * 0.42, h * 0.3, h * 0.55, h * 0.5); ctx.stroke();
    // Silver channel frame with holes
    function channel(x0, y0, w, hh) {
      var g = ctx.createLinearGradient(x0, y0, x0 + (w > hh ? 0 : w), y0 + (w > hh ? hh : 0));
      g.addColorStop(0, '#eef1f5'); g.addColorStop(0.5, '#aeb5c0'); g.addColorStop(1, '#d9dde4');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, w, hh);
      ctx.fillStyle = 'rgba(40,44,52,.55)';
      if (w > hh) for (var i = x0 + 5; i < x0 + w - 3; i += 7) { ctx.beginPath(); ctx.arc(i, y0 + hh / 2, 1.3, 0, Math.PI * 2); ctx.fill(); }
      else for (var j = y0 + 5; j < y0 + hh - 3; j += 7) { ctx.beginPath(); ctx.arc(x0 + w / 2, j, 1.3, 0, Math.PI * 2); ctx.fill(); }
    }
    var cw = s * 0.09;
    channel(-h, -h * 0.82, cw, s * 0.91); channel(h - cw, -h * 0.82, cw, s * 0.91);
    channel(-h, h * 0.92 - cw, s, cw);
    channel(-h - 4, -h * 0.5, s + 8, cw * 0.9);
    // Intake across the front: black roller with spinning gecko-wheel teeth
    ctx.fillStyle = '#0d0e11'; A.rr(ctx, -h - 2, -h * 1.02, s + 4, s * 0.16, 4); ctx.fill();
    ctx.fillStyle = '#2c2f36';
    for (var k = 0; k < 7; k++) {
      var cx = -h + s * 0.08 + k * s * 0.14, cy = -h * 0.94, off = ((t * 3 + k) % 2) * 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 5, cy - 4 + off); ctx.lineTo(cx, cy - 8 + off); ctx.lineTo(cx + 5, cy - 4 + off); ctx.lineTo(cx + 5, cy + 4); ctx.lineTo(cx - 5, cy + 4); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  A.robotSide = function (ctx, x, y, w, tilt, flame) {
    var h = w * 0.62;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt || 0);
    if (flame > 0) {
      var f = h * (0.5 + flame * 0.9);
      var grad = ctx.createLinearGradient(0, h / 2, 0, h / 2 + f);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.35, EMBER); grad.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = grad;
      [-w * 0.28, w * 0.28].forEach(function (fx) { ctx.beginPath(); ctx.moveTo(fx - 7, h / 2); ctx.lineTo(fx + 7, h / 2); ctx.lineTo(fx, h / 2 + f * A.rand(0.8, 1)); ctx.closePath(); ctx.fill(); });
    }
    ctx.fillStyle = '#9aa3b2'; ctx.fillRect(-w * 0.36, h / 2 - 4, 14, 8); ctx.fillRect(w * 0.36 - 14, h / 2 - 4, 14, 8);
    ctx.fillStyle = FIRE; A.rr(ctx, -w / 2, -h / 2, w, h, 6); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; A.rr(ctx, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 4); ctx.fill();
    ctx.fillStyle = '#15181f'; ctx.beginPath(); ctx.arc(-w * 0.3, h / 2, h * 0.2, 0, Math.PI * 2); ctx.arc(w * 0.3, h / 2, h * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = BYTE; A.rr(ctx, w * 0.12, -h * 0.3, w * 0.26, h * 0.26, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(h * 0.26) + 'px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('32734', -w * 0.12, h * 0.12);
    ctx.restore();
  };

  // A ball of pollen (the 2026-27 game piece).
  A.pollen = function (ctx, x, y, r, glow) {
    if (glow) { ctx.fillStyle = 'rgba(255,214,64,.18)'; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, Math.PI * 2); ctx.fill(); }
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff6b8'); g.addColorStop(0.5, '#f5c92f'); g.addColorStop(1, '#a87d0c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(120,80,0,.35)';
    for (var i = 0; i < 5; i++) { var a = i * 1.26; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.13, 0, Math.PI * 2); ctx.fill(); }
  };

  // Nectar: a glowing drop worth bonus points.
  A.nectar = function (ctx, x, y, r) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(56,189,248,.2)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2); ctx.fill();
    var g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#9be7ff'); g.addColorStop(1, '#1a8fd6');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r * 1.3);
    ctx.bezierCurveTo(r * 0.9, -r * 0.2, r, r * 0.4, 0, r); ctx.bezierCurveTo(-r, r * 0.4, -r * 0.9, -r * 0.2, 0, -r * 1.3); ctx.fill();
    ctx.restore();
  };

  // Grey FTC field tiles with a perimeter.
  A.field = function (ctx, x, y, w, h, tile) {
    ctx.fillStyle = '#2b303b'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
    for (var i = x; i <= x + w; i += tile) { ctx.beginPath(); ctx.moveTo(i, y); ctx.lineTo(i, y + h); ctx.stroke(); }
    for (var j = y; j <= y + h; j += tile) { ctx.beginPath(); ctx.moveTo(x, j); ctx.lineTo(x + w, j); ctx.stroke(); }
  };

  // Robot parts, drawn as simple icons (used by Parts Sort and Pit Memory). kind: hardware, electronics or printed.
  A.PARTS = {
    gear: { name: 'Gear', kind: 'hardware' }, screw: { name: 'Screw', kind: 'hardware' }, wheel: { name: 'Mecanum wheel', kind: 'hardware' },
    channel: { name: 'U-channel', kind: 'hardware' }, motor: { name: 'Motor', kind: 'electronics' }, servo: { name: 'Servo', kind: 'electronics' },
    battery: { name: 'Battery', kind: 'electronics' }, hub: { name: 'Control Hub', kind: 'electronics' }, camera: { name: 'Camera', kind: 'electronics' },
    spacer: { name: 'Printed spacer', kind: 'printed' }, roller: { name: 'Printed roller', kind: 'printed' }, bracket: { name: 'Printed bracket', kind: 'printed' }
  };
  A.part = function (ctx, id, x, y, s) {
    var M = '#b9c0cc', D = '#5d6474', P = '#ff7a3d';
    ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    function circ(r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); }
    if (id === 'gear') {
      ctx.fillStyle = M; ctx.beginPath();
      for (var i = 0; i < 24; i++) { var a = i * Math.PI / 12, r = i % 2 ? s * 0.36 : s * 0.46; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill(); circ(s * 0.12, '#1b1f27');
    } else if (id === 'screw') {
      ctx.rotate(-0.6); ctx.fillStyle = M; A.rr(ctx, -s * 0.07, -s * 0.2, s * 0.14, s * 0.62, 2); ctx.fill();
      ctx.strokeStyle = D; ctx.lineWidth = 1.5; for (var t = -s * 0.12; t < s * 0.4; t += s * 0.08) { ctx.beginPath(); ctx.moveTo(-s * 0.07, t); ctx.lineTo(s * 0.07, t + s * 0.04); ctx.stroke(); }
      ctx.fillStyle = M; A.rr(ctx, -s * 0.18, -s * 0.36, s * 0.36, s * 0.17, 3); ctx.fill();
      ctx.fillStyle = '#1b1f27'; ctx.fillRect(-s * 0.06, -s * 0.33, s * 0.12, s * 0.1);
    } else if (id === 'wheel') {
      circ(s * 0.45, '#2a2f3a'); ctx.strokeStyle = '#6b7383'; ctx.lineWidth = s * 0.08;
      for (var k = 0; k < 8; k++) { var b = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(b) * s * 0.3, Math.sin(b) * s * 0.3 - s * 0.06); ctx.lineTo(Math.cos(b) * s * 0.42, Math.sin(b) * s * 0.42 + s * 0.06); ctx.stroke(); }
      circ(s * 0.22, '#ffb020'); circ(s * 0.08, '#1b1f27');
    } else if (id === 'channel') {
      ctx.fillStyle = M; ctx.fillRect(-s * 0.46, -s * 0.14, s * 0.92, s * 0.28);
      ctx.fillStyle = D; for (var h = -s * 0.36; h <= s * 0.4; h += s * 0.16) { ctx.beginPath(); ctx.arc(h, 0, s * 0.045, 0, Math.PI * 2); ctx.fill(); }
    } else if (id === 'motor') {
      ctx.fillStyle = '#2b2f38'; A.rr(ctx, -s * 0.42, -s * 0.2, s * 0.62, s * 0.4, 5); ctx.fill();
      ctx.fillStyle = '#ffb020'; ctx.fillRect(-s * 0.05, -s * 0.2, s * 0.06, s * 0.4);
      ctx.fillStyle = M; ctx.fillRect(s * 0.2, -s * 0.05, s * 0.24, s * 0.1);
      ctx.strokeStyle = '#e04848'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-s * 0.42, s * 0.1); ctx.quadraticCurveTo(-s * 0.55, s * 0.3, -s * 0.3, s * 0.42); ctx.stroke();
    } else if (id === 'servo') {
      ctx.fillStyle = '#262a33'; A.rr(ctx, -s * 0.3, -s * 0.22, s * 0.6, s * 0.44, 4); ctx.fill();
      ctx.fillStyle = '#3a404d'; ctx.fillRect(-s * 0.42, -s * 0.06, s * 0.84, s * 0.12);
      circ(0, '#000'); ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.arc(s * 0.1, -s * 0.22, s * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(s * 0.06, -s * 0.42, s * 0.08, s * 0.22);
    } else if (id === 'battery') {
      ctx.fillStyle = '#2f6fd8'; A.rr(ctx, -s * 0.4, -s * 0.24, s * 0.8, s * 0.48, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(s * 0.2) + 'px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('12V', 0, 0);
      ctx.fillStyle = '#e04848'; ctx.fillRect(s * 0.4, -s * 0.12, s * 0.07, s * 0.1); ctx.fillStyle = '#111'; ctx.fillRect(s * 0.4, s * 0.03, s * 0.07, s * 0.1);
    } else if (id === 'hub') {
      ctx.fillStyle = '#2a2d33'; A.rr(ctx, -s * 0.42, -s * 0.32, s * 0.84, s * 0.64, 6); ctx.fill();
      ctx.fillStyle = '#ff5a1f'; ctx.fillRect(-s * 0.42, -s * 0.32, s * 0.84, s * 0.1);
      ctx.fillStyle = '#9aa3b2'; for (var p = 0; p < 4; p++) ctx.fillRect(-s * 0.32 + p * s * 0.18, s * 0.12, s * 0.1, s * 0.1);
      ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(s * 0.26, -s * 0.06, s * 0.05, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'camera') {
      ctx.fillStyle = '#20242c'; A.rr(ctx, -s * 0.38, -s * 0.24, s * 0.76, s * 0.48, 6); ctx.fill();
      circ(s * 0.17, '#3d4555'); circ(s * 0.1, '#38bdf8'); circ(s * 0.04, '#e9f7ff');
    } else if (id === 'spacer') {
      circ(s * 0.32, P); circ(s * 0.13, '#1b1f27');
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1; for (var r2 = s * 0.17; r2 < s * 0.32; r2 += 3) { ctx.beginPath(); ctx.arc(0, 0, r2, 0, Math.PI * 2); ctx.stroke(); }
    } else if (id === 'roller') {
      ctx.fillStyle = P; A.rr(ctx, -s * 0.44, -s * 0.16, s * 0.88, s * 0.32, s * 0.16); ctx.fill();
      ctx.strokeStyle = '#c94a14'; ctx.lineWidth = 3; for (var q = -s * 0.32; q <= s * 0.32; q += s * 0.16) { ctx.beginPath(); ctx.moveTo(q, -s * 0.16); ctx.lineTo(q, s * 0.16); ctx.stroke(); }
    } else if (id === 'bracket') {
      ctx.fillStyle = P; ctx.beginPath(); ctx.moveTo(-s * 0.38, -s * 0.38); ctx.lineTo(-s * 0.18, -s * 0.38); ctx.lineTo(-s * 0.18, s * 0.18); ctx.lineTo(s * 0.38, s * 0.18); ctx.lineTo(s * 0.38, s * 0.38); ctx.lineTo(-s * 0.38, s * 0.38); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1b1f27'; [[-s * 0.28, -s * 0.2], [-s * 0.28, s * 0.05], [0, s * 0.28], [s * 0.24, s * 0.28]].forEach(function (c) { ctx.beginPath(); ctx.arc(c[0], c[1], s * 0.045, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.restore();
  };
})();
