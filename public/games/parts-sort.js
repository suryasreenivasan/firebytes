// Parts Sort: parts slide down the chute. Send each one to the right bin before it reaches the bottom:
// Hardware (left), Electronics (middle) or 3D prints (right).
(function () {
  var W = 900, H = 560, BIN_Y = 440;
  var BINS = [{ kind: 'hardware', name: 'Hardware', key: 'left', color: '#9aa3b2' }, { kind: 'electronics', name: 'Electronics', key: 'down', color: '#38bdf8' }, { kind: 'printed', name: '3D prints', key: 'right', color: '#ff7a3d' }];
  var IDS = Object.keys(Arcade.PARTS);
  function binX(i) { return W / 2 + (i - 1) * 260; }
  function send(g, i) {
    var d = g.data, item = d.items.filter(function (it) { return !it.going; })[0];
    if (!item) return;
    item.going = { bin: i, t: 0, x0: item.x, y0: item.y };
    var right = Arcade.PARTS[item.id].kind === BINS[i].kind;
    if (right) { d.streak++; g.setScore(g.score + 1 + Math.floor(d.streak / 5)); d.pulse[i] = 1; }
    else { d.lives--; d.streak = 0; d.shake = 0.35; d.wrong = { text: Arcade.PARTS[item.id].name + ' goes in ' + BINS.filter(function (b) { return b.kind === Arcade.PARTS[item.id].kind; })[0].name, t: 1.8 }; if (d.lives <= 0) g.end('Pit is a mess!', 'You sorted ' + g.score + ' points of parts.'); }
  }
  Arcade.game({
    key: 'parts-sort', width: W, height: H,
    title: 'Parts Sort', intro: 'Parts are coming down the chute. Send each one to the right bin: Hardware (left arrow), Electronics (down arrow) or 3D prints (right arrow). On a phone, tap the bin. Three mistakes and the pit is a mess.',
    start: function (g) { g.data = { items: [], t: 0, lives: 3, streak: 0, pulse: [0, 0, 0], shake: 0, wrong: null }; },
    update: function (g, dt) {
      var d = g.data;
      d.t -= dt; d.shake = Math.max(0, d.shake - dt); d.pulse = d.pulse.map(function (p) { return Math.max(0, p - dt * 3); });
      if (d.wrong) { d.wrong.t -= dt; if (d.wrong.t <= 0) d.wrong = null; }
      var speed = 60 + Math.min(150, g.score * 3);
      if (d.t <= 0) { d.items.push({ id: Arcade.pick(IDS), x: W / 2, y: -40 }); d.t = Math.max(0.85, 2.3 - g.score * 0.04); }
      d.items.forEach(function (it) {
        if (it.going) { it.going.t += dt * 3.2; var k = Math.min(1, it.going.t); it.x = it.going.x0 + (binX(it.going.bin) - it.going.x0) * k; it.y = it.going.y0 + (BIN_Y + 30 - it.going.y0) * k - Math.sin(k * Math.PI) * 60; }
        else it.y += speed * dt;
      });
      for (var i = 0; i < d.items.length; i++) {
        var it = d.items[i];
        if (!it.going && it.y > BIN_Y - 50) { it.going = { bin: -1, t: 1 }; it.dead = true; d.lives--; d.streak = 0; d.shake = 0.35; d.wrong = { text: 'Missed a ' + Arcade.PARTS[it.id].name.toLowerCase() + '!', t: 1.5 }; if (d.lives <= 0) return g.end('Pit is a mess!', 'You sorted ' + g.score + ' points of parts.'); }
      }
      d.items = d.items.filter(function (it) { return !(it.dead || (it.going && it.going.t >= 1)); });
    },
    draw: function (g, ctx) {
      var d = g.data;
      ctx.save();
      if (d.shake) ctx.translate(Arcade.rand(-6, 6) * d.shake * 3, 0);
      ctx.fillStyle = '#10141c'; ctx.fillRect(-10, 0, W + 20, H);
      ctx.fillStyle = '#1a1f2a'; ctx.fillRect(W / 2 - 70, 0, 140, BIN_Y - 40);
      ctx.strokeStyle = '#2d3443'; ctx.lineWidth = 2;
      var off = g.running ? (g.time * 60) % 30 : 0;
      for (var y = -30 + off; y < BIN_Y - 40; y += 30) { ctx.beginPath(); ctx.moveTo(W / 2 - 70, y); ctx.lineTo(W / 2 + 70, y); ctx.stroke(); }
      ctx.fillStyle = '#ffb020'; ctx.fillRect(W / 2 - 74, 0, 4, BIN_Y - 40); ctx.fillRect(W / 2 + 70, 0, 4, BIN_Y - 40);
      BINS.forEach(function (b, i) {
        var x = binX(i), p = (d.pulse || [0, 0, 0])[i];
        ctx.fillStyle = p ? 'rgba(255,176,32,' + (0.15 + p * 0.3) + ')' : '#171c26';
        Arcade.rr(ctx, x - 110, BIN_Y, 220, 105, 14); ctx.fill();
        ctx.strokeStyle = b.color; ctx.lineWidth = 3; Arcade.rr(ctx, x - 110, BIN_Y, 220, 105, 14); ctx.stroke();
        ctx.fillStyle = '#e9edf6'; ctx.font = '600 20px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.name, x, BIN_Y + 40);
        ctx.fillStyle = '#7c869a'; ctx.font = '14px Inter,sans-serif'; ctx.fillText(['← left', '↓ down', 'right →'][i], x, BIN_Y + 70);
      });
      (d.items || []).forEach(function (it) {
        ctx.fillStyle = '#232a37'; Arcade.rr(ctx, it.x - 52, it.y - 40, 104, 80, 12); ctx.fill();
        Arcade.part(ctx, it.id, it.x, it.y - 8, 56);
        ctx.fillStyle = '#c9d1e0'; ctx.font = '12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Arcade.PARTS[it.id].name, it.x, it.y + 30);
      });
      if (!d.items) { ['gear', 'motor', 'roller'].forEach(function (id, i) { Arcade.part(ctx, id, binX(i), 200, 90); }); }
      ctx.restore();
      if (d.lives != null) {
        for (var l = 0; l < 3; l++) { ctx.globalAlpha = l < d.lives ? 1 : 0.2; Arcade.robot(ctx, 34 + l * 40, 30, 28, -Math.PI / 2, { label: false }); }
        ctx.globalAlpha = 1;
        if (d.streak >= 5) { ctx.fillStyle = '#ffb020'; ctx.font = '600 16px Inter,sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Streak ×' + (1 + Math.floor(d.streak / 5)), W - 20, 32); }
        if (d.wrong) { ctx.fillStyle = 'rgba(224,72,72,' + Math.min(1, d.wrong.t) + ')'; ctx.font = '600 18px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(d.wrong.text, W / 2, BIN_Y - 16); }
      }
    },
    keyDown: function (g, k) { var i = { left: 0, down: 1, right: 2 }[k]; if (i != null) send(g, i); },
    tap: function (g, x, y) { if (y > BIN_Y - 60) send(g, x < W / 2 - 130 ? 0 : x > W / 2 + 130 ? 2 : 1); },
    swipe: function (g, dir) { var i = { left: 0, down: 1, right: 2 }[dir]; if (i != null) send(g, i); }
  });
})();
