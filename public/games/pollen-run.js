// Pollen Run: drive The Phoenix around the BIOBUZZ field collecting pollen. Every ball you carry trails behind you.
// Don't hit the wall, your own trail, or the other team's robot. The HIVE stands on four corner legs: you can drive
// under it, but the legs (striped pads) are solid. Drive under the RED side to launch your trail into the red CELL.
// It tips at the weight of 7 POLLEN (NECTAR weighs about 1.67x as much) for +20, and everything inside falls out:
// the POLLEN you launched plus the three red NECTAR it holds. You can only collect your own (red) NECTAR.
// 4 tips earns the first POLLINATOR ranking point and 7 tips the second (Competition Manual, Table 10-2).
// After a while a rival robot drives in, collects pollen and shoots it into the blue HIVE. Eight shots tip the HIVE
// and seven pollen spill out, then the rival leaves. NECTAR shows up next to the HIVE for bonus points.
(function () {
  var N = 18, T = 34, WALL = 14, SIDE = 64;          // 18x18 grid = 6x6 field tiles, 3 cells per tile
  var FX = SIDE + WALL, FY = WALL;                     // top-left corner of the field
  var W = N * T + 2 * (SIDE + WALL), H = N * T + 2 * WALL;
  var HIVE = { x0: 5, x1: 12, y0: 6, y1: 11 };          // cells the HIVE structure covers
  var HR = { x: FX + HIVE.x0 * T + 4, y: FY + HIVE.y0 * T + 4, w: (HIVE.x1 - HIVE.x0 + 1) * T - 8, h: (HIVE.y1 - HIVE.y0 + 1) * T - 8 };
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var TEAMS = ['1107', '4466', '9779', '16236', '23014', '11115', '7477', '18438'];
  var ENTRY = { x: 17, y: 13 };                        // the rival comes in next to the blue LOADING ZONE
  var RIVAL_FIRST = 8, RIVAL_AGAIN = 10, TIP_AT = 7, TIP_POINTS = 20, RP_TIPS = [4, 7], NECTAR_W = 5 / 3;
  var fx = Arcade.fx(), bg = null;

  // The HIVE's legs: solid cells at its four corners. Everything else under the HIVE is open.
  var LEGS = [[HIVE.x0, HIVE.y0], [HIVE.x0, HIVE.y1], [HIVE.x1, HIVE.y0], [HIVE.x1, HIVE.y1]];
  function underRed(x, y) { return inHive(x, y) && !inLeg(x, y) && x <= (HIVE.x0 + HIVE.x1) / 2; }
  function inLeg(x, y) { return LEGS.some(function (l) { return l[0] === x && l[1] === y; }); }
  function inHive(x, y) { return x >= HIVE.x0 && x <= HIVE.x1 && y >= HIVE.y0 && y <= HIVE.y1; }
  function inField(x, y) { return x >= 0 && y >= 0 && x < N && y < N; }
  function cx(c) { return FX + c * T + T / 2; }
  function cy(c) { return FY + c * T + T / 2; }
  function key(x, y) { return x + ',' + y; }
  function same(a, b) { return a && b && a.x === b.x && a.y === b.y; }
  function taken(d) {
    var t = {}; d.body.forEach(function (c) { t[key(c.x, c.y)] = 1; });
    if (d.pollen) t[key(d.pollen.x, d.pollen.y)] = 1;
    if (d.nectar) t[key(d.nectar.x, d.nectar.y)] = 1;
    d.extra.forEach(function (p) { t[key(p.x, p.y)] = 1; });
    if (d.rival) { t[key(d.rival.cell.x, d.rival.cell.y)] = 1; t[key(d.rival.prev.x, d.rival.prev.y)] = 1; }
    return t;
  }
  function free(d) {
    var t = taken(d), h = d.body[0], c, tries = 0;
    do { c = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; tries++; }
    while ((t[key(c.x, c.y)] || inHive(c.x, c.y) || (tries < 200 && Math.abs(c.x - h.x) + Math.abs(c.y - h.y) < 3)) && tries < 2000);
    return c;
  }
  // Free cells around the HIVE, closest ring first (used for NECTAR and spilled POLLEN).
  function aroundHive(d, ring) {
    var t = taken(d), spots = [];
    for (var x = HIVE.x0 - ring; x <= HIVE.x1 + ring; x++) for (var y = HIVE.y0 - ring; y <= HIVE.y1 + ring; y++)
      if (inField(x, y) && !inHive(x, y) && !t[key(x, y)]) spots.push({ x: x, y: y });
    return spots;
  }
  function turn(g, d2) {
    var d = g.data, cur = d.queue.length ? d.queue[d.queue.length - 1] : d.dir;
    if (DIRS[d2][0] === -DIRS[cur][0] && DIRS[d2][1] === -DIRS[cur][1]) return;
    if (d2 !== cur && d.queue.length < 3) d.queue.push(d2);
  }
  function angleOf(v) { return Math.atan2(v[1], v[0]) + Math.PI / 2; }
  function lerpAngle(a, b, t) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * t; }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }

  // ---------- Rival robot ----------
  // Cells the rival won't drive into: the HIVE, your robot and trail, and the space right around and ahead of you.
  function rivalBlocked(d) {
    var b = {};
    d.body.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    d.prev.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    var h = d.body[0], v = DIRS[d.dir];
    STEPS.forEach(function (s) { b[key(h.x + s[0], h.y + s[1])] = 1; });
    b[key(h.x + v[0] * 2, h.y + v[1] * 2)] = 1; b[key(h.x + v[0] * 3, h.y + v[1] * 3)] = 1;
    return b;
  }
  // Breadth-first search to the nearest cell that passes goal(). Returns the first step, or null.
  function route(from, goal, blocked) {
    var seen = {}, q = [{ x: from.x, y: from.y, first: null }]; seen[key(from.x, from.y)] = 1;
    for (var i = 0; i < q.length; i++) {
      var c = q[i];
      if (i > 0 && goal(c.x, c.y)) return c.first;
      for (var s = 0; s < 4; s++) {
        var nx = c.x + STEPS[s][0], ny = c.y + STEPS[s][1], k = key(nx, ny);
        if (seen[k] || !inField(nx, ny) || inHive(nx, ny) || blocked[k]) continue;
        seen[k] = 1; q.push({ x: nx, y: ny, first: c.first || { x: nx, y: ny } });
      }
    }
    return null;
  }
  function pollenAt(d, x, y) {
    if (d.pollen && d.pollen.x === x && d.pollen.y === y) return 'main';
    for (var i = 0; i < d.extra.length; i++) if (!d.extra[i].fly && d.extra[i].kind !== 'nectar' && d.extra[i].x === x && d.extra[i].y === y) return i;
    return null;
  }
  function shootSpot(x, y) { return x === HIVE.x1 + 1 && y >= HIVE.y0 && y <= HIVE.y1; }
  function rivalStep(g, d, r) {
    var blocked = rivalBlocked(d), next = null;
    if (r.state === 'collect') next = route(r.cell, function (x, y) { return pollenAt(d, x, y) !== null; }, blocked);
    if (r.state === 'toShoot') {
      if (shootSpot(r.cell.x, r.cell.y)) { r.state = 'shoot'; r.shootT = 0.35; r.faceV = [-1, 0]; return null; }
      next = route(r.cell, shootSpot, blocked);
    }
    if (r.state === 'leave') {
      if (same(r.cell, ENTRY)) { r.state = 'exit'; r.exitT = 0; return null; }
      next = route(r.cell, function (x, y) { return x === ENTRY.x && y === ENTRY.y; }, blocked);
    }
    if (r.state === 'collect' && !next && r.carry > 0) { r.state = 'toShoot'; }
    return next;
  }
  function updateRival(g, d, dt) {
    var r = d.rival; if (!r) return;
    if (r.state === 'exit') { r.exitT += dt; if (r.exitT > 0.7) { d.rival = null; d.nextRival = d.eaten + RIVAL_AGAIN; } return; }
    if (r.state === 'shoot') {
      r.shootT -= dt;
      if (r.shootT <= 0 && r.carry > 0) {
        r.carry--; r.shootT = 0.42;
        d.shots.push({ team: 'blue', x0: cx(r.cell.x) - T * 0.4, y0: cy(r.cell.y), x1: HR.x + HR.w * 0.74, y1: HR.y + HR.h * 0.6, p: 0 });
      }
      if (r.carry === 0 && r.shootT <= 0) r.state = d.hive.tipping || d.hive.tipped ? 'leave' : 'collect';
      return;
    }
    r.step += dt * r.speed;
    if (r.step < 1) return;
    r.step = 0;
    r.prev = { x: r.cell.x, y: r.cell.y };
    var p = pollenAt(d, r.cell.x, r.cell.y);
    if (r.state === 'collect' && p !== null) {
      r.carry++;
      if (p === 'main') d.pollen = free(d); else d.extra.splice(p, 1);
      if (r.carry >= 3) r.state = 'toShoot';
    }
    var n = rivalStep(g, d, r);
    if (n) { r.faceV = [n.x - r.cell.x, n.y - r.cell.y]; r.cell = n; r.moving = true; }
    else { r.moving = false; r.step = 0.6; } // wait a moment and try again
  }
  var SIDE_X = { red: 0.26, blue: 0.74 };
  function backOut(t) { if (t <= 0) return 0; if (t >= 1) return 1; var c = 1.5, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }
  function startTip(g, d, h, name) {
    h.tipping = true; h.spilled = false; h.slammed = false; h.tipT = -0.3; h.from = h.tip; d.hive.wobble = 1.6;
    if (name === 'red') {
      h.tips++; g.setScore(g.score + TIP_POINTS);
      fx.pop(HR.x + HR.w * 0.26, HR.y - 10, 'RED HIVE TIPPED! +' + TIP_POINTS, '#ff4b4b');
      var tier = RP_TIPS.indexOf(h.tips);
      if (tier >= 0) { d.rp++; d.rpFlash = 1.6; fx.pop(HR.x + HR.w / 2, HR.y + HR.h + 24, 'POLLINATOR ' + (tier + 1) + ' RP!', '#ffe066'); }
    } else fx.pop(HR.x + HR.w * 0.74, HR.y - 10, 'BLUE HIVE TIPPED!', '#4b9bff');
  }
  // Everything inside falls out: the POLLEN that was scored plus the NECTAR the HIVE was holding
  function spill(d, h, name) {
    var nP = h.pollenIn, nN = h.nectarIn + h.nectar, total = nP + nN;
    var sx = HR.x + HR.w * SIDE_X[name], sy = HR.y + HR.h * 0.5, near = function (s) { return name === 'red' ? s.x <= HIVE.x0 + 3 : s.x >= HIVE.x1 - 3; };
    var spots = [], used = {};
    for (var ring = 1; ring <= 5 && spots.length < total; ring++) aroundHive(d, ring).filter(near).sort(function () { return Math.random() - 0.5; }).forEach(function (c) { var k = key(c.x, c.y); if (!used[k]) { used[k] = 1; spots.push(c); } });
    for (ring = 1; ring <= 5 && spots.length < total; ring++) aroundHive(d, ring).forEach(function (c) { var k = key(c.x, c.y); if (!used[k]) { used[k] = 1; spots.push(c); } });
    spots.slice(0, total).forEach(function (c, i) {
      var it = { x: c.x, y: c.y, sx: sx, sy: sy, fly: 0.45 + i * 0.05, flyMax: 0.45 + i * 0.05 };
      if (i < nN) { it.kind = 'nectar'; it.color = name; if (name === 'blue') it.ttl = 9; }
      d.extra.push(it);
    });
    fx.burst(sx, sy, name === 'red' ? '#ff4b4b' : '#4b9bff', 34, 280);
    var label = (nP ? '+' + nP + ' POLLEN' : '') + (nN ? '  +' + nN + ' ' + name.toUpperCase() + ' NECTAR' : '');
    if (label) fx.pop(sx, HR.y + HR.h + 20, label.trim(), '#ffe066');
    h.nectar = 0; h.pollenIn = 0; h.nectarIn = 0;
  }
  function tipStep(g, d, h, name, dt) {
    if (!h.tipping) return;
    h.tipT += dt / 1.1;
    h.tip = h.from + (h.from ? -1 : 1) * backOut(h.tipT);
    if (h.tipT >= 0 && !h.slammed) {
      h.slammed = true; d.crash = performance.now();
      LEGS.forEach(function (l) { fx.burst(cx(l[0]), cy(l[1]) + T * 0.4, '#c9b48a', 12, 120); });
    }
    if (h.tipT >= 0.45 && !h.spilled) { h.spilled = true; spill(d, h, name); }
    if (h.tipT >= 1) {
      h.tipping = false; h.tip = h.from ? 0 : 1; h.n = 0;
      if (name === 'red') h.nectar = 3;
      else { h.tipped = true; if (d.rival && d.rival.state !== 'shoot' && d.rival.state !== 'exit') d.rival.state = 'leave'; }
    }
  }
  function updateHive(g, d, dt) {
    for (var i = d.shots.length - 1; i >= 0; i--) {
      var s = d.shots[i]; s.p += dt / 0.6;
      var col = s.team === 'red' ? '#ff4b4b' : '#4b9bff';
      if (s.p >= 0 && !s.fired) {   // leaves the shooter: muzzle flash
        s.fired = true; fx.burst(s.x0, s.y0, col, 9, 150); fx.burst(s.x0, s.y0, '#fff3c4', 4, 90);
        d.rings.push({ x: s.x0, y: s.y0, t: 0, c: col, r0: 6, r1: 24 });
        if (s.team === 'red') d.recoil = 1;
      }
      if (s.p < 1) continue;
      d.rings.push({ x: s.x1, y: s.y1, t: 0, c: col, r0: 8, r1: 42 });
      d.shots.splice(i, 1);
      var name = s.team === 'red' ? 'red' : 'blue', h = name === 'red' ? d.red : d.hive, w = s.w || 1;
      if (name === 'red') h.pending = Math.max(0, h.pending - w);
      if (h.tipping) continue;
      h.n += w; if (s.kind === 'nectar') h.nectarIn++; else h.pollenIn++;
      fx.burst(s.x1, s.y1, name === 'red' ? '#ff4b4b' : '#4b9bff', 10, 110);
      d.hive.wobble = Math.max(d.hive.wobble || 0, 0.25 + 0.1 * h.n);
      if (h.n >= TIP_AT - 0.01) startTip(g, d, h, name);
    }
    tipStep(g, d, d.red, 'red', dt);
    tipStep(g, d, d.hive, 'blue', dt);
    d.rpFlash = Math.max(0, (d.rpFlash || 0) - dt);
    d.recoil = Math.max(0, (d.recoil || 0) - dt * 6);
    d.rings.forEach(function (r) { r.t += dt; }); d.rings = d.rings.filter(function (r) { return r.t < 0.45; });
    d.hive.wobble = Math.max(0, (d.hive.wobble || 0) - dt);
    [['red', d.red], ['blue', d.hive]].forEach(function (e) { if (e[1].tipping && e[1].tipT > 0 && Math.random() < dt * 30) fx.burst(HR.x + HR.w * (SIDE_X[e[0]] + (Math.random() - 0.5) * 0.3), HR.y + HR.h * Math.random(), e[0] === 'red' ? '#ff4b4b' : '#4b9bff', 2, 90); });
    d.extra.forEach(function (p) { if (p.fly) p.fly = Math.max(0, p.fly - dt); if (p.ttl != null) p.ttl -= dt; });
    d.extra = d.extra.filter(function (p) { return p.ttl == null || p.ttl > 0; });
  }

  function background(g) {
    var c = document.createElement('canvas'); c.width = W * g.dpr; c.height = H * g.dpr;
    var x = c.getContext('2d'); x.scale(g.dpr, g.dpr);
    Arcade.bioField(x, FX, FY, N * T, { wall: WALL, side: SIDE, hive: false, flowers: false });
    x.strokeStyle = 'rgba(255,255,255,.035)'; x.lineWidth = 1;
    for (var i = 1; i < N; i++) if (i % 3) {
      x.beginPath(); x.moveTo(FX + i * T, FY); x.lineTo(FX + i * T, FY + N * T); x.stroke();
      x.beginPath(); x.moveTo(FX, FY + i * T); x.lineTo(FX + N * T, FY + i * T); x.stroke();
    }
    return c;
  }

  Arcade.game({
    key: 'pollen-run', width: W, height: H,
    title: 'Pollen Run', intro: 'Drive The Phoenix around the BIOBUZZ field and collect pollen. Every ball you pick up trails behind the robot. Drive under the red side of the hive to launch your trail into it. Seven pollen tip it for +20 (nectar is heavier, so it counts for more), and everything inside spills back out, plus three red nectar. Only red nectar is yours to take. Four tips earns a Pollinator ranking point and seven earns a second. Watch the striped corner legs, and stay out of the blue team\'s way when they come in to shoot. Hit the wall, a leg, their robot or your own trail and the match is over.',
    start: function (g) {
      var body = [{ x: 4, y: 14 }];   // just the robot: the trail only grows from what you collect
      g.data = {
        body: body, prev: body.map(function (c) { return { x: c.x, y: c.y }; }), dir: 'right', prevDir: 'right', queue: [], step: 0, speed: 7,
        nectar: null, nectarT: 0, eaten: 0, flash: 0, roll: 0, ghost: null, crash: 0,
        extra: [], rival: null, nextRival: RIVAL_FIRST, shots: [], hive: { n: 0, tip: 0, tipping: false, tipped: false, nectar: 3, pollenIn: 0, nectarIn: 0 },
        red: { n: 0, pending: 0, tip: 0, tipping: false, tipT: 0, from: 0, tips: 0, nectar: 3, pollenIn: 0, nectarIn: 0 }, rp: 0, rpFlash: 0, trail: [], rings: [], recoil: 0
      };
      g.data.pollen = free(g.data);
      fx.clear();
    },
    update: function (g, dt) {
      var d = g.data; d.step += dt * d.speed; d.roll += dt * d.speed * 1.6; d.flash = Math.max(0, d.flash - dt);
      if (d.nectar) { d.nectarT -= dt; if (d.nectarT <= 0) { fx.burst(cx(d.nectar.x), cy(d.nectar.y), d.nectar.color === 'blue' ? '#4b9bff' : '#ff4b4b', 8, 60); d.nectar = null; } }
      // Rival shows up after enough pollen, if the entry is clear
      if (!d.rival && d.eaten >= d.nextRival) {
        var h0 = d.body[0], clear = Math.abs(h0.x - ENTRY.x) + Math.abs(h0.y - ENTRY.y) > 4 && !d.body.some(function (c) { return same(c, ENTRY); });
        if (clear) {
          d.rival = { cell: { x: ENTRY.x, y: ENTRY.y }, prev: { x: N + 1, y: ENTRY.y }, step: 0, speed: 4.2 + Math.min(2.5, d.eaten * 0.04), faceV: [-1, 0], state: 'collect', carry: 0, num: Arcade.pick(TEAMS), moving: true };
          d.hive.tipped = false; d.hive.nectar = 3; d.hive.n = 0; d.hive.pollenIn = 0; d.hive.nectarIn = 0;
          fx.pop(cx(ENTRY.x) - 40, cy(ENTRY.y) - 30, 'TEAM ' + d.rival.num + ' ENTERED!', '#4b9bff');
        }
      }
      updateRival(g, d, dt);
      updateHive(g, d, dt);
      while (d.step >= 1) {
        d.step -= 1;
        d.prevDir = d.dir;
        if (d.queue.length) d.dir = d.queue.shift();
        var h = d.body[0], v = DIRS[d.dir], n = { x: h.x + v[0], y: h.y + v[1] };
        var end = function (title) { d.crash = performance.now(); d.step = 0; fx.burst(cx(h.x), cy(h.y), '#ffb020', 26, 220); g.end(title, 'You scored ' + g.score + ' points, tipped the red hive ' + d.red.tips + (d.red.tips === 1 ? ' time' : ' times') + ' and earned ' + d.rp + ' Pollinator ranking ' + (d.rp === 1 ? 'point.' : 'points.')); };
        if (!inField(n.x, n.y)) return end('Hit the wall!');
        if (inLeg(n.x, n.y)) return end('Hit a hive leg!');
        if (d.rival && d.rival.state !== 'exit' && (same(n, d.rival.cell) || (d.rival.moving && same(n, d.rival.prev)))) return end('Crashed into team ' + d.rival.num + '!');
        for (var i = 0; i < d.body.length - 1; i++) if (same(d.body[i], n)) return end('Tangled up!');
        var old = d.body.map(function (c) { return { x: c.x, y: c.y }; });
        d.body.unshift(n);
        var grow = false;
        d.ghost = null;
        if (same(n, d.pollen)) {
          grow = true; d.eaten++; d.trail.unshift('pollen'); g.setScore(g.score + 1);
          d.ghost = { x: n.x, y: n.y, kind: 'pollen' };
          d.pollen = free(d); d.speed = Math.min(14, d.speed + 0.22);
          if (!d.nectar && d.eaten % 5 === 0) { var sp = aroundHive(d, 1); d.nectar = sp.length ? Arcade.pick(sp) : free(d); d.nectar.color = Math.random() < 0.7 ? 'red' : 'blue'; d.nectarT = 7; }
        }
        for (var e = d.extra.length - 1; e >= 0; e--) if (!d.extra[e].fly && same(d.extra[e], n)) {
          if (d.extra[e].kind === 'nectar' && d.extra[e].color !== 'red') {
            if (!d.extra[e].warned) { d.extra[e].warned = true; fx.pop(cx(n.x), cy(n.y) - 16, 'BLUE NECTAR: NOT YOURS', '#4b9bff'); }
            continue;
          }
          var it = d.extra.splice(e, 1)[0]; grow = true; d.trail.unshift(it.kind === 'nectar' ? 'nectar' : 'pollen');
          if (it.kind === 'nectar') { g.setScore(g.score + 5); d.ghost = { x: n.x, y: n.y, kind: 'red' }; d.flash = 0.35; }
          else { d.eaten++; g.setScore(g.score + 1); d.ghost = { x: n.x, y: n.y, kind: 'pollen' }; }
        }
        if (d.nectar && same(n, d.nectar) && d.nectar.color !== 'red') {
          if (!d.nectar.warned) { d.nectar.warned = true; fx.pop(cx(n.x), cy(n.y) - 16, 'BLUE NECTAR: NOT YOURS', '#4b9bff'); }
        } else if (d.nectar && same(n, d.nectar)) {
          grow = true; d.trail.unshift('nectar'); g.setScore(g.score + 5); d.ghost = { x: n.x, y: n.y, kind: d.nectar.color }; d.nectar = null; d.flash = 0.35;
        }
        if (!grow) d.body.pop();
        d.prev = d.body.map(function (c, i) { return old[Math.min(i, old.length - 1)]; });
        d.prev[0] = old[0];
        // Under the red side of the HIVE: launch the trail you collected into the red CELL
        if (underRed(n.x, n.y) && d.trail.length && !d.red.tipping) {
          var q = 0;
          while (d.trail.length && d.red.n + d.red.pending < TIP_AT - 0.01) {
            var kind = d.trail.pop(), w = kind === 'nectar' ? NECTAR_W : 1, tc = d.body.pop(); d.prev.pop();
            d.red.pending += w;
            var dl = 0.3 + q * 0.22;   // each ball rolls up the trail into the robot, then fires
            d.shots.push({ team: 'red', kind: kind, w: w, tx: cx(tc.x), ty: cy(tc.y), x0: cx(n.x), y0: cy(n.y), x1: HR.x + HR.w * 0.26, y1: HR.y + HR.h * 0.3, p: -dl, delay: dl });
            q++;
          }
          if (q) fx.pop(cx(n.x), cy(n.y) - 16, 'LAUNCH x' + q, '#ff8a8a');
        }
      }
      if (d.ghost && d.step > 0.55 && !d.ghost.done) {
        d.ghost.done = true;
        var gx = cx(d.ghost.x), gy = cy(d.ghost.y);
        if (d.ghost.kind === 'pollen') { fx.burst(gx, gy, '#ffd83a', 14, 150); fx.pop(gx, gy - 10, '+1', '#ffe066'); }
        else { var c = d.ghost.kind === 'blue' ? '#4b9bff' : '#ff4b4b'; fx.burst(gx, gy, c, 24, 210); fx.pop(gx, gy - 10, '+5 NECTAR', c); }
      }
    },
    draw: function (g, ctx) {
      if (!bg) bg = background(g);
      var d = g.data, now = performance.now(), t = now / 1000;
      ctx.save();
      if (d.crash && now - d.crash < 350) { var k = 1 - (now - d.crash) / 350; ctx.translate((Math.random() - 0.5) * 12 * k, (Math.random() - 0.5) * 12 * k); }
      ctx.drawImage(bg, 0, 0, W, H);
      var hive = d.hive || { n: 0, tip: 0 };
      function drawHive() {
        // See-through while any part of you is underneath, so you can still steer
        var under = d.body && d.body.some(function (c) { return inHive(c.x, c.y); });
        d.hiveAlpha = (d.hiveAlpha == null ? 1 : d.hiveAlpha) + ((under ? 0.3 : 1) - (d.hiveAlpha == null ? 1 : d.hiveAlpha)) * 0.2;
        var wob = hive.wobble || 0, sh = Math.min(1, wob) * (hive.tipping ? 5 : 2.5);
        ctx.save();
        if (wob) { ctx.translate(HR.x + HR.w / 2, HR.y + HR.h); ctx.rotate(Math.sin(t * 38) * 0.012 * Math.min(1, wob)); ctx.translate(-(HR.x + HR.w / 2), -(HR.y + HR.h)); ctx.translate(Math.sin(t * 47) * sh, Math.cos(t * 41) * sh * 0.5); }
        ctx.globalAlpha = d.hiveAlpha;
        Arcade.hive(ctx, HR.x, HR.y, HR.w, HR.h, t, { pips: TIP_AT, fill: { red: d.red ? Math.min(1, d.red.n / TIP_AT) : 0, blue: Math.min(1, (hive.n || 0) / TIP_AT) }, tip: { red: d.red ? d.red.tip : 0, blue: hive.tip }, nectar: { red: d.red ? d.red.nectar : 3, blue: hive.nectar == null ? 3 : hive.nectar } });
        ctx.restore();
        // The legs: solid, with hazard stripes so you can see where not to drive
        LEGS.forEach(function (l) {
          var lx = FX + l[0] * T + 5, ly = FY + l[1] * T + 5, ls = T - 10;
          ctx.save(); Arcade.rr(ctx, lx, ly, ls, ls, 5); ctx.clip();
          ctx.fillStyle = '#16181d'; ctx.fillRect(lx, ly, ls, ls);
          ctx.fillStyle = '#ffcc00'; for (var k = -ls; k < ls * 2; k += 10) { ctx.beginPath(); ctx.moveTo(lx + k, ly); ctx.lineTo(lx + k + 5, ly); ctx.lineTo(lx + k + 5 - ls, ly + ls); ctx.lineTo(lx + k - ls, ly + ls); ctx.fill(); }
          ctx.restore();
          var pg = ctx.createLinearGradient(lx + ls * 0.25, 0, lx + ls * 0.75, 0); pg.addColorStop(0, '#eef1f5'); pg.addColorStop(1, '#7d8696');
          ctx.fillStyle = pg; Arcade.rr(ctx, lx + ls * 0.25, ly + ls * 0.25, ls * 0.5, ls * 0.5, 3); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5; Arcade.rr(ctx, lx, ly, ls, ls, 5); ctx.stroke();
        });
      }
      // Shadow the HIVE casts on the floor (drawn under the robots)
      ctx.fillStyle = 'rgba(0,0,0,.32)'; Arcade.rr(ctx, HR.x + 6, HR.y + 10, HR.w, HR.h, 16); ctx.fill();
      var u = T * 3, fr = u * 0.2;
      [[FX + 2 * u, FY - WALL * 0.2], [FX + N * T + WALL * 0.2, FY + 2 * u], [FX + 4 * u, FY + N * T + WALL * 0.2], [FX - WALL * 0.2, FY + 4 * u]].forEach(function (p) { Arcade.flower(ctx, p[0], p[1], fr, t); });

      if (!d.body) { // title screen
        Arcade.phoenix(ctx, cx(5), cy(14), T * 1.32, Math.PI / 2, t);
        Arcade.pollen(ctx, cx(9), cy(14), T * 0.46, true, t);
        Arcade.teamBot(ctx, cx(15), cy(5), { kind: 'normal', color: 'blue', num: '1107', face: -Math.PI / 2 }, t, T * 1.3);
        drawHive(); ctx.restore(); fx.draw(ctx); return;
      }
      var f = g.running ? ease(d.step) : 1;
      var bob = 1 + 0.08 * Math.sin(t * 5);
      Arcade.pollen(ctx, cx(d.pollen.x), cy(d.pollen.y), T * 0.46 * bob, true, t * 0.8);
      // Spilled pollen (flying out of the HIVE, then sitting on the field)
      d.extra.forEach(function (p, i) {
        var tx = cx(p.x), ty = cy(p.y);
        if (p.fly) {
          var q = 1 - p.fly / p.flyMax, sx = p.sx || HR.x + HR.w * 0.74, sy = p.sy || HR.y + HR.h * 0.5;
          var x = sx + (tx - sx) * q, y = sy + (ty - sy) * q - Math.sin(Math.PI * q) * 70;
          if (p.kind === 'nectar') Arcade.nectar(ctx, x, y, T * 0.5 * (1 + 0.5 * Math.sin(Math.PI * q)), p.color || 'blue', t * 6 + i);
          else Arcade.pollen(ctx, x, y, T * 0.42 * (1 + 0.5 * Math.sin(Math.PI * q)), false, t * 6 + i);
        } else if (p.kind === 'nectar') { ctx.globalAlpha = p.ttl != null && p.ttl < 2 ? 0.35 + 0.65 * Math.abs(Math.sin(p.ttl * 9)) : p.color === 'red' ? 1 : 0.75; Arcade.nectar(ctx, tx, ty, T * 0.5 * (1 + 0.06 * Math.sin(t * 5 + i)), p.color || 'blue', t + i); ctx.globalAlpha = 1; }
        else Arcade.pollen(ctx, tx, ty, T * 0.42 * (1 + 0.05 * Math.sin(t * 5 + i)), true, t * 0.8 + i);
      });
      if (d.nectar) {
        ctx.globalAlpha = d.nectarT < 2 ? 0.35 + 0.65 * Math.abs(Math.sin(d.nectarT * 9)) : 1;
        Arcade.nectar(ctx, cx(d.nectar.x), cy(d.nectar.y), T * 0.5 * bob, d.nectar.color, t);
        ctx.globalAlpha = 1;
      }
      if (d.ghost && !d.ghost.done) {
        var gs = 1 - f * 0.6;
        if (d.ghost.kind === 'pollen') Arcade.pollen(ctx, cx(d.ghost.x), cy(d.ghost.y), T * 0.46 * gs, false);
        else Arcade.nectar(ctx, cx(d.ghost.x), cy(d.ghost.y), T * 0.5 * gs, d.ghost.kind);
      }
      for (var i = d.body.length - 1; i >= 1; i--) {
        var a = d.prev[i] || d.body[i], b = d.body[i];
        var bx = cx(a.x) + (cx(b.x) - cx(a.x)) * f, by = cy(a.y) + (cy(b.y) - cy(a.y)) * f;
        if ((d.trail || [])[i - 1] === 'nectar') Arcade.nectar(ctx, bx, by, T * 0.42, 'red', d.roll + i * 0.7);
        else Arcade.pollen(ctx, bx, by, T * 0.38, false, d.roll + i * 0.7);
      }
      // Rival robot
      var r = d.rival;
      if (r) {
        var rf = r.state === 'shoot' || !r.moving ? 1 : ease(Math.min(1, r.step));
        var rx = cx(r.prev.x) + (cx(r.cell.x) - cx(r.prev.x)) * rf, ry = cy(r.prev.y) + (cy(r.cell.y) - cy(r.prev.y)) * rf;
        if (r.state === 'exit') { rx = cx(ENTRY.x) + r.exitT * T * 4; ry = cy(ENTRY.y); ctx.globalAlpha = Math.max(0, 1 - r.exitT / 0.7); }
        r.face = r.face == null ? angleOf(r.faceV) : lerpAngle(r.face, r.state === 'exit' ? angleOf([1, 0]) : angleOf(r.faceV), 0.25);
        Arcade.teamBot(ctx, rx, ry, { kind: 'normal', color: 'blue', num: r.num, face: r.face, loaded: r.carry }, t, T * 1.3);
        ctx.globalAlpha = 1;
      }
      var h0 = d.prev[0] || d.body[0], h1 = d.body[0];
      var hx = cx(h0.x) + (cx(h1.x) - cx(h0.x)) * f, hy = cy(h0.y) + (cy(h1.y) - cy(h0.y)) * f;
      var ang = lerpAngle(angleOf(DIRS[d.prevDir]), angleOf(DIRS[d.dir]), ease(f * 2));
      var rk = (d.recoil || 0) * 4; Arcade.phoenix(ctx, hx - Math.sin(ang) * rk, hy + Math.cos(ang) * rk, T * 1.32, ang, d.roll / 6);
      drawHive();
      // Shots flying into the HIVE: shadow on the floor, a motion streak, spin, and a landing ripple
      (d.shots || []).forEach(function (s) {
        var nect = s.kind === 'nectar', col = s.team === 'red' ? '255,75,75' : '75,155,255';
        function ball(x, y, r, spin) { if (nect) Arcade.nectar(ctx, x, y, r * 1.1, 'red', spin); else Arcade.pollen(ctx, x, y, r, false, spin); }
        if (s.p < 0) {   // rolling up the trail into the robot
          if (s.tx == null) return;
          var k = ease(1 + s.p / s.delay * 1.25);
          ball(s.tx + (s.x0 - s.tx) * k, s.ty + (s.y0 - s.ty) * k, T * 0.38 * (1 - 0.25 * k), s.p * 20);
          return;
        }
        var q = s.p, h = Math.sin(Math.PI * q), arc = 95;
        var gx = s.x0 + (s.x1 - s.x0) * q, gy = s.y0 + (s.y1 - s.y0) * q;
        ctx.fillStyle = 'rgba(0,0,0,' + (0.32 * (1 - 0.6 * h)) + ')';
        ctx.beginPath(); ctx.ellipse(gx + 6, gy + 8, T * 0.3 * (1 - 0.4 * h), T * 0.14 * (1 - 0.4 * h), 0, 0, Math.PI * 2); ctx.fill();
        var r = T * 0.36 * (1 + 0.55 * h) * (1 - 0.25 * q);
        for (var k2 = 4; k2 >= 1; k2--) {   // motion streak
          var pq = Math.max(0, q - k2 * 0.035), px = s.x0 + (s.x1 - s.x0) * pq, py = s.y0 + (s.y1 - s.y0) * pq - Math.sin(Math.PI * pq) * arc;
          ctx.fillStyle = 'rgba(' + (nect ? col : '255,216,58') + ',' + (0.22 - k2 * 0.04) + ')';
          ctx.beginPath(); ctx.arc(px, py, r * (1 - k2 * 0.12), 0, Math.PI * 2); ctx.fill();
        }
        ball(gx, gy - h * arc, r, q * 14);
      });
      (d.rings || []).forEach(function (r) {
        var k = r.t / 0.45;
        ctx.strokeStyle = 'rgba(' + (r.c === '#ff4b4b' ? '255,75,75' : '75,155,255') + ',' + (0.9 * (1 - k)) + ')'; ctx.lineWidth = 3 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * ease(k), 0, Math.PI * 2); ctx.stroke();
      });
      ctx.restore();
      // Pollinator ranking point tracker in the red ALLIANCE AREA
      var px = 6, py = FY + 6, pw = SIDE - 12;
      ctx.fillStyle = d.rpFlash ? 'rgba(255,224,102,' + (0.25 + 0.25 * Math.sin(t * 20)) + ')' : 'rgba(0,0,0,.45)'; Arcade.rr(ctx, px, py, pw, 82, 8); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffb4b4';
      ctx.font = '700 9px "Space Grotesk", Inter, sans-serif'; ctx.fillText('TIPS ' + d.red.tips + '/' + (d.red.tips < 4 ? 4 : 7), px + pw / 2, py + 12);
      for (var pi = 0; pi < 7; pi++) {
        ctx.fillStyle = pi < d.red.tips ? '#ff4b4b' : 'rgba(255,255,255,.16)';
        ctx.beginPath(); ctx.arc(px + 8 + pi * 6.6 + (pi >= 4 ? 2 : 0), py + 27, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffe066'; ctx.font = '700 9px "Space Grotesk", Inter, sans-serif'; ctx.fillText('POLLINATOR', px + pw / 2, py + 46);
      ctx.font = '700 20px "Space Grotesk", Inter, sans-serif'; ctx.fillText(d.rp + ' RP', px + pw / 2, py + 66);
      if (d.flash) { ctx.fillStyle = 'rgba(255,255,255,' + d.flash * 0.35 + ')'; ctx.fillRect(0, 0, W, H); }
      fx.draw(ctx);
    },
    keyDown: function (g, k) { if (DIRS[k]) turn(g, k); },
    swipe: function (g, dir) { turn(g, dir); }
  });
})();
