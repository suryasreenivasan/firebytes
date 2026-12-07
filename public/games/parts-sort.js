// Parts Sort: parts ride down the conveyor in the pit. Send each one to the right crate before it falls off:
// Hardware (left), Electronics (middle) or 3D prints (right). Golden parts are worth 5. Rush waves speed everything up.
(function () {
  var W = 900, H = 560, BIN_Y = 420, BELT_W = 150, BELT_END = BIN_Y - 46;
  var BINS = [
    { kind: 'hardware', name: 'Hardware', key: '←', color: '#b9c0cc', glow: '185,192,204' },
    { kind: 'electronics', name: 'Electronics', key: '↓', color: '#38bdf8', glow: '56,189,248' },
    { kind: 'printed', name: '3D prints', key: '→', color: '#ff7a3d', glow: '255,122,61' }
  ];
  var IDS = Object.keys(Arcade.PARTS);
  var fx = Arcade.fx(), wall = null;
  function binX(i) { return W / 2 + (i - 1) * 270; }
  function kindIndex(id) { var k = Arcade.PARTS[id].kind; for (var i = 0; i < 3; i++) if (BINS[i].kind === k) return i; }

  // ---------- Workshop backdrop: pegboard with tools ----------
  function makeWall() {
    var c = document.createElement('canvas'), k = 2; c.width = W * k; c.height = H * k;
    var x = c.getContext('2d'); x.scale(k, k);
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3b2a1c'); g.addColorStop(1, '#22180f');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,.35)';
    for (var py = 14; py < BIN_Y - 20; py += 22) for (var px = 14; px < W; px += 22) { x.beginPath(); x.arc(px, py, 2.6, 0, Math.PI * 2); x.fill(); }
    function hang(fn, hx, hy, rot) { x.save(); x.translate(hx, hy); x.rotate(rot); x.fillStyle = 'rgba(0,0,0,.35)'; x.translate(4, 5); fn(); x.translate(-4, -5); x.fillStyle = '#8d96a5'; fn(); x.restore(); }
    function wrench() { x.beginPath(); x.arc(0, -46, 13, 0, Math.PI * 2); x.fill(); x.fillRect(-5, -40, 10, 80); x.beginPath(); x.arc(0, 44, 10, 0, Math.PI * 2); x.fill(); }
    function hexkey() { x.fillRect(-3, -40, 6, 70); x.fillRect(-3, 26, 26, 6); }
    function pliers() { x.beginPath(); x.moveTo(-4, -40); x.lineTo(4, -40); x.lineTo(14, 40); x.lineTo(6, 40); x.closePath(); x.fill(); x.beginPath(); x.moveTo(4, -40); x.lineTo(-4, -40); x.lineTo(-14, 40); x.lineTo(-6, 40); x.closePath(); x.fill(); x.fillStyle = '#c24b2a'; x.fillRect(-15, 10, 8, 30); x.fillRect(7, 10, 8, 30); }
    function driver() { x.fillStyle = '#e0a12a'; x.fillRect(-8, -40, 16, 34); x.fillStyle = '#8d96a5'; x.fillRect(-2, -6, 4, 50); }
    [[wrench, 80, 120, 0.2], [hexkey, 150, 110, -0.1], [pliers, 230, 130, 0.05], [driver, 690, 110, -0.15], [wrench, 760, 140, -0.3], [hexkey, 830, 115, 0.2], [pliers, 110, 260, -0.2], [driver, 790, 270, 0.25], [hexkey, 60, 300, 0.4], [wrench, 850, 300, 0.1]].forEach(function (t) { hang(t[0], t[1], t[2], t[3]); });
    // Team banner on the board
    x.fillStyle = '#ff5a1f'; Arcade.rr(x, 600, 200, 140, 36, 6); x.fill();
    x.fillStyle = '#1a0b02'; x.font = '800 16px "Space Grotesk", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PIT 32734', 670, 219);
    // Workbench
    var b = x.createLinearGradient(0, BIN_Y - 10, 0, H); b.addColorStop(0, '#6b4a2e'); b.addColorStop(1, '#3a2817');
    x.fillStyle = b; x.fillRect(0, BIN_Y + 60, W, H - BIN_Y - 60);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, BIN_Y + 60, W, 3);
    var v = x.createRadialGradient(W / 2, H * 0.4, 100, W / 2, H * 0.45, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
    return c;
  }
  function belt(ctx, off, speed, rush) {
    var x = W / 2 - BELT_W / 2;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + 8, 0, BELT_W, BELT_END + 8);
    ctx.fillStyle = '#1b1e24'; ctx.fillRect(x, 0, BELT_W, BELT_END);
    ctx.save(); ctx.beginPath(); ctx.rect(x, 0, BELT_W, BELT_END); ctx.clip();
    for (var y = -28 + (off % 28); y < BELT_END; y += 28) { ctx.fillStyle = '#2a2e37'; ctx.fillRect(x, y, BELT_W, 14); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x, y, BELT_W, 2); }
    var sh = ctx.createLinearGradient(x, 0, x + BELT_W, 0); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(0.15, 'rgba(0,0,0,0)'); sh.addColorStop(0.85, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = sh; ctx.fillRect(x, 0, BELT_W, BELT_END);
    ctx.restore();
    // Side rails with rollers and chase lights
    [x - 14, x + BELT_W].forEach(function (rx, side) {
      var g = ctx.createLinearGradient(rx, 0, rx + 14, 0); g.addColorStop(0, '#e3e7ee'); g.addColorStop(1, '#7d8696');
      ctx.fillStyle = g; ctx.fillRect(rx, 0, 14, BELT_END);
      for (var ly = 20; ly < BELT_END - 10; ly += 40) {
        var lit = Math.floor((ly - off * 0.6) / 40) % 3 === 0;
        ctx.fillStyle = rush ? (lit ? '#ff3b3b' : '#4a1414') : (lit ? '#ffb020' : '#4a3510');
        ctx.beginPath(); ctx.arc(rx + 7, ly, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    });
    // End roller
    var rg = ctx.createLinearGradient(0, BELT_END - 6, 0, BELT_END + 10); rg.addColorStop(0, '#f1f4f8'); rg.addColorStop(1, '#5f6773');
    ctx.fillStyle = rg; Arcade.rr(ctx, x - 16, BELT_END - 4, BELT_W + 32, 14, 7); ctx.fill();
  }
  function crate(ctx, i, b, pulse, wrong, count) {
    var x = binX(i), w = 230, h = 112, y = BIN_Y;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.45)'; Arcade.rr(ctx, x - w / 2 + 8, y + 12, w, h, 14); ctx.fill();
    // Back lip (the opening) and front face
    ctx.fillStyle = '#0d1016'; Arcade.rr(ctx, x - w / 2 + 6, y - 14, w - 12, 30, 10); ctx.fill();
    var fg = ctx.createLinearGradient(0, y, 0, y + h); fg.addColorStop(0, '#2a303c'); fg.addColorStop(1, '#171b23');
    ctx.fillStyle = fg; Arcade.rr(ctx, x - w / 2, y, w, h, 14); ctx.fill();
    if (pulse) { ctx.shadowColor = b.color; ctx.shadowBlur = 24 * pulse; }
    ctx.strokeStyle = wrong ? '#ff4b4b' : b.color; ctx.lineWidth = 3; Arcade.rr(ctx, x - w / 2, y, w, h, 14); ctx.stroke();
    ctx.shadowBlur = 0;
    if (pulse) { ctx.fillStyle = 'rgba(' + b.glow + ',' + pulse * 0.25 + ')'; Arcade.rr(ctx, x - w / 2, y, w, h, 14); ctx.fill(); }
    // Label plate
    ctx.fillStyle = b.color; Arcade.rr(ctx, x - 78, y + 18, 156, 34, 8); ctx.fill();
    ctx.fillStyle = '#0b0e15'; ctx.font = '800 19px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.name.toUpperCase(), x, y + 36);
    ctx.fillStyle = '#9aa3b6'; ctx.font = '600 14px Inter, sans-serif'; ctx.fillText(b.key + '  ·  ' + count + ' sorted', x, y + 78);
    ctx.restore();
  }
  function battery(ctx, x, y, full) {
    ctx.fillStyle = full ? '#1f8f4a' : 'rgba(255,255,255,.1)'; Arcade.rr(ctx, x, y, 36, 20, 4); ctx.fill();
    ctx.strokeStyle = full ? '#3ddc6b' : 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; Arcade.rr(ctx, x, y, 36, 20, 4); ctx.stroke();
    ctx.fillStyle = full ? '#3ddc6b' : 'rgba(255,255,255,.25)'; ctx.fillRect(x + 36, y + 6, 4, 8);
    if (full) { ctx.fillStyle = '#eaffef'; ctx.font = '800 12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('12V', x + 18, y + 10.5); }
  }
  function tray(ctx, it, t) {
    var gold = it.gold, s = it.scale || 1;
    ctx.save(); ctx.translate(it.x, it.y); ctx.scale(s, s); ctx.rotate(it.rot || 0);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; Arcade.rr(ctx, -54, -38, 116, 88, 14); ctx.fill();
    var g = ctx.createLinearGradient(0, -44, 0, 44);
    if (gold) { g.addColorStop(0, '#fff1b0'); g.addColorStop(1, '#c9971d'); } else { g.addColorStop(0, '#2f3644'); g.addColorStop(1, '#1d222c'); }
    ctx.fillStyle = g; Arcade.rr(ctx, -58, -44, 116, 88, 14); ctx.fill();
    ctx.strokeStyle = gold ? '#fff6cf' : 'rgba(255,255,255,.14)'; ctx.lineWidth = 2; Arcade.rr(ctx, -57, -43, 114, 86, 13); ctx.stroke();
    if (gold) { ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff'; var sx = ((t * 120) % 220) - 110; ctx.beginPath(); ctx.moveTo(sx - 10, -44); ctx.lineTo(sx + 6, -44); ctx.lineTo(sx - 20, 44); ctx.lineTo(sx - 36, 44); ctx.closePath(); ctx.fill(); ctx.restore(); }
    Arcade.part(ctx, it.id, 0, -8, 60);
    ctx.fillStyle = gold ? '#3a2600' : '#d6dce8'; ctx.font = '600 12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((gold ? '★ ' : '') + Arcade.PARTS[it.id].name, 0, 32);
    ctx.restore();
  }
  function banner(d, text, color) { d.banner = { text: text, color: color || '#ffb020', t: 0 }; }

  function send(g, i) {
    var d = g.data, item = d.items.filter(function (it) { return !it.going; }).sort(function (a, b) { return b.y - a.y; })[0];
    if (!item) return;
    item.going = { bin: i, t: 0, x0: item.x, y0: item.y };
    var right = kindIndex(item.id) === i, bx = binX(i);
    if (right) {
      d.streak++; d.mult = Math.min(5, 1 + Math.floor(d.streak / 5));
      var pts = (item.gold ? 5 : 1) * d.mult;
      g.setScore(g.score + pts); d.pulse[i] = 1; d.counts[i]++;
      item.good = true;
      setTimeout(function () { fx.burst(bx, BIN_Y + 6, item.gold ? '#ffe066' : BINS[i].color, item.gold ? 26 : 14, 180); fx.pop(bx, BIN_Y - 30, (item.gold ? 'GOLDEN +' : '+') + pts, item.gold ? '#ffe066' : '#fff'); }, 260);
      if (d.streak > 0 && d.streak % 5 === 0) fx.pop(W / 2, 90, 'COMBO x' + d.mult, '#ffb020');
    } else miss(g, i, Arcade.PARTS[item.id].name + ' goes in ' + BINS[kindIndex(item.id)].name);
  }
  function miss(g, i, text) {
    var d = g.data;
    d.lives--; d.streak = 0; d.mult = 1; d.shake = 0.35; d.wrong = { text: text, t: 1.8 };
    if (i >= 0) d.bad[i] = 1;
    if (d.lives <= 0) { d.crash = performance.now(); g.end('The pit is a mess!', 'You sorted ' + d.counts.reduce(function (a, b) { return a + b; }, 0) + ' parts for ' + g.score + ' points.'); }
  }

  Arcade.game({
    key: 'parts-sort', width: W, height: H,
    title: 'Parts Sort', intro: 'Parts are coming down the conveyor. Send each one to the right crate: Hardware (left arrow), Electronics (down arrow) or 3D prints (right arrow). On a phone, tap the crate. Golden parts are worth 5. Three mistakes and you\'re out.',
    start: function (g) {
      g.data = { items: [], t: 0.4, lives: 3, streak: 0, mult: 1, pulse: [0, 0, 0], bad: [0, 0, 0], counts: [0, 0, 0], shake: 0, wrong: null, off: 0, rush: 0, nextRush: 15, banner: null };
      fx.clear(); banner(g.data, 'SORT IT!', '#3ddc6b');
    },
    update: function (g, dt) {
      var d = g.data;
      d.t -= dt; d.shake = Math.max(0, d.shake - dt);
      d.pulse = d.pulse.map(function (p) { return Math.max(0, p - dt * 2.5); }); d.bad = d.bad.map(function (p) { return Math.max(0, p - dt * 2); });
      if (d.wrong) { d.wrong.t -= dt; if (d.wrong.t <= 0) d.wrong = null; }
      if (d.banner) { d.banner.t += dt; if (d.banner.t > 1.4) d.banner = null; }
      if (d.rush > 0) { d.rush -= dt; if (d.rush <= 0) fx.pop(W / 2, 90, 'RUSH OVER', '#3ddc6b'); }
      if (g.score >= d.nextRush && d.rush <= 0) { d.rush = 6; d.nextRush = g.score + 25; banner(d, 'RUSH!', '#ff4b4b'); }
      var speed = (70 + Math.min(150, g.score * 2.2)) * (d.rush > 0 ? 1.6 : 1);
      d.off += speed * dt;
      if (d.t <= 0) {
        var gold = g.score > 5 && Math.random() < 0.1;
        d.items.push({ id: Arcade.pick(IDS), x: W / 2, y: -50, gold: gold, scale: 0.6 });
        d.t = Math.max(0.75, 2.2 - g.score * 0.03) * (d.rush > 0 ? 0.55 : 1);
      }
      d.items.forEach(function (it) {
        it.scale = Math.min(1, (it.scale || 1) + dt * 3);
        if (it.going) {
          it.going.t += dt * 3; var k = Math.min(1, it.going.t);
          var tx = it.going.bin < 0 ? it.going.x0 : binX(it.going.bin);
          it.x = it.going.x0 + (tx - it.going.x0) * k;
          it.y = it.going.y0 + (BIN_Y + 20 - it.going.y0) * k - Math.sin(k * Math.PI) * 90;
          it.rot = (it.going.bin - 1) * k * 0.5; it.scale = 1 - k * 0.45;
        } else it.y += speed * dt;
      });
      for (var i = 0; i < d.items.length; i++) {
        var it = d.items[i];
        if (!it.going && it.y > BELT_END - 30) {
          it.going = { bin: -1, t: 0, x0: it.x, y0: it.y }; it.dropped = true;
          miss(g, -1, 'Missed a ' + Arcade.PARTS[it.id].name.toLowerCase() + '!');
          if (!g.running) return;
        }
      }
      d.items = d.items.filter(function (it) { return !(it.going && it.going.t >= 1); });
    },
    draw: function (g, ctx) {
      var d = g.data || {}, now = performance.now(), t = now / 1000;
      if (!wall) wall = makeWall();
      ctx.save();
      if (d.shake) ctx.translate(Arcade.rand(-6, 6) * d.shake * 3, 0);
      if (d.crash && now - d.crash < 400) { var sk = 1 - (now - d.crash) / 400; ctx.translate((Math.random() - 0.5) * 14 * sk, (Math.random() - 0.5) * 14 * sk); }
      ctx.drawImage(wall, -10, 0, W + 20, H);
      belt(ctx, d.off != null ? d.off : t * 40, 0, d.rush > 0);
      BINS.forEach(function (b, i) { crate(ctx, i, b, (d.pulse || [])[i] || 0, ((d.bad || [])[i] || 0) > 0.1, (d.counts || [0, 0, 0])[i]); });
      (d.items || []).forEach(function (it) { if (!it.going) tray(ctx, it, t); });
      (d.items || []).forEach(function (it) { if (it.going) { ctx.globalAlpha = it.dropped ? Math.max(0, 1 - it.going.t) : 1; tray(ctx, it, t); ctx.globalAlpha = 1; } });
      if (!d.items) {
        [['gear', 0], ['motor', 1], ['roller', 2]].forEach(function (p) { tray(ctx, { id: p[0], x: binX(p[1]), y: 250 + Math.sin(t * 2 + p[1]) * 8 }, t); });
      }
      ctx.restore();
      fx.draw(ctx);
      if (d.lives != null) {
        ctx.fillStyle = 'rgba(7,8,12,.75)'; Arcade.rr(ctx, 14, 14, 154, 40, 12); ctx.fill();
        for (var l = 0; l < 3; l++) battery(ctx, 26 + l * 46, 24, l < d.lives);
        if (d.mult > 1) { ctx.fillStyle = 'rgba(7,8,12,.75)'; Arcade.rr(ctx, W - 150, 14, 136, 40, 12); ctx.fill(); ctx.fillStyle = '#ffe066'; ctx.font = '700 16px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('COMBO x' + d.mult, W - 82, 35); }
        if (d.wrong) {
          ctx.globalAlpha = Math.min(1, d.wrong.t);
          ctx.font = '700 18px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          var tw = ctx.measureText(d.wrong.text).width + 30;
          ctx.fillStyle = 'rgba(80,10,16,.85)'; Arcade.rr(ctx, W / 2 - tw / 2, BIN_Y - 96, tw, 34, 10); ctx.fill();
          ctx.fillStyle = '#ffb3b3'; ctx.fillText(d.wrong.text, W / 2, BIN_Y - 79);
          ctx.globalAlpha = 1;
        }
      }
      if (d.banner) {
        var bt = d.banner.t, al = bt < 0.15 ? bt / 0.15 : bt > 1.1 ? Math.max(0, (1.4 - bt) / 0.3) : 1, sc = 1 + 0.25 * Math.max(0, 1 - bt * 5);
        ctx.save(); ctx.globalAlpha = al; ctx.translate(W / 2, H * 0.3); ctx.scale(sc, sc);
        ctx.font = '800 54px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(d.banner.text, 0, 0);
        ctx.fillStyle = d.banner.color; ctx.fillText(d.banner.text, 0, 0);
        ctx.restore();
      }
    },
    keyDown: function (g, k) { var i = { left: 0, down: 1, right: 2 }[k]; if (i != null) send(g, i); },
    tap: function (g, x, y) { if (y > BIN_Y - 80) send(g, x < W / 2 - 135 ? 0 : x > W / 2 + 135 ? 2 : 1); },
    swipe: function (g, dir) { var i = { left: 0, down: 1, right: 2 }[dir]; if (i != null) send(g, i); }
  });
})();
