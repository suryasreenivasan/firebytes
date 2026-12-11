// Firebytes Arcade: shared helpers for the robotics games.
// Each game calls Arcade.game({...}) with its own start/update/draw and input handlers.
(function () {
  var A = window.Arcade = {};
  var FIRE = '#ff5a1f', EMBER = '#ffb020', BYTE = '#38bdf8';
  A.colors = { fire: FIRE, ember: EMBER, byte: BYTE, field: '#2a2f3a', tile: '#323845', line: '#454c5c', bg: '#0b0e15', text: '#e9edf6' };

  function best(key) { try { return +localStorage.getItem('fb-arcade-' + key) || 0; } catch (e) { return 0; } }
  function saveBest(key, v) { try { localStorage.setItem('fb-arcade-' + key, v); } catch (e) {} }

  // ---- Today's #1 and the all-time #1 per game, kept on the team server with the player's name ----
  var API = window.FB_API || 'https://firebytes.suryasreenivasan0.workers.dev';
  var today = {}, allTime = {}, views = {};
  function loadToday() {
    return fetch(API + '/api/scores', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (j) { today = (j && j.scores) || {}; allTime = (j && j.allTime) || {}; Object.keys(views).forEach(function (k) { views[k](); }); return today; })
      .catch(function () { return today; });
  }
  var loading = loadToday();
  // Adds "All-time #1" and "Today's #1" boxes next to the score.
  A.showToday = function (game) {
    var box = document.querySelector('.game-scores'); if (!box || views[game]) return;
    function slot(label) {
      var span = document.createElement('span'); span.className = 'today-best';
      var sm = document.createElement('small'); sm.textContent = label; var b = document.createElement('b'); b.textContent = '–';
      span.appendChild(sm); span.appendChild(b); box.appendChild(span); return { span: span, b: b };
    }
    var ever = slot('All-time #1'), day = slot("Today's #1");
    views[game] = function () {
      var a = allTime[game], t = today[game];
      ever.b.textContent = a ? a.score + ' · ' + a.name : '–'; ever.span.title = a ? a.name + ' has the best score ever' : 'Nobody has set a score yet';
      day.b.textContent = t ? t.score + ' · ' + t.name : '–'; day.span.title = t ? t.name + ' has the top score today' : 'Nobody has set a score today yet';
    };
    views[game]();
  };
  // After a game: if score beats today's #1, ask for a name in the end-of-game box.
  A.claimHighScore = function (game, score, overlay) {
    if (!(score > 0)) return;
    loading = loadToday();
    loading.then(function () {
      var t = today[game]; if (t && t.score >= score) return;
      if (overlay.hidden || overlay.querySelector('.hs-form')) return;
      var form = document.createElement('form'); form.className = 'hs-form';
      var a0 = allTime[game], record = !a0 || score > a0.score;
      var p = document.createElement('p'); p.className = 'hs-title'; p.textContent = record ? "🏆 That's the highest score ever! Put your name on it." : "🏆 That's today's highest score! Put your name on it.";
      var row = document.createElement('div'); row.className = 'hs-row';
      var input = document.createElement('input'); input.type = 'text'; input.maxLength = 16; input.placeholder = 'Your name'; input.autocomplete = 'off'; input.setAttribute('aria-label', 'Your name');
      var save = document.createElement('button'); save.type = 'submit'; save.className = 'btn'; save.textContent = 'Save';
      var msg = document.createElement('p'); msg.className = 'hs-msg';
      row.appendChild(input); row.appendChild(save); form.appendChild(p); form.appendChild(row); form.appendChild(msg);
      var again = overlay.querySelector('button'); overlay.insertBefore(form, again);
      setTimeout(function () { input.focus(); }, 60);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = input.value.trim(); if (!name) { msg.textContent = 'Type a name first.'; return; }
        save.disabled = true; msg.textContent = 'Saving…';
        fetch(API + '/api/scores/' + game, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ score: score, name: name }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
          .then(function (res) {
            if (res.ok) { today[game] = res.j.best; if (res.j.allTime) allTime = res.j.allTime; else if (record) allTime[game] = res.j.best; if (views[game]) views[game](); form.innerHTML = ''; var done = document.createElement('p'); done.className = 'hs-title'; done.textContent = (record ? "You're the all-time #1, " : "You're today's #1, ") + res.j.best.name + '!'; form.appendChild(done); if (again) again.focus(); return; }
            if (res.status === 409 && res.j.best) { today[game] = res.j.best; if (views[game]) views[game](); form.innerHTML = ''; var lost = document.createElement('p'); lost.className = 'hs-msg'; lost.textContent = res.j.best.name + ' just beat you to it with ' + res.j.best.score + '.'; form.appendChild(lost); return; }
            save.disabled = false; msg.textContent = res.j.error || 'Could not save that. Try again.';
          })
          .catch(function () { save.disabled = false; msg.textContent = 'Could not reach the scoreboard. Try again.'; });
      });
    });
  };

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
    var g = { W: W, H: H, dpr: dpr, ctx: ctx, canvas: canvas, running: false, score: 0, time: 0, data: {} };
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
      if (!cfg.lowerIsBetter) A.claimHighScore(cfg.key, g.score, overlay);
    };
    if (!cfg.lowerIsBetter) A.showToday(cfg.key);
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
  // parts (optional, 0-6) draws the robot partly built, in build order: drivetrain, intake, transfer,
  // shooter, electronics/code, vision camera. Leave it out for the finished robot.
  A.phoenix = function (ctx, x, y, s, angle, spin, parts) {
    var h = s / 2, t = spin || 0, P = parts == null ? 5 : parts;
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    if (P < 1) { ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; A.rr(ctx, -h, -h * 0.82, s, s * 0.91, 6); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); return; }
    // Soft shadow under the whole robot
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = s * 0.22; ctx.shadowOffsetX = s * 0.05; ctx.shadowOffsetY = s * 0.09;
    ctx.fillStyle = '#000'; A.rr(ctx, -h - 3, -h * 0.9, s + 6, s * 0.98, 8); ctx.fill(); ctx.restore();
    // Mecanum wheels at the corners: rubber cylinder shading, rollers that turn the way the robot drives
    // (seen from above, the top of a wheel moves toward the front), and a metal hub.
    var ww = Math.max(7, s * 0.13), wl = s * 0.32, roll = (t * 40) % 6;
    [[-h - ww * 0.55, -h * 0.74, -1], [h - ww * 0.45, -h * 0.74, 1], [-h - ww * 0.55, h * 0.28, -1], [h - ww * 0.45, h * 0.28, 1]].forEach(function (w) {
      var wg = ctx.createLinearGradient(w[0], 0, w[0] + ww, 0);
      wg.addColorStop(0, '#0a0b0d'); wg.addColorStop(0.45, '#3a3e46'); wg.addColorStop(1, '#0a0b0d');
      ctx.fillStyle = wg; A.rr(ctx, w[0], w[1], ww, wl, ww * 0.35); ctx.fill();
      ctx.save(); A.rr(ctx, w[0], w[1], ww, wl, ww * 0.35); ctx.clip();
      ctx.strokeStyle = 'rgba(160,168,182,.55)'; ctx.lineWidth = Math.max(1, s * 0.022);
      for (var r = -6; r < wl + 6; r += 6) { var ry = w[1] + r - roll; ctx.beginPath(); ctx.moveTo(w[0], ry + (w[2] > 0 ? 3 : 0)); ctx.lineTo(w[0] + ww, ry + (w[2] > 0 ? 0 : 3)); ctx.stroke(); }
      ctx.restore();
      ctx.fillStyle = '#c9ced8'; ctx.fillRect(w[0] + ww * 0.3, w[1] + wl / 2 - 2, ww * 0.4, 4);
    });
    // Black base plate with a little sheen
    var bp = ctx.createLinearGradient(-h, -h, h, h); bp.addColorStop(0, '#2a2d34'); bp.addColorStop(1, '#141519');
    ctx.fillStyle = bp; A.rr(ctx, -h, -h * 0.82, s, s * 0.91, 6); ctx.fill();
    if (P >= 3) {
    // White 3D-printed transfer down the middle
    ctx.fillStyle = '#e9e5dc'; A.rr(ctx, -h * 0.42, -h * 0.5, s * 0.42, s * 0.62, 5); ctx.fill();
    ctx.fillStyle = '#cfcac0'; ctx.fillRect(-h * 0.08, -h * 0.45, s * 0.08, s * 0.52);
    }
    if (P >= 4) {
    // Shooter box at the back with a ball of pollen loaded
    ctx.fillStyle = '#0d0e11'; A.rr(ctx, -h * 0.5, h * 0.18, s * 0.5, s * 0.36, 5); ctx.fill();
    ctx.fillStyle = '#26282e'; ctx.beginPath(); ctx.arc(0, h * 0.53, s * 0.13, 0, Math.PI * 2); ctx.fill();
    A.pollen(ctx, 0, h * 0.53, s * 0.09);
    }
    if (P >= 5) {
    // Yellow goBILDA motor on the left, Control Hub with its green light on the right
    ctx.fillStyle = '#f2c21b'; A.rr(ctx, -h * 0.9, -h * 0.25, s * 0.14, s * 0.3, 3); ctx.fill();
    ctx.fillStyle = '#2b2b2b'; ctx.fillRect(-h * 0.9, h * 0.25, s * 0.14, s * 0.06);
    ctx.fillStyle = '#17191d'; A.rr(ctx, h * 0.55, -h * 0.35, s * 0.2, s * 0.42, 3); ctx.fill();
    ctx.fillStyle = '#3ddc6b'; ctx.beginPath(); ctx.arc(h * 0.75, -h * 0.25, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e04848'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(h * 0.55, 0); ctx.quadraticCurveTo(h * 0.35, h * 0.1, h * 0.45, h * 0.35); ctx.stroke();
    ctx.strokeStyle = '#3b82f6'; ctx.beginPath(); ctx.moveTo(h * 0.6, h * 0.1); ctx.quadraticCurveTo(h * 0.42, h * 0.3, h * 0.55, h * 0.5); ctx.stroke();
    }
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
    // Crisp dark outline so the robot reads clearly on the gray field
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = Math.max(1, s * 0.02); A.rr(ctx, -h, -h * 0.82, s, s * 0.91, 6); ctx.stroke();
    if (P >= 5) { // Orange team-number plate on the back
      var pw = s * 0.62, ph = Math.max(8, s * 0.17), py = h * 0.9;
      ctx.fillStyle = '#ff6a1f'; A.rr(ctx, -pw / 2, py - ph / 2, pw, ph, ph * 0.25); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1; ctx.stroke();
      if (s >= 34) { ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.round(ph * 0.78) + 'px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('32734', 0, py + ph * 0.05); }
    }
    if (P >= 2) {
    // Intake across the front: black roller with spinning gecko-wheel teeth
    ctx.fillStyle = '#0d0e11'; A.rr(ctx, -h - 2, -h * 1.02, s + 4, s * 0.16, 4); ctx.fill();
    ctx.fillStyle = '#2c2f36';
    for (var k = 0; k < 7; k++) {
      var cx = -h + s * 0.08 + k * s * 0.14, cy = -h * 0.94, off = ((t * 3 + k) % 2) * 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 5, cy - 4 + off); ctx.lineTo(cx, cy - 8 + off); ctx.lineTo(cx + 5, cy - 4 + off); ctx.lineTo(cx + 5, cy + 4); ctx.lineTo(cx - 5, cy + 4); ctx.closePath(); ctx.fill();
    }
    }
    if (P >= 6) { // Vision: webcam on a printed mount looking forward, with a little AprilTag glow
      ctx.fillStyle = '#e9e5dc'; A.rr(ctx, -s * 0.08, -h * 0.72, s * 0.16, s * 0.1, 2); ctx.fill();
      ctx.fillStyle = '#121418'; A.rr(ctx, -s * 0.1, -h * 0.8, s * 0.2, s * 0.08, 3); ctx.fill();
      ctx.fillStyle = '#3b82f6'; ctx.beginPath(); ctx.arc(0, -h * 0.76, s * 0.025, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(155,231,255,' + (0.25 + 0.2 * Math.sin(t * 3)) + ')'; ctx.beginPath(); ctx.moveTo(-s * 0.04, -h * 0.8); ctx.lineTo(s * 0.04, -h * 0.8); ctx.lineTo(s * 0.16, -h * 1.25); ctx.lineTo(-s * 0.16, -h * 1.25); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  };

  // ---------- The Phoenix, side view, with thrusters ----------
  A.phoenixSide = function (ctx, x, y, tilt, thrust, t, shield) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(1.25, 1.25);
    var w = 74, h = 40;
    // Thruster nozzles and flames
    [-20, 18].forEach(function (nx) {
      ctx.fillStyle = '#3a3f4a'; ctx.beginPath(); ctx.moveTo(nx - 7, h / 2 - 2); ctx.lineTo(nx + 7, h / 2 - 2); ctx.lineTo(nx + 10, h / 2 + 10); ctx.lineTo(nx - 10, h / 2 + 10); ctx.closePath(); ctx.fill();
      var len = 10 + thrust * 46 + Math.random() * 8;
      var fg = ctx.createLinearGradient(0, h / 2 + 10, 0, h / 2 + 10 + len);
      fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.2, '#9be7ff'); fg.addColorStop(0.5, '#ffb020'); fg.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(nx - 8, h / 2 + 10); ctx.lineTo(nx + 8, h / 2 + 10); ctx.lineTo(nx + Math.random() * 3, h / 2 + 10 + len); ctx.closePath(); ctx.fill();
    });
    // Wheels
    [-22, 22].forEach(function (wx) {
      ctx.fillStyle = '#111317'; ctx.beginPath(); ctx.arc(wx, h / 2 - 4, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4a4f5a'; ctx.lineWidth = 2;
      for (var r = 0; r < 6; r++) { var a = r * Math.PI / 3 + t * 9; ctx.beginPath(); ctx.moveTo(wx + Math.cos(a) * 4, h / 2 - 4 + Math.sin(a) * 4); ctx.lineTo(wx + Math.cos(a) * 10, h / 2 - 4 + Math.sin(a) * 10); ctx.stroke(); }
    });
    // Silver channel frame with holes
    var fg2 = ctx.createLinearGradient(0, -6, 0, 10); fg2.addColorStop(0, '#f1f4f8'); fg2.addColorStop(1, '#8e97a5');
    ctx.fillStyle = fg2; A.rr(ctx, -w / 2, -2, w, 14, 3); ctx.fill();
    ctx.fillStyle = 'rgba(30,34,42,.55)'; for (var hx = -w / 2 + 6; hx < w / 2 - 3; hx += 8) { ctx.beginPath(); ctx.arc(hx, 5, 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ff6a1f'; A.rr(ctx, -16, -1, 34, 13, 3); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 10px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('32734', 1, 6);
    // Black intake roller at the front (right), white printed transfer, black shooter box at the back
    ctx.fillStyle = '#0d0e11'; ctx.beginPath(); ctx.arc(w / 2 - 2, 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2f36'; for (var k = 0; k < 6; k++) { var a2 = k * Math.PI / 3 + t * 12; ctx.beginPath(); ctx.arc(w / 2 - 2 + Math.cos(a2) * 8, 4 + Math.sin(a2) * 8, 2.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#e9e5dc'; A.rr(ctx, -4, -16, 26, 16, 4); ctx.fill();
    ctx.fillStyle = '#0d0e11'; A.rr(ctx, -w / 2 + 4, -26, 30, 26, 5); ctx.fill();
    A.pollen(ctx, -w / 2 + 19, -14, 7);
    ctx.fillStyle = '#f2c21b'; A.rr(ctx, 24, -12, 10, 12, 2); ctx.fill();
    ctx.fillStyle = '#3ddc6b'; ctx.beginPath(); ctx.arc(10, -20, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (shield) {
      ctx.save(); ctx.shadowColor = '#4b9bff'; ctx.shadowBlur = 18; ctx.strokeStyle = 'rgba(155,231,255,' + (0.55 + 0.3 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 62, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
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

  // ---- Game pieces: POLLEN (yellow) and NECTAR (red or blue) are plastic balls covered in holes. ----
  // Each ball is drawn once into a small sprite (per color, size and spin step) and reused, so dozens stay smooth.
  var BALL = {
    pollen: ['#fff7c2', '#ffd83a', '#f0a900', '#7a4f00'],
    red: ['#ffc2c2', '#ff4b4b', '#d01f2e', '#4d0610'],
    blue: ['#c6e2ff', '#4b9bff', '#1b5fe0', '#081d5c']
  };
  var HOLES = (function () {
    var pts = [], n = 30, gold = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < n; i++) { var y = 1 - (i + 0.5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * gold; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    return pts;
  })();
  var ballCache = {};
  function ballSprite(kind, r, step) {
    var key = kind + ':' + r + ':' + step;
    if (ballCache[key]) return ballCache[key];
    var k = 2, pad = 3, size = Math.ceil((r + pad) * 2 * k);
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.scale(k, k); x.translate(r + pad, r + pad);
    var col = BALL[kind] || BALL.pollen;
    var g = x.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, col[0]); g.addColorStop(0.45, col[1]); g.addColorStop(1, col[2]);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
    // Holes: points on a sphere, turned by the spin step, foreshortened toward the edge.
    var a = step / 16 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), tilt = 0.55, ct = Math.cos(tilt), st = Math.sin(tilt);
    HOLES.forEach(function (p) {
      var px = p[0] * ca + p[2] * sa, pz = -p[0] * sa + p[2] * ca, py = p[1];
      var qy = py * ct - pz * st, qz = py * st + pz * ct;
      if (qz < 0.12) return;
      var hx = px * r * 0.98, hy = qy * r * 0.98, ang = Math.atan2(hy, hx), hr = r * 0.17;
      x.fillStyle = col[3]; x.globalAlpha = 0.55 + 0.35 * qz;
      x.beginPath(); x.ellipse(hx, hy, hr * qz, hr, ang, 0, Math.PI * 2); x.fill();
      x.globalAlpha = 0.5 * qz; x.strokeStyle = col[0]; x.lineWidth = Math.max(0.6, r * 0.04);
      x.beginPath(); x.ellipse(hx, hy, hr * qz, hr, ang, 0.2 * Math.PI, 0.9 * Math.PI); x.stroke();
    });
    x.globalAlpha = 1;
    var sh = x.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.4, 0, 0, r * 1.02);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.75, 'rgba(0,0,0,.08)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
    x.fillStyle = sh; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(-r * 0.38, -r * 0.45, r * 0.24, r * 0.14, -0.6, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, r - 0.5, 0, Math.PI * 2); x.stroke();
    var out = { c: c, half: (r + pad) };
    ballCache[key] = out; return out;
  }
  // Draw a ball. spin is any angle (radians) so rolling balls turn as they move.
  A.ball = function (ctx, x, y, r, kind, spin, glow) {
    r = Math.max(3, Math.round(r));
    if (glow) {
      var gc = kind === 'red' ? '255,75,75' : kind === 'blue' ? '75,155,255' : '255,214,64';
      var gg = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.2);
      gg.addColorStop(0, 'rgba(' + gc + ',.45)'); gg.addColorStop(1, 'rgba(' + gc + ',0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x + r * 0.18, y + r * 0.82, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    var step = (((Math.round((spin || 0) / (Math.PI * 2) * 16)) % 16) + 16) % 16;
    var s = ballSprite(kind || 'pollen', r, step);
    ctx.drawImage(s.c, x - s.half, y - s.half, s.half * 2, s.half * 2);
  };
  A.pollen = function (ctx, x, y, r, glow, spin) { A.ball(ctx, x, y, r, 'pollen', spin, glow); };
  // NECTAR is a bigger red or blue ball (3.6 in. vs 2.8 in. for POLLEN).
  A.nectar = function (ctx, x, y, r, color, spin) { A.ball(ctx, x, y, r, color === 'blue' ? 'blue' : 'red', spin, true); };

  // Simple FTC tiles (used by games that aren't on the BIOBUZZ field).
  A.field = function (ctx, x, y, w, h, tile) {
    ctx.fillStyle = '#2b303b'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
    for (var i = x; i <= x + w; i += tile) { ctx.beginPath(); ctx.moveTo(i, y); ctx.lineTo(i, y + h); ctx.stroke(); }
    for (var j = y; j <= y + h; j += tile) { ctx.beginPath(); ctx.moveTo(x, j); ctx.lineTo(x + w, j); ctx.stroke(); }
  };

  // ---- The BIOBUZZ field, game style ----
  // Same layout as the real 2026-27 field (6x6 tiles, HIVE in the middle, 4 FLOWERS on the walls,
  // red ALLIANCE AREA on the left and blue on the right, LOADING ZONES and GARDENS in opposite corners),
  // drawn as a lit arena. (x, y) is the inside corner of the field, size its width; opt.wall, opt.side, opt.hive.
  function tapeRect(ctx, x, y, w, h, color, lw) {
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 10; ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.strokeRect(x, y, w, h); ctx.restore();
  }
  A.flower = function (ctx, x, y, r, t, o) {
    o = o || {};
    t = t || 0;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(3, 5, r * 1.15, 0, Math.PI * 2); ctx.fill();
    for (var i = 0; i < 8; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 4 + Math.sin(t * 1.5) * 0.05);
      var pg = ctx.createLinearGradient(0, 0, 0, -r * 1.15);
      pg.addColorStop(0, '#ff9ad5'); pg.addColorStop(1, '#ff4fa3');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(0, -r * 0.62, r * 0.32, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#16181d'; ctx.beginPath(); ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d7dbe2'; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2); ctx.stroke();
    if (o.owner) { ctx.strokeStyle = o.owner === 'red' ? '#ff4b4b' : '#4b9bff'; ctx.lineWidth = 3; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0; }
    ctx.restore();
    if (o.top) A.nectar(ctx, x, y, r * 0.42, o.top);
    else if (!o.empty) A.pollen(ctx, x, y, r * 0.34);
  };
  // Top-down HIVE structure (seen at a slight angle, so it has a front face) inside rect (x, y, w, h).
  // Red HIVE on the left, blue on the right, each with two CELLs on a pivot.
  // opt.fill: { red: 0..1, blue: 0..1 } shows how full each HIVE is; opt.tip: { red: 0..1, blue: 0..1 } flips it over.
  A.hive = function (ctx, x, y, w, h, t, opt) {
    t = t || 0; opt = opt || {};
    var depth = Math.max(8, h * 0.13), top = h - depth;
    ctx.save();
    // Shadow on the floor
    ctx.fillStyle = 'rgba(0,0,0,.5)'; A.rr(ctx, x + 8, y + 12, w, h, 14); ctx.fill();
    // Front face (the side you see because of the camera angle)
    var ff = ctx.createLinearGradient(0, y + top, 0, y + h);
    ff.addColorStop(0, '#2a2e37'); ff.addColorStop(1, '#14161b');
    ctx.fillStyle = ff; A.rr(ctx, x, y + depth * 0.6, w, h - depth * 0.6, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,200,60,.18)';
    for (var v = x + 14; v < x + w - 10; v += 18) ctx.fillRect(v, y + top + depth * 0.35, 8, depth * 0.3);
    // Top deck
    var base = ctx.createLinearGradient(x, y, x + w * 0.3, y + top);
    base.addColorStop(0, '#4a505e'); base.addColorStop(1, '#2b2f38');
    ctx.fillStyle = base; A.rr(ctx, x, y, w, top, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1.5; A.rr(ctx, x + 1, y + 1, w - 2, top - 2, 13); ctx.stroke();
    // Honeycomb texture on the deck
    ctx.save(); A.rr(ctx, x, y, w, top, 14); ctx.clip();
    var hs = Math.max(7, w / 18);
    ctx.strokeStyle = 'rgba(255,200,60,.13)'; ctx.lineWidth = 1.2;
    for (var row = -1; row * hs * 1.73 < top + hs; row++) for (var col = 0; col * hs * 1.5 < w + hs; col++) {
      var cx0 = x + col * hs * 1.5, cy0 = y + row * hs * 1.73 + (col % 2 ? hs * 0.87 : 0);
      ctx.beginPath(); for (var k = 0; k < 6; k++) { var a = k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](cx0 + Math.cos(a) * hs, cy0 + Math.sin(a) * hs); } ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
    var pivotY = y + top / 2;
    // Uprights at each end holding the pivot axle
    [x + 8, x + w - 16].forEach(function (px) {
      var pg = ctx.createLinearGradient(px, 0, px + 8, 0); pg.addColorStop(0, '#e3e7ee'); pg.addColorStop(1, '#7d8696');
      ctx.fillStyle = pg; ctx.fillRect(px, pivotY - top * 0.32, 8, top * 0.64);
    });
    function cell(cx, cy, cw, ch, up, color, glow, open) {
      ctx.save();
      ctx.shadowColor = glow; ctx.shadowBlur = 16;
      ctx.beginPath();
      if (up) { ctx.moveTo(cx - cw / 2, cy + ch / 2); ctx.lineTo(cx - cw / 2, cy - ch * 0.15); ctx.lineTo(cx, cy - ch / 2); ctx.lineTo(cx + cw / 2, cy - ch * 0.15); ctx.lineTo(cx + cw / 2, cy + ch / 2); }
      else { ctx.moveTo(cx - cw / 2, cy - ch / 2); ctx.lineTo(cx - cw / 2, cy + ch * 0.15); ctx.lineTo(cx, cy + ch / 2); ctx.lineTo(cx + cw / 2, cy + ch * 0.15); ctx.lineTo(cx + cw / 2, cy - ch / 2); }
      ctx.closePath();
      var f = ctx.createLinearGradient(cx, cy - ch / 2, cx, cy + ch / 2);
      f.addColorStop(0, open ? 'rgba(6,7,10,.95)' : 'rgba(255,255,255,.18)'); f.addColorStop(1, open ? 'rgba(34,37,45,.95)' : 'rgba(255,255,255,.05)');
      ctx.fillStyle = f; ctx.fill();
      ctx.lineWidth = 3.5; ctx.strokeStyle = color; ctx.stroke();
      ctx.shadowBlur = 0;
      // Inner wall: a smaller outline gives the opening depth
      if (open) { ctx.save(); ctx.translate(cx, cy + ch * 0.06); ctx.scale(0.72, 0.62); ctx.translate(-cx, -cy); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
      else { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(cx - cw / 2 + 4, cy - ch / 2 + 3, cw - 8, 2); }
      ctx.restore();
    }
    var pulse = 0.55 + 0.45 * Math.sin(t * 2.4);
    var halfW = w / 2, cw = halfW * 0.6, ch = top * 0.4;
    var fill = opt.fill || {}, tip = opt.tip || {}, PIPS = opt.pips || 6;
    [['#ff4b4b', '255,75,75', x + halfW * 0.52, 'red', 0], ['#4b9bff', '75,155,255', x + w - halfW * 0.52, 'blue', 1]].forEach(function (hv) {
      var name = hv[3], tp = tip[name] || 0, fl = fill[name] || 0;
      ctx.save();
      // Tipping turns the HIVE right over on its pivot: it lifts toward you, swings round to the other side
      // and lands upside down, so the open CELL ends up facing the other way.
      // It swings over the pivot axle (which runs left to right), so seen from above it squashes flat, lifts
      // toward you and comes down mirrored. tp can overshoot a little at the end for a heavy landing.
      var lift = Math.abs(Math.sin(Math.PI * tp)), cs = Math.cos(Math.PI * tp), moving = tp > 0.001 && tp < 0.999;
      if (moving) { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + (0.4 * lift) + ')'; ctx.beginPath(); ctx.ellipse(hv[2] + 12 * lift, pivotY + 18 * lift, cw * (0.62 + 0.4 * lift), top * (0.12 + 0.3 * Math.abs(cs)), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      var sy = Math.abs(cs) < 0.08 ? (cs < 0 ? -0.08 : 0.08) : cs;
      ctx.translate(hv[2], pivotY - lift * top * 0.2); ctx.scale(1 + 0.2 * lift, sy * (1 + 0.2 * lift)); ctx.translate(-hv[2], -pivotY);
      var glow = 'rgba(' + hv[1] + ',' + (pulse * (0.6 + fl * 0.4)) + ')';
      var openUp = hv[4] === 0;
      cell(hv[2], y + top * 0.26, cw, ch, true, hv[0], glow, openUp);
      cell(hv[2], y + top * 0.74, cw, ch, false, hv[0], glow, !openUp);
      // NECTAR and any POLLEN scored into the open CELL
      var oy = openUp ? y + top * 0.28 : y + top * 0.72, br = Math.min(cw, ch) * 0.16;
      // Everything inside the open CELL: the NECTAR it starts with, then whatever was scored ('pollen', 'red', 'blue')
      var nn = opt.nectar && opt.nectar[name] != null ? opt.nectar[name] : 3, items = [];
      for (var q0 = 0; q0 < nn; q0++) items.push(name);
      if (opt.contents && opt.contents[name]) items = items.concat(opt.contents[name]);
      else for (var q1 = 0; q1 < Math.round(fl * PIPS); q1++) items.push('pollen');
      items = items.slice(0, 12);
      var rows = Math.ceil(items.length / 4), cyc = openUp ? y + top * 0.26 + ch * 0.06 : y + top * 0.74 - ch * 0.06;
      items.forEach(function (k, i) {
        var rw = Math.floor(i / 4), inRow = Math.min(4, items.length - rw * 4), col = i % 4;
        var bx = hv[2] + (col - (inRow - 1) / 2) * br * 2.15, by = cyc + (rw - (rows - 1) / 2) * br * 1.85;
        if (k === 'pollen') A.pollen(ctx, bx, by, br * 0.85); else A.nectar(ctx, bx, by, br, k);
      });
      // Mid-flip: the CELL's edge catches the light
      if (moving && lift > 0.15) { ctx.globalAlpha = lift * 0.8; ctx.fillStyle = hv[0]; A.rr(ctx, hv[2] - cw * 0.55, pivotY - 3, cw * 1.1, 6, 3); ctx.fill(); ctx.fillStyle = '#fff'; ctx.globalAlpha = lift * 0.5; A.rr(ctx, hv[2] - cw * 0.4, pivotY - 1, cw * 0.8, 2, 1); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.restore();
      // Fill pips under the HIVE
      if (opt.fill) {
        for (var p = 0; p < PIPS; p++) {
          var on = p < Math.round(fl * PIPS);
          ctx.fillStyle = on ? hv[0] : 'rgba(255,255,255,.12)';
          ctx.beginPath(); ctx.arc(hv[2] - (PIPS - 1) * 5 + p * 10, y + h - depth * 0.45, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    });
    // Pivot axle on top, a lit cylinder
    var ag = ctx.createLinearGradient(0, pivotY - 5, 0, pivotY + 5); ag.addColorStop(0, '#f4f6f9'); ag.addColorStop(0.5, '#a7afbc'); ag.addColorStop(1, '#5f6773');
    ctx.fillStyle = ag; A.rr(ctx, x + 6, pivotY - 5, w - 12, 10, 5); ctx.fill();
    ctx.restore();
  };

  // Another team's robot, top-down. o: { kind: normal|fast|slow|swerve, color: red|blue, num, face (radians, front is -y) }
  A.teamBot = function (ctx, x, y, o, t, size) {
    var wide = o.kind === 'slow', s = size || (wide ? 96 : 72), w = wide ? s * 1.18 : s * 0.92, h = s;
    var col = o.color === 'red' ? ['#ff6b6b', '#c81e2e'] : ['#5aa6ff', '#1b5fe0'];
    ctx.save(); ctx.translate(x, y);
    if (o.kind === 'fast') {
      for (var i = 0; i < 5; i++) {
        var lx = -w * 0.35 + i * w * 0.175, len = 40 + 30 * Math.abs(Math.sin(t * 20 + i));
        var lg = ctx.createLinearGradient(0, -h / 2, 0, -h / 2 - len); lg.addColorStop(0, 'rgba(255,176,32,.8)'); lg.addColorStop(1, 'rgba(255,90,31,0)');
        ctx.fillStyle = lg; ctx.fillRect(lx - 3, -h / 2 - len, 6, len);
      }
    }
    ctx.rotate(o.face || 0);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = s * 0.2; ctx.shadowOffsetX = s * 0.04; ctx.shadowOffsetY = s * 0.08;
    ctx.fillStyle = '#000'; A.rr(ctx, -w / 2 - 4, -h / 2, w + 8, h, 10); ctx.fill(); ctx.restore();
    if (wide) {
      [-w / 2 - 8, w / 2 - 6].forEach(function (tx) {
        ctx.fillStyle = '#111317'; A.rr(ctx, tx, -h / 2 + 2, 14, h - 4, 4); ctx.fill();
        ctx.strokeStyle = '#3a3e47'; ctx.lineWidth = 2;
        for (var ty = -h / 2 + 6 + (10 - (t * 160) % 10); ty < h / 2 - 4; ty += 10) { ctx.beginPath(); ctx.moveTo(tx + 2, ty); ctx.lineTo(tx + 12, ty); ctx.stroke(); }
      });
    } else {
      [[-w / 2 - 6, -h * 0.42], [w / 2 - 4, -h * 0.42], [-w / 2 - 6, h * 0.12], [w / 2 - 4, h * 0.12]].forEach(function (p) {
        var wg = ctx.createLinearGradient(p[0], 0, p[0] + 10, 0); wg.addColorStop(0, '#0a0b0d'); wg.addColorStop(0.45, '#3a3e46'); wg.addColorStop(1, '#0a0b0d');
        ctx.fillStyle = wg; A.rr(ctx, p[0], p[1], 10, h * 0.3, 3); ctx.fill();
        ctx.save(); A.rr(ctx, p[0], p[1], 10, h * 0.3, 3); ctx.clip(); ctx.strokeStyle = 'rgba(160,168,182,.45)'; ctx.lineWidth = 1.2;
        for (var r = -6; r < h * 0.3 + 6; r += 6) { var ry = p[1] + r - (t * 40) % 6; ctx.beginPath(); ctx.moveTo(p[0], ry); ctx.lineTo(p[0] + 10, ry + 3); ctx.stroke(); }
        ctx.restore();
      });
    }
    var cg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); cg.addColorStop(0, col[1]); cg.addColorStop(0.18, col[0]); cg.addColorStop(0.2, '#262a33'); cg.addColorStop(0.8, '#262a33'); cg.addColorStop(0.82, col[0]); cg.addColorStop(1, col[1]);
    ctx.fillStyle = cg; A.rr(ctx, -w / 2, -h / 2, w, h, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5; A.rr(ctx, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.5; A.rr(ctx, -w / 2, -h / 2, w, h, 9); ctx.stroke();
    ctx.fillStyle = '#c9ced8'; A.rr(ctx, -w * 0.42, -h / 2 - 5, w * 0.84, 9, 3); ctx.fill();
    ctx.fillStyle = '#15171c'; A.rr(ctx, -w * 0.28, -h * 0.25, w * 0.56, h * 0.42, 5); ctx.fill();
    if (o.loaded) for (var b = 0; b < o.loaded; b++) A.pollen(ctx, -w * 0.16 + b * w * 0.16, -h * 0.05, h * 0.08);
    if (wide) {
      ctx.save(); A.rr(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, 14, 4); ctx.clip();
      for (var sx = -w; sx < w; sx += 16) { ctx.fillStyle = '#ffcc00'; ctx.beginPath(); ctx.moveTo(sx, -h / 2 + 4); ctx.lineTo(sx + 8, -h / 2 + 4); ctx.lineTo(sx + 2, -h / 2 + 18); ctx.lineTo(sx - 6, -h / 2 + 18); ctx.fill(); }
      ctx.restore();
    }
    if (o.kind === 'swerve') {
      ctx.fillStyle = Math.sin(t * 14) > 0 ? '#ffb020' : '#5a4210';
      [[-w / 2 + 3, -h / 2 + 3], [w / 2 - 11, -h / 2 + 3], [-w / 2 + 3, h / 2 - 11], [w / 2 - 11, h / 2 - 11]].forEach(function (p) { ctx.fillRect(p[0], p[1], 8, 8); });
    }
    ctx.rotate(-(o.face || 0));
    var nw = Math.max(30, s * 0.66), nh = Math.max(14, s * 0.27);
    ctx.fillStyle = '#f3f5f9'; A.rr(ctx, -nw / 2, h * 0.12 - nh / 2 + 2, nw, nh, 4); ctx.fill();
    ctx.fillStyle = col[1]; ctx.font = '700 ' + Math.round(nh * 0.68) + 'px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(o.num, 0, h * 0.12 + 2.5);
    ctx.restore();
  };
  A.bioField = function (ctx, x, y, size, opt) {
    opt = opt || {};
    var u = size / 6, wall = opt.wall || 12, side = opt.side || 0;
    // Arena floor behind everything
    var bg = ctx.createRadialGradient(x + size / 2, y + size / 2, size * 0.2, x + size / 2, y + size / 2, size);
    bg.addColorStop(0, '#141a26'); bg.addColorStop(1, '#070910');
    ctx.fillStyle = bg; ctx.fillRect(x - wall - side, y - wall, size + 2 * (wall + side), size + 2 * wall);
    // ALLIANCE AREAs outside the walls
    if (side) {
      [['255,75,75', x - wall - side, 'RED'], ['75,155,255', x + size + wall, 'BLUE']].forEach(function (a) {
        var ag = ctx.createLinearGradient(a[1], 0, a[1] + side, 0);
        var left = a[2] === 'RED';
        ag.addColorStop(left ? 0 : 1, 'rgba(' + a[0] + ',.05)'); ag.addColorStop(left ? 1 : 0, 'rgba(' + a[0] + ',.32)');
        ctx.fillStyle = ag; ctx.fillRect(a[1], y + u * 0.9, side, u * 4.2);
        ctx.fillStyle = 'rgb(' + a[0] + ')'; ctx.fillRect(left ? a[1] + side - 4 : a[1], y + u * 0.9, 4, u * 4.2);
        ctx.save(); ctx.translate(a[1] + side / 2, y + size / 2); ctx.rotate(left ? -Math.PI / 2 : Math.PI / 2);
        ctx.fillStyle = 'rgba(' + a[0] + ',.9)'; ctx.font = '700 ' + Math.round(side * 0.26) + 'px "Space Grotesk", Inter, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a[2] + ' ALLIANCE', 0, 0);
        ctx.restore();
      });
    }
    // Perimeter wall: aluminum rail with a lit top edge
    ctx.fillStyle = 'rgba(0,0,0,.5)'; A.rr(ctx, x - wall + 4, y - wall + 6, size + wall * 2, size + wall * 2, 10); ctx.fill();
    var wg = ctx.createLinearGradient(x - wall, y - wall, x + size + wall, y + size + wall);
    wg.addColorStop(0, '#e3e7ee'); wg.addColorStop(0.5, '#8d96a5'); wg.addColorStop(1, '#c9cfd9');
    ctx.fillStyle = wg; A.rr(ctx, x - wall, y - wall, size + wall * 2, size + wall * 2, 10); ctx.fill();
    // Foam tiles: each with its own soft shading and a bevelled edge
    for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) {
      var tx = x + i * u, ty = y + j * u;
      var tg = ctx.createLinearGradient(tx, ty, tx + u, ty + u);
      var shade = ((i + j) % 2) ? 0 : 6;
      tg.addColorStop(0, 'rgb(' + (74 + shade) + ',' + (80 + shade) + ',' + (94 + shade) + ')');
      tg.addColorStop(1, 'rgb(' + (58 + shade) + ',' + (63 + shade) + ',' + (76 + shade) + ')');
      ctx.fillStyle = tg; ctx.fillRect(tx, ty, u, u);
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(tx, ty, u, 2); ctx.fillRect(tx, ty, 2, u);
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(tx, ty + u - 2, u, 2); ctx.fillRect(tx + u - 2, ty, 2, u);
      ctx.fillStyle = 'rgba(255,255,255,.025)';
      for (var s = 0; s < 40; s++) { var sx = tx + ((i * 97 + j * 61 + s * 37) % 100) / 100 * u, sy = ty + ((i * 13 + j * 71 + s * 53) % 100) / 100 * u; ctx.fillRect(sx, sy, 2, 2); }
    }
    // Spotlight and vignette over the floor
    var light = ctx.createRadialGradient(x + size * 0.45, y + size * 0.35, size * 0.05, x + size / 2, y + size / 2, size * 0.8);
    light.addColorStop(0, 'rgba(255,240,210,.10)'); light.addColorStop(0.6, 'rgba(0,0,0,0)'); light.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = light; ctx.fillRect(x, y, size, size);
    // LOADING ZONES (red top-left wall, blue bottom-right wall) and GARDENS (red bottom-left, blue top-right)
    var lz = u * 0.46, tape = Math.max(3, u * 0.05);
    ctx.fillStyle = 'rgba(255,75,75,.12)'; ctx.fillRect(x, y + u, lz, u);
    tapeRect(ctx, x + tape / 2, y + u + tape / 2, lz - tape, u - tape, '#ff4b4b', tape);
    ctx.fillStyle = 'rgba(75,155,255,.12)'; ctx.fillRect(x + size - lz, y + 4 * u, lz, u);
    tapeRect(ctx, x + size - lz + tape / 2, y + 4 * u + tape / 2, lz - tape, u - tape, '#4b9bff', tape);
    ctx.save(); ctx.shadowBlur = 10;
    ctx.shadowColor = ctx.fillStyle = '#ff4b4b'; ctx.fillRect(x + 4, y + size - tape * 1.6, u - 8, tape * 1.2);
    ctx.shadowColor = ctx.fillStyle = '#4b9bff'; ctx.fillRect(x + size - u + 4, y + tape * 0.4, u - 8, tape * 1.2);
    ctx.restore();
    // HIVE in the middle
    var hv = opt.hive || { x: x + 2 * u, y: y + 2.2 * u, w: 2 * u, h: 1.6 * u };
    if (opt.hive !== false) A.hive(ctx, hv.x, hv.y, hv.w, hv.h, opt.time || 0);
    // FLOWERS on the walls: top at 2 tiles, right at 2, bottom at 4, left at 4
    if (opt.flowers !== false) {
      var fr = u * 0.2;
      [[x + 2 * u, y - wall * 0.2], [x + size + wall * 0.2, y + 2 * u], [x + 4 * u, y + size + wall * 0.2], [x - wall * 0.2, y + 4 * u]].forEach(function (p) { A.flower(ctx, p[0], p[1], fr, opt.time || 0); });
    }
    return { u: u, flowers: [[x + 2 * u, y], [x + size, y + 2 * u], [x + 4 * u, y + size], [x, y + 4 * u]] };
  };

  // ---- Juice: particle bursts and floating score pop-ups, animated on their own clock ----
  A.fx = function () {
    var parts = [], pops = [], last = performance.now();
    return {
      burst: function (x, y, color, n, speed) {
        for (var i = 0; i < (n || 14); i++) { var a = Math.random() * Math.PI * 2, v = (speed || 140) * (0.4 + Math.random() * 0.8); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.35, age: 0, color: color, r: 2 + Math.random() * 3 }); }
      },
      pop: function (x, y, text, color) { pops.push({ x: x, y: y, text: text, color: color || '#fff', age: 0 }); },
      clear: function () { parts.length = 0; pops.length = 0; },
      draw: function (ctx) {
        var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
        for (var i = parts.length - 1; i >= 0; i--) {
          var p = parts[i]; p.age += dt; if (p.age > p.life) { parts.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
          ctx.globalAlpha = 1 - p.age / p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (var j = pops.length - 1; j >= 0; j--) {
          var q = pops[j]; q.age += dt; if (q.age > 0.9) { pops.splice(j, 1); continue; }
          ctx.globalAlpha = 1 - q.age / 0.9; ctx.font = '700 ' + Math.round(20 + 8 * Math.min(1, q.age * 6)) + 'px "Space Grotesk", Inter, sans-serif';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(q.text, q.x, q.y - q.age * 46);
          ctx.fillStyle = q.color; ctx.fillText(q.text, q.x, q.y - q.age * 46);
        }
        ctx.globalAlpha = 1;
      }
    };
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
