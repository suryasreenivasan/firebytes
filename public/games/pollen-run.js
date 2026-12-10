// Pollen Run: a BIOBUZZ match for The Phoenix (red) against a blue robot, scored with the real point values from
// the 2026-27 Competition Manual (Table 10-2). Program AUTO (30 s max), then 2:00 of TELEOP.
// - Robots start in their LOADING ZONE with 4 pre-loaded POLLEN and can hold 4 at a time (G407).
// - Drive under the red side of the HIVE to LAUNCH. It tips at the weight of 8 POLLEN (5 NECTAR or 3 + 3 also
//   work): +20, everything inside (including the 3 NECTAR it starts with) rolls out, and 1 of the 5 red NECTAR
//   in the ALLIANCE AREA enters the field. With 1:00 left, all remaining NECTAR enters.
// - FLOWERS start with 4 POLLEN you can take out. In the last minute (G410) you fill them: bottom-most NECTAR
//   earns that alliance 5, the top-most NECTAR owns the FLOWER for 2 per POLLEN/NECTAR inside.
// - End of match: 2 per ball left in your up-facing CELL, 1 per ball in your GARDEN, 5 for PARK in the
//   LOADING ZONE. LEAVE is 3 and AUTO PARK 5. Controlling blue NECTAR (G408) draws a warning, then fouls.
(function () {
  var N = 18, T = 34, WALL = 14, SIDE = 64;          // 18x18 grid = 6x6 field tiles, 3 cells per tile
  var FX = SIDE + WALL, FY = WALL;                     // top-left corner of the field
  var W = N * T + 2 * (SIDE + WALL), H = N * T + 2 * WALL;
  var HIVE = { x0: 5, x1: 12, y0: 6, y1: 11 };          // cells the HIVE structure covers
  var HR = { x: FX + HIVE.x0 * T + 4, y: FY + HIVE.y0 * T + 4, w: (HIVE.x1 - HIVE.x0 + 1) * T - 8, h: (HIVE.y1 - HIVE.y0 + 1) * T - 8 };
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var TEAMS = ['1107', '4466', '9779', '16236', '23014', '11115', '7477', '18438'];
  var TIP_AT = 8, TIP_POINTS = 20, RP_TIPS = [4, 7], NECTAR_W = 5 / 3, CAP = 4;
  var AUTO_MAX = 30, TELEOP = 120, PLAN_MAX = 40, SPEED = 7.5, FOUL = 5, BOTTOM_NECTAR = 5, FLOWER_BALL = 2, CELL_BALL = 2, LEAVE = 3, PARK = 5, BANK = 5, FLOWER_CAP = 8;
  var START = { x: 0, y: 4 };
  var LZ = { red: [{ x: 0, y: 3 }, { x: 0, y: 4 }, { x: 0, y: 5 }], blue: [{ x: 17, y: 12 }, { x: 17, y: 13 }, { x: 17, y: 14 }] };
  function inLZ(team, c) { return LZ[team].some(function (z) { return same(z, c); }); }
  function inGarden(team, x, y) { return team === 'red' ? x <= 2 && y >= 15 : x >= 15 && y <= 2; }
  var u = T * 3;
  // FLOWERs on the field walls, and the two cells in front of each one where a robot can reach it
  var FLOWERS = [
    { px: FX + 2 * u, py: FY - WALL * 0.2, cells: [{ x: 5, y: 0 }, { x: 6, y: 0 }] },
    { px: FX + N * T + WALL * 0.2, py: FY + 2 * u, cells: [{ x: 17, y: 5 }, { x: 17, y: 6 }] },
    { px: FX + 4 * u, py: FY + N * T + WALL * 0.2, cells: [{ x: 11, y: 17 }, { x: 12, y: 17 }] },
    { px: FX - WALL * 0.2, py: FY + 4 * u, cells: [{ x: 0, y: 11 }, { x: 0, y: 12 }] }
  ];
  var PANEL_Y = FY + N * T - 168;
  var BTN = { undo: { x: W / 2 - 130, y: PANEL_Y + 76, w: 110, h: 32 }, run: { x: W / 2 + 20, y: PANEL_Y + 76, w: 110, h: 32 } };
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
  function flowerAt(x, y) { for (var i = 0; i < FLOWERS.length; i++) if (FLOWERS[i].cells.some(function (c) { return c.x === x && c.y === y; })) return i; return -1; }
  function weight(k) { return k === 'pollen' ? 1 : NECTAR_W; }
  function taken(d) {
    var t = {}; d.body.forEach(function (c) { t[key(c.x, c.y)] = 1; });
    if (d.pollen) t[key(d.pollen.x, d.pollen.y)] = 1;
    if (d.nectar) t[key(d.nectar.x, d.nectar.y)] = 1;
    d.extra.forEach(function (p) { t[key(p.x, p.y)] = 1; });
    if (d.rival) { t[key(d.rival.cell.x, d.rival.cell.y)] = 1; t[key(d.rival.prev.x, d.rival.prev.y)] = 1; }
    return t;
  }
  function open(t, x, y) { return inField(x, y) && !inHive(x, y) && !t[key(x, y)] && flowerAt(x, y) < 0; }
  function free(d) {
    var t = taken(d), h = d.body[0], c, tries = 0;
    do { c = { x: Math.floor(Math.random() * N), y: Math.floor(Math.random() * N) }; tries++; }
    while ((!open(t, c.x, c.y) || (tries < 200 && Math.abs(c.x - h.x) + Math.abs(c.y - h.y) < 3)) && tries < 2000);
    return c;
  }
  function aroundHive(d, ring) {
    var t = taken(d), spots = [];
    for (var x = HIVE.x0 - ring; x <= HIVE.x1 + ring; x++) for (var y = HIVE.y0 - ring; y <= HIVE.y1 + ring; y++)
      if (open(t, x, y)) spots.push({ x: x, y: y });
    return spots;
  }
  // Balls rolling out across the field from (sx, sy). list: [{ kind, color }]. near: optional { x, y, r } limit.
  function scatter(d, list, sx, sy, near) {
    var t = taken(d);
    list.forEach(function (b, i) {
      var c = null;
      for (var tries = 0; tries < 400 && !c; tries++) {
        var x = Math.floor(Math.random() * N), y = Math.floor(Math.random() * N);
        if (near && Math.abs(x - near.x) + Math.abs(y - near.y) > near.r) continue;
        if (open(t, x, y)) c = { x: x, y: y };
      }
      if (!c) return;
      t[key(c.x, c.y)] = 1;
      var dist = Math.hypot(cx(c.x) - sx, cy(c.y) - sy), dur = 0.5 + dist / 330;
      d.extra.push({ x: c.x, y: c.y, kind: b.kind, color: b.color, sx: sx, sy: sy, dist: dist, flyMax: dur, fly: dur + i * 0.07 });
    });
  }
  function turn(g, d2) {
    var d = g.data, cur = d.queue.length ? d.queue[d.queue.length - 1] : d.dir;
    if (!d.stopped && DIRS[d2][0] === -DIRS[cur][0] && DIRS[d2][1] === -DIRS[cur][1]) return;
    if (d.stopped && !d.queue.length) { d.queue.push(d2); return; }
    if (d2 !== cur && d.queue.length < 3) d.queue.push(d2);
  }
  function angleOf(v) { return Math.atan2(v[1], v[0]) + Math.PI / 2; }
  function lerpAngle(a, b, t) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * t; }
  function ease(t) { return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t); }
  function clock(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function lastMin(d) { return d.phase === 'teleop' && d.clock <= 60; }
  function addPts(g, d, team, n) {
    if (team === 'red') g.setScore(g.score + n); else d.blue += n;
    return n;
  }

  // ---------- Program the autonomous path ----------
  function addPlan(d, k) {
    var last = d.planCells[d.planCells.length - 1], v = DIRS[k];
    var prevDir = d.plan[d.plan.length - 1];
    if (prevDir && DIRS[prevDir][0] === -v[0] && DIRS[prevDir][1] === -v[1]) { d.plan.pop(); d.planCells.pop(); return; } // backing up undoes
    var n = { x: last.x + v[0], y: last.y + v[1] };
    if (!inField(n.x, n.y) || inLeg(n.x, n.y) || d.plan.length >= PLAN_MAX) { d.bump = performance.now(); return; }
    d.plan.push(k); d.planCells.push(n);
  }
  function runAuto(g, d) {
    d.phase = 'auto'; d.clock = 0; d.idleT = 0; d.stopped = !d.plan.length; d.step = 0;
    fx.pop(W / 2, FY + 60, 'AUTO!', '#ffe066');
  }
  function startTeleop(g, d) {
    if (inLZ('red', d.body[0])) fx.pop(cx(d.body[0].x) + 30, cy(d.body[0].y) - 20, 'AUTO PARK +' + addPts(g, d, 'red', PARK), '#ff8a8a');
    if (inLZ('blue', d.rival.cell)) addPts(g, d, 'blue', PARK);
    d.phase = 'teleop'; d.clock = TELEOP; d.stopped = true; d.queue = []; d.plan = [];
    fx.pop(W / 2, FY + 60, 'TELEOP  2:00', '#ffe066');
  }
  function finish(g, d) {
    var got = { red: {}, blue: {} };
    function add(team, what, n, x, y) { if (!n) return; addPts(g, d, team, n); got[team][what] = (got[team][what] || 0) + n; if (x != null) fx.pop(x, y, '+' + n, team === 'red' ? '#ff4b4b' : '#4b9bff'); }
    // FLOWERS: bottom-most NECTAR bonus and ownership
    d.flowers.forEach(function (f, i) {
      var F = FLOWERS[i], nect = f.stack.filter(function (k) { return k !== 'pollen'; });
      if (!nect.length) return;
      add(nect[0], 'flowers', BOTTOM_NECTAR, F.px, F.py + 20);
      add(nect[nect.length - 1], 'flowers', FLOWER_BALL * f.stack.length, F.px, F.py + 38);
    });
    // Balls left in each up-facing CELL
    add('red', 'cell', CELL_BALL * (d.red.contents.length + d.red.nectar), HR.x + HR.w * 0.26, HR.y + HR.h + 20);
    add('blue', 'cell', CELL_BALL * (d.hive.contents.length + d.hive.nectar), HR.x + HR.w * 0.74, HR.y + HR.h + 20);
    // GARDENS: 1 per ball resting in it, whoever put it there
    d.extra.forEach(function (p) { if (inGarden('red', p.x, p.y)) add('red', 'garden', 1); else if (inGarden('blue', p.x, p.y)) add('blue', 'garden', 1); });
    // PARK
    if (inLZ('red', d.body[0])) add('red', 'park', PARK, cx(d.body[0].x), cy(d.body[0].y) - 20);
    if (inLZ('blue', d.rival.cell)) add('blue', 'park', PARK);
    var res = g.score > d.blue ? 'win' : g.score < d.blue ? 'loss' : 'tie', rp = (res === 'win' ? 3 : res === 'tie' ? 1 : 0) + d.rp;
    var title = res === 'win' ? 'Red wins!' : res === 'loss' ? 'Blue wins' : 'It\'s a tie';
    var r = got.red, parts = [];
    if (r.flowers) parts.push(r.flowers + ' from flowers'); if (r.cell) parts.push(r.cell + ' left in your cell'); if (r.garden) parts.push(r.garden + ' in your garden'); if (r.park) parts.push(r.park + ' for parking');
    g.end(title, 'Red ' + g.score + ', blue ' + d.blue + '. You tipped the red hive ' + d.red.tips + (d.red.tips === 1 ? ' time' : ' times') + (parts.length ? ', and the buzzer added ' + parts.join(', ') : '') + '. ' + rp + ' ranking ' + (rp === 1 ? 'point' : 'points') + ' earned.');
  }
  // One NECTAR from the ALLIANCE AREA enters the field near that alliance's wall
  function enterNectar(d, team, n) {
    var list = []; while (n-- > 0 && d.bank[team] > 0) { d.bank[team]--; list.push({ kind: 'nectar', color: team }); }
    if (!list.length) return;
    if (team === 'red') scatter(d, list, FX - 10, cy(9), { x: 1, y: 9, r: 4 });
    else scatter(d, list, FX + N * T + 10, cy(8), { x: 16, y: 8, r: 4 });
  }

  // ---------- FLOWERs ----------
  // In the last minute: put a ball in the top of the FLOWER (NECTAR decides who owns it)
  function placeInFlower(d, i, team, kind) {
    var f = d.flowers[i], F = FLOWERS[i], col = team === 'red' ? '#ff4b4b' : '#4b9bff';
    var before = owner(f);
    f.stack.push(kind); f.cool = 0.5;
    fx.burst(F.px, F.py, kind === 'pollen' ? '#ffd83a' : col, 16, 150);
    var now = owner(f);
    if (kind !== 'pollen') fx.pop(F.px, F.py + 24, before && before !== now ? 'FLOWER STOLEN!' : now === team ? 'YOU OWN IT' : 'NECTAR IN', col);
    else fx.pop(F.px, F.py + 24, 'POLLEN IN', '#ffe066');
  }
  function owner(f) { for (var i = f.stack.length - 1; i >= 0; i--) if (f.stack[i] !== 'pollen') return f.stack[i]; return null; }
  function takeFromFlower(d, i) {
    var f = d.flowers[i];
    if (!f.stack.length || f.stack[f.stack.length - 1] !== 'pollen') return false;
    f.stack.pop(); f.cool = 0.5; fx.burst(FLOWERS[i].px, FLOWERS[i].py, '#ffd83a', 10, 120);
    return true;
  }

  // ---------- Blue robot ----------
  function rivalBlocked(d) {
    var b = {};
    d.body.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    d.prev.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    var h = d.body[0], v = DIRS[d.dir];
    STEPS.forEach(function (s) { b[key(h.x + s[0], h.y + s[1])] = 1; });
    if (!d.stopped) { b[key(h.x + v[0] * 2, h.y + v[1] * 2)] = 1; b[key(h.x + v[0] * 3, h.y + v[1] * 3)] = 1; }
    return b;
  }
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
    for (var i = 0; i < d.extra.length; i++) if (d.extra[i].fly <= 0 && d.extra[i].kind !== 'nectar' && d.extra[i].x === x && d.extra[i].y === y) return i;
    return null;
  }
  function shootSpot(x, y) { return x === HIVE.x1 + 1 && y >= HIVE.y0 + 1 && y <= HIVE.y1 - 1; }
  function flowerPollen(d, x, y) { var i = flowerAt(x, y); return i >= 0 && !lastMin(d) && d.flowers[i].stack[d.flowers[i].stack.length - 1] === 'pollen'; }
  function rivalStep(g, d, r) {
    var blocked = rivalBlocked(d), next = null;
    if (r.state === 'park') { if (inLZ('blue', r.cell)) return null; return route(r.cell, function (x, y) { return inLZ('blue', { x: x, y: y }); }, blocked); }
    if (r.state === 'flower') {
      if (flowerAt(r.cell.x, r.cell.y) === r.target) {
        var loose = -1; d.extra.forEach(function (p, i) { if (p.kind === 'nectar' && p.color === 'blue' && p.fly <= 0) loose = i; });
        if (loose >= 0) d.extra.splice(loose, 1); else d.bank.blue--;
        placeInFlower(d, r.target, 'blue', 'blue'); r.state = r.carry ? 'toShoot' : 'collect'; r.flowerT = 9 + Math.random() * 6; return null;
      }
      next = route(r.cell, function (x, y) { return flowerAt(x, y) === r.target; }, blocked);
      if (!next) r.wait = (r.wait || 0) + 1;
      if (r.wait > 12) { r.wait = 0; r.state = 'collect'; r.flowerT = 5; }
      return next;
    }
    if (r.state === 'collect') {
      next = route(r.cell, function (x, y) { return pollenAt(d, x, y) !== null || flowerPollen(d, x, y); }, blocked);
      if (!next && r.carry > 0) r.state = 'toShoot';
    }
    if (r.state === 'toShoot') {
      if (shootSpot(r.cell.x, r.cell.y)) { r.state = 'shoot'; r.shootT = 0.35; r.faceV = [-1, 0]; return null; }
      next = route(r.cell, shootSpot, blocked);
    }
    return next;
  }
  function updateRival(g, d, dt) {
    var r = d.rival;
    if (d.phase === 'teleop' && d.clock < 9 && r.state !== 'shoot') r.state = 'park';
    r.flowerT -= dt;
    var nectarLeft = d.bank.blue > 0 || d.extra.some(function (p) { return p.kind === 'nectar' && p.color === 'blue'; });
    if (r.state === 'collect' && lastMin(d) && r.flowerT <= 0 && nectarLeft) {
      var choices = [0, 1, 2, 3].filter(function (i) { return owner(d.flowers[i]) !== 'blue' && d.flowers[i].stack.length < FLOWER_CAP; });
      if (choices.length) { r.target = Arcade.pick(choices); r.state = 'flower'; r.wait = 0; } else r.flowerT = 6;
    }
    if (r.state === 'shoot') {
      r.shootT -= dt;
      if (r.shootT <= 0 && r.carry > 0) {
        r.carry--; r.shootT = 0.6;
        d.shots.push({ team: 'blue', kind: 'pollen', w: 1, x0: cx(r.cell.x) - T * 0.4, y0: cy(r.cell.y), x1: HR.x + HR.w * 0.74, y1: HR.y + HR.h * 0.3, p: 0 });
      }
      if (r.carry === 0 && r.shootT <= 0) r.state = 'collect';
      return;
    }
    r.step += dt * r.speed;
    if (r.step < 1) return;
    r.step = 0;
    if (!r.left && !same(r.cell, r.start)) { r.left = true; if (d.phase === 'auto') addPts(g, d, 'blue', LEAVE); }
    r.prev = { x: r.cell.x, y: r.cell.y };
    if ((r.state === 'collect' || r.state === 'toShoot') && r.carry < CAP) {
      var p = pollenAt(d, r.cell.x, r.cell.y), fi = flowerAt(r.cell.x, r.cell.y);
      if (p !== null) { r.carry++; if (p === 'main') d.pollen = null; else d.extra.splice(p, 1); }
      else if (fi >= 0 && flowerPollen(d, r.cell.x, r.cell.y) && takeFromFlower(d, fi)) r.carry++;
      if (r.carry >= 3) r.state = 'toShoot';
    }
    var n = rivalStep(g, d, r);
    if (n) { r.faceV = [n.x - r.cell.x, n.y - r.cell.y]; r.cell = n; r.moving = true; }
    else { r.moving = false; r.step = 0.3; }
  }

  // ---------- HIVE ----------
  var SIDE_X = { red: 0.26, blue: 0.74 };
  function backOut(t) { if (t <= 0) return 0; if (t >= 1) return 1; var c = 1.5, u2 = t - 1; return 1 + (c + 1) * u2 * u2 * u2 + c * u2 * u2; }
  function startTip(g, d, h, name) {
    h.tipping = true; h.spilled = false; h.slammed = false; h.tipT = -0.3; h.from = h.tip; d.hive.wobble = 1.6;
    var col = name === 'red' ? '#ff4b4b' : '#4b9bff';
    fx.pop(HR.x + HR.w * SIDE_X[name], HR.y - 10, name.toUpperCase() + ' HIVE TIPPED! +' + addPts(g, d, name, TIP_POINTS), col);
    enterNectar(d, name, 1);
    if (name === 'red') {
      h.tips++;
      var tier = RP_TIPS.indexOf(h.tips);
      if (tier >= 0) { d.rp++; d.rpFlash = 1.6; fx.pop(HR.x + HR.w / 2, HR.y + HR.h + 24, 'POLLINATOR ' + (tier + 1) + ' RP!', '#ffe066'); }
    }
  }
  // Everything inside falls out and rolls across the field, including the NECTAR the CELL started with
  function spill(d, h, name) {
    var list = [];
    for (var i = 0; i < h.nectar; i++) list.push({ kind: 'nectar', color: name });
    h.contents.forEach(function (k) { list.push(k === 'pollen' ? { kind: 'pollen' } : { kind: 'nectar', color: k }); });
    var sx = HR.x + HR.w * SIDE_X[name], sy = HR.y + HR.h * 0.5;
    scatter(d, list.sort(function () { return Math.random() - 0.5; }), sx, sy);
    fx.burst(sx, sy, name === 'red' ? '#ff4b4b' : '#4b9bff', 34, 280);
    fx.pop(sx, HR.y + HR.h + 20, list.length + ' BALLS LOOSE!', '#ffe066');
    h.nectar = 0; h.contents = [];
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
    if (h.tipT >= 1) { h.tipping = false; h.tip = h.from ? 0 : 1; h.n = 0; }
  }
  function updateHive(g, d, dt) {
    for (var i = d.shots.length - 1; i >= 0; i--) {
      var s = d.shots[i]; s.p += dt / 0.6;
      var col = s.team === 'red' ? '#ff4b4b' : '#4b9bff';
      if (s.p >= 0 && !s.fired) {
        s.fired = true; fx.burst(s.x0, s.y0, col, 9, 150); fx.burst(s.x0, s.y0, '#fff3c4', 4, 90);
        d.rings.push({ x: s.x0, y: s.y0, t: 0, c: col, r0: 6, r1: 24 });
        if (s.team === 'red') d.recoil = 1;
      }
      if (s.p < 1) continue;
      d.rings.push({ x: s.x1, y: s.y1, t: 0, c: col, r0: 8, r1: 42 });
      d.shots.splice(i, 1);
      var name = s.team, h = name === 'red' ? d.red : d.hive, w = s.w || 1;
      if (name === 'red') h.pending = Math.max(0, h.pending - w);
      if (h.tipping) { scatter(d, [s.kind === 'pollen' ? { kind: 'pollen' } : { kind: 'nectar', color: s.kind }], s.x1, s.y1); continue; }
      h.n += w; h.contents.push(s.kind);
      fx.burst(s.x1, s.y1, col, 10, 110);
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
    d.extra.forEach(function (p) { if (p.fly > 0) p.fly = Math.max(0, p.fly - dt); });
    d.flowers.forEach(function (f) { f.cool = Math.max(0, f.cool - dt); });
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
  function inBtn(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
  function button(ctx, b, label, hot) {
    ctx.fillStyle = hot ? '#ff8a1f' : 'rgba(255,255,255,.12)'; Arcade.rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.fillStyle = hot ? '#1a0d00' : '#fff'; ctx.font = '700 13px "Space Grotesk", Inter, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }

  Arcade.game({
    key: 'pollen-run', width: W, height: H,
    title: 'Pollen Run', intro: 'A two-minute BIOBUZZ match with the real point values. Program your autonomous path, then drive. You hold 4 balls at a time. Launch into the red side of the hive: 8 pollen tip it for 20, everything rolls out and a red nectar joins the field. Take pollen out of the flowers early, then fill them in the last minute, where the top nectar owns the flower. Park in the red zone at the buzzer. Don\'t grab blue nectar.',
    start: function (g) {
      // The Phoenix starts in the red LOADING ZONE with 4 pre-loaded POLLEN
      var body = [{ x: 0, y: 4 }, { x: 0, y: 3 }, { x: 0, y: 2 }, { x: 0, y: 1 }, { x: 0, y: 0 }];
      g.data = {
        phase: 'program', plan: [], planCells: [{ x: START.x, y: START.y }], clock: 0, idleT: 0,
        body: body, prev: body.map(function (c) { return { x: c.x, y: c.y }; }), dir: 'right', prevDir: 'right', queue: [], step: 0, speed: SPEED, stopped: true,
        pollen: null, nectar: null, eaten: 0, flash: 0, roll: 0, ghost: null, crash: 0, bump: 0, blue: 0, warned: false, left: false,
        extra: [], shots: [], rings: [], recoil: 0, trail: ['pollen', 'pollen', 'pollen', 'pollen'], rp: 0, rpFlash: 0, bank: { red: BANK, blue: BANK },
        hive: { n: 0, tip: 0, tipping: false, nectar: 3, contents: [] },
        red: { n: 0, pending: 0, tip: 0, tipping: false, tipT: 0, from: 0, tips: 0, nectar: 3, contents: [] },
        flowers: FLOWERS.map(function () { return { stack: ['pollen', 'pollen', 'pollen', 'pollen'], cool: 0 }; })
      };
      var d = g.data;
      d.rival = { cell: { x: 17, y: 13 }, prev: { x: 17, y: 13 }, start: { x: 17, y: 13 }, step: 0, speed: 3.4, faceV: [-1, 0], state: 'toShoot', carry: 4, num: Arcade.pick(TEAMS), moving: false, flowerT: 0 };
      // 4 POLLEN in each GARDEN, in a line from the corner
      [[0, 17], [1, 17], [2, 17], [0, 16], [17, 0], [16, 0], [15, 0], [17, 1]].forEach(function (c) { d.extra.push({ x: c[0], y: c[1], kind: 'pollen', fly: 0 }); });
      fx.clear();
    },
    update: function (g, dt) {
      var d = g.data;
      if (d.phase === 'program') return;
      d.flash = Math.max(0, d.flash - dt);
      if (d.phase === 'auto') {
        d.clock += dt;
        if (!d.plan.length && d.stopped && !d.red.pending) d.idleT += dt;
        if (d.idleT > 1 || d.clock >= AUTO_MAX) startTeleop(g, d);
      } else {
        d.clock -= dt;
        if (d.clock <= 60 && !d.lastMinDone) { d.lastMinDone = true; enterNectar(d, 'red', BANK); enterNectar(d, 'blue', BANK); fx.pop(W / 2, FY + 60, '1:00 LEFT! FLOWERS OPEN, ALL NECTAR IN', '#ffe066'); }
        if (d.clock <= 0) { d.clock = 0; return finish(g, d); }
      }
      if (!d.stopped) { d.step += dt * d.speed; d.roll += dt * d.speed * 1.6; }
      else if (d.queue.length || (d.phase === 'auto' && d.plan.length)) d.step = 1;
      updateRival(g, d, dt);
      updateHive(g, d, dt);
      while (d.step >= 1) {
        d.step -= 1;
        d.prevDir = d.dir;
        if (d.phase === 'auto') { if (d.plan.length) { d.dir = d.plan.shift(); d.stopped = false; } else d.stopped = true; }
        else if (d.queue.length) { d.dir = d.queue.shift(); d.stopped = false; }
        var h = d.body[0], v = DIRS[d.dir], n = { x: h.x + v[0], y: h.y + v[1] };
        var hold = function () { d.prev = d.body.map(function (c) { return { x: c.x, y: c.y }; }); d.step = 0; };
        if (d.stopped) { hold(); break; }
        var r = d.rival;
        if (!inField(n.x, n.y) || inLeg(n.x, n.y) || same(n, r.cell) || (r.moving && same(n, r.prev))) {
          d.bump = performance.now(); fx.burst(cx(h.x) + v[0] * T * 0.5, cy(h.y) + v[1] * T * 0.5, '#ffb020', 8, 120);
          if (d.phase === 'teleop') d.stopped = true;
          hold(); continue;
        }
        if (!d.left) { d.left = true; if (d.phase === 'auto') fx.pop(cx(h.x), cy(h.y) - 20, 'LEAVE +' + addPts(g, d, 'red', LEAVE), '#ff8a8a'); }
        var old = d.body.map(function (c) { return { x: c.x, y: c.y }; });
        d.body.unshift(n);
        var grow = false, full = d.trail.length >= CAP;
        d.ghost = null;
        var take = function (kind) { grow = true; d.trail.unshift(kind); d.ghost = { x: n.x, y: n.y, kind: kind }; };
        var fi = flowerAt(n.x, n.y), loose = false;
        for (var e = d.extra.length - 1; e >= 0 && !grow; e--) if (d.extra[e].fly <= 0 && same(d.extra[e], n)) {
          loose = true; if (full) break;
          var it = d.extra.splice(e, 1)[0];
          take(it.kind === 'nectar' ? it.color : 'pollen');
        }
        // FLOWER: before the last minute you can take its POLLEN out
        if (!grow && !full && fi >= 0 && !lastMin(d) && !d.flowers[fi].cool && takeFromFlower(d, fi)) take('pollen');
        if (grow && d.trail[0] === 'blue') {   // G408: don't control opponent NECTAR
          d.bump = performance.now();
          if (!d.warned) { d.warned = true; fx.pop(cx(n.x), cy(n.y) - 30, 'WARNING: THAT\'S BLUE NECTAR', '#4b9bff'); }
          else { d.blue += FOUL; fx.pop(cx(n.x), cy(n.y) - 30, 'FOUL! +' + FOUL + ' BLUE', '#4b9bff'); }
        }
        if (full && loose && !d.fullT) { fx.pop(cx(n.x), cy(n.y) - 16, '4 MAX! GO SCORE', '#ffe066'); d.fullT = 1; }
        if (!full) d.fullT = 0;
        if (!grow) d.body.pop();
        d.prev = d.body.map(function (c, i) { return old[Math.min(i, old.length - 1)]; });
        d.prev[0] = old[0];
        // FLOWER in the last minute: red NECTAR first (ownership), otherwise POLLEN
        if (fi >= 0 && !d.flowers[fi].cool && d.trail.length) {
          if (!lastMin(d)) { if (d.trail.indexOf('red') >= 0 && !d.flowerHint) { d.flowerHint = 1; fx.pop(FLOWERS[fi].px, FLOWERS[fi].py + 30, 'FLOWERS OPEN AT 1:00', '#ffe066'); } }
          else if (d.flowers[fi].stack.length < FLOWER_CAP) {
            var j = d.trail.indexOf('red'); if (j < 0) j = d.trail.indexOf('pollen');
            if (j >= 0) { var kk = d.trail.splice(j, 1)[0]; d.body.pop(); d.prev.pop(); placeInFlower(d, fi, 'red', kk); }
          }
        }
        // Under the red side of the HIVE: launch what you carry into the red CELL, just enough to tip it
        if (underRed(n.x, n.y) && d.trail.length && !d.red.tipping) {
          var q = 0;
          while (d.trail.length && d.red.n + d.red.pending < TIP_AT - 0.01) {
            var kind = d.trail.pop(), w = weight(kind), tc = d.body.pop(); d.prev.pop();
            d.red.pending += w;
            var dl = 0.3 + q * 0.22;
            d.shots.push({ team: 'red', kind: kind, w: w, tx: cx(tc.x), ty: cy(tc.y), x0: cx(n.x), y0: cy(n.y), x1: HR.x + HR.w * 0.26, y1: HR.y + HR.h * 0.3, p: -dl, delay: dl });
            q++;
          }
          if (q) fx.pop(cx(n.x), cy(n.y) - 16, 'LAUNCH x' + q, '#ff8a8a');
        }
      }
      if (d.ghost && d.step > 0.55 && !d.ghost.done) {
        d.ghost.done = true;
        var gx = cx(d.ghost.x), gy = cy(d.ghost.y);
        if (d.ghost.kind === 'pollen') fx.burst(gx, gy, '#ffd83a', 14, 150);
        else { var c = d.ghost.kind === 'blue' ? '#4b9bff' : '#ff4b4b'; fx.burst(gx, gy, c, 24, 210); }
      }
    },
    draw: function (g, ctx) {
      if (!bg) bg = background(g);
      var d = g.data, now = performance.now(), t = now / 1000;
      ctx.save();
      if (d.crash && now - d.crash < 350) { var k = 1 - (now - d.crash) / 350; ctx.translate((Math.random() - 0.5) * 12 * k, (Math.random() - 0.5) * 12 * k); }
      else if (d.bump && now - d.bump < 200) { var k1 = 1 - (now - d.bump) / 200; ctx.translate((Math.random() - 0.5) * 5 * k1, (Math.random() - 0.5) * 5 * k1); }
      ctx.drawImage(bg, 0, 0, W, H);
      var hive = d.hive || { n: 0, tip: 0 };
      function drawHive() {
        var under = d.body && d.body.some(function (c) { return inHive(c.x, c.y); });
        d.hiveAlpha = (d.hiveAlpha == null ? 1 : d.hiveAlpha) + ((under ? 0.3 : 1) - (d.hiveAlpha == null ? 1 : d.hiveAlpha)) * 0.2;
        var wob = hive.wobble || 0, sh = Math.min(1, wob) * (hive.tipping || (d.red && d.red.tipping) ? 5 : 2.5);
        ctx.save();
        if (wob) { ctx.translate(HR.x + HR.w / 2, HR.y + HR.h); ctx.rotate(Math.sin(t * 38) * 0.012 * Math.min(1, wob)); ctx.translate(-(HR.x + HR.w / 2), -(HR.y + HR.h)); ctx.translate(Math.sin(t * 47) * sh, Math.cos(t * 41) * sh * 0.5); }
        ctx.globalAlpha = d.hiveAlpha;
        Arcade.hive(ctx, HR.x, HR.y, HR.w, HR.h, t, {
          pips: TIP_AT,
          fill: { red: d.red ? Math.min(1, d.red.n / TIP_AT) : 0, blue: Math.min(1, (hive.n || 0) / TIP_AT) },
          tip: { red: d.red ? d.red.tip : 0, blue: hive.tip },
          nectar: { red: d.red ? d.red.nectar : 3, blue: hive.nectar == null ? 3 : hive.nectar },
          contents: { red: d.red ? d.red.contents : [], blue: hive.contents || [] }
        });
        ctx.restore();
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
      ctx.fillStyle = 'rgba(0,0,0,.32)'; Arcade.rr(ctx, HR.x + 6, HR.y + 10, HR.w, HR.h, 16); ctx.fill();
      var fr = u * 0.2, carryingRed = d.trail && d.trail.indexOf('red') >= 0 && lastMin(d);
      FLOWERS.forEach(function (F, i) {
        var f = d.flowers ? d.flowers[i] : { stack: ['pollen'] }, top = f.stack[f.stack.length - 1];
        if (carryingRed) F.cells.forEach(function (c) { ctx.fillStyle = 'rgba(255,75,75,' + (0.12 + 0.08 * Math.sin(t * 5)) + ')'; ctx.fillRect(FX + c.x * T + 2, FY + c.y * T + 2, T - 4, T - 4); });
        Arcade.flower(ctx, F.px, F.py, fr, t, { owner: owner(f), top: top && top !== 'pollen' ? top : null, empty: !top });
        if (f.stack.length) { ctx.fillStyle = '#fff'; ctx.font = '700 10px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(f.stack.length, F.px + fr * 1.1, F.py - fr * 1.1); }
      });

      if (!d.body) { // title screen
        Arcade.phoenix(ctx, cx(5), cy(14), T * 1.32, Math.PI / 2, t);
        Arcade.pollen(ctx, cx(9), cy(14), T * 0.46, true, t);
        Arcade.teamBot(ctx, cx(15), cy(5), { kind: 'normal', color: 'blue', num: '1107', face: -Math.PI / 2 }, t, T * 1.3);
        drawHive(); ctx.restore(); fx.draw(ctx); return;
      }
      var f = g.running && !d.stopped ? ease(d.step) : 1;
      var bob = 1 + 0.08 * Math.sin(t * 5);
      if (d.pollen) Arcade.pollen(ctx, cx(d.pollen.x), cy(d.pollen.y), T * 0.46 * bob, true, t * 0.8);
      // Loose balls: rolling out (bouncing, slowing down) or sitting on the field
      d.extra.forEach(function (p, i) {
        var tx = cx(p.x), ty = cy(p.y), nect = p.kind === 'nectar';
        if (p.fly > 0) {
          var q = Math.max(0, 1 - p.fly / p.flyMax), e = 1 - Math.pow(1 - q, 3);
          var x = p.sx + (tx - p.sx) * e, y = p.sy + (ty - p.sy) * e, hop = Math.abs(Math.sin(q * Math.PI * 3)) * Math.pow(1 - q, 1.5) * 55;
          ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 7, T * 0.28, T * 0.12, 0, 0, Math.PI * 2); ctx.fill();
          if (nect) Arcade.nectar(ctx, x, y - hop, T * 0.48, p.color, e * (p.dist || 100) / 12);
          else Arcade.pollen(ctx, x, y - hop, T * 0.42, false, e * (p.dist || 100) / 12);
        } else if (nect) { ctx.globalAlpha = p.color === 'red' ? 1 : 0.85; Arcade.nectar(ctx, tx, ty, T * 0.5 * (1 + 0.06 * Math.sin(t * 5 + i)), p.color, t + i); ctx.globalAlpha = 1; }
        else Arcade.pollen(ctx, tx, ty, T * 0.42 * (1 + 0.05 * Math.sin(t * 5 + i)), true, t * 0.8 + i);
      });
      if (d.ghost && !d.ghost.done) {
        var gs = 1 - f * 0.6;
        if (d.ghost.kind === 'pollen') Arcade.pollen(ctx, cx(d.ghost.x), cy(d.ghost.y), T * 0.46 * gs, false);
        else Arcade.nectar(ctx, cx(d.ghost.x), cy(d.ghost.y), T * 0.5 * gs, d.ghost.kind);
      }
      // Programmed AUTO path
      if (d.phase === 'program' || (d.phase === 'auto' && d.plan.length)) {
        var pc = d.phase === 'program' ? d.planCells : [d.body[0]].concat(d.planCells.slice(d.planCells.length - d.plan.length));
        ctx.strokeStyle = 'rgba(255,138,31,.85)'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 30;
        ctx.beginPath(); pc.forEach(function (c, i) { ctx[i ? 'lineTo' : 'moveTo'](cx(c.x), cy(c.y)); }); ctx.stroke(); ctx.setLineDash([]);
        pc.forEach(function (c, i) { if (i) { ctx.fillStyle = underRed(c.x, c.y) ? '#ff4b4b' : flowerAt(c.x, c.y) >= 0 ? '#ff9ad5' : 'rgba(255,138,31,.9)'; ctx.beginPath(); ctx.arc(cx(c.x), cy(c.y), 4, 0, Math.PI * 2); ctx.fill(); } });
        var endC = pc[pc.length - 1]; ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 2; ctx.strokeRect(FX + endC.x * T + 3, FY + endC.y * T + 3, T - 6, T - 6);
      }
      for (var i = d.body.length - 1; i >= 1; i--) {
        var a = d.prev[i] || d.body[i], b = d.body[i];
        var bx = cx(a.x) + (cx(b.x) - cx(a.x)) * f, by = cy(a.y) + (cy(b.y) - cy(a.y)) * f, kd = (d.trail || [])[i - 1];
        if (kd === 'red' || kd === 'blue') Arcade.nectar(ctx, bx, by, T * 0.42, kd, d.roll + i * 0.7);
        else Arcade.pollen(ctx, bx, by, T * 0.38, false, d.roll + i * 0.7);
      }
      var r = d.rival;
      if (r) {
        var rf = r.state === 'shoot' || !r.moving ? 1 : ease(Math.min(1, r.step));
        var rx = cx(r.prev.x) + (cx(r.cell.x) - cx(r.prev.x)) * rf, ry = cy(r.prev.y) + (cy(r.cell.y) - cy(r.prev.y)) * rf;
        r.face = r.face == null ? angleOf(r.faceV) : lerpAngle(r.face, angleOf(r.faceV), 0.25);
        Arcade.teamBot(ctx, rx, ry, { kind: 'normal', color: 'blue', num: r.num, face: r.face, loaded: r.carry }, t, T * 1.3);
      }
      var h0 = d.prev[0] || d.body[0], h1 = d.body[0];
      var hx = cx(h0.x) + (cx(h1.x) - cx(h0.x)) * f, hy = cy(h0.y) + (cy(h1.y) - cy(h0.y)) * f;
      var ang = lerpAngle(angleOf(DIRS[d.prevDir]), angleOf(DIRS[d.dir]), ease(f * 2));
      var rk = (d.recoil || 0) * 4; Arcade.phoenix(ctx, hx - Math.sin(ang) * rk, hy + Math.cos(ang) * rk, T * 1.32, ang, d.roll / 6);
      drawHive();
      (d.shots || []).forEach(function (s) {
        var nect = s.kind !== 'pollen', col = s.team === 'red' ? '255,75,75' : '75,155,255';
        function ball(x, y, r, spin) { if (nect) Arcade.nectar(ctx, x, y, r * 1.1, s.kind, spin); else Arcade.pollen(ctx, x, y, r, false, spin); }
        if (s.p < 0) {
          if (s.tx == null) return;
          var k = ease(1 + s.p / s.delay * 1.25);
          ball(s.tx + (s.x0 - s.tx) * k, s.ty + (s.y0 - s.ty) * k, T * 0.38 * (1 - 0.25 * k), s.p * 20);
          return;
        }
        var q = s.p, h = Math.sin(Math.PI * q), arc = 95;
        var gx = s.x0 + (s.x1 - s.x0) * q, gy = s.y0 + (s.y1 - s.y0) * q;
        ctx.fillStyle = 'rgba(0,0,0,' + (0.32 * (1 - 0.6 * h)) + ')';
        ctx.beginPath(); ctx.ellipse(gx + 6, gy + 8, T * 0.3 * (1 - 0.4 * h), T * 0.14 * (1 - 0.4 * h), 0, 0, Math.PI * 2); ctx.fill();
        var rr = T * 0.36 * (1 + 0.55 * h) * (1 - 0.25 * q);
        for (var k2 = 4; k2 >= 1; k2--) {
          var pq = Math.max(0, q - k2 * 0.035), px = s.x0 + (s.x1 - s.x0) * pq, py = s.y0 + (s.y1 - s.y0) * pq - Math.sin(Math.PI * pq) * arc;
          ctx.fillStyle = 'rgba(' + (nect ? (s.kind === 'blue' ? '75,155,255' : '255,75,75') : '255,216,58') + ',' + (0.22 - k2 * 0.04) + ')';
          ctx.beginPath(); ctx.arc(px, py, rr * (1 - k2 * 0.12), 0, Math.PI * 2); ctx.fill();
        }
        ball(gx, gy - h * arc, rr, q * 14);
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
      ctx.fillStyle = 'rgba(0,0,0,.45)'; Arcade.rr(ctx, px, py + 90, pw, 40, 8); ctx.fill();
      ctx.fillStyle = '#ffb4b4'; ctx.font = '700 9px "Space Grotesk", Inter, sans-serif'; ctx.fillText('NECTAR', px + pw / 2, py + 101);
      for (var bi = 0; bi < BANK; bi++) { if (bi < d.bank.red) Arcade.nectar(ctx, px + 8 + bi * 9, py + 118, 4, 'red'); else { ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.arc(px + 8 + bi * 9, py + 118, 3, 0, Math.PI * 2); ctx.fill(); } }
      // Match scoreboard
      var sbw = 300, sbx = W / 2 - sbw / 2, sby = FY + 4;
      ctx.fillStyle = 'rgba(0,0,0,.62)'; Arcade.rr(ctx, sbx, sby, sbw, 30, 15); ctx.fill();
      ctx.fillStyle = '#c81e2e'; Arcade.rr(ctx, sbx + 4, sby + 4, 74, 22, 11); ctx.fill();
      ctx.fillStyle = '#1b5fe0'; Arcade.rr(ctx, sbx + sbw - 78, sby + 4, 74, 22, 11); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '700 14px "Space Grotesk", Inter, sans-serif';
      ctx.fillText(g.score, sbx + 41, sby + 16); ctx.fillText(d.blue, sbx + sbw - 41, sby + 16);
      var label = d.phase === 'program' ? 'PROGRAM AUTO' : d.phase === 'auto' ? 'AUTO  ' + clock(AUTO_MAX - d.clock) : 'TELEOP  ' + clock(d.clock);
      ctx.fillStyle = d.phase === 'teleop' && d.clock < 15 ? (Math.sin(t * 10) > 0 ? '#ff4b4b' : '#fff') : d.phase === 'teleop' ? '#fff' : '#ffb020';
      ctx.font = '700 12px "Space Grotesk", Inter, sans-serif'; ctx.fillText(label, W / 2, sby + 16);
      // Programming panel
      if (d.phase === 'program' && g.running) {
        ctx.fillStyle = 'rgba(10,12,16,.82)'; Arcade.rr(ctx, FX + 50, PANEL_Y, N * T - 100, 120, 12); ctx.fill();
        ctx.fillStyle = '#ffb020'; ctx.font = '700 15px "Space Grotesk", Inter, sans-serif'; ctx.fillText('PROGRAM YOUR AUTONOMOUS', W / 2, PANEL_Y + 20);
        ctx.fillStyle = '#dfe3ea'; ctx.font = '500 12px Inter, sans-serif';
        ctx.fillText('Arrow keys (or swipes) draw the path. Back up to undo.', W / 2, PANEL_Y + 42);
        ctx.fillText('Under the red hive = launch. End in the red zone = park +5. Steps: ' + d.plan.length + '/' + PLAN_MAX, W / 2, PANEL_Y + 60);
        button(ctx, BTN.undo, 'UNDO', false); button(ctx, BTN.run, 'RUN AUTO', true);
      }
      if (d.phase === 'teleop' && d.stopped && d.clock > TELEOP - 3) { ctx.fillStyle = '#fff'; ctx.font = '700 13px "Space Grotesk", Inter, sans-serif'; ctx.fillText('Your robot now. Press an arrow key to drive.', W / 2, FY + 52); }
      if (d.flash) { ctx.fillStyle = 'rgba(255,255,255,' + d.flash * 0.35 + ')'; ctx.fillRect(0, 0, W, H); }
      fx.draw(ctx);
    },
    keyDown: function (g, k) {
      var d = g.data;
      if (d.phase === 'program') { if (DIRS[k]) addPlan(d, k); else if (k === 'action' || k === 'enter') runAuto(g, d); return; }
      if (d.phase === 'teleop') { if (DIRS[k]) turn(g, k); else if (k === 'action') { d.stopped = !d.stopped; d.queue = []; } }
    },
    swipe: function (g, dir) { var d = g.data; if (d.phase === 'program') addPlan(d, dir); else if (d.phase === 'teleop') turn(g, dir); },
    tap: function (g, x, y) {
      var d = g.data; if (d.phase !== 'program') return;
      if (inBtn(BTN.run, x, y)) runAuto(g, d);
      else if (inBtn(BTN.undo, x, y) && d.plan.length) { d.plan.pop(); d.planCells.pop(); }
    }
  });
})();
