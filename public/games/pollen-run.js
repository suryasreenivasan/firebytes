// Pollen Run: a 2v2 BIOBUZZ match. You drive The Phoenix with an AI red partner against two AI blue robots,
// scored with the real point values from the 2026-27 Competition Manual (Table 10-2).
// - Program AUTO: 60 moves, one every 0.5 s for all robots, then 2:00 of TELEOP. Robots start touching the wall on their own side
//   with 4 pre-loaded POLLEN (G304). You can carry as many as you like; the AI robots stick to 4 (G407). 40 POLLEN total (10.3.1).
// - Drive under the red side of the HIVE to LAUNCH. It tips at the weight of 8 POLLEN (5 NECTAR or 3 + 3 also
//   work) for 20, and everything inside rolls out, including the 3 NECTAR it starts with.
// - Your human player has 5 red NECTAR. Each red tip lets them add one through the LOADING ZONE, and with 1:00
//   left they can add all that remain (G426, G427). Blue's human player does the same.
// - FLOWERS start with 4 POLLEN you can take out. In the last minute (G410) you fill them: bottom-most NECTAR
//   earns that alliance 5, the top-most NECTAR owns the FLOWER for 2 per POLLEN/NECTAR inside.
// - End of match: 2 per ball left in your up-facing CELL, 1 per ball in your GARDEN, 5 per robot PARKED in the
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
  var AUTO_MAX = 30, TELEOP = 120, AUTO_SPEED = 2, PLAN_MAX = AUTO_MAX * AUTO_SPEED, BOT_SPEED = 3.9, SPEED = 7.5, FOUL = 5, BOTTOM_NECTAR = 5, FLOWER_BALL = 2, CELL_BALL = 2, LEAVE = 3, PARK = 5, BANK = 5, FLOWER_CAP = 8;
  var START = { x: 0, y: 7 };   // touching the wall on the red side, out of the LOADING ZONE and away from FLOWERS (G304)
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
  var PANEL_LOW = FY + N * T - 136, PANEL_HIGH = FY + 44, PANEL_Y = PANEL_LOW, PANEL_H = 104;
  var BTN = { undo: { x: W / 2 - 130, y: PANEL_Y + 64, w: 110, h: 32 }, run: { x: W / 2 + 20, y: PANEL_Y + 64, w: 110, h: 32 }, nectar: { x: 4, y: FY + 146, w: SIDE - 8, h: 74 } };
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
    (d.bots || []).forEach(function (b) { t[key(b.cell.x, b.cell.y)] = 1; t[key(b.prev.x, b.prev.y)] = 1; (b.trail || []).forEach(function (c) { t[key(c.x, c.y)] = 1; }); });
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
    var n = { x: last.x + v[0], y: last.y + v[1] };
    if (!inField(n.x, n.y) || inLeg(n.x, n.y) || d.plan.length >= PLAN_MAX) { d.bump = performance.now(); return; }
    d.plan.push(k); d.planCells.push(n); placePanel(d);
  }
  // Keep the instructions out of the way: if the path reaches the bottom half, move them to the top
  function placePanel(d) {
    var low = d.planCells.some(function (c) { return c.y >= N / 2; }), high = d.planCells.some(function (c) { return c.y < N / 2; });
    PANEL_Y = low && !(high && d.planCells[d.planCells.length - 1].y < N / 2) ? PANEL_HIGH : PANEL_LOW;
    BTN.undo.y = BTN.run.y = PANEL_Y + 64;
  }
  // Click a square: plan straight moves to it (across first, then up/down; the other way if a hive leg is in the way)
  function planTo(d, tx, ty) {
    var last = d.planCells[d.planCells.length - 1];
    function legs(order) {
      var x = last.x, y = last.y, ks = [];
      for (var p = 0; p < 2; p++) {
        if (order[p] === 'x') while (x !== tx) { x += tx > x ? 1 : -1; if (inLeg(x, y)) return null; ks.push(tx > last.x ? 'right' : 'left'); }
        else while (y !== ty) { y += ty > y ? 1 : -1; if (inLeg(x, y)) return null; ks.push(ty > last.y ? 'down' : 'up'); }
      }
      return ks;
    }
    var ks = legs(['x', 'y']) || legs(['y', 'x']);
    if (!ks || !ks.length) { d.bump = performance.now(); return; }
    ks.forEach(function (k) { addPlan(d, k); });
  }
  function runAuto(g, d) {
    d.phase = 'auto'; d.clock = 0; d.stopped = !d.plan.length; d.step = 0; d.speed = AUTO_SPEED;   // one move every 0.5 s
    fx.pop(W / 2, FY + 60, 'AUTO!', '#ffe066');
  }
  function startTeleop(g, d) {
    if (inLZ('red', d.body[0])) fx.pop(cx(d.body[0].x) + 30, cy(d.body[0].y) - 20, 'AUTO PARK +' + addPts(g, d, 'red', PARK), '#ff8a8a');
    d.bots.forEach(function (b) { if (inLZ(b.team, b.cell)) { addPts(g, d, b.team, PARK); fx.pop(cx(b.cell.x), cy(b.cell.y) - 20, 'AUTO PARK +' + PARK, b.team === 'red' ? '#ff8a8a' : '#8ab8ff'); } });
    d.phase = 'teleop'; d.clock = TELEOP; d.stopped = true; d.queue = []; d.plan = []; d.speed = SPEED;
    d.bots.forEach(function (b) { b.parking = false; });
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
    d.bots.forEach(function (b) { if (inLZ(b.team, b.cell)) add(b.team, 'park', PARK, cx(b.cell.x), cy(b.cell.y) - 20); });
    var res = g.score > d.blue ? 'win' : g.score < d.blue ? 'loss' : 'tie', rp = (res === 'win' ? 3 : res === 'tie' ? 1 : 0) + d.rp;
    var title = res === 'win' ? 'Red wins!' : res === 'loss' ? 'Blue wins' : 'It\'s a tie';
    var r = got.red, parts = [];
    if (r.flowers) parts.push(r.flowers + ' from flowers'); if (r.cell) parts.push(r.cell + ' left in your cell'); if (r.garden) parts.push(r.garden + ' in your garden'); if (r.park) parts.push(r.park + ' for parking');
    g.end(title, 'Red ' + g.score + ', blue ' + d.blue + '. You tipped the red hive ' + d.red.tips + (d.red.tips === 1 ? ' time' : ' times') + (parts.length ? ', and the buzzer added ' + parts.join(', ') : '') + '. ' + rp + ' ranking ' + (rp === 1 ? 'point' : 'points') + ' earned.');
  }
  // One NECTAR from the ALLIANCE AREA enters the field near that alliance's wall
  // The human player enters NECTAR through the LOADING ZONE (G427): one per tip, or all of it with 1:00 left (G426)
  function nectarReady(d, team) { return !canEnter(d, team) ? 0 : lastMin(d) ? d.bank[team] : Math.min(d.bank[team], hiveOf(d, team).tips - d.entered[team]); }
  function canEnter(d, team) { return d.bank[team] > 0 && d.phase !== 'program' && (lastMin(d) || d.entered[team] < hiveOf(d, team).tips); }
  function enterNectar(d, team) {
    if (!canEnter(d, team)) return false;
    d.bank[team]--; d.entered[team]++;
    var z = LZ[team][1];
    scatter(d, [{ kind: 'nectar', color: team }], team === 'red' ? FX - 12 : FX + N * T + 12, cy(z.y), { x: z.x, y: z.y, r: 2 });
    if (team === 'red') fx.pop(cx(z.x) + 40, cy(z.y), 'NECTAR IN!', '#ff4b4b');
    return true;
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

  // ---------- The other three robots: your red partner and two blue robots ----------
  // Each one: grabs the nearest POLLEN its partner isn't already going for, shoots when it has enough to tip
  // its HIVE (or is full), takes POLLEN out of FLOWERS early, then in the last minute fetches its own NECTAR,
  // drops its POLLEN into a FLOWER and puts the NECTAR on top to own it, and parks at the end of AUTO and TELEOP.
  function botBlocked(d, me) {
    var b = {};
    d.body.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    d.prev.forEach(function (c) { b[key(c.x, c.y)] = 1; });
    var h = d.body[0], v = DIRS[d.dir];
    STEPS.forEach(function (s) { b[key(h.x + s[0], h.y + s[1])] = 1; });
    if (!d.stopped) { b[key(h.x + v[0] * 2, h.y + v[1] * 2)] = 1; }
    d.bots.forEach(function (o) { if (o === me) return; b[key(o.cell.x, o.cell.y)] = 1; b[key(o.prev.x, o.prev.y)] = 1; if (o.next) b[key(o.next.x, o.next.y)] = 1; o.trail.forEach(function (c) { b[key(c.x, c.y)] = 1; }); });
    return b;
  }
  // Breadth-first search to the nearest cell that passes goal(). Returns { first step, goal cell } or null.
  function route(from, goal, blocked) {
    var seen = {}, q = [{ x: from.x, y: from.y, first: null }]; seen[key(from.x, from.y)] = 1;
    for (var i = 0; i < q.length; i++) {
      var c = q[i];
      if (i > 0 && goal(c.x, c.y)) return { first: c.first, goal: { x: c.x, y: c.y } };
      for (var s = 0; s < 4; s++) {
        var nx = c.x + STEPS[s][0], ny = c.y + STEPS[s][1], k = key(nx, ny);
        if (seen[k] || !inField(nx, ny) || inHive(nx, ny) || blocked[k]) continue;
        seen[k] = 1; q.push({ x: nx, y: ny, first: c.first || { x: nx, y: ny } });
      }
    }
    return null;
  }
  function looseAt(d, x, y, kind, color) {
    for (var i = 0; i < d.extra.length; i++) { var p = d.extra[i]; if (p.fly <= 0 && p.x === x && p.y === y && p.kind === kind && (kind === 'pollen' || p.color === color)) return i; }
    return -1;
  }
  function shootSpot(team, x, y) { return x === (team === 'red' ? HIVE.x0 - 1 : HIVE.x1 + 1) && y >= HIVE.y0 + 1 && y <= HIVE.y1 - 1; }
  function flowerPollen(d, x, y) { var i = flowerAt(x, y); return i >= 0 && !lastMin(d) && !d.flowers[i].cool && d.flowers[i].stack[d.flowers[i].stack.length - 1] === 'pollen'; }
  function hiveOf(d, team) { return team === 'red' ? d.red : d.hive; }
  function need(d, team) { var h = hiveOf(d, team); return h.tipping ? 0 : TIP_AT - h.n - h.pending; }
  function claimedBy(d, me, x, y) { return d.bots.some(function (o) { return o !== me && o.team === me.team && o.goal && o.goal.x === x && o.goal.y === y; }); }
  function botSpeed(d) { return d.phase === 'auto' ? AUTO_SPEED : BOT_SPEED; }
  function timeLeft(d) { return d.phase === 'auto' ? AUTO_MAX - d.clock : d.clock; }
  function parkDist(b) { return Math.min.apply(null, LZ[b.team].map(function (z) { return Math.abs(z.x - b.cell.x) + Math.abs(z.y - b.cell.y); })); }
  function botGoal(d, b) {
    var team = b.team, nPollen = b.carry.filter(function (k) { return k === 'pollen'; }).length, hasNectar = b.carry.indexOf(team) >= 0, full = b.carry.length >= CAP;
    // Head for the LOADING ZONE in time to PARK (end of AUTO and end of the match), from how far away it is
    var parkBy = parkDist(b) * 1.4 / botSpeed(d) + 1.5;
    if (b.parking || timeLeft(d) < parkBy && (d.phase === 'auto' || d.clock < 20)) { b.parking = true; return { mode: 'park', fn: function (x, y) { return inLZ(team, { x: x, y: y }) && !d.bots.some(function (o) { return o !== b && same(o.cell, { x: x, y: y }); }); } }; }
    if (lastMin(d) && hasNectar) {
      var best = -1, bestV = -1e9;
      d.flowers.forEach(function (f, i) {
        if (f.stack.length >= FLOWER_CAP || owner(f) === team) return;
        var c = FLOWERS[i].cells[0], v = (owner(f) ? 4 : 2) + f.stack.length * 0.5 - (Math.abs(c.x - b.cell.x) + Math.abs(c.y - b.cell.y)) * 0.12;
        if (d.bots.some(function (o) { return o !== b && o.team === team && o.flower === i; })) v -= 5;
        if (v > bestV) { bestV = v; best = i; }
      });
      if (best >= 0) { b.flower = best; return { mode: 'flower', fn: function (x, y) { return flowerAt(x, y) === best; } }; }
    }
    b.flower = -1;
    if (lastMin(d) && !hasNectar && !full && d.extra.some(function (p) { return p.kind === 'nectar' && p.color === team && p.fly <= 0; }))
      return { mode: 'nectar', fn: function (x, y) { return looseAt(d, x, y, 'nectar', team) >= 0 && !claimedBy(d, b, x, y); } };
    // Last minute: POLLEN is worth 2 apiece in a FLOWER you own
    if (lastMin(d) && nPollen && (full || !d.extra.some(function (p) { return p.kind === 'pollen' && p.fly <= 0; }))) {
      var mine = [0, 1, 2, 3].filter(function (i) { return owner(d.flowers[i]) === team && d.flowers[i].stack.length < FLOWER_CAP; });
      if (mine.length) return { mode: 'feed', fn: function (x, y) { return mine.indexOf(flowerAt(x, y)) >= 0; } };
    }
    var nd = need(d, team);
    if ((full && nPollen) || (nPollen && nPollen >= nd && nd > 0)) return { mode: 'shoot', fn: function (x, y) { return shootSpot(team, x, y); } };
    if (full) return { mode: 'hold', fn: function () { return true; } };   // holding NECTAR with nowhere to put it: wait
    // Collect: FLOWERS first early in the match (that's where most POLLEN starts), then loose POLLEN
    var fromFlowers = !lastMin(d) && d.flowers.some(function (f, i) { return f.stack[f.stack.length - 1] === 'pollen' && !d.bots.some(function (o) { return o !== b && o.team === team && o.goal && flowerAt(o.goal.x, o.goal.y) === i; }); });
    if (fromFlowers && b.flowerTry !== false) return { mode: 'collect', fn: function (x, y) { var i = flowerAt(x, y); return i >= 0 && d.flowers[i].stack[d.flowers[i].stack.length - 1] === 'pollen' && !claimedBy(d, b, x, y); } };
    return { mode: 'collect', fn: function (x, y) { return looseAt(d, x, y, 'pollen') >= 0 && !claimedBy(d, b, x, y); } };
  }
  function botStep(g, d, b) {
    var goal = botGoal(d, b), blocked = botBlocked(d, b);
    b.mode = goal.mode;
    if (goal.fn(b.cell.x, b.cell.y)) {
      b.goal = { x: b.cell.x, y: b.cell.y };
      if (goal.mode === 'shoot') { b.shooting = true; b.shootT = 0.3; b.faceV = b.team === 'red' ? [1, 0] : [-1, 0]; return null; }
      var fi = flowerAt(b.cell.x, b.cell.y);
      if (goal.mode === 'flower') {
        var f = d.flowers[fi];
        while (b.carry.indexOf('pollen') >= 0 && f.stack.length < FLOWER_CAP - 1) { b.carry.splice(b.carry.indexOf('pollen'), 1); placeInFlower(d, fi, b.team, 'pollen'); }
        b.carry.splice(b.carry.indexOf(b.team), 1); placeInFlower(d, fi, b.team, b.team);
        return null;
      }
      if (goal.mode === 'feed') { if (!d.flowers[fi].cool) { b.carry.splice(b.carry.indexOf('pollen'), 1); placeInFlower(d, fi, b.team, 'pollen'); } return null; }
      if (goal.mode === 'park') return null;
      if (goal.mode === 'hold' || goal.mode === 'nectar' || (goal.mode === 'collect' && fi < 0)) return null;   // it's right here: pick it up next tick
      if (goal.mode === 'collect' && fi >= 0) { b.faceV = FLOWERS[fi].cells[0].y === 0 ? [0, -1] : FLOWERS[fi].cells[0].y === N - 1 ? [0, 1] : FLOWERS[fi].cells[0].x === 0 ? [-1, 0] : [1, 0]; return null; }   // stay at the FLOWER and pull POLLEN out
    }
    var r = route(b.cell, goal.fn, blocked);
    if (!r && goal.mode === 'collect' && b.flowerTry !== false && !lastMin(d)) { b.flowerTry = false; return null; }
    b.flowerTry = true;
    if (!r && goal.mode === 'collect' && b.carry.indexOf('pollen') >= 0) r = route(b.cell, function (x, y) { return shootSpot(b.team, x, y); }, blocked);
    if (!r) {
      // Only robots in the way: wait (and nudge after a while). Nothing left to do: sit still, or park in the last part of the match.
      b.blockedOnly = !!route(b.cell, goal.fn, {});
      if (!b.blockedOnly && d.phase === 'teleop' && d.clock < 30) b.parking = true;
    }
    b.goal = r ? r.goal : null;
    return r ? r.first : null;
  }
  function updateBots(g, d, dt) {
    d.bots.forEach(function (b) {
      fitTrail(b);
      if (b.shooting) {
        b.shootT -= dt;
        if (b.shootT > 0) return;
        var j = b.carry.indexOf('pollen'), h = hiveOf(d, b.team);
        if (j < 0 || h.tipping || need(d, b.team) <= 0) { b.shooting = false; return; }
        b.carry.splice(j, 1); b.shootT = 0.45; h.pending += 1;
        var red = b.team === 'red';
        d.shots.push({ team: b.team, kind: 'pollen', w: 1, x0: cx(b.cell.x) + (red ? 0.4 : -0.4) * T, y0: cy(b.cell.y), x1: HR.x + HR.w * SIDE_X[b.team], y1: HR.y + HR.h * 0.3, p: 0 });
        return;
      }
      b.step += dt * botSpeed(d);
      if (b.step < 1) return;
      b.step = 0;
      b.prev = { x: b.cell.x, y: b.cell.y };
      // Pick up whatever is useful right here
      var c = b.cell, i;
      if (b.carry.length < CAP && !b.parking) {
        if ((i = looseAt(d, c.x, c.y, 'pollen')) >= 0) { d.extra.splice(i, 1); b.carry.push('pollen'); }
        else if (lastMin(d) && b.carry.indexOf(b.team) < 0 && (i = looseAt(d, c.x, c.y, 'nectar', b.team)) >= 0) { d.extra.splice(i, 1); b.carry.push(b.team); }
        else if (flowerPollen(d, c.x, c.y) && takeFromFlower(d, flowerAt(c.x, c.y))) b.carry.push('pollen');
      }
      var n = botStep(g, d, b);
      b.next = n;
      if (n) {
        b.faceV = [n.x - c.x, n.y - c.y]; b.cell = n; b.moving = true; b.stuck = 0; botMoved(b, c);
        if (!b.left) { b.left = true; if (d.phase === 'auto') addPts(g, d, b.team, LEAVE); }
      } else {
        b.moving = false; b.step = 0.5; b.stuck = (b.stuck || 0) + 1;
        if (b.stuck > 6 && b.blockedOnly && !b.shooting) {   // wiggle loose if it's boxed in
          var bl = botBlocked(d, b), opts = STEPS.map(function (s) { return { x: c.x + s[0], y: c.y + s[1] }; }).filter(function (m) { return inField(m.x, m.y) && !inHive(m.x, m.y) && !bl[key(m.x, m.y)]; });
          if (opts.length) { var m = Arcade.pick(opts); b.faceV = [m.x - c.x, m.y - c.y]; b.cell = m; b.moving = true; b.stuck = 0; botMoved(b, c); }
        }
      }
    });
  }
  // The balls a robot carries trail behind it, one per cell, like yours (at most 4 for the AI robots)
  function fitTrail(b) {
    while (b.trail.length > b.carry.length) b.trail.pop();
    while (b.trail.length < b.carry.length) { var l = b.trail[b.trail.length - 1] || b.cell; b.trail.push({ x: l.x, y: l.y }); }
    while (b.trailPrev.length > b.trail.length) b.trailPrev.pop();
    while (b.trailPrev.length < b.trail.length) { var q = b.trail[b.trailPrev.length]; b.trailPrev.push({ x: q.x, y: q.y }); }
  }
  function botMoved(b, from) {
    // like your trail: each ball slides into the spot of the one ahead of it
    var old = b.trail.map(function (c) { return { x: c.x, y: c.y }; });
    b.trail.unshift({ x: from.x, y: from.y });
    while (b.trail.length > b.carry.length) b.trail.pop();
    b.trailPrev = b.trail.map(function (c, i) { return old[i] ? { x: old[i].x, y: old[i].y } : { x: c.x, y: c.y }; });
    fitTrail(b);
  }
  function makeBot(team, cell, face) {
    return { team: team, trail: [], trailPrev: [], cell: { x: cell.x, y: cell.y }, prev: { x: cell.x, y: cell.y }, step: Math.random() * 0.5, speed: 3.9, faceV: face, carry: ['pollen', 'pollen', 'pollen', 'pollen'], num: null, moving: false, left: false, mode: 'collect', flower: -1 };
  }

  // ---------- HIVE ----------
  var SIDE_X = { red: 0.26, blue: 0.74 };
  function backOut(t) { if (t <= 0) return 0; if (t >= 1) return 1; var c = 1.5, u2 = t - 1; return 1 + (c + 1) * u2 * u2 * u2 + c * u2 * u2; }
  function startTip(g, d, h, name) {
    h.tipping = true; h.spilled = false; h.slammed = false; h.tipT = -0.3; h.from = h.tip; d.hive.wobble = 1.6;
    var col = name === 'red' ? '#ff4b4b' : '#4b9bff';
    fx.pop(HR.x + HR.w * SIDE_X[name], HR.y - 10, name.toUpperCase() + ' HIVE TIPPED! +' + addPts(g, d, name, TIP_POINTS), col);
    h.tips = (h.tips || 0) + 1;
    if (name === 'red') {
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
      h.pending = Math.max(0, h.pending - w);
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

  var GAME = Arcade.game({
    key: 'pollen-run', width: W, height: H,
    title: 'Pollen Run', intro: 'A 2v2 BIOBUZZ match with the real point values. You and an AI partner take on two blue robots. Program your auto: 60 moves, one every half second. Then drive for two minutes. Carry as many balls as you want. Pull pollen out of the flowers, launch into the red side of the hive, and 8 pollen tip it for 20. Each tip unlocks a red nectar: press N to have your human player drop it in. Fill the flowers in the last minute, where the top nectar owns the flower, then park in the red zone.',
    start: function (g) {
      // The Phoenix starts against the red wall with its 4 pre-loaded POLLEN
      var body = [{ x: START.x, y: START.y }, { x: 0, y: 8 }, { x: 0, y: 9 }, { x: 0, y: 10 }, { x: 1, y: 10 }];
      g.data = {
        phase: 'program', plan: [], planCells: [{ x: START.x, y: START.y }], clock: 0, entered: { red: 0, blue: 0 },
        body: body, prev: body.map(function (c) { return { x: c.x, y: c.y }; }), dir: 'right', prevDir: 'right', queue: [], step: 0, speed: SPEED, stopped: true,
        pollen: null, nectar: null, eaten: 0, flash: 0, roll: 0, ghost: null, crash: 0, bump: 0, blue: 0, warned: false, left: false,
        extra: [], shots: [], rings: [], recoil: 0, trail: ['pollen', 'pollen', 'pollen', 'pollen'], rp: 0, rpFlash: 0, bank: { red: BANK, blue: BANK },
        hive: { n: 0, pending: 0, tip: 0, tipping: false, nectar: 3, contents: [], tips: 0 },
        red: { n: 0, pending: 0, tip: 0, tipping: false, tipT: 0, from: 0, tips: 0, nectar: 3, contents: [] },
        flowers: FLOWERS.map(function () { return { stack: ['pollen', 'pollen', 'pollen', 'pollen'], cool: 0 }; })
      };
      var d = g.data;
      // Your partner on the bottom wall, the blue robots on the right and top walls (their own side, G304)
      var nums = TEAMS.slice().sort(function () { return Math.random() - 0.5; });
      d.bots = [makeBot('red', { x: 5, y: 17 }, [0, -1]), makeBot('blue', { x: 17, y: 9 }, [-1, 0]), makeBot('blue', { x: 12, y: 0 }, [0, 1])];
      d.bots.forEach(function (b, i) { b.num = nums[i]; });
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
        if (d.clock >= AUTO_MAX) startTeleop(g, d);
      } else {
        d.clock -= dt;
        if (d.clock <= 60 && !d.lastMinDone) { d.lastMinDone = true; fx.pop(W / 2, FY + 60, '1:00 LEFT! FLOWERS OPEN, ADD YOUR NECTAR', '#ffe066'); }
        if (d.clock <= 0) { d.clock = 0; return finish(g, d); }
      }
      if (!d.stopped) { d.step += dt * d.speed; d.roll += dt * d.speed * 1.6; }
      else if (d.queue.length || (d.phase === 'auto' && d.plan.length)) d.step = 1;
      d.blueHP = (d.blueHP || 0) - dt;   // blue's human player adds NECTAR whenever the rules allow
      if (d.blueHP <= 0 && canEnter(d, 'blue')) { enterNectar(d, 'blue'); d.blueHP = 1.5; }
      updateBots(g, d, dt);
      updateHive(g, d, dt);
      while (d.step >= 1) {
        d.step -= 1;
        d.prevDir = d.dir;
        if (d.phase === 'auto') { if (d.plan.length) { d.dir = d.plan.shift(); d.stopped = false; } else d.stopped = true; }
        else if (d.queue.length) { d.dir = d.queue.shift(); d.stopped = false; }
        var h = d.body[0], v = DIRS[d.dir], n = { x: h.x + v[0], y: h.y + v[1] };
        var hold = function () { d.prev = d.body.map(function (c) { return { x: c.x, y: c.y }; }); d.step = 0; };
        if (d.stopped) { hold(); break; }
        var hitBot = d.bots.some(function (b) { return same(n, b.cell) || (b.moving && same(n, b.prev)) || b.trail.some(function (c) { return same(n, c); }); });
        // Your own trailing balls are solid too (the last one moves out of the way as you drive)
        var hitSelf = d.phase === 'teleop' && d.body.slice(1, d.body.length - 1).some(function (c) { return same(n, c); });   // your programmed auto can drive over its own trail
        if (!inField(n.x, n.y) || inLeg(n.x, n.y) || hitBot || hitSelf) {
          d.bump = performance.now(); fx.burst(cx(h.x) + v[0] * T * 0.5, cy(h.y) + v[1] * T * 0.5, '#ffb020', 8, 120);
          if (d.phase === 'teleop') d.stopped = true;
          hold(); continue;
        }
        if (!d.left) { d.left = true; if (d.phase === 'auto') fx.pop(cx(h.x), cy(h.y) - 20, 'LEAVE +' + addPts(g, d, 'red', LEAVE), '#ff8a8a'); }
        var old = d.body.map(function (c) { return { x: c.x, y: c.y }; });
        d.body.unshift(n);
        var grow = false, full = false;   // your robot can carry as many as you like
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
        if (full && (loose || (fi >= 0 && !lastMin(d) && d.flowers[fi].stack[d.flowers[fi].stack.length - 1] === 'pollen')) && !d.fullT) { fx.pop(cx(n.x), cy(n.y) - 16, '4 MAX (G407): GO SCORE', '#ffe066'); d.fullT = 1; }
        if (!full) d.fullT = 0;
        if (grow && d.trail[0] === 'blue') {   // G408: don't control opponent NECTAR
          d.bump = performance.now();
          if (!d.warned) { d.warned = true; fx.pop(cx(n.x), cy(n.y) - 30, 'WARNING: THAT\'S BLUE NECTAR', '#4b9bff'); }
          else { d.blue += FOUL; fx.pop(cx(n.x), cy(n.y) - 30, 'FOUL! +' + FOUL + ' BLUE', '#4b9bff'); }
        }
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
        if (d.phase === 'program' && pc.length > 1) {   // see-through robot where your auto will end
          ctx.save(); ctx.globalAlpha = 0.45; Arcade.phoenix(ctx, cx(endC.x), cy(endC.y), T * 1.32, angleOf(DIRS[d.plan[d.plan.length - 1]]), 0); ctx.restore();
        }
      }
      for (var i = d.body.length - 1; i >= 1; i--) {
        var a = d.prev[i] || d.body[i], b = d.body[i];
        var bx = cx(a.x) + (cx(b.x) - cx(a.x)) * f, by = cy(a.y) + (cy(b.y) - cy(a.y)) * f, kd = (d.trail || [])[i - 1];
        if (kd === 'red' || kd === 'blue') Arcade.nectar(ctx, bx, by, T * 0.42, kd, d.roll + i * 0.7);
        else Arcade.pollen(ctx, bx, by, T * 0.38, false, d.roll + i * 0.7);
      }
      (d.bots || []).forEach(function (r) {
        var rf = r.shooting || !r.moving || !g.running || d.phase === 'program' ? 1 : ease(Math.min(1, r.step));
        var rx = cx(r.prev.x) + (cx(r.cell.x) - cx(r.prev.x)) * rf, ry = cy(r.prev.y) + (cy(r.cell.y) - cy(r.prev.y)) * rf;
        r.face = r.face == null ? angleOf(r.faceV) : lerpAngle(r.face, angleOf(r.faceV), 0.25);
        if (!r.trail) { r.trail = []; r.trailPrev = []; }
        fitTrail(r);
        for (var ti = r.trail.length - 1; ti >= 0; ti--) {
          var ta = r.trailPrev[ti] || r.trail[ti], tb = r.trail[ti], kk = r.carry[ti];
          var tx = cx(ta.x) + (cx(tb.x) - cx(ta.x)) * rf, ty = cy(ta.y) + (cy(tb.y) - cy(ta.y)) * rf;
          if (kk === 'pollen') Arcade.pollen(ctx, tx, ty, T * 0.38, false, t * 3 + ti); else Arcade.nectar(ctx, tx, ty, T * 0.42, kk, t * 3 + ti);
        }
        Arcade.teamBot(ctx, rx, ry, { kind: 'normal', color: r.team, num: r.num, face: r.face, loaded: 0 }, t, T * 1.3);
      });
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
      var can = d.bank && canEnter(d, 'red'), NB = BTN.nectar;
      ctx.fillStyle = can ? 'rgba(255,75,75,' + (0.55 + 0.25 * Math.sin(t * 6)) + ')' : 'rgba(255,255,255,.08)'; Arcade.rr(ctx, NB.x, NB.y, NB.w, NB.h, 8); ctx.fill();
      if (can) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; Arcade.rr(ctx, NB.x, NB.y, NB.w, NB.h, 8); ctx.stroke(); }
      ctx.fillStyle = can ? '#fff' : 'rgba(255,255,255,.4)'; ctx.font = '700 10px "Space Grotesk", Inter, sans-serif';
      ctx.fillText('+ NECTAR', NB.x + NB.w / 2, NB.y + 13);
      if (can) {
        ctx.font = '800 22px "Space Grotesk", Inter, sans-serif'; ctx.fillText('N', NB.x + NB.w / 2, NB.y + 36);
        ctx.font = '600 9px Inter, sans-serif'; ctx.fillText('press or', NB.x + NB.w / 2, NB.y + 54); ctx.fillText('click', NB.x + NB.w / 2, NB.y + 65);
      } else {
        ctx.font = '600 9px Inter, sans-serif';
        if (d.bank && d.bank.red) { ctx.fillText('tip the hive', NB.x + NB.w / 2, NB.y + 32); ctx.fillText('to unlock', NB.x + NB.w / 2, NB.y + 44); if (!lastMin(d)) ctx.fillText('(all at 1:00)', NB.x + NB.w / 2, NB.y + 60); }
        else ctx.fillText('all used', NB.x + NB.w / 2, NB.y + 36);
      }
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
        ctx.fillStyle = 'rgba(10,12,16,.8)'; Arcade.rr(ctx, FX + 50, PANEL_Y, N * T - 100, PANEL_H, 12); ctx.fill();
        ctx.fillStyle = '#ffb020'; ctx.font = '700 14px "Space Grotesk", Inter, sans-serif'; ctx.fillText('PROGRAM YOUR AUTO  \u2022  ' + d.plan.length + ' / ' + PLAN_MAX + ' moves', W / 2, PANEL_Y + 18);
        ctx.fillStyle = '#dfe3ea'; ctx.font = '500 12px Inter, sans-serif';
        ctx.fillText('Click a square to drive there, or use the arrow keys / swipes for one move at a time.', W / 2, PANEL_Y + 38);
        ctx.fillText('Under the red hive = launch. End in the red zone = park +5. Backspace or Undo takes a move back.', W / 2, PANEL_Y + 54);
        button(ctx, BTN.undo, 'UNDO', false); button(ctx, BTN.run, 'RUN AUTO', true);
      }
      if (d.phase === 'teleop' && d.stopped && d.clock > TELEOP - 3) { ctx.fillStyle = '#fff'; ctx.font = '700 13px "Space Grotesk", Inter, sans-serif'; ctx.fillText('Your robot now. Press an arrow key to drive.', W / 2, FY + 52); }
      // Human player prompt: impossible to miss when a NECTAR can be dropped in
      var ready = d.bank && d.phase !== 'program' ? nectarReady(d, 'red') : 0;
      if (ready && g.running) {
        var bw = 470, bx = W / 2 - bw / 2, by = FY + N * T - 46, pulse = 0.75 + 0.25 * Math.sin(t * 7);
        ctx.fillStyle = 'rgba(120,10,20,' + (0.85 * pulse) + ')'; Arcade.rr(ctx, bx, by, bw, 34, 17); ctx.fill();
        ctx.strokeStyle = '#ff4b4b'; ctx.lineWidth = 2; Arcade.rr(ctx, bx, by, bw, 34, 17); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '700 13px "Space Grotesk", Inter, sans-serif';
        ctx.fillText('HUMAN PLAYER: press N (or click + NECTAR) to drop ' + (ready === 1 ? 'a red nectar' : ready + ' red nectar'), W / 2, by + 18);
        // arrow to the button and a glow where it will land
        var ax = NB.x + NB.w + 6 + Math.sin(t * 7) * 4, ay = NB.y + NB.h / 2;
        ctx.fillStyle = '#ff4b4b'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 12, ay - 8); ctx.lineTo(ax + 12, ay + 8); ctx.fill();
        LZ.red.forEach(function (z) { ctx.fillStyle = 'rgba(255,75,75,' + (0.15 + 0.15 * Math.sin(t * 7)) + ')'; ctx.fillRect(FX + z.x * T + 2, FY + z.y * T + 2, T - 4, T - 4); });
        if (!d.readyShown || d.readyShown < ready) fx.pop(W / 2, FY + N * T - 70, 'NECTAR UNLOCKED! PRESS N', '#ff8a8a');
      }
      d.readyShown = ready;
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
      var d = g.data;
      if (inBtn(BTN.nectar, x, y)) { enterNectar(d, 'red'); return; }
      if (d.phase !== 'program') return;
      if (inBtn(BTN.run, x, y)) runAuto(g, d);
      else if (inBtn(BTN.undo, x, y)) { if (d.plan.length) { d.plan.pop(); d.planCells.pop(); placePanel(d); } }
      else if (x >= FX && x < FX + N * T && y >= FY && y < FY + N * T && !(x >= FX + 50 && x <= FX + N * T - 50 && y >= PANEL_Y && y <= PANEL_Y + PANEL_H)) planTo(d, Math.floor((x - FX) / T), Math.floor((y - FY) / T));
      else if (inBtn(BTN.undo, x, y) && d.plan.length) { d.plan.pop(); d.planCells.pop(); placePanel(d); }
    }
  });
  // Extra keys: N adds NECTAR, Backspace undoes a programmed step
  document.addEventListener('keydown', function (e) {
    if (!GAME || !GAME.running || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    var d = GAME.data;
    if (e.code === 'KeyN') { e.preventDefault(); enterNectar(d, 'red'); }
    if (e.code === 'Backspace' && d.phase === 'program' && d.plan.length) { e.preventDefault(); d.plan.pop(); d.planCells.pop(); }
  });
})();
