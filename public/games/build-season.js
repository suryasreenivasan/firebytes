// Build Season Tycoon: raise money for the team, invest in fundraising, and buy every part of The Phoenix
// before competition. Watch the robot come together in the build bay. Your best time is saved.
(function () {
  var stage = document.getElementById('stage'), overlay = document.getElementById('overlay');
  var scoreEl = document.getElementById('score'), bestEl = document.getElementById('best');
  var KEY = 'fb-arcade-build-season', best = 0;
  try { best = +localStorage.getItem(KEY) || 0; } catch (e) {}
  function fmtT(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
  bestEl.textContent = best ? fmtT(best) : '–';

  var SOURCES = [
    { id: 'bake', name: 'Bake sale', note: 'Cookies for the cause', cost: 15, rate: 1 },
    { id: 'letter', name: 'Sponsor letter', note: 'Emails to local businesses', cost: 110, rate: 6 },
    { id: 'demo', name: 'Robot demo', note: 'Show the robot at a school', cost: 700, rate: 28 },
    { id: 'grant', name: 'Grant application', note: 'Write it, get funded', cost: 4200, rate: 120 },
    { id: 'sponsor', name: 'Company sponsor', note: 'Logo on the robot', cost: 21000, rate: 480 }
  ];
  var CLICKS = [{ cost: 60, per: 3, name: 'Better pitch' }, { cost: 500, per: 10, name: 'Team T-shirts' }, { cost: 4000, per: 40, name: 'Social media post' }, { cost: 30000, per: 150, name: 'Award-winning portfolio' }];
  var ROBOT = [
    { name: 'Drivetrain', cost: 250 }, { name: 'Intake', cost: 1200 }, { name: 'Transfer', cost: 5000 },
    { name: 'Flywheel shooter', cost: 16000 }, { name: 'Autonomous code', cost: 45000 }, { name: 'Vision with AprilTags', cost: 110000 }
  ];
  var STAGES = ['Kickoff', 'Scrimmage', 'League meet', 'Qualifier', 'State', 'Worlds?'];
  // Random things that happen during the season. Click the pop-up before it disappears.
  var EVENTS = [
    { name: 'Sponsor will match donations!', btn: 'Accept', kind: 'boost', mult: 2, secs: 15, msg: 'Matching! Everything earns double for 15 seconds.' },
    { name: 'A parent knows a sponsor', btn: 'Call them', kind: 'cash', secs: 45, msg: 'New sponsor check!' },
    { name: 'Your Instagram post went viral', btn: 'Post more', kind: 'boost', mult: 3, secs: 8, msg: 'Viral! Triple money for 8 seconds.' },
    { name: 'Grant deadline tonight', btn: 'Submit it', kind: 'cash', secs: 30, msg: 'Grant approved!' }
  ];
  var s, last = 0;

  var root = document.createElement('div'); root.className = 'tycoon'; stage.insertBefore(root, overlay);
  root.innerHTML =
    '<div class="tycoon-season"><div class="tycoon-stages" id="ty-stages"></div><div class="tycoon-bar"><i id="ty-bar"></i></div></div>' +
    '<div class="tycoon-main"><div class="tycoon-money" id="ty-money">$0</div><div class="tycoon-rate" id="ty-rate">$0 a second</div>' +
    '<button class="tycoon-click" id="ty-click" type="button"><span>Fundraise</span><small id="ty-per">+$1</small></button>' +
    '<div class="tycoon-bay"><canvas id="ty-bay" width="420" height="250"></canvas><div class="tycoon-bay-label" id="ty-baylabel">Build bay: empty</div></div>' +
    '<div class="tycoon-robot"><h3>Build The Phoenix</h3><div id="ty-robot"></div></div></div>' +
    '<div class="tycoon-shop"><h3>Fundraising</h3><div id="ty-sources"></div><h3>Upgrades</h3><div id="ty-clicks"></div></div>' +
    '<div class="tycoon-event" id="ty-event" hidden><b id="ty-evname"></b><button type="button" id="ty-evbtn"></button><i id="ty-evtime"></i></div>' +
    '<div class="tycoon-toast" id="ty-toast" hidden></div>';
  var $ = function (id) { return document.getElementById(id); };
  STAGES.forEach(function (n) { var e = document.createElement('span'); e.textContent = n; $('ty-stages').appendChild(e); });

  function money(n) { return '$' + (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.floor(n).toLocaleString('en-US')); }
  function cost(src) { return Math.ceil(src.cost * Math.pow(1.16, s.owned[src.id] || 0)); }
  function boost() { return s.boostT > 0 ? s.boost : 1; }
  function rate() { return SOURCES.reduce(function (t, src) { return t + src.rate * (s.owned[src.id] || 0); }, 0) * boost(); }
  var rows = {};
  function makeRow(box, key, onBuy) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tycoon-item';
    b.innerHTML = '<span><b></b><small></small></span><em></em>';
    b.addEventListener('click', onBuy); box.appendChild(b); rows[key] = b; return b;
  }
  function setRow(key, label, note, price, can, hide) {
    var b = rows[key]; b.hidden = !!hide; b.disabled = !can;
    b.querySelector('b').textContent = label; b.querySelector('small').textContent = note; b.querySelector('em').textContent = price;
  }
  function toast(text) {
    var t = $('ty-toast'); t.textContent = text; t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function floatText(x, y, text, cls) {
    var f = document.createElement('span'); f.className = 'tycoon-float' + (cls ? ' ' + cls : ''); f.textContent = text;
    var r = stage.getBoundingClientRect(); f.style.left = (x - r.left) + 'px'; f.style.top = (y - r.top) + 'px';
    stage.appendChild(f); setTimeout(function () { f.remove(); }, 900);
  }
  function build() {
    $('ty-sources').innerHTML = ''; $('ty-clicks').innerHTML = ''; $('ty-robot').innerHTML = ''; rows = {};
    SOURCES.forEach(function (x) { makeRow($('ty-sources'), 's' + x.id, function () { if (!s.running || s.money < cost(x)) return; s.money -= cost(x); s.owned[x.id] = (s.owned[x.id] || 0) + 1; render(); }); });
    CLICKS.forEach(function (x, i) { makeRow($('ty-clicks'), 'c' + i, function () { if (!s.running || s.clicks[i] || s.money < x.cost) return; s.money -= x.cost; s.clicks[i] = 1; s.per += x.per; render(); }); });
    ROBOT.forEach(function (x, i) {
      makeRow($('ty-robot'), 'r' + i, function () {
        if (!s.running || i !== s.built || s.money < x.cost) return;
        s.money -= x.cost; s.built++; s.flash = 1; render();
        toast(x.name + ' installed!');
        if (s.built === ROBOT.length) finish();
      });
    });
  }
  function render() {
    $('ty-money').textContent = money(s.money); $('ty-rate').textContent = money(rate()) + ' a second' + (s.boostT > 0 ? '  ·  x' + s.boost + ' boost' : '');
    $('ty-rate').classList.toggle('boosted', s.boostT > 0);
    $('ty-per').textContent = '+' + money(s.per * boost());
    scoreEl.textContent = fmtT(s.time);
    SOURCES.forEach(function (x) { setRow('s' + x.id, x.name + (s.owned[x.id] ? ' ×' + s.owned[x.id] : ''), x.note + ' · +' + money(x.rate) + '/s', money(cost(x)), s.money >= cost(x)); });
    CLICKS.forEach(function (x, i) {
      var owned = !!s.clicks[i];
      setRow('c' + i, x.name, owned ? 'Owned · Fundraise gives +' + money(x.per) + ' more' : 'Fundraise gives +' + money(x.per) + ' more', owned ? '✓ Owned' : money(x.cost), !owned && s.money >= x.cost);
      rows['c' + i].classList.toggle('owned', owned);
    });
    ROBOT.forEach(function (x, i) {
      var done = i < s.built, next = i === s.built;
      setRow('r' + i, x.name, done ? 'Installed' : next ? 'Next part' : 'Locked', done ? '✓' : money(x.cost), next && s.money >= x.cost);
      rows['r' + i].classList.toggle('built', done);
      rows['r' + i].classList.toggle('next', next);
    });
    var marks = $('ty-stages').children;
    for (var m = 0; m < marks.length; m++) marks[m].classList.toggle('on', m <= s.built);
    var nextCost = s.built < ROBOT.length ? ROBOT[s.built].cost : 1;
    var part = s.built < ROBOT.length ? Math.min(1, s.money / nextCost) : 0;
    $('ty-bar').style.width = ((s.built + part) / ROBOT.length * 100) + '%';
    $('ty-baylabel').textContent = s.built ? 'Build bay: ' + ROBOT.slice(0, s.built).map(function (p) { return p.name; }).join(' + ') : 'Build bay: empty. Buy the drivetrain to start.';
  }
  // Build bay: The Phoenix on a stand, growing as parts are bought
  var bay = $('ty-bay'), bctx = bay.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
  bay.width = 420 * dpr; bay.height = 250 * dpr; bctx.scale(dpr, dpr);
  function drawBay(now) {
    var t = now / 1000, c = bctx;
    var g = c.createLinearGradient(0, 0, 0, 250); g.addColorStop(0, '#141a26'); g.addColorStop(1, '#0a0d14');
    c.fillStyle = g; c.fillRect(0, 0, 420, 250);
    c.strokeStyle = 'rgba(255,255,255,.04)'; c.lineWidth = 1;
    for (var x = 0; x < 420; x += 30) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 250); c.stroke(); }
    for (var y = 0; y < 250; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(420, y); c.stroke(); }
    var spot = c.createRadialGradient(210, 125, 10, 210, 125, 150); spot.addColorStop(0, 'rgba(255,200,120,.16)'); spot.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = spot; c.fillRect(0, 0, 420, 250);
    var built = s ? s.built : 0, fl = s ? s.flash || 0 : 0;
    c.save(); c.translate(210, 128); c.scale(1 + fl * 0.06, 1 + fl * 0.06);
    Arcade.phoenix(c, 0, 0, 150, 0.0, t * (built >= 5 ? 1 : 0.2), built);
    c.restore();
    if (fl > 0) { c.fillStyle = 'rgba(255,176,32,' + fl * 0.35 + ')'; c.fillRect(0, 0, 420, 250); }
    // Sparks while the robot is "under construction"
    if (built > 0 && built < ROBOT.length && Math.random() < 0.3) {
      c.fillStyle = '#ffd27a'; for (var i = 0; i < 3; i++) c.fillRect(150 + Math.random() * 120, 80 + Math.random() * 100, 2, 2);
    }
  }
  function loop(now) {
    var dt = Math.min(1, (now - last) / 1000); last = now;
    if (s && s.running) {
      s.time += dt; s.money += rate() * dt; s.acc += dt; s.flash = Math.max(0, (s.flash || 0) - dt * 1.5);
      if (s.boostT > 0) { s.boostT -= dt; if (s.boostT <= 0) render(); }
      s.evIn -= dt;
      if (s.evIn <= 0 && !s.ev && s.time > 15) showEvent();
      if (s.ev) { s.ev.left -= dt; $('ty-evtime').style.width = Math.max(0, s.ev.left / 8 * 100) + '%'; if (s.ev.left <= 0) hideEvent(); }
      if (s.acc > 0.2) { s.acc = 0; render(); }
    }
    drawBay(now);
    requestAnimationFrame(loop);
  }
  function showEvent() {
    var e = Arcade.pick(EVENTS); s.ev = { e: e, left: 8 };
    $('ty-evname').textContent = e.name; $('ty-evbtn').textContent = e.btn;
    var box = $('ty-event'); box.hidden = false;
    box.style.left = (10 + Math.random() * 50) + '%'; box.style.top = (20 + Math.random() * 45) + '%';
  }
  function hideEvent() { $('ty-event').hidden = true; s.ev = null; s.evIn = 20 + Math.random() * 25; }
  $('ty-evbtn').addEventListener('click', function (ev) {
    if (!s || !s.ev) return;
    var e = s.ev.e;
    if (e.kind === 'boost') { s.boost = e.mult; s.boostT = e.secs; }
    else { var gain = Math.max(50, rate() * e.secs, s.per * 25); s.money += gain; floatText(ev.clientX, ev.clientY, '+' + money(gain), 'big'); }
    toast(e.msg); hideEvent(); render();
  });
  function start() {
    s = { money: 0, per: 1, owned: {}, clicks: [], built: 0, time: 0, acc: 0, running: true, boost: 1, boostT: 0, evIn: 20, ev: null, flash: 0 };
    $('ty-event').hidden = true;
    overlay.hidden = true; build(); render(); last = performance.now();
  }
  function finish() {
    s.running = false; hideEvent();
    var better = !best || s.time < best;
    if (better) { best = Math.ceil(s.time); try { localStorage.setItem(KEY, best); } catch (e) {} bestEl.textContent = fmtT(best); }
    setTimeout(function () { show('Robot complete!', 'The Phoenix is ready for competition. Build season took you ' + fmtT(s.time) + '.' + (better ? ' New best!' : ''), 'Play again'); }, 1200);
  }
  $('ty-click').addEventListener('click', function (ev) {
    if (!s || !s.running) return;
    var gain = s.per * boost(); s.money += gain; render();
    floatText(ev.clientX || 0, ev.clientY || 0, '+' + money(gain));
    var b = $('ty-click'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  });
  function show(t, p, btn) {
    overlay.innerHTML = '<h2></h2><p></p>';
    overlay.querySelector('h2').textContent = t; overlay.querySelector('p').textContent = p;
    var b = document.createElement('button'); b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = btn;
    b.addEventListener('click', start); overlay.appendChild(b); overlay.hidden = false;
  }
  s = { money: 0, per: 1, owned: {}, clicks: [], built: 0, time: 0, acc: 0, running: false, boost: 1, boostT: 0, evIn: 20, ev: null, flash: 0 }; build(); render();
  last = performance.now(); requestAnimationFrame(loop);
  show('Build Season Tycoon', 'The season starts with an empty bank account. Fundraise, invest in bigger ways to raise money, grab the lucky breaks when they pop up, and buy every part of The Phoenix. How fast can you finish build season?', 'Play');
})();
