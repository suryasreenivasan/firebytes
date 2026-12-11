// Site stats page: officers and captains enter their posting key to see visits from the blog API.
(function () {
  var API = window.BLOG_API;
  var $ = function (id) { return document.getElementById(id); };
  var GAMES = { 'krillion': 'Robotics Krillion', 'pollen-run': 'Pollen Run', 'thruster-flight': 'Thruster Flight', 'parts-sort': 'Parts Sort', 'autonomous-dash': 'Autonomous Dash', 'pit-memory': 'Pit Memory' };
  var KEY = ''; // kept only in memory while this page is open, for removing scores
  var fmt = function (n) { return Number(n || 0).toLocaleString(); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  $('signin').addEventListener('submit', function (e) {
    e.preventDefault();
    var key = $('key').value.trim(), err = $('signin-error');
    if (!key) { err.textContent = 'Enter your posting key.'; return; }
    err.textContent = 'Loading…';
    fetch(API + '/api/stats', { headers: { Authorization: 'Bearer ' + key } })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok) { err.textContent = x.j.error || 'Could not load the stats.'; return; }
        err.textContent = ''; KEY = key; $('key').value = ''; $('signin').hidden = true; render(x.j);
      })
      .catch(function () { err.textContent = 'Could not reach the stats server. Try again.'; });
  });

  // Today's #1 per game, with a Remove button for names that shouldn't be up there.
  function renderScores(scores, allTime) {
    drawScores('scores', scores, false);
    if (allTime) drawScores('scoresAll', allTime, true);
  }
  function drawScores(id, scores, ever) {
    var sc = $(id); if (!sc) return; sc.innerHTML = '';
    Object.keys(GAMES).forEach(function (k) {
      var t = scores[k], tr = el('tr');
      tr.appendChild(el('td', null, GAMES[k])); tr.appendChild(el('td', t ? null : 'muted', t ? t.name : 'No score yet')); tr.appendChild(el('td', 'num', t ? fmt(t.score) : ''));
      var act = el('td', 'stat-act');
      if (t) {
        var b = el('button', 'stat-remove', 'Remove'); b.type = 'button';
        b.addEventListener('click', function () {
          if (!confirm(ever ? 'Remove "' + t.name + '" from the all-time board in ' + GAMES[k] + '? All of their scores in this game come off.' : 'Remove "' + t.name + '" (' + t.score + ') as today’s #1 in ' + GAMES[k] + '? The next player who scores gets the spot.')) return;
          b.disabled = true; b.textContent = 'Removing…';
          fetch(API + '/api/scores/' + k + (ever ? '?all=1' : ''), { method: 'DELETE', headers: { Authorization: 'Bearer ' + KEY } })
            .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
            .then(function (x) { if (x.ok) renderScores(x.j.scores || {}, x.j.allTime); else { b.disabled = false; b.textContent = 'Remove'; alert(x.j.error || 'Could not remove it.'); } })
            .catch(function () { b.disabled = false; b.textContent = 'Remove'; alert('Could not reach the server. Try again.'); });
        });
        act.appendChild(b);
      }
      tr.appendChild(act); sc.appendChild(tr);
    });
  }

  function render(s) {
    var tiles = $('tiles'); tiles.innerHTML = '';
    [['Today', s.totals.today], ['Last 7 days', s.totals.week], ['Last 30 days', s.totals.month]].forEach(function (t) {
      var d = el('div', 'stat-tile'); d.appendChild(el('small', null, t[0]));
      d.appendChild(el('b', null, fmt(t[1].views))); d.appendChild(el('span', null, 'page views · ' + fmt(t[1].visitors) + ' visitors'));
      tiles.appendChild(d);
    });
    var all = el('div', 'stat-tile'); all.appendChild(el('small', null, 'All time')); all.appendChild(el('b', null, fmt(s.totals.allTime.views))); all.appendChild(el('span', null, 'page views')); tiles.appendChild(all);

    var max = Math.max(1, Math.max.apply(null, s.days.map(function (d) { return d.views; })));
    var chart = $('chart'), axis = $('axis'); chart.innerHTML = ''; axis.innerHTML = '';
    s.days.forEach(function (d, i) {
      var col = el('div', 'stat-col'); col.title = d.day + ': ' + fmt(d.views) + ' page views, ' + fmt(d.visitors) + ' visitors';
      var v = el('i', 'bar-views'); v.style.height = (d.views / max * 100) + '%';
      var p = el('i', 'bar-people'); p.style.height = (d.visitors / max * 100) + '%';
      col.appendChild(v); col.appendChild(p); chart.appendChild(col);
      var lab = el('span', null, i % 5 === 4 || i === 29 ? new Date(d.day + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
      axis.appendChild(lab);
    });

    function table(id, rows, cols, empty) {
      var t = $(id); t.innerHTML = '';
      if (!rows.length) { var tr = el('tr'); var td = el('td', 'muted', empty); tr.appendChild(td); t.appendChild(tr); return; }
      var top = Math.max.apply(null, rows.map(function (r) { return r[1]; }));
      rows.forEach(function (r) {
        var tr = el('tr'), a = el('td'), b = el('td', 'num', fmt(r[1]));
        var name = el('div', 'stat-name', r[0]); var bar = el('div', 'stat-bar'); bar.style.width = (r[1] / top * 100) + '%';
        a.appendChild(name); a.appendChild(bar); tr.appendChild(a); tr.appendChild(b); t.appendChild(tr);
      });
    }
    table('pages', s.pages.map(function (p) { return [p.path === '/' ? '/ (home)' : p.path, p.views]; }), 2, 'No visits counted yet.');
    table('sources', s.sources.map(function (p) { return [p.host, p.visits]; }), 2, 'No outside links yet.');
    renderScores(s.scores || {}, s.allTime || {});
    $('report').hidden = false;
  }
})();
