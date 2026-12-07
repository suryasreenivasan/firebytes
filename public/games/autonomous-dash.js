// Autonomous Dash: The Phoenix drives up an endless BIOBUZZ field. Switch lanes to dodge other robots
// (fast ones, slow heavy ones, ones that swerve between lanes) and barriers, hit ramps to jump hive walls,
// and grab pollen and nectar on the way. Difficulty climbs until 1000 m.
(function () {
  var W = 600, H = 760, LANES = 3, LW = 150, X0 = (W - LANES * LW) / 2, RY = H - 140;
  var MAX_AT = 1000;          // meters: full difficulty from here on
  var PX_PER_M = 40;          // pixels of field per meter
  var fx = Arcade.fx(), tileImg = null;
  function laneX(l) { return X0 + LW * l + LW / 2; }

  // ---------- Drawing ----------
  function makeTile() {
    var s = LW, c = document.createElement('canvas'), k = 2; c.width = c.height = s * k;
    var x = c.getContext('2d'); x.scale(k, k);
    var g = x.createLinearGradient(0, 0, s, s); g.addColorStop(0, '#4c5262'); g.addColorStop(1, '#3a3f4d');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.fillStyle = 'rgba(255,255,255,.035)';
    for (var i = 0; i < 160; i++) x.fillRect((i * 97 % 149), (i * 61 % 151), 2, 2);
    x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(0, 0, s, 2); x.fillRect(0, 0, 2, s);
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, s - 2, s, 2); x.fillRect(s - 2, 0, 2, s);
    return c;
  }
  var bot = Arcade.teamBot;
  function barrier(ctx, x, y, w) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.4)'; Arcade.rr(ctx, x - w / 2 + 4, y - 10, w, 30, 6); ctx.fill();
    var g = ctx.createLinearGradient(0, y - 16, 0, y + 16); g.addColorStop(0, '#eef1f5'); g.addColorStop(1, '#9aa3b1');
    ctx.fillStyle = g; Arcade.rr(ctx, x - w / 2, y - 16, w, 30, 6); ctx.fill();
    ctx.save(); Arcade.rr(ctx, x - w / 2, y - 16, w, 30, 6); ctx.clip();
    ctx.fillStyle = '#ff4b4b'; for (var s = -w / 2 - 30; s < w / 2; s += 30) { ctx.beginPath(); ctx.moveTo(x + s, y + 14); ctx.lineTo(x + s + 15, y + 14); ctx.lineTo(x + s + 30, y - 16); ctx.lineTo(x + s + 15, y - 16); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(x - w / 2 + 6, y - 14, w - 12, 2);
    ctx.restore();
  }
  // A wall across every lane, styled like the HIVE: the only way past is a ramp.
  function hiveWall(ctx, y, t) {
    var x = X0, w = LW * LANES, h = 46;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x + 6, y - h / 2 + 10, w, h);
    var g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, '#3a3f4b'); g.addColorStop(1, '#1d2027');
    ctx.fillStyle = g; ctx.fillRect(x, y - h / 2, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y - h / 2, w, h); ctx.clip();
    ctx.strokeStyle = 'rgba(255,200,60,.35)'; ctx.lineWidth = 1.5;
    var hs = 9;
    for (var col = 0; col * hs * 1.5 < w + hs; col++) for (var row = -1; row < 4; row++) {
      var cx = x + col * hs * 1.5, cy = y - h / 2 + row * hs * 1.73 + (col % 2 ? hs * 0.87 : 0);
      ctx.beginPath(); for (var k = 0; k < 6; k++) { var a = k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * hs, cy + Math.sin(a) * hs); } ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
    var p = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.shadowBlur = 14; ctx.lineWidth = 4;
    ctx.shadowColor = ctx.strokeStyle = 'rgba(255,75,75,' + (0.6 + 0.4 * p) + ')'; ctx.beginPath(); ctx.moveTo(x, y - h / 2); ctx.lineTo(x + w / 2, y - h / 2); ctx.stroke();
    ctx.shadowColor = ctx.strokeStyle = 'rgba(75,155,255,' + (0.6 + 0.4 * p) + ')'; ctx.beginPath(); ctx.moveTo(x + w / 2, y - h / 2); ctx.lineTo(x + w, y - h / 2); ctx.stroke();
    ctx.restore();
  }
  function ramp(ctx, x, y, t) {
    var w = 116, h = 120;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
    var g = ctx.createLinearGradient(0, h / 2, 0, -h / 2); g.addColorStop(0, '#2a2d34'); g.addColorStop(1, '#5b616e');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w / 2, h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(w / 2 - 6, -h / 2); ctx.lineTo(-w / 2 + 6, -h / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffcc00'; ctx.fillRect(-w / 2 + 6, -h / 2, w - 12, 7);
    for (var i = 0; i < 3; i++) {
      var cy = h / 2 - 22 - i * 30, a = 0.35 + 0.65 * Math.max(0, Math.sin(t * 8 - i * 1.2));
      ctx.strokeStyle = 'rgba(255,204,0,' + a + ')'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-24, cy + 10); ctx.lineTo(0, cy - 8); ctx.lineTo(24, cy + 10); ctx.stroke();
    }
    ctx.restore();
  }
  function warning(ctx, x, t) {
    var a = 0.5 + 0.5 * Math.sin(t * 18);
    ctx.save(); ctx.translate(x, 34);
    ctx.fillStyle = 'rgba(255,75,75,' + (0.35 + 0.5 * a) + ')';
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(22, 18); ctx.lineTo(-22, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 22px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 5);
    ctx.restore();
  }

  // ---------- Spawning ----------
  var NUMS = ['1107', '4466', '9779', '16236', '23014', '11115', '7477', '25000', '18438', '6981'];
  function teamColor() { return Math.random() < 0.5 ? 'red' : 'blue'; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Lanes that something slow or swerving still covers above the robot.
  function busyLanes(d) {
    var busy = {};
    d.things.forEach(function (o) {
      if (o.y > RY + 40 || o.y < -400) return;
      if (o.type === 'bot' && o.kind === 'slow') busy[o.lane] = 1;
      if (o.type === 'bot' && o.kind === 'swerve') { busy[o.lane] = 1; busy[o.lane2] = 1; }
    });
    return busy;
  }
  function addBot(d, lane, kind, y) {
    var o = { type: 'bot', kind: kind, lane: lane, x: laneX(lane), y: y, color: teamColor(), num: Arcade.pick(NUMS), face: Math.PI, vy: 0 };
    if (kind === 'normal') o.vy = 40 + 60 * d.k;
    if (kind === 'fast') { o.vy = 320 + 220 * d.k; o.warn = true; }
    if (kind === 'slow') { o.vy = -d.speed * 0.45; o.face = 0; }
    if (kind === 'swerve') { o.vy = 30; o.lane2 = lane === 0 ? 1 : lane === 2 ? 1 : (Math.random() < 0.5 ? 0 : 2); o.phase = Math.random() * 6; }
    d.things.push(o); return o;
  }
  function addPollenLine(d, lane, y, n, nectarChance) {
    for (var i = 0; i < n; i++) d.things.push({ type: Math.random() < (nectarChance || 0) ? 'nectar' : 'pollen', color: teamColor(), lane: lane, y: y - i * 56 });
  }
  function spawn(d) {
    var k = d.k, busy = busyLanes(d), open = [0, 1, 2].filter(function (l) { return !busy[l]; });
    var y0 = -90, r = Math.random();
    if (open.length === 0) { d.gap = 160; return; }
    // Hive wall with a ramp: needs every lane clear, appears from 150 m on.
    if (d.dist > 150 && open.length === 3 && r < 0.12 + 0.06 * k) {
      var rl = Math.floor(Math.random() * 3);
      d.things.push({ type: 'ramp', lane: rl, y: y0 });
      d.things.push({ type: 'wall', y: y0 - 170 });
      addPollenLine(d, rl, y0 - 140, 4, 0.25);
      d.gap = 420; return;
    }
    // Fast robot screaming down one lane (warning shown first), pollen in another.
    if (d.dist > 60 && r < 0.34) {
      var fl = Arcade.pick(open); addBot(d, fl, 'fast', y0 - 420);
      var others = [0, 1, 2].filter(function (l) { return l !== fl; });
      addPollenLine(d, Arcade.pick(others), y0, 3, 0.08);
      d.gap = 250; return;
    }
    // Slow heavy robot you have to get around, with pollen beside it.
    if (d.dist > 40 && r < 0.48 && open.length >= 2) {
      var sl = Arcade.pick(open); addBot(d, sl, 'slow', y0);
      var rest = open.filter(function (l) { return l !== sl; });
      addPollenLine(d, Arcade.pick(rest), y0 - 40, 4, 0.1);
      d.gap = 300; return;
    }
    // Swerving robot covering two lanes.
    if (d.dist > 100 && r < 0.62 && open.length === 3) {
      var sw = addBot(d, Arcade.pick([0, 1, 2]), 'swerve', y0);
      var free = [0, 1, 2].filter(function (l) { return l !== sw.lane && l !== sw.lane2; });
      if (free.length) addPollenLine(d, free[0], y0 - 30, 3, 0.12);
      d.gap = 300; return;
    }
    // A row of defenders and barriers, always leaving a lane open.
    var lanes = shuffle(open.slice()), blocks = Math.min(lanes.length - 1, Math.random() < 0.2 + 0.5 * k ? 2 : 1);
    if (blocks < 1) { addPollenLine(d, lanes[0], y0, 3, 0.1); d.gap = 200; return; }
    for (var b = 0; b < blocks; b++) {
      if (Math.random() < 0.55) addBot(d, lanes[b], 'normal', y0);
      else d.things.push({ type: 'barrier', lane: lanes[b], y: y0 });
    }
    if (Math.random() < 0.85) addPollenLine(d, lanes[blocks], y0 - 20, Math.random() < 0.5 ? 1 : 3, 0.12);
    d.gap = 330 - 120 * k;
  }

  // ---------- Game ----------
  function hitBox(o) {
    if (o.type === 'bot') return o.kind === 'slow' ? [62, 48] : [44, 38];
    if (o.type === 'barrier') return [62, 16];
    if (o.type === 'wall') return [W, 22];
    return [34, 34];
  }
  function banner(d, text, color) { d.banner = { text: text, color: color || '#ffb020', t: 0 }; }

  Arcade.game({
    key: 'autonomous-dash', width: W, height: H,
    title: 'Autonomous Dash', intro: 'Drive The Phoenix up the field. Switch lanes with the arrow keys or by swiping. Watch for fast robots (a red ! warns you), slow heavy robots, robots that swerve between lanes, and hive walls you can only clear by hitting the ramp. Nectar gives you a shield. Chain pollen for a combo. Max difficulty at 1000 m.',
    start: function (g) {
      g.data = { lane: 1, x: laneX(1), vx: 0, things: [], gap: 200, scrolled: 0, speed: 300, dist: 0, pts: 0, k: 0, air: 0, shield: false, inv: 0, streak: 0, mult: 1, next: 250, banner: null, crash: 0, tilt: 0 };
      fx.clear();
      banner(g.data, 'GO!', '#3ddc6b');
    },
    update: function (g, dt) {
      var d = g.data;
      d.k = Math.min(1, d.dist / MAX_AT);
      d.speed = 300 + 460 * d.k;
      var move = d.speed * dt;
      d.dist += move / PX_PER_M;
      // Lane changes glide on a damped spring and the robot leans into the turn.
      var tx = laneX(d.lane), sdt = Math.min(dt, 1 / 30);
      d.vx += ((tx - d.x) * 95 - d.vx * 17) * sdt; d.x += d.vx * sdt;
      var lean = Math.max(-0.32, Math.min(0.32, d.vx * 0.0011)); d.tilt += (lean - d.tilt) * Math.min(1, dt * 10);
      d.air = Math.max(0, d.air - dt); d.inv = Math.max(0, d.inv - dt);
      if (d.banner) { d.banner.t += dt; if (d.banner.t > 1.4) d.banner = null; }
      if (d.dist >= d.next) {
        if (d.next >= MAX_AT && !d.maxed) { d.maxed = true; banner(d, 'MAX DIFFICULTY!', '#ff5a1f'); }
        else if (d.next < MAX_AT) banner(d, d.next + ' m', '#ffb020');
        d.next += 250;
      }
      d.scrolled += move;
      if (d.scrolled >= d.gap) { d.scrolled = 0; spawn(d); }

      d.things.forEach(function (o) {
        o.y += move + (o.vy || 0) * dt;
        if (o.type === 'bot' && o.kind === 'slow') o.vy = -d.speed * 0.45;
        if (o.type === 'bot' && o.kind === 'swerve') { o.phase += dt * (2.2 + 1.2 * d.k); var m = (laneX(o.lane) + laneX(o.lane2)) / 2, half = (laneX(o.lane2) - laneX(o.lane)) / 2; o.x = m - half * Math.cos(o.phase); }
        if (o.warn && o.y > -40) o.warn = false;
      });
      var px = d.x;
      for (var i = 0; i < d.things.length; i++) {
        var o = d.things[i]; if (o.got) continue;
        var ox = o.type === 'wall' ? W / 2 : (o.x != null ? o.x : laneX(o.lane)), box = hitBox(o);
        var dx = Math.abs(ox - px), dy = Math.abs(o.y - RY);
        if (o.type === 'bot' && !o.passed && o.y > RY) {
          o.passed = true;
          if (dx < LW * 1.15 && dx > box[0] + 28 && !d.air) { d.pts += 2; fx.pop(px + (ox > px ? 60 : -60), RY - 30, 'CLOSE CALL +2', '#38bdf8'); }
        }
        if (o.type === 'pollen' || o.type === 'nectar') {
          if (!o.missed && o.y > RY + 50) { o.missed = true; if (o.type === 'pollen' && d.streak) { d.streak = 0; d.mult = 1; } }
          if (dx < 52 && dy < 46) {
            o.got = true;
            if (o.type === 'pollen') {
              d.streak++; d.mult = Math.min(5, 1 + Math.floor(d.streak / 5)); d.pts += d.mult;
              fx.burst(ox, o.y, '#ffd83a', 10, 140); fx.pop(ox, o.y - 20, '+' + d.mult, '#ffe066');
            } else {
              d.pts += 5; d.shield = true; var c = o.color === 'blue' ? '#4b9bff' : '#ff4b4b';
              fx.burst(ox, o.y, c, 22, 200); fx.pop(ox, o.y - 20, '+5 SHIELD', c);
            }
          }
          continue;
        }
        if (o.type === 'ramp') {
          if (!o.used && dx < 50 && dy < 50 && !d.air) { o.used = true; d.air = 1.15; d.airMax = 1.15; fx.pop(px, RY - 70, 'AIRTIME! +3', '#ffcc00'); d.pts += 3; }
          continue;
        }
        if (d.air > 0.08 || d.inv > 0) continue;
        if (dx < box[0] + 26 && dy < box[1] + 34) {
          if (d.shield) {
            d.shield = false; d.inv = 1; o.got = true;
            fx.burst(ox, o.y, '#9be7ff', 30, 260); fx.pop(px, RY - 60, 'SHIELD SAVED YOU', '#9be7ff');
            continue;
          }
          d.crash = performance.now(); fx.burst(px, RY - 20, '#ffb020', 34, 300);
          var why = o.type === 'wall' ? 'Hit the hive wall! Use the ramp.' : o.type === 'barrier' ? 'Ran into a barrier!' : o.kind === 'fast' ? 'Hit by a speeding robot!' : o.kind === 'slow' ? 'Rear-ended a slow robot!' : o.kind === 'swerve' ? 'Sideswiped by a swerving robot!' : 'Pinned by a defender!';
          return g.end(why, 'You drove ' + Math.floor(d.dist) + ' meters and scored ' + g.score + ' points.');
        }
      }
      d.things = d.things.filter(function (o) { return o.y < H + 140 && !o.got; });
      g.setScore(Math.floor(d.dist / 10) + d.pts);
    },
    draw: function (g, ctx) {
      var d = g.data, now = performance.now(), t = now / 1000;
      if (!tileImg) tileImg = makeTile();
      ctx.save();
      if (d.crash && now - d.crash < 400) { var sk = 1 - (now - d.crash) / 400; ctx.translate((Math.random() - 0.5) * 16 * sk, (Math.random() - 0.5) * 16 * sk); }
      var scroll = (d.dist || 0) * PX_PER_M, off = scroll % LW;
      ctx.fillStyle = '#080a10'; ctx.fillRect(-20, -20, W + 40, H + 40);
      var lg = ctx.createLinearGradient(0, 0, X0, 0); lg.addColorStop(0, 'rgba(255,75,75,.22)'); lg.addColorStop(1, 'rgba(255,75,75,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, X0, H);
      var rg = ctx.createLinearGradient(W, 0, W - X0, 0); rg.addColorStop(0, 'rgba(75,155,255,.22)'); rg.addColorStop(1, 'rgba(75,155,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(W - X0, 0, X0, H);
      for (var y = off - LW; y < H; y += LW) for (var l = 0; l < LANES; l++) ctx.drawImage(tileImg, X0 + l * LW, y, LW, LW);
      var vg = ctx.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(0,0,0,.45)'); vg.addColorStop(0.25, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.15)');
      ctx.fillStyle = vg; ctx.fillRect(X0, 0, LW * LANES, H);
      ctx.setLineDash([26, 22]); ctx.lineDashOffset = -(scroll % 48); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3;
      for (var ln = 1; ln < LANES; ln++) { ctx.beginPath(); ctx.moveTo(X0 + LW * ln, 0); ctx.lineTo(X0 + LW * ln, H); ctx.stroke(); }
      ctx.setLineDash([]);
      var wgr = ctx.createLinearGradient(X0 - 14, 0, X0, 0); wgr.addColorStop(0, '#9aa3b1'); wgr.addColorStop(1, '#e3e7ee');
      ctx.fillStyle = wgr; ctx.fillRect(X0 - 14, 0, 14, H);
      var wgr2 = ctx.createLinearGradient(X0 + LW * LANES, 0, X0 + LW * LANES + 14, 0); wgr2.addColorStop(0, '#e3e7ee'); wgr2.addColorStop(1, '#9aa3b1');
      ctx.fillStyle = wgr2; ctx.fillRect(X0 + LW * LANES, 0, 14, H);
      var foff = scroll % 520;
      for (var fy = foff - 520; fy < H + 60; fy += 520) { Arcade.flower(ctx, X0 - 7, fy + 120, 24, t); Arcade.flower(ctx, X0 + LW * LANES + 7, fy + 380, 24, t); }
      if (d.k > 0.25 && g.running) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.05 + 0.12 * d.k) + ')'; ctx.lineWidth = 2;
        for (var s = 0; s < 10; s++) { var sx = X0 + ((s * 137 + Math.floor(t * 30) * 53) % (LW * LANES)), sy = ((s * 211 + t * d.speed * 2) % (H + 200)) - 100; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 60 + 80 * d.k); ctx.stroke(); }
      }
      var things = d.things || [];
      things.forEach(function (o) { if (o.type === 'ramp') ramp(ctx, laneX(o.lane), o.y, t); });
      things.forEach(function (o) {
        if (o.type === 'wall') hiveWall(ctx, o.y, t);
        else if (o.type === 'barrier') barrier(ctx, laneX(o.lane), o.y, 124);
      });
      things.forEach(function (o) {
        if (o.type === 'pollen') Arcade.pollen(ctx, laneX(o.lane), o.y + Math.sin(t * 5 + o.y * 0.02) * 3, 17, true, t * 2);
        else if (o.type === 'nectar') Arcade.nectar(ctx, laneX(o.lane), o.y + Math.sin(t * 5) * 3, 20, o.color, t * 2);
      });
      things.forEach(function (o) {
        if (o.type !== 'bot') return;
        if (o.warn) { warning(ctx, laneX(o.lane), t); return; }
        bot(ctx, o.x != null ? o.x : laneX(o.lane), o.y, o, t);
      });
      var px = d.x || laneX(1), lift = 0;
      if (d.air) { var p = 1 - d.air / (d.airMax || 1); lift = Math.sin(Math.PI * p); }
      if (lift) { ctx.fillStyle = 'rgba(0,0,0,' + (0.35 - 0.15 * lift) + ')'; ctx.beginPath(); ctx.ellipse(px + 14 * lift, RY + 26 * lift, 44, 40, 0, 0, Math.PI * 2); ctx.fill(); }
      if (d.inv && Math.sin(now / 50) > 0) ctx.globalAlpha = 0.45;
      Arcade.phoenix(ctx, px, RY - 18 * lift, 88 * (1 + 0.32 * lift), d.tilt || 0, g.time);
      ctx.globalAlpha = 1;
      if (d.shield) {
        ctx.save(); ctx.shadowColor = '#4b9bff'; ctx.shadowBlur = 18; ctx.strokeStyle = 'rgba(155,231,255,' + (0.55 + 0.3 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, RY - 18 * lift, 66 * (1 + 0.3 * lift), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      ctx.restore();
      fx.draw(ctx);
      if (d.banner) {
        var bt = d.banner.t, a = bt < 0.15 ? bt / 0.15 : bt > 1.1 ? Math.max(0, (1.4 - bt) / 0.3) : 1, sc = 1 + 0.25 * Math.max(0, 1 - bt * 5);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.36); ctx.scale(sc, sc);
        ctx.font = '800 54px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(d.banner.text, 0, 0);
        ctx.fillStyle = d.banner.color; ctx.fillText(d.banner.text, 0, 0);
        ctx.restore();
      }
      if (d.dist != null) {
        var k = d.k;
        ctx.fillStyle = 'rgba(7,8,12,.78)'; Arcade.rr(ctx, 14, 14, 206, 58, 12); ctx.fill();
        ctx.fillStyle = '#e9edf6'; ctx.font = '700 20px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(Math.floor(d.dist) + ' m', 28, 36);
        ctx.fillStyle = k >= 1 ? '#ff5a1f' : '#98a2b8'; ctx.font = '600 12px Inter,sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(k >= 1 ? 'MAX DIFFICULTY' : 'Difficulty', 206, 36);
        ctx.fillStyle = '#2a2f3a'; Arcade.rr(ctx, 28, 54, 178, 7, 3.5); ctx.fill();
        var bar = ctx.createLinearGradient(28, 0, 206, 0); bar.addColorStop(0, '#ffb020'); bar.addColorStop(1, '#ff5a1f');
        ctx.fillStyle = bar; Arcade.rr(ctx, 28, 54, Math.max(7, 178 * k), 7, 3.5); ctx.fill();
        if (d.mult > 1 || d.shield) {
          ctx.fillStyle = 'rgba(7,8,12,.78)'; Arcade.rr(ctx, W - 154, 14, 140, 40, 12); ctx.fill();
          ctx.textAlign = 'center'; ctx.font = '700 15px "Space Grotesk", Inter, sans-serif';
          var label = (d.mult > 1 ? 'COMBO x' + d.mult : '') + (d.mult > 1 && d.shield ? ' · ' : '') + (d.shield ? 'SHIELD' : '');
          ctx.fillStyle = d.mult > 1 ? '#ffe066' : '#9be7ff'; ctx.fillText(label, W - 84, 35);
        }
      }
    },
    keyDown: function (g, k) {
      if (k === 'left') g.data.lane = Math.max(0, g.data.lane - 1);
      if (k === 'right') g.data.lane = Math.min(LANES - 1, g.data.lane + 1);
    },
    swipe: function (g, dir) { this.keyDown(g, dir); },
    tap: function (g, x) { this.keyDown(g, x < g.data.x ? 'left' : 'right'); }
  });
})();
