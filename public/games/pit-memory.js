// Pit Memory: three rounds of flipping cards to match robot parts. Each round has more cards.
// You get a quick peek at the start, chained matches build a combo, and finishing fast earns a time bonus.
(function () {
  var stage = document.getElementById('stage'), overlay = document.getElementById('overlay');
  var scoreEl = document.getElementById('score'), bestEl = document.getElementById('best');
  var hud = document.createElement('div'); hud.className = 'memory-hud';
  hud.innerHTML = '<span id="mm-round"></span><span id="mm-combo"></span><span id="mm-time"></span>';
  stage.insertBefore(hud, overlay);
  var board = document.createElement('div'); board.className = 'memory-board'; stage.insertBefore(board, overlay);
  var KEY = 'fb-arcade-pit-memory-pts', best = 0;
  try { best = +localStorage.getItem(KEY) || 0; } catch (e) {}
  bestEl.textContent = best || '–';
  Arcade.showToday('pit-memory');
  var ALL = Object.keys(Arcade.PARTS);
  var ROUNDS = [{ pairs: 6, cols: 4, peek: 1.8, par: 30 }, { pairs: 8, cols: 4, peek: 1.6, par: 45 }, { pairs: 12, cols: 6, peek: 1.4, par: 70 }];
  var round = 0, open = [], found = 0, lock = true, combo = 0, points = 0, secs = 0, timer = null, roundStart = 0;
  var $ = function (id) { return document.getElementById(id); };

  var icons = {};
  function icon(id) {
    var c = document.createElement('canvas'), s = 120, dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = s * dpr; c.height = s * dpr; var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    var g = ctx.createRadialGradient(s / 2, s / 2 - 10, 5, s / 2, s / 2, s * 0.6); g.addColorStop(0, 'rgba(255,176,32,.14)'); g.addColorStop(1, 'rgba(255,176,32,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    Arcade.part(ctx, id, s / 2, s / 2 - 8, 80);
    ctx.fillStyle = '#d6dce8'; ctx.font = '600 12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Arcade.PARTS[id].name, s / 2, s - 12);
    return c;
  }
  function setPoints(n) { points = n; scoreEl.textContent = n; }
  function hudText() {
    $('mm-round').textContent = 'Round ' + (round + 1) + ' of ' + ROUNDS.length;
    $('mm-combo').textContent = combo > 1 ? 'Combo x' + combo : '';
    $('mm-time').textContent = secs + 's';
  }
  function pop(el, text, cls) {
    var r = stage.getBoundingClientRect(), b = el.getBoundingClientRect();
    var f = document.createElement('span'); f.className = 'memory-pop' + (cls ? ' ' + cls : ''); f.textContent = text;
    f.style.left = (b.left - r.left + b.width / 2) + 'px'; f.style.top = (b.top - r.top + b.height / 3) + 'px';
    stage.appendChild(f); setTimeout(function () { f.remove(); }, 900);
  }
  function deal() {
    var R = ROUNDS[round];
    board.innerHTML = ''; open = []; found = 0; lock = true; combo = 0;
    board.style.gridTemplateColumns = 'repeat(' + R.cols + ',1fr)';
    board.style.maxWidth = (R.cols * 140) + 'px';
    var ids = ALL.slice().sort(function () { return Math.random() - 0.5; }).slice(0, R.pairs);
    var deck = ids.concat(ids).sort(function () { return Math.random() - 0.5; });
    deck.forEach(function (id, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'memory-card up deal'; b.style.animationDelay = (i * 0.025) + 's';
      b.setAttribute('aria-label', Arcade.PARTS[id].name);
      var front = document.createElement('span'); front.className = 'memory-front'; front.appendChild(icon(id));
      var back = document.createElement('span'); back.className = 'memory-back'; back.innerHTML = '<img src="/logo.png?v=2" alt="">';
      b.appendChild(front); b.appendChild(back); b.dataset.id = id;
      b.addEventListener('click', function () { flip(b); });
      board.appendChild(b);
    });
    hudText();
    // Peek, then flip everything face down and start the clock
    setTimeout(function () {
      board.querySelectorAll('.memory-card').forEach(function (b) { b.classList.remove('up'); b.setAttribute('aria-label', 'Hidden card'); });
      lock = false; roundStart = secs;
    }, R.peek * 1000 + 400);
  }
  function flip(b) {
    if (lock || b.classList.contains('up')) return;
    b.classList.add('up'); b.setAttribute('aria-label', Arcade.PARTS[b.dataset.id].name);
    open.push(b);
    if (open.length < 2) return;
    var a = open[0], c = open[1]; open = [];
    if (a.dataset.id === c.dataset.id) {
      combo++; var gain = 100 + (combo - 1) * 50;
      setPoints(points + gain);
      [a, c].forEach(function (x) { x.classList.add('done', 'match'); });
      pop(c, '+' + gain + (combo > 1 ? '  x' + combo : ''), combo > 2 ? 'hot' : '');
      found++; hudText();
      if (found === ROUNDS[round].pairs) { lock = true; setTimeout(roundDone, 650); }
    } else {
      combo = 0; hudText();
      lock = true;
      [a, c].forEach(function (x) { x.classList.add('miss'); });
      setTimeout(function () {
        [a, c].forEach(function (x) { x.classList.remove('up', 'miss'); x.setAttribute('aria-label', 'Hidden card'); });
        lock = false;
      }, 800);
    }
  }
  function roundDone() {
    var took = secs - roundStart, R = ROUNDS[round];
    var bonus = Math.max(0, (R.par - took) * 20);
    setPoints(points + bonus);
    round++;
    if (round >= ROUNDS.length) return win(took, bonus);
    show('Round ' + round + ' cleared!', 'Done in ' + took + ' seconds' + (bonus ? ', time bonus +' + bonus : '') + '. Next round has ' + ROUNDS[round].pairs * 2 + ' cards.', 'Next round', function () { overlay.hidden = true; deal(); });
  }
  function win(took, bonus) {
    clearInterval(timer);
    var better = points > best;
    if (better) { best = points; try { localStorage.setItem(KEY, points); } catch (e) {} bestEl.textContent = best; }
    show('Pit organized!', 'All three rounds cleared for ' + points + ' points' + (bonus ? ' (last round time bonus +' + bonus + ')' : '') + '.' + (better ? ' New best!' : ''), 'Play again', startGame);
    Arcade.claimHighScore('pit-memory', points, overlay);
  }
  function startGame() {
    overlay.hidden = true; round = 0; secs = 0; setPoints(0);
    clearInterval(timer); timer = setInterval(function () { if (overlay.hidden) { secs++; hudText(); } }, 1000);
    deal();
  }
  function show(t, p, btn, fn) {
    overlay.innerHTML = '<h2></h2><p></p>';
    overlay.querySelector('h2').textContent = t; overlay.querySelector('p').textContent = p;
    var b = document.createElement('button'); b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = btn;
    b.addEventListener('click', fn);
    overlay.appendChild(b); overlay.hidden = false;
    setTimeout(function () { b.focus(); }, 30);
  }
  document.addEventListener('keydown', function (e) { if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; if ((e.code === 'Space' || e.code === 'Enter') && !overlay.hidden) { var b = overlay.querySelector('button'); if (b && document.activeElement !== b) { e.preventDefault(); b.click(); } } });
  round = 0; deal(); lock = true; hudText();
  show('Pit Memory', 'Someone dumped the parts bin. You get a quick peek, then the cards flip over. Match every pair across three rounds. Chain matches for a combo and finish fast for a time bonus.', 'Play', startGame);
})();
