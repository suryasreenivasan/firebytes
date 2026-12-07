// Pollen Run: drive the robot around the field collecting pollen. Every ball you carry trails behind you.
// Don't hit the field wall or your own trail.
(function () {
  var COLS = 24, ROWS = 15, T = 36, TOP = 0;
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function free(g) {
    var taken = {}; g.data.body.forEach(function (c) { taken[c.x + ',' + c.y] = 1; });
    var c; do { c = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) }; } while (taken[c.x + ',' + c.y]);
    return c;
  }
  function turn(g, d) {
    var cur = g.data.queue.length ? g.data.queue[g.data.queue.length - 1] : g.data.dir;
    if (DIRS[d][0] === -DIRS[cur][0] && DIRS[d][1] === -DIRS[cur][1]) return;
    if (d !== cur && g.data.queue.length < 3) g.data.queue.push(d);
  }
  Arcade.game({
    key: 'pollen-run', width: COLS * T, height: ROWS * T,
    title: 'Pollen Run', intro: 'Drive around the field and collect pollen. Each ball you pick up trails behind the robot. Hit the wall or your own trail and the match is over.',
    start: function (g) {
      g.data = { body: [{ x: 6, y: 7 }, { x: 5, y: 7 }, { x: 4, y: 7 }], dir: 'right', queue: [], step: 0, speed: 7.5, nectar: null, nectarT: 0, eaten: 0, flash: 0 };
      g.data.pollen = free(g);
    },
    update: function (g, dt) {
      var d = g.data; d.step += dt * d.speed; d.flash = Math.max(0, d.flash - dt);
      if (d.nectar) { d.nectarT -= dt; if (d.nectarT <= 0) d.nectar = null; }
      while (d.step >= 1) {
        d.step -= 1;
        if (d.queue.length) d.dir = d.queue.shift();
        var h = d.body[0], v = DIRS[d.dir], n = { x: h.x + v[0], y: h.y + v[1] };
        if (n.x < 0 || n.y < 0 || n.x >= COLS || n.y >= ROWS) return g.end('Hit the wall!', 'You scored ' + g.score + ' points.');
        for (var i = 0; i < d.body.length - 1; i++) if (d.body[i].x === n.x && d.body[i].y === n.y) return g.end('Tangled up!', 'You scored ' + g.score + ' points.');
        d.body.unshift(n);
        var grow = false;
        if (n.x === d.pollen.x && n.y === d.pollen.y) {
          grow = true; d.eaten++; g.setScore(g.score + 1); d.pollen = free(g); d.speed = Math.min(16, d.speed + 0.25);
          if (!d.nectar && d.eaten % 5 === 0) { d.nectar = free(g); d.nectarT = 6; }
        }
        if (d.nectar && n.x === d.nectar.x && n.y === d.nectar.y) { grow = true; g.setScore(g.score + 5); d.nectar = null; d.flash = 0.4; }
        if (!grow) d.body.pop();
      }
    },
    draw: function (g, ctx) {
      Arcade.field(ctx, 0, 0, g.W, g.H, T * 3);
      ctx.strokeStyle = '#7d8696'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, g.W - 6, g.H - 6);
      ctx.fillStyle = 'rgba(56,189,248,.10)'; ctx.fillRect(6, 6, T * 3, T * 3);
      ctx.fillStyle = 'rgba(255,90,31,.10)'; ctx.fillRect(g.W - 6 - T * 3, g.H - 6 - T * 3, T * 3, T * 3);
      var d = g.data;
      if (!d.body) { Arcade.robot(ctx, g.W / 2, g.H / 2, T * 1.4, 0); Arcade.pollen(ctx, g.W / 2 + 90, g.H / 2, 12, true); return; }
      Arcade.pollen(ctx, d.pollen.x * T + T / 2, d.pollen.y * T + T / 2, T * 0.32, true);
      if (d.nectar) { ctx.globalAlpha = d.nectarT < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(d.nectarT * 8)) : 1; Arcade.nectar(ctx, d.nectar.x * T + T / 2, d.nectar.y * T + T / 2, T * 0.3); ctx.globalAlpha = 1; }
      for (var i = d.body.length - 1; i >= 1; i--) Arcade.pollen(ctx, d.body[i].x * T + T / 2, d.body[i].y * T + T / 2, T * 0.36);
      var h = d.body[0], v = DIRS[d.dir], k = g.running ? Math.min(d.step, 1) * 0 : 0;
      Arcade.robot(ctx, h.x * T + T / 2 + v[0] * k, h.y * T + T / 2 + v[1] * k, T * 0.95, Math.atan2(v[1], v[0]), { label: false });
      if (d.flash) { ctx.fillStyle = 'rgba(56,189,248,' + d.flash * 0.5 + ')'; ctx.fillRect(0, 0, g.W, g.H); }
    },
    keyDown: function (g, k) { if (DIRS[k]) turn(g, k); },
    swipe: function (g, dir) { turn(g, dir); }
  });
})();
