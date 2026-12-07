// Autonomous Dash: the robot drives forward down an endless field. Switch lanes to dodge defenders and
// field structures, and grab pollen and nectar on the way. The only way out is forward.
(function () {
  var W = 600, H = 760, LANES = 3, LW = 150, X0 = (W - LANES * LW) / 2, RY = H - 130;
  var MAX_AT = 1000; // meters: full difficulty from here on
  function laneX(l) { return X0 + LW * l + LW / 2; }
  Arcade.game({
    key: 'autonomous-dash', width: W, height: H,
    title: 'Autonomous Dash', intro: 'Your robot is driving down the field and it can only go forward. Switch lanes with the arrow keys or by swiping to dodge defenders and barriers. It gets faster and harder until 1000 meters, where it hits max difficulty. Pollen is worth 1 point, nectar 5, and every 10 meters adds 1.',
    start: function (g) { g.data = { lane: 1, x: laneX(1), things: [], t: 0.8, speed: 260, dist: 0, pts: 0, hit: 0 }; },
    update: function (g, dt) {
      var d = g.data;
      // Difficulty climbs with distance and peaks at 1000 m: faster driving, waves closer together,
      // and more waves that block two lanes at once. One lane is always left open.
      var k = Math.min(1, d.dist / MAX_AT);
      d.speed = 300 + 460 * k;
      d.dist += d.speed * dt / 40;
      d.x += (laneX(d.lane) - d.x) * Math.min(1, dt * 16);
      d.t -= dt;
      if (d.t <= 0) {
        d.t = 0.9 - 0.5 * k;
        var lanes = [0, 1, 2].sort(function () { return Math.random() - 0.5; });
        var blocks = Math.random() < 0.12 + 0.5 * k ? 2 : 1, y0 = -80;
        for (var b = 0; b < blocks; b++) d.things.push({ type: Math.random() < 0.6 ? 'defender' : 'barrier', lane: lanes[b], y: y0 });
        if (Math.random() < 0.85) d.things.push({ type: Math.random() < 0.12 ? 'nectar' : 'pollen', lane: lanes[2], y: y0 - Arcade.rand(0, 50) });
      }
      d.things.forEach(function (o) { o.y += (d.speed + (o.type === 'defender' ? 40 : 0)) * dt; if (o.type === 'defender') o.wob = (o.wob || 0) + dt * 6; });
      for (var i = 0; i < d.things.length; i++) {
        var o = d.things[i], dx = Math.abs(laneX(o.lane) - d.x), dy = Math.abs(o.y - RY);
        if (o.got || dx > 50 || dy > 48) continue;
        if (o.type === 'pollen') { o.got = true; d.pts += 1; }
        else if (o.type === 'nectar') { o.got = true; d.pts += 5; }
        else return g.end(o.type === 'defender' ? 'Pinned by a defender!' : 'Ran into a barrier!', 'You drove ' + Math.floor(d.dist) + ' meters and scored ' + g.score + ' points.');
      }
      d.things = d.things.filter(function (o) { return o.y < H + 80 && !o.got; });
      g.setScore(Math.floor(d.dist / 10) + d.pts);
    },
    draw: function (g, ctx) {
      var d = g.data;
      Arcade.field(ctx, 0, 0, W, H, 100);
      var off = ((d.dist || 0) * 40) % 100;
      ctx.fillStyle = '#2b303b'; ctx.fillRect(X0, 0, LW * LANES, H);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
      for (var y = off - 100; y < H; y += 100) { ctx.beginPath(); ctx.moveTo(X0, y); ctx.lineTo(X0 + LW * LANES, y); ctx.stroke(); }
      ctx.setLineDash([22, 18]); ctx.lineDashOffset = -off; ctx.strokeStyle = 'rgba(255,255,255,.22)';
      for (var l = 1; l < LANES; l++) { ctx.beginPath(); ctx.moveTo(X0 + LW * l, 0); ctx.lineTo(X0 + LW * l, H); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.fillStyle = '#7d8696'; ctx.fillRect(X0 - 8, 0, 8, H); ctx.fillRect(X0 + LW * LANES, 0, 8, H);
      (d.things || []).forEach(function (o) {
        var x = laneX(o.lane);
        if (o.type === 'pollen') Arcade.pollen(ctx, x, o.y, 16, true);
        else if (o.type === 'nectar') Arcade.nectar(ctx, x, o.y, 15);
        else if (o.type === 'defender') Arcade.robot(ctx, x + Math.sin(o.wob || 0) * 6, o.y, 74, Math.PI / 2, { color: '#2f6fd8', label: '1' + (o.lane + 1) + '07' });
        else { ctx.fillStyle = '#c3cad6'; ctx.fillRect(x - 62, o.y - 14, 124, 28); ctx.fillStyle = '#e04848'; for (var s = -62; s < 62; s += 31) ctx.fillRect(x + s, o.y - 14, 15, 28); }
      });
      Arcade.phoenix(ctx, d.x || laneX(1), RY, 86, 0, g.time);
      if (d.dist != null) {
        var k = Math.min(1, d.dist / MAX_AT);
        ctx.fillStyle = 'rgba(7,8,12,.75)'; Arcade.rr(ctx, 14, 14, 196, 54, 10); ctx.fill();
        ctx.fillStyle = '#e9edf6'; ctx.font = '600 17px Inter,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(Math.floor(d.dist) + ' m', 28, 34);
        ctx.fillStyle = k >= 1 ? '#ff5a1f' : '#98a2b8'; ctx.font = '600 12px Inter,sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(k >= 1 ? 'MAX DIFFICULTY' : 'Difficulty', 198, 34);
        ctx.fillStyle = '#2a2f3a'; Arcade.rr(ctx, 28, 50, 170, 6, 3); ctx.fill();
        ctx.fillStyle = k >= 1 ? '#ff5a1f' : '#ffb020'; Arcade.rr(ctx, 28, 50, Math.max(6, 170 * k), 6, 3); ctx.fill();
      }
    },
    keyDown: function (g, k) { if (k === 'left') g.data.lane = Math.max(0, g.data.lane - 1); if (k === 'right') g.data.lane = Math.min(LANES - 1, g.data.lane + 1); },
    swipe: function (g, dir) { this.keyDown(g, dir); },
    tap: function (g, x) { this.keyDown(g, x < g.data.x ? 'left' : 'right'); }
  });
})();
