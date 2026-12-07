// Still pictures of each game for the cards on /games.
(function () {
  var A = window.Arcade;
  var draw = {
    'pollen-run': function (c, W, H) {
      A.field(c, 0, 0, W, H, 80); c.strokeStyle = '#7d8696'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6);
      [[150, 200], [190, 200], [230, 200], [270, 200], [270, 160]].forEach(function (p) { A.pollen(c, p[0], p[1], 15); });
      A.robot(c, 318, 160, 46, 0, { label: false }); A.pollen(c, 470, 160, 14, true); A.nectar(c, 520, 290, 14);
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
      A.field(c, 0, 0, W, H, 80); c.fillStyle = '#2b303b'; c.fillRect(170, 0, 300, H);
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.setLineDash([20, 16]); [270, 370].forEach(function (x) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }); c.setLineDash([]);
      A.robot(c, 220, 110, 66, Math.PI / 2, { color: '#2f6fd8', label: '1107' }); A.pollen(c, 420, 150, 15, true);
      c.fillStyle = '#c3cad6'; c.fillRect(272, 200, 96, 24); c.fillStyle = '#e04848'; [272, 320].forEach(function (x) { c.fillRect(x, 200, 24, 24); });
      A.phoenix(c, 320, 330, 80, 0, 0);
    }
  };
  document.querySelectorAll('canvas[data-preview]').forEach(function (cv) {
    var c = cv.getContext('2d'), f = draw[cv.getAttribute('data-preview')];
    if (f) f(c, cv.width, cv.height);
  });
})();
