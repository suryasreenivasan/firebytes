// Still pictures of each game for the cards on /games.
(function () {
  var A = window.Arcade;
  var draw = {
    'pollen-run': function (c, W, H) {
      c.fillStyle = '#070910'; c.fillRect(0, 0, W, H);
      c.save(); c.translate(W / 2 - 170, -40); c.scale(0.95, 0.95);
      A.bioField(c, 0, 0, 360, { wall: 10, side: 0, flowers: true });
      c.restore();
      var y = 230;
      [[150, y], [180, y], [210, y], [240, y]].forEach(function (p, i) { A.pollen(c, p[0], p[1], 12, false, i); });
      A.phoenix(c, 278, y, 40, Math.PI / 2, 0);
      A.pollen(c, 380, 300, 14, true); A.nectar(c, 250, 120, 15, 'blue');
      A.teamBot(c, 470, 160, { kind: 'normal', color: 'blue', num: '1107', face: -Math.PI / 2 }, 0, 46);
    },
    'thruster-flight': function (c, W, H) {
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05070d'); g.addColorStop(0.6, '#0e1424'); g.addColorStop(1, '#151c2e'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (var l = 0; l < W; l += 160) { var cone = c.createLinearGradient(0, 20, 0, 260); cone.addColorStop(0, 'rgba(255,240,200,.16)'); cone.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = cone; c.beginPath(); c.moveTo(l + 70, 20); c.lineTo(l + 90, 20); c.lineTo(l + 150, 260); c.lineTo(l + 10, 260); c.fill(); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(l + 80, 20, 4, 0, 7); c.fill(); }
      for (var row = 0; row < 5; row++) for (var i = 0; i < W / 14; i++) { c.fillStyle = ['#2a3350', '#3a2a40', '#283a3a', '#33303f'][(i + row) % 4]; c.beginPath(); c.arc(i * 14 + (row * 5) % 9, 110 + row * 22, 5, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(160,190,220,.07)'; c.fillRect(0, 250, W, 110);
      function tw(x, y, h) { [x, x + 56].forEach(function (rx) { var tg = c.createLinearGradient(rx, 0, rx + 14, 0); tg.addColorStop(0, '#eef1f5'); tg.addColorStop(1, '#6d7584'); c.fillStyle = tg; c.fillRect(rx, y, 14, h); }); c.strokeStyle = '#8f98a7'; c.lineWidth = 4; c.save(); c.beginPath(); c.rect(x + 14, y, 42, h); c.clip(); for (var by = y - 50; by < y + h; by += 50) { c.beginPath(); c.moveTo(x + 14, by); c.lineTo(x + 56, by + 50); c.moveTo(x + 56, by); c.lineTo(x + 14, by + 50); c.stroke(); } c.restore(); }
      tw(400, 0, 120); tw(400, 270, 90); tw(560, 0, 60); tw(560, 210, 150);
      c.fillStyle = '#4c5262'; c.fillRect(0, 360, W, 40);
      A.pollen(c, 435, 195, 14, true); A.pollen(c, 595, 135, 14, true);
      A.phoenixSide(c, 220, 190, -0.18, 0.9, 0.4, false);
    },
    'parts-sort': function (c, W, H) {
      c.fillStyle = '#141820'; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(255,255,255,.05)'; for (var py = 14; py < 250; py += 22) for (var px = 14; px < W; px += 22) { c.beginPath(); c.arc(px, py, 2.4, 0, 7); c.fill(); }
      var bg = c.createLinearGradient(0, 200, 0, 250); bg.addColorStop(0, '#2b2f38'); bg.addColorStop(1, '#16181d'); c.fillStyle = bg; c.fillRect(0, 196, W, 54);
      c.fillStyle = 'rgba(255,255,255,.06)'; for (var bx = 0; bx < W; bx += 30) c.fillRect(bx, 200, 14, 46);
      for (var k = 0; k < 16; k++) { c.fillStyle = k % 3 ? '#5a4210' : '#ffb020'; c.beginPath(); c.arc(20 + k * 40, 256, 3, 0, 7); c.fill(); }
      A.part(c, 'motor', 150, 205, 78); A.part(c, 'gear', 320, 210, 72); A.part(c, 'roller', 490, 205, 74);
      c.save(); c.shadowColor = '#ffd84a'; c.shadowBlur = 24; A.part(c, 'battery', 320, 90, 70); c.restore();
      c.fillStyle = '#ffd84a'; c.font = '800 18px "Space Grotesk", Inter, sans-serif'; c.textAlign = 'center'; c.fillText('GOLDEN x5', 320, 150);
      [['HARDWARE', '#9aa3b2'], ['ELECTRONICS', '#38bdf8'], ['3D PRINTS', '#ff7a3d']].forEach(function (b, i) {
        var x = W / 2 + (i - 1) * 210, y = 290; c.fillStyle = '#5b3d22'; A.rr(c, x - 92, y, 184, 96, 8); c.fill();
        c.fillStyle = '#7a5530'; A.rr(c, x - 92, y, 184, 22, 6); c.fill(); c.strokeStyle = b[1]; c.lineWidth = 4; A.rr(c, x - 92, y, 184, 96, 8); c.stroke();
        c.fillStyle = b[1]; c.font = '800 17px "Space Grotesk", Inter, sans-serif'; c.fillText(b[0], x, y + 62);
      });
      c.fillStyle = '#ff6a1f'; c.font = '800 26px "Space Grotesk", Inter, sans-serif'; c.textAlign = 'right'; c.fillText('RUSH!', W - 20, 40);
    },
    'build-season': function (c, W, H) {
      var g = c.createRadialGradient(220, 220, 20, 220, 220, 300); g.addColorStop(0, '#1f2533'); g.addColorStop(1, '#0b0e15'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1; for (var x = 0; x < 440; x += 30) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); } for (var y = 0; y < H; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(440, y); c.stroke(); }
      A.phoenix(c, 220, 215, 190, 0.0, 0.5, 4);
      c.fillStyle = '#7ee2a8'; c.font = '800 40px "Space Grotesk", Inter, sans-serif'; c.textAlign = 'left'; c.fillText('$12,480', 26, 54);
      [['Drivetrain', 1], ['Intake', 1], ['Shooter', 1], ['Vision', 0]].forEach(function (t, i) {
        var y = 92 + i * 66; c.fillStyle = t[1] ? '#13261c' : '#1b1f29'; A.rr(c, 440, y, 180, 52, 10); c.fill();
        c.strokeStyle = t[1] ? '#2f8f5b' : '#ffb020'; c.lineWidth = 2; A.rr(c, 440, y, 180, 52, 10); c.stroke();
        c.fillStyle = t[1] ? '#7ee2a8' : '#ffb020'; c.font = '700 19px Inter, sans-serif'; c.fillText((t[1] ? '✓ ' : '') + t[0], 456, y + 33);
      });
      c.fillStyle = '#ffb020'; c.font = '800 22px "Space Grotesk", Inter, sans-serif'; c.fillText('+$250', 300, 110);
    },
    'pit-memory': function (c, W, H) {
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a1f29'); g.addColorStop(1, '#0d1016'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      var ids = ['gear', null, 'battery', null, null, 'gear', null, 'camera'];
      ids.forEach(function (id, i) {
        var x = 60 + (i % 4) * 135, y = 50 + Math.floor(i / 4) * 160, match = id === 'gear';
        c.save(); c.shadowColor = match ? 'rgba(126,226,168,.7)' : 'rgba(0,0,0,.6)'; c.shadowBlur = match ? 22 : 14; c.shadowOffsetY = 6;
        if (id) { c.fillStyle = '#eef1f5'; A.rr(c, x, y, 115, 140, 12); c.fill(); c.restore(); if (match) { c.strokeStyle = '#7ee2a8'; c.lineWidth = 4; A.rr(c, x, y, 115, 140, 12); c.stroke(); } A.part(c, id, x + 57, y + 70, 72); }
        else { var cg = c.createLinearGradient(x, y, x + 115, y + 140); cg.addColorStop(0, '#ff7a3d'); cg.addColorStop(1, '#b8350d'); c.fillStyle = cg; A.rr(c, x, y, 115, 140, 12); c.fill(); c.restore();
          c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 2; A.rr(c, x + 8, y + 8, 99, 124, 8); c.stroke();
          c.fillStyle = 'rgba(255,255,255,.9)'; c.font = '800 34px "Space Grotesk", Inter, sans-serif'; c.textAlign = 'center'; c.fillText('FB', x + 57, y + 82); }
      });
      c.fillStyle = '#7ee2a8'; c.font = '800 22px "Space Grotesk", Inter, sans-serif'; c.textAlign = 'center'; c.fillText('MATCH! +150', 255, 380);
    },
    'krillion': function (c, W, H) {
      // Underwater dive: light from the surface, depth marks, and an answer being typed
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d5a86'); g.addColorStop(0.3, '#0d2d4f'); g.addColorStop(1, '#030914'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.save(); c.globalCompositeOperation = 'lighter';
      for (var r = 0; r < 5; r++) { var x0 = 80 + r * 120, rg = c.createLinearGradient(0, 0, 0, H * 0.8); rg.addColorStop(0, 'rgba(160,230,255,.16)'); rg.addColorStop(1, 'rgba(160,230,255,0)'); c.fillStyle = rg; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + 40, 0); c.lineTo(x0 + 110, H * 0.8); c.lineTo(x0 + 20, H * 0.8); c.fill(); }
      c.restore();
      for (var b = 0; b < 26; b++) { var bx = (b * 97) % W, by = 60 + (b * 61) % 320, br = 1.5 + (b % 4); c.strokeStyle = 'rgba(200,240,255,.35)'; c.lineWidth = 1.2; c.beginPath(); c.arc(bx, by, br, 0, 7); c.stroke(); }
      c.fillStyle = 'rgba(143,239,255,.55)'; c.font = '600 13px Inter, sans-serif'; c.textAlign = 'right';
      ['0 m', '1,000 m', '3,000 m', '5,500 m'].forEach(function (t, i) { var y = 70 + i * 95; c.fillText(t, W - 18, y); c.fillRect(W - 14, y - 4, 10, 2); });
      c.textAlign = 'center'; c.shadowColor = 'rgba(77,227,255,.7)'; c.shadowBlur = 22;
      c.fillStyle = '#eafcff'; c.font = '800 64px "Space Grotesk", Inter, sans-serif'; c.fillText('KRILLION', W / 2 - 20, 150); c.shadowBlur = 0;
      c.fillStyle = '#8fefff'; c.font = '600 16px Inter, sans-serif'; c.fillText('ROBOTICS EDITION', W / 2 - 20, 180);
      c.fillStyle = 'rgba(6,16,31,.85)'; A.rr(c, 150, 214, 300, 54, 12); c.fill(); c.strokeStyle = '#4de3ff'; c.lineWidth = 2; A.rr(c, 150, 214, 300, 54, 12); c.stroke();
      c.fillStyle = '#eafcff'; c.font = '600 22px Inter, sans-serif'; c.textAlign = 'left'; c.fillText('mecanum', 170, 249); c.fillStyle = '#4de3ff'; c.fillRect(268, 230, 2, 24);
      c.textAlign = 'center'; c.fillStyle = '#ffd166'; c.font = '700 20px "Space Grotesk", Inter, sans-serif'; c.fillText('★ Deep cut · +80', W / 2 - 20, 312);
    },
    'autonomous-dash': function (c, W, H) {
      c.fillStyle = '#080a10'; c.fillRect(0, 0, W, H);
      var lg = c.createLinearGradient(0, 0, 170, 0); lg.addColorStop(0, 'rgba(255,75,75,.25)'); lg.addColorStop(1, 'rgba(255,75,75,0)'); c.fillStyle = lg; c.fillRect(0, 0, 170, H);
      var rg = c.createLinearGradient(W, 0, 470, 0); rg.addColorStop(0, 'rgba(75,155,255,.25)'); rg.addColorStop(1, 'rgba(75,155,255,0)'); c.fillStyle = rg; c.fillRect(470, 0, 170, H);
      c.fillStyle = '#434958'; c.fillRect(170, 0, 300, H);
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; for (var ty = 0; ty < H; ty += 100) { c.beginPath(); c.moveTo(170, ty); c.lineTo(470, ty); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3; c.setLineDash([20, 16]); [270, 370].forEach(function (x) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }); c.setLineDash([]);
      c.fillStyle = '#d7dce4'; c.fillRect(160, 0, 10, H); c.fillRect(470, 0, 10, H);
      A.flower(c, 165, 90, 18, 0); A.flower(c, 475, 300, 18, 0);
      A.teamBot(c, 220, 100, { kind: 'fast', color: 'red', num: '9779', face: Math.PI }, 0.3, 54);
      A.teamBot(c, 420, 170, { kind: 'slow', color: 'blue', num: '4466', face: 0 }, 0, 66);
      A.pollen(c, 320, 120, 13, true); A.pollen(c, 320, 170, 13, true); A.nectar(c, 320, 225, 15, 'blue');
      A.phoenix(c, 320, 330, 74, 0, 0);
    }
  };
  function paint() {
    document.querySelectorAll('canvas[data-preview]').forEach(function (cv) {
      var c = cv.getContext('2d'), f = draw[cv.getAttribute('data-preview')];
      if (f) { c.clearRect(0, 0, cv.width, cv.height); f(c, cv.width, cv.height); }
    });
  }
  paint();
  // Draw again once the fonts arrive, so the lettering uses them
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
})();
