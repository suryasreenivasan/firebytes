// Build Season Tycoon: raise money for the team, invest in fundraising, and buy every part of the robot
// before competition. Your best time is saved.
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
  var s, tick = null, last = 0;

  var root = document.createElement('div'); root.className = 'tycoon'; stage.insertBefore(root, overlay);
  root.innerHTML =
    '<div class="tycoon-main"><div class="tycoon-money" id="ty-money">$0</div><div class="tycoon-rate" id="ty-rate">$0 a second</div>' +
    '<button class="tycoon-click" id="ty-click" type="button"><span>Fundraise</span><small id="ty-per">+$1</small></button>' +
    '<div class="tycoon-robot"><h3>Build The Phoenix</h3><div id="ty-robot"></div></div></div>' +
    '<div class="tycoon-shop"><h3>Fundraising</h3><div id="ty-sources"></div><h3>Upgrades</h3><div id="ty-clicks"></div></div>';
  var $ = function (id) { return document.getElementById(id); };

  function money(n) { return '$' + (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.floor(n).toLocaleString('en-US')); }
  function cost(src) { return Math.ceil(src.cost * Math.pow(1.16, s.owned[src.id] || 0)); }
  function rate() { return SOURCES.reduce(function (t, src) { return t + src.rate * (s.owned[src.id] || 0); }, 0); }
  // Shop buttons are made once and then updated in place, so a click is never lost to a redraw.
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
  function build() {
    $('ty-sources').innerHTML = ''; $('ty-clicks').innerHTML = ''; $('ty-robot').innerHTML = ''; rows = {};
    SOURCES.forEach(function (x) { makeRow($('ty-sources'), 's' + x.id, function () { if (!s.running || s.money < cost(x)) return; s.money -= cost(x); s.owned[x.id] = (s.owned[x.id] || 0) + 1; render(); }); });
    CLICKS.forEach(function (x, i) { makeRow($('ty-clicks'), 'c' + i, function () { if (!s.running || s.clicks[i] || s.money < x.cost) return; s.money -= x.cost; s.clicks[i] = 1; s.per += x.per; render(); }); });
    ROBOT.forEach(function (x, i) { makeRow($('ty-robot'), 'r' + i, function () { if (!s.running || i !== s.built || s.money < x.cost) return; s.money -= x.cost; s.built++; render(); if (s.built === ROBOT.length) finish(); }); });
  }
  function render() {
    $('ty-money').textContent = money(s.money); $('ty-rate').textContent = money(rate()) + ' a second';
    $('ty-per').textContent = '+' + money(s.per);
    scoreEl.textContent = fmtT(s.time);
    SOURCES.forEach(function (x) { setRow('s' + x.id, x.name + (s.owned[x.id] ? ' ×' + s.owned[x.id] : ''), x.note + ' · +' + money(x.rate) + '/s', money(cost(x)), s.money >= cost(x)); });
    CLICKS.forEach(function (x, i) { setRow('c' + i, x.name, 'Fundraise gives +' + money(x.per), money(x.cost), s.money >= x.cost, s.clicks[i]); });
    ROBOT.forEach(function (x, i) {
      var done = i < s.built, next = i === s.built;
      setRow('r' + i, x.name, done ? 'Built' : next ? 'Next part' : 'Locked', done ? '✓' : money(x.cost), next && s.money >= x.cost);
      rows['r' + i].classList.toggle('built', done);
    });
  }
  function loop(now) {
    if (!s || !s.running) return;
    var dt = Math.min(1, (now - last) / 1000); last = now;
    s.time += dt; s.money += rate() * dt; s.acc += dt;
    if (s.acc > 0.2) { s.acc = 0; render(); }
    requestAnimationFrame(loop);
  }
  function start() {
    s = { money: 0, per: 1, owned: {}, clicks: [], built: 0, time: 0, acc: 0, running: true };
    overlay.hidden = true; build(); render(); last = performance.now(); requestAnimationFrame(loop);
  }
  function finish() {
    s.running = false;
    var better = !best || s.time < best;
    if (better) { best = Math.ceil(s.time); try { localStorage.setItem(KEY, best); } catch (e) {} bestEl.textContent = fmtT(best); }
    show('Robot complete!', 'The Phoenix is ready for competition. Build season took you ' + fmtT(s.time) + '.' + (better ? ' New best!' : ''), 'Play again');
  }
  $('ty-click').addEventListener('click', function () {
    if (!s || !s.running) return;
    s.money += s.per; render();
    var b = $('ty-click'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  });
  function show(t, p, btn) {
    overlay.innerHTML = '<h2></h2><p></p>';
    overlay.querySelector('h2').textContent = t; overlay.querySelector('p').textContent = p;
    var b = document.createElement('button'); b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = btn;
    b.addEventListener('click', start); overlay.appendChild(b); overlay.hidden = false;
  }
  s = { money: 0, per: 1, owned: {}, clicks: [], built: 0, time: 0, acc: 0, running: false }; build(); render();
  show('Build Season Tycoon', 'The season starts with an empty bank account. Fundraise, invest in bigger ways to raise money, and buy every part of The Phoenix. How fast can you finish build season?', 'Play');
})();
