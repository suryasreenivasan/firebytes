// Pit Memory: flip cards to find matching pairs of robot parts in as few moves as possible.
(function () {
  var stage = document.getElementById('stage'), overlay = document.getElementById('overlay');
  var scoreEl = document.getElementById('score'), bestEl = document.getElementById('best');
  var board = document.createElement('div'); board.className = 'memory-board'; stage.insertBefore(board, overlay);
  var KEY = 'fb-arcade-pit-memory', best = 0;
  try { best = +localStorage.getItem(KEY) || 0; } catch (e) {}
  bestEl.textContent = best ? best + ' moves' : '–';
  var ids = ['gear', 'wheel', 'motor', 'servo', 'battery', 'hub', 'camera', 'roller'];
  var open = [], moves = 0, found = 0, lock = false, timer = null, secs = 0;

  function icon(id) {
    var c = document.createElement('canvas'), s = 120, dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = s * dpr; c.height = s * dpr; var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    Arcade.part(ctx, id, s / 2, s / 2 - 8, 82);
    ctx.fillStyle = '#c9d1e0'; ctx.font = '12px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Arcade.PARTS[id].name, s / 2, s - 12);
    return c;
  }
  function deal() {
    board.innerHTML = ''; open = []; moves = 0; found = 0; lock = false; secs = 0;
    scoreEl.textContent = '0';
    clearInterval(timer); timer = setInterval(function () { secs++; }, 1000);
    var deck = ids.concat(ids).sort(function () { return Math.random() - 0.5; });
    deck.forEach(function (id) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'memory-card'; b.setAttribute('aria-label', 'Hidden card');
      var front = document.createElement('span'); front.className = 'memory-front'; front.appendChild(icon(id));
      var back = document.createElement('span'); back.className = 'memory-back'; back.innerHTML = '<img src="/logo.png" alt="">';
      b.appendChild(front); b.appendChild(back); b.dataset.id = id;
      b.addEventListener('click', function () { flip(b); });
      board.appendChild(b);
    });
  }
  function flip(b) {
    if (lock || b.classList.contains('up')) return;
    b.classList.add('up'); b.setAttribute('aria-label', Arcade.PARTS[b.dataset.id].name);
    open.push(b);
    if (open.length < 2) return;
    moves++; scoreEl.textContent = moves;
    var a = open[0], c = open[1]; open = [];
    if (a.dataset.id === c.dataset.id) {
      a.classList.add('done'); c.classList.add('done'); found++;
      if (found === ids.length) setTimeout(win, 500);
    } else {
      lock = true;
      setTimeout(function () { a.classList.remove('up'); c.classList.remove('up'); a.setAttribute('aria-label', 'Hidden card'); c.setAttribute('aria-label', 'Hidden card'); lock = false; }, 850);
    }
  }
  function win() {
    clearInterval(timer);
    var better = !best || moves < best;
    if (better) { best = moves; try { localStorage.setItem(KEY, moves); } catch (e) {} bestEl.textContent = best + ' moves'; }
    show('Pit organized!', 'You matched every part in ' + moves + ' moves and ' + secs + ' seconds.' + (better ? ' New best!' : ''), 'Play again');
  }
  function show(t, p, btn) {
    overlay.innerHTML = '<h2></h2><p></p>';
    overlay.querySelector('h2').textContent = t; overlay.querySelector('p').textContent = p;
    var b = document.createElement('button'); b.className = 'btn btn-primary'; b.type = 'button'; b.textContent = btn;
    b.addEventListener('click', function () { overlay.hidden = true; deal(); });
    overlay.appendChild(b); overlay.hidden = false;
  }
  deal(); clearInterval(timer);
  show('Pit Memory', 'Someone dumped the parts bin. Flip two cards at a time and find all 8 matching pairs in as few moves as you can.', 'Play');
})();
