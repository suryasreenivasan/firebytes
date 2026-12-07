// Thruster Flight: fire the robot's thrusters to fly through gaps in the field structures.
(function () {
  var W = 900, H = 560, GAP = 170, PW = 74;
  function pillar(ctx, x, y, h) {
    var g = ctx.createLinearGradient(x, 0, x + PW, 0);
    g.addColorStop(0, '#6f7787'); g.addColorStop(0.5, '#c3cad6'); g.addColorStop(1, '#5f6676');
    ctx.fillStyle = g; ctx.fillRect(x, y, PW, h);
    ctx.fillStyle = 'rgba(20,24,32,.55)';
    for (var yy = y + 14; yy < y + h - 8; yy += 26) { ctx.beginPath(); ctx.arc(x + PW / 2, yy, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#4b5261'; ctx.fillRect(x - 6, y === 0 ? h - 14 : y, PW + 12, 14);
  }
  Arcade.game({
    key: 'thruster-flight', width: W, height: H,
    title: 'Thruster Flight', intro: 'Our robot got thrusters. Tap, click or press Space to fire them and fly through the gaps. Each structure you clear is a point.',
    idle: function (g) { g.data = { y: H / 2, v: 0, pipes: [], t: 0, flame: 0, stars: [] }; },
    start: function (g) { g.data = { y: H / 2, v: -200, pipes: [], t: 0.6, flame: 1, speed: 210, bob: 0 }; },
    update: function (g, dt) {
      var d = g.data;
      d.v += 1250 * dt; d.y += d.v * dt; d.flame = Math.max(0, d.flame - dt * 3);
      d.t -= dt;
      if (d.t <= 0) { d.t = 1.55 - Math.min(0.45, g.score * 0.02); d.pipes.push({ x: W + 20, gap: Arcade.rand(110, H - 110 - GAP / 2), done: false }); }
      d.speed = 210 + Math.min(130, g.score * 6);
      d.pipes.forEach(function (p) {
        p.x -= d.speed * dt;
        if (!p.done && p.x + PW < 200) { p.done = true; g.setScore(g.score + 1); }
      });
      d.pipes = d.pipes.filter(function (p) { return p.x > -PW - 20; });
      var rx = 200, rw = 56, rh = 34;
      if (d.y + rh / 2 > H - 36 || d.y - rh / 2 < 0) return g.end('Crash landing!', 'You cleared ' + g.score + ' structures.');
      for (var i = 0; i < d.pipes.length; i++) {
        var p = d.pipes[i], top = p.gap - GAP / 2, bot = p.gap + GAP / 2;
        if (rx + rw / 2 - 6 > p.x && rx - rw / 2 + 6 < p.x + PW && (d.y - rh / 2 + 4 < top || d.y + rh / 2 - 2 > bot)) return g.end('Bonk!', 'You cleared ' + g.score + ' structures.');
      }
    },
    draw: function (g, ctx) {
      var d = g.data;
      var sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0d1220'); sky.addColorStop(1, '#1b2232');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      var off = (g.time * 30) % 120;
      ctx.fillStyle = 'rgba(255,255,255,.035)';
      for (var x = -off; x < W; x += 120) ctx.fillRect(x, 60, 2, H - 96);
      (d.pipes || []).forEach(function (p) { pillar(ctx, p.x, 0, p.gap - GAP / 2); pillar(ctx, p.x, p.gap + GAP / 2, H - 36 - p.gap - GAP / 2); });
      ctx.fillStyle = '#2b303b'; ctx.fillRect(0, H - 36, W, 36);
      ctx.fillStyle = '#3a404d'; var o2 = (g.time * (d.speed || 210)) % 60; for (var t = -o2; t < W; t += 60) ctx.fillRect(t, H - 36, 2, 36);
      var tilt = Math.max(-0.45, Math.min(0.6, (d.v || 0) / 900));
      Arcade.robotSide(ctx, 200, d.y + (g.running ? 0 : Math.sin(performance.now() / 300) * 8), 56, tilt, g.running ? d.flame : 0.4);
    },
    keyDown: function (g, k, repeat) { if ((k === 'action' || k === 'up') && !repeat) { g.data.v = -430; g.data.flame = 1; } },
    press: function (g) { g.data.v = -430; g.data.flame = 1; }
  });
})();
