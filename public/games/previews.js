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
      var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1220'); g.addColorStop(1, '#1b2232'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#9aa3b2'; c.fillRect(380, 0, 60, 120); c.fillRect(380, 260, 60, H - 290); c.fillRect(560, 0, 60, 170); c.fillRect(560, 310, 60, H - 340);
      c.fillStyle = '#2b303b'; c.fillRect(0, H - 30, W, 30); A.robotSide(c, 210, 200, 80, -0.25, 0.9);
    },
    'parts-sort': function (c, W, H) {
      c.fillStyle = '#10141c'; c.fillRect(0, 0, W, H); c.fillStyle = '#1a1f2a'; c.fillRect(W / 2 - 60, 0, 120, 280);
      A.part(c, 'motor', W / 2, 90, 80); A.part(c, 'gear', W / 2, 210, 70);
      [['Hardware', '#9aa3b2'], ['Electronics', '#38bdf8'], ['3D prints', '#ff7a3d']].forEach(function (b, i) {
        var x = W / 2 + (i - 1) * 205; c.strokeStyle = b[1]; c.lineWidth = 3; A.rr(c, x - 90, 300, 180, 80, 12); c.stroke();
        c.fillStyle = '#e9edf6'; c.font = '600 20px Inter,sans-serif'; c.textAlign = 'center'; c.fillText(b[0], x, 346);
      });
    },
    'build-season': function (c, W, H) {
      c.fillStyle = '#10141c'; c.fillRect(0, 0, W, H);
      var g = c.createRadialGradient(200, 170, 10, 200, 200, 110); g.addColorStop(0, '#ffd27a'); g.addColorStop(1, '#ff5a1f');
      c.fillStyle = g; c.beginPath(); c.arc(200, 200, 105, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1a0b02'; c.font = '700 30px Inter,sans-serif'; c.textAlign = 'center'; c.fillText('$', 200, 212);
      c.fillStyle = '#e9edf6'; c.font = '700 42px Inter,sans-serif'; c.fillText('$12,480', 200, 62);
      ['Drivetrain ✓', 'Intake ✓', 'Shooter'].forEach(function (t, i) { c.fillStyle = '#171c26'; A.rr(c, 360, 90 + i * 74, 240, 58, 10); c.fill(); c.fillStyle = i < 2 ? '#7ee2a8' : '#ffb020'; c.font = '600 20px Inter,sans-serif'; c.textAlign = 'left'; c.fillText(t, 380, 126 + i * 74); });
    },
    'pit-memory': function (c, W, H) {
      c.fillStyle = '#10141c'; c.fillRect(0, 0, W, H);
      var ids = ['gear', null, 'battery', null, null, 'gear', null, 'camera'];
      ids.forEach(function (id, i) {
        var x = 70 + (i % 4) * 130, y = 60 + Math.floor(i / 4) * 150;
        c.fillStyle = id ? '#171c26' : '#2a1408'; A.rr(c, x, y, 110, 130, 12); c.fill();
        if (id) A.part(c, id, x + 55, y + 65, 70); else { c.fillStyle = 'rgba(255,176,32,.35)'; c.font = '700 40px Inter,sans-serif'; c.textAlign = 'center'; c.fillText('FB', x + 55, y + 80); }
      });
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
  document.querySelectorAll('canvas[data-preview]').forEach(function (cv) {
    var c = cv.getContext('2d'), f = draw[cv.getAttribute('data-preview')];
    if (f) f(c, cv.width, cv.height);
  });
})();
