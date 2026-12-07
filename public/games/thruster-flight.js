// Thruster Flight: fire The Phoenix's thrusters to fly through gaps between field towers in a competition arena.
// Grab pollen in the gaps for bonus points, nectar for a shield. Towers start moving once you get going.
(function () {
  var W = 900, H = 560, GROUND = H - 44, PW = 84, RX = 220;
  var fx = Arcade.fx(), far = null, flames = [];

  // ---------- Background: arena lights, crowd and the field wall ----------
  function makeFar() {
    var c = document.createElement('canvas'), k = 2, w = W * 2; c.width = w * k; c.height = H * k;
    var x = c.getContext('2d'); x.scale(k, k);
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05070d'); g.addColorStop(0.55, '#0e1424'); g.addColorStop(1, '#151c2e');
    x.fillStyle = g; x.fillRect(0, 0, w, H);
    // Crowd in the stands: rows of little heads with phone lights here and there
    for (var row = 0; row < 7; row++) {
      var y = 150 + row * 26, shade = 18 + row * 4;
      x.fillStyle = 'rgb(' + shade + ',' + (shade + 4) + ',' + (shade + 14) + ')'; x.fillRect(0, y + 10, w, 26);
      for (var i = 0; i < w / 16; i++) {
        var hx = i * 16 + ((row * 7 + i * 13) % 9), hue = ['#2a3350', '#3a2a40', '#283a3a', '#33303f'][(i + row) % 4];
        x.fillStyle = hue; x.beginPath(); x.arc(hx, y + 8 + ((i * 7) % 4), 6, 0, Math.PI * 2); x.fill();
        if ((i * 31 + row * 17) % 47 === 0) { x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(hx - 1.5, y - 2, 3, 5); }
      }
    }
    // Banners with alliance colors hanging over the stands
    for (var b = 0; b < 6; b++) {
      x.fillStyle = b % 2 ? 'rgba(75,155,255,.55)' : 'rgba(255,75,75,.55)';
      x.fillRect(80 + b * 300, 92, 120, 34);
      x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '700 14px "Space Grotesk", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(['GO FIREBYTES', 'TEAM 32734', 'BUILD. CODE. FLY.', 'PHOENIX', 'GP ALL DAY', 'SEND IT'][b], 140 + b * 300, 109);
    }
    // Light rig along the top
    x.fillStyle = '#1b2030'; x.fillRect(0, 26, w, 10);
    for (var l = 0; l < w; l += 150) {
      x.fillStyle = '#2b3245'; x.fillRect(l + 60, 30, 30, 14);
      var cone = x.createLinearGradient(0, 44, 0, 300); cone.addColorStop(0, 'rgba(255,240,200,.18)'); cone.addColorStop(1, 'rgba(255,240,200,0)');
      x.fillStyle = cone; x.beginPath(); x.moveTo(l + 64, 44); x.lineTo(l + 86, 44); x.lineTo(l + 140, 300); x.lineTo(l + 10, 300); x.closePath(); x.fill();
      x.fillStyle = '#fff6d8'; x.beginPath(); x.arc(l + 75, 44, 5, 0, Math.PI * 2); x.fill();
    }
    return c;
  }
  function drawWall(ctx, off) {
    // Field perimeter: polycarbonate panels with aluminum posts and alliance-colored strips
    var y = GROUND - 120;
    ctx.fillStyle = 'rgba(160,190,220,.07)'; ctx.fillRect(0, y, W, 120);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(0, y, W, 3);
    for (var x = -(off % 180); x < W; x += 180) {
      var g = ctx.createLinearGradient(x, 0, x + 10, 0); g.addColorStop(0, '#cfd5de'); g.addColorStop(1, '#7d8696');
      ctx.fillStyle = g; ctx.fillRect(x, y - 6, 10, 126);
      ctx.fillStyle = (Math.floor((x + off) / 180) % 2) ? 'rgba(75,155,255,.5)' : 'rgba(255,75,75,.5)';
      ctx.fillRect(x + 10, y + 100, 170, 6);
    }
  }
  function drawGround(ctx, off) {
    var g = ctx.createLinearGradient(0, GROUND, 0, H); g.addColorStop(0, '#4c5262'); g.addColorStop(1, '#2a2e38');
    ctx.fillStyle = g; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, GROUND, W, 2);
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    for (var x = -(off % 96); x < W; x += 96) ctx.fillRect(x, GROUND, 2, H - GROUND);
  }

  // ---------- Field towers ----------
  function tower(ctx, x, y, h, top, t) {
    if (h <= 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + 8, y, PW, h);
    // Two aluminum rails with cross bracing
    [x, x + PW - 14].forEach(function (rx) {
      var g = ctx.createLinearGradient(rx, 0, rx + 14, 0); g.addColorStop(0, '#eef1f5'); g.addColorStop(0.5, '#a3abb8'); g.addColorStop(1, '#6d7584');
      ctx.fillStyle = g; ctx.fillRect(rx, y, 14, h);
      ctx.fillStyle = 'rgba(30,34,42,.6)';
      for (var hy = y + 8; hy < y + h - 4; hy += 14) { ctx.beginPath(); ctx.arc(rx + 7, hy, 2.2, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.save(); ctx.beginPath(); ctx.rect(x + 14, y, PW - 28, h); ctx.clip();
    ctx.fillStyle = 'rgba(20,24,32,.55)'; ctx.fillRect(x + 14, y, PW - 28, h);
    ctx.strokeStyle = '#8f98a7'; ctx.lineWidth = 5;
    for (var by = y - 60; by < y + h; by += 60) { ctx.beginPath(); ctx.moveTo(x + 14, by); ctx.lineTo(x + PW - 14, by + 60); ctx.moveTo(x + PW - 14, by); ctx.lineTo(x + 14, by + 60); ctx.stroke(); }
    ctx.restore();
    // Hazard cap facing the gap, with a blinking beacon
    var cy = top ? y + h - 18 : y;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 6, cy, PW + 12, 18); ctx.clip();
    ctx.fillStyle = '#16181d'; ctx.fillRect(x - 6, cy, PW + 12, 18);
    ctx.fillStyle = '#ffcc00'; for (var sx = x - 30; sx < x + PW + 12; sx += 20) { ctx.beginPath(); ctx.moveTo(sx, cy + 18); ctx.lineTo(sx + 10, cy + 18); ctx.lineTo(sx + 22, cy); ctx.lineTo(sx + 12, cy); ctx.fill(); }
    ctx.restore();
    var on = Math.sin(t * 6 + x * 0.05) > 0.2;
    ctx.fillStyle = on ? '#ff3b3b' : '#5a1414';
    if (on) { ctx.shadowColor = '#ff3b3b'; ctx.shadowBlur = 16; }
    ctx.beginPath(); ctx.arc(x + PW / 2, top ? cy + 24 : cy - 6, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- The Phoenix, side view, with thrusters ----------
  function phoenixSide(ctx, x, y, tilt, thrust, t, shield) {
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
    ctx.fillStyle = fg2; Arcade.rr(ctx, -w / 2, -2, w, 14, 3); ctx.fill();
    ctx.fillStyle = 'rgba(30,34,42,.55)'; for (var hx = -w / 2 + 6; hx < w / 2 - 3; hx += 8) { ctx.beginPath(); ctx.arc(hx, 5, 1.6, 0, Math.PI * 2); ctx.fill(); }
    // Black intake roller at the front (right), white printed transfer, black shooter box at the back
    ctx.fillStyle = '#0d0e11'; ctx.beginPath(); ctx.arc(w / 2 - 2, 4, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2f36'; for (var k = 0; k < 6; k++) { var a2 = k * Math.PI / 3 + t * 12; ctx.beginPath(); ctx.arc(w / 2 - 2 + Math.cos(a2) * 8, 4 + Math.sin(a2) * 8, 2.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#e9e5dc'; Arcade.rr(ctx, -4, -16, 26, 16, 4); ctx.fill();
    ctx.fillStyle = '#0d0e11'; Arcade.rr(ctx, -w / 2 + 4, -26, 30, 26, 5); ctx.fill();
    Arcade.pollen(ctx, -w / 2 + 19, -14, 7);
    ctx.fillStyle = '#f2c21b'; Arcade.rr(ctx, 24, -12, 10, 12, 2); ctx.fill();
    ctx.fillStyle = '#3ddc6b'; ctx.beginPath(); ctx.arc(10, -20, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (shield) {
      ctx.save(); ctx.shadowColor = '#4b9bff'; ctx.shadowBlur = 18; ctx.strokeStyle = 'rgba(155,231,255,' + (0.55 + 0.3 * Math.sin(t * 6)) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 62, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
  }
  function puff(x, y, tilt) {
    for (var i = 0; i < 6; i++) flames.push({ x: x + Arcade.rand(-24, 24), y: y + 28, vx: -Arcade.rand(80, 160), vy: Arcade.rand(120, 260), life: Arcade.rand(0.3, 0.55), age: 0, r: Arcade.rand(3, 7) });
  }
  function banner(d, text, color) { d.banner = { text: text, color: color || '#ffb020', t: 0 }; }

  Arcade.game({
    key: 'thruster-flight', width: W, height: H,
    title: 'Thruster Flight', intro: 'Tap, click or hit Space to fire the thrusters. Fly through the gaps, grab pollen, and don\'t touch the towers or the floor.',
    idle: function (g) { g.data = {}; },
    start: function (g) {
      g.data = { y: H / 2 - 40, v: -200, towers: [], t: 0.4, thrust: 1, speed: 230, dist: 0, cleared: 0, pts: 0, shield: false, inv: 0, crash: 0, banner: null, next: 10 };
      fx.clear(); flames = [];
      banner(g.data, 'LIFTOFF!', '#3ddc6b');
    },
    update: function (g, dt) {
      var d = g.data;
      d.v = Math.min(720, d.v + 1300 * dt); d.y += d.v * dt; d.thrust = Math.max(0, d.thrust - dt * 3.2); d.inv = Math.max(0, d.inv - dt);
      if (d.banner) { d.banner.t += dt; if (d.banner.t > 1.4) d.banner = null; }
      var lvl = d.cleared;
      d.speed = 230 + Math.min(170, lvl * 5);
      d.dist += d.speed * dt;
      d.t -= dt;
      if (d.t <= 0) {
        d.t = Math.max(1.05, 1.6 - lvl * 0.02);
        var gap = Math.max(150, 200 - lvl * 1.6), mid = Arcade.rand(90 + gap / 2, GROUND - 40 - gap / 2);
        var moving = lvl >= 8 && Math.random() < Math.min(0.65, 0.25 + lvl * 0.015);
        var tw = { x: W + 20, mid: mid, base: mid, gap: gap, done: false, move: moving ? Arcade.rand(40, 70) : 0, phase: Math.random() * 6, spd: Arcade.rand(1.4, 2.2) };
        // Keep moving towers inside the field
        tw.move = Math.min(tw.move, mid - gap / 2 - 70, GROUND - 30 - gap / 2 - mid); if (tw.move < 0) tw.move = 0;
        tw.item = Math.random() < 0.12 ? 'nectar' : Math.random() < 0.75 ? 'pollen' : null;
        d.towers.push(tw);
      }
      d.towers.forEach(function (p) {
        p.x -= d.speed * dt;
        if (p.move) { p.phase += dt * p.spd; p.mid = p.base + Math.sin(p.phase) * p.move; }
        if (!p.done && p.x + PW < RX - 30) {
          p.done = true; d.cleared++; d.pts++;
          if (d.cleared >= d.next) { banner(d, d.cleared + ' TOWERS!', '#ffb020'); d.next = d.next < 25 ? 25 : d.next + 25; }
          if (d.cleared === 8) fx.pop(W / 2, 120, 'TOWERS ARE MOVING NOW', '#ff7a3d');
        }
        if (p.item && !p.gotItem) {
          var ix = p.x + PW / 2, iy = p.mid;
          if (Math.abs(ix - RX) < 34 && Math.abs(iy - d.y) < 34) {
            p.gotItem = true;
            if (p.item === 'pollen') { d.pts += 2; fx.burst(ix, iy, '#ffd83a', 12, 160); fx.pop(ix, iy - 24, '+2', '#ffe066'); }
            else { d.pts += 3; d.shield = true; fx.burst(ix, iy, '#4b9bff', 20, 200); fx.pop(ix, iy - 24, '+3 SHIELD', '#4b9bff'); }
          }
        }
      });
      d.towers = d.towers.filter(function (p) { return p.x > -PW - 30; });
      g.setScore(d.pts);
      var crash = function (title) {
        d.crash = performance.now(); fx.burst(RX, d.y, '#ffb020', 34, 300); fx.burst(RX, d.y, '#9aa3b1', 14, 200);
        g.end(title, 'You cleared ' + d.cleared + ' towers and scored ' + g.score + ' points.');
      };
      if (d.y + 30 > GROUND) return crash('Crash landing!');
      if (d.y < 18) { d.y = 18; d.v = Math.max(0, d.v); }
      if (d.inv) return;
      for (var i = 0; i < d.towers.length; i++) {
        var p = d.towers[i], top = p.mid - p.gap / 2, bot = p.mid + p.gap / 2;
        if (RX + 34 > p.x && RX - 34 < p.x + PW && (d.y - 24 < top || d.y + 26 > bot)) {
          if (d.shield) { d.shield = false; d.inv = 1.1; fx.burst(RX, d.y, '#9be7ff', 26, 240); fx.pop(RX, d.y - 50, 'SHIELD SAVED YOU', '#9be7ff'); return; }
          return crash('Clipped a tower!');
        }
      }
    },
    draw: function (g, ctx) {
      var d = g.data || {}, now = performance.now(), t = now / 1000;
      if (!far) far = makeFar();
      var dist = d.dist != null ? d.dist : t * 120;
      ctx.save();
      if (d.crash && now - d.crash < 400) { var sk = 1 - (now - d.crash) / 400; ctx.translate((Math.random() - 0.5) * 16 * sk, (Math.random() - 0.5) * 16 * sk); }
      // The backdrop is 2W wide and loops: draw what's left of it, then wrap around to its start.
      var fo = (dist * 0.12) % (W * 2), first = Math.min(W, W * 2 - fo);
      ctx.drawImage(far, fo * 2, 0, first * 2, H * 2, 0, 0, first, H);
      if (first < W) ctx.drawImage(far, 0, 0, (W - first) * 2, H * 2, first, 0, W - first, H);
      drawWall(ctx, dist * 0.5);
      (d.towers || []).forEach(function (p) {
        tower(ctx, p.x, -10, p.mid - p.gap / 2 + 10, true, t);
        tower(ctx, p.x, p.mid + p.gap / 2, GROUND - p.mid - p.gap / 2, false, t);
        if (p.item && !p.gotItem) {
          var bob = Math.sin(t * 4 + p.x * 0.02) * 4;
          if (p.item === 'pollen') Arcade.pollen(ctx, p.x + PW / 2, p.mid + bob, 15, true, t * 2);
          else Arcade.nectar(ctx, p.x + PW / 2, p.mid + bob, 17, 'blue', t * 2);
        }
      });
      drawGround(ctx, dist);
      // Exhaust particles
      var fdt = 1 / 60;
      for (var i = flames.length - 1; i >= 0; i--) {
        var f = flames[i]; f.age += fdt; if (f.age > f.life) { flames.splice(i, 1); continue; }
        f.x += f.vx * fdt; f.y += f.vy * fdt;
        var a = 1 - f.age / f.life;
        ctx.fillStyle = 'rgba(' + (f.age < 0.12 ? '255,220,140' : '160,170,190') + ',' + a * 0.7 + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + f.age * 3), 0, Math.PI * 2); ctx.fill();
      }
      var y = d.y != null ? d.y : H / 2 - 30 + Math.sin(t * 2.5) * 12;
      var tilt = d.v != null ? Math.max(-0.4, Math.min(0.55, d.v / 1000)) : -0.05;
      if (d.inv && Math.sin(now / 50) > 0) ctx.globalAlpha = 0.45;
      phoenixSide(ctx, RX, y, tilt, g.running ? d.thrust : 0.5 + 0.2 * Math.sin(t * 8), t, d.shield);
      ctx.globalAlpha = 1;
      ctx.restore();
      fx.draw(ctx);
      if (d.banner) {
        var bt = d.banner.t, al = bt < 0.15 ? bt / 0.15 : bt > 1.1 ? Math.max(0, (1.4 - bt) / 0.3) : 1, sc = 1 + 0.25 * Math.max(0, 1 - bt * 5);
        ctx.save(); ctx.globalAlpha = al; ctx.translate(W / 2, H * 0.32); ctx.scale(sc, sc);
        ctx.font = '800 54px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(d.banner.text, 0, 0);
        ctx.fillStyle = d.banner.color; ctx.fillText(d.banner.text, 0, 0);
        ctx.restore();
      }
      if (d.cleared != null) {
        ctx.fillStyle = 'rgba(7,8,12,.75)'; Arcade.rr(ctx, 14, 14, 150, 40, 12); ctx.fill();
        ctx.fillStyle = '#e9edf6'; ctx.font = '700 17px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(d.cleared + ' towers', 28, 35);
        if (d.shield) { ctx.fillStyle = 'rgba(7,8,12,.75)'; Arcade.rr(ctx, 172, 14, 92, 40, 12); ctx.fill(); ctx.fillStyle = '#9be7ff'; ctx.textAlign = 'center'; ctx.fillText('SHIELD', 218, 35); }
      }
    },
    keyDown: function (g, k, repeat) { if ((k === 'action' || k === 'up') && !repeat) this.press(g); },
    press: function (g) { var d = g.data; d.v = -440; d.thrust = 1; puff(RX, d.y, 0); }
  });
})();
