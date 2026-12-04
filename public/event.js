// Event results page: /event?code=USAZGLQ1
// Loads live data from FTCScout's public API, and falls back to a saved copy in /data/events/.
(function () {
  var TEAM = 32734;
  var SEASON = 2026;
  var code = (new URLSearchParams(location.search).get('code') || 'USAZGLQ1').toUpperCase();
  if (!/^[A-Z0-9]+$/.test(code)) code = 'USAZGLQ1';

  var QUERY = '{ eventByCode(season:' + SEASON + ', code:"' + code + '"){ name start end finished ' +
    'location{ venue city state } teams{ teamNumber } awards{ type placement teamNumber } ' +
    'matches{ id matchNum series tournamentLevel description hasBeenPlayed teams{ teamNumber alliance } ' +
    'scores{ ... on MatchScores2026 { red{ totalPoints } blue{ totalPoints } } } } } ' +
    'teamByNumber(number:' + TEAM + '){ events(season:' + SEASON + '){ eventCode stats{ ... on TeamEventStats2026 { ' +
    'rank rp wins losses ties qualMatchesPlayed opr{ totalPointsNp } avg{ totalPoints } max{ totalPoints } } } } } }';

  var $ = function (id) { return document.getElementById(id); };

  // Loading screen: step messages while FTCScout answers, then fade the results in.
  var STEPS = [
    [0, 'Contacting FTCScout…', 'Live results can take a few seconds to arrive.'],
    [1500, 'Pulling match results…', 'Gathering every match we played.'],
    [3500, 'Crunching the numbers…', 'Working out our rank, record and best scores.'],
    [7000, 'Still loading…', 'FTCScout is being slow right now. If it takes too long, we will show our saved copy.']
  ];
  var stepTimers = STEPS.map(function (s) {
    return setTimeout(function () { $('ev-step').textContent = s[1]; $('ev-step-note').textContent = s[2]; }, s[0]);
  });
  function doneLoading() {
    stepTimers.forEach(clearTimeout);
    document.getElementById('event').classList.add('is-loaded');
    $('ev-loading').setAttribute('aria-hidden', 'true');
  }

  function load() {
    // Give FTCScout 12 seconds, then fall back to the saved copy instead of waiting forever.
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl && setTimeout(function () { ctrl.abort(); }, 12000);
    return fetch('https://api.ftcscout.org/graphql', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: QUERY }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.data || !j.data.eventByCode) throw new Error('no data');
      return { data: j.data, live: true };
    }).catch(function () {
      return fetch('/data/events/' + code + '.json').then(function (r) {
        if (!r.ok) throw new Error('no saved copy');
        return r.json();
      }).then(function (j) { return { data: j.data, live: false }; });
    });
  }

  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function fmtDate(d) {
    var dt = new Date(d + 'T12:00:00');
    return dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function teamLink(n) {
    var a = el('a', n === TEAM ? 'team us' : 'team', String(n));
    a.href = 'https://ftcscout.org/teams/' + n;
    a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  function tile(label, value, note) {
    var t = el('div', 'stat-tile');
    t.appendChild(el('span', 'stat-label', label));
    t.appendChild(el('b', 'stat-value', value));
    if (note) t.appendChild(el('span', 'stat-note', note));
    return t;
  }
  var AWARD_NAMES = { Inspire: 'Inspire Award', Think: 'Think Award', Connect: 'Connect Award', Innovate: 'Innovate Award',
    Control: 'Control Award', Design: 'Design Award', Motivate: 'Motivate Award', Reach: 'Reach Award', Sustain: 'Sustain Award',
    JudgesChoice: "Judges' Choice Award", Winner: 'Winning Alliance', Finalist: 'Finalist Alliance', DeansListFinalist: "Dean's List Finalist" };

  function render(res) {
    var ev = res.data.eventByCode;
    var part = (res.data.teamByNumber.events || []).filter(function (e) { return e.eventCode === code; })[0];
    var st = part && part.stats;

    document.title = ev.name + ' results — Firebytes FTC 32734';
    $('ev-name').textContent = ev.name;
    var loc = ev.location || {};
    $('ev-meta').textContent = fmtDate(ev.start) + (loc.venue ? ', ' + loc.venue : '') + (loc.city ? ', ' + loc.city + ', ' + loc.state : '') + '.';

    var tiles = $('ev-tiles'); tiles.innerHTML = '';
    if (!part) {
      tiles.appendChild(el('p', 'muted', 'Firebytes did not compete at this event.'));
    } else if (!st) {
      tiles.appendChild(el('p', 'muted', ev.finished ? 'No ranking data for this event yet.' : 'This event has not happened yet. Results will appear here once matches are played.'));
    } else {
      var record = st.wins + '–' + st.losses + (st.ties ? '–' + st.ties : '');
      tiles.appendChild(tile('Qualification rank', ordinal(st.rank), 'of ' + ev.teams.length + ' teams'));
      tiles.appendChild(tile('Record', record, st.qualMatchesPlayed + ' qualification matches'));
      tiles.appendChild(tile('Average alliance score', st.avg.totalPoints.toFixed(1), 'points per match'));
      tiles.appendChild(tile('Highest score', String(st.max.totalPoints), 'points'));
      tiles.appendChild(tile('OPR', st.opr.totalPointsNp.toFixed(1), 'our estimated points contribution'));
    }

    var body = $('ev-matches').tBodies[0]; body.innerHTML = '';
    var ours = ev.matches.filter(function (m) {
      return m.teams.some(function (t) { return t.teamNumber === TEAM; });
    }).sort(function (a, b) {
      var lv = { Quals: 0, DoubleElim: 1, Finals: 2 };
      return (lv[a.tournamentLevel] || 0) - (lv[b.tournamentLevel] || 0) || a.series - b.series || a.matchNum - b.matchNum;
    });
    if (!ours.length) {
      var tr0 = el('tr'); var td0 = el('td', 'muted', 'No matches yet.'); td0.colSpan = 5; tr0.appendChild(td0); body.appendChild(tr0);
    }
    ours.forEach(function (m) {
      var us = m.teams.filter(function (t) { return t.teamNumber === TEAM; })[0].alliance;
      var them = us === 'Red' ? 'Blue' : 'Red';
      var tr = el('tr');
      tr.appendChild(el('td', 'match-id', m.description || ('Q-' + m.matchNum)));

      var tdA = el('td');
      tdA.appendChild(el('span', 'alliance ' + us.toLowerCase(), us));
      m.teams.filter(function (t) { return t.alliance === us; }).forEach(function (t) { tdA.appendChild(teamLink(t.teamNumber)); });
      tr.appendChild(tdA);

      var tdO = el('td');
      m.teams.filter(function (t) { return t.alliance === them; }).forEach(function (t) { tdO.appendChild(teamLink(t.teamNumber)); });
      tr.appendChild(tdO);

      var s = m.scores;
      var mine = s ? s[us.toLowerCase()].totalPoints : null, theirs = s ? s[them.toLowerCase()].totalPoints : null;
      tr.appendChild(el('td', 'num', s ? mine + '–' + theirs : '—'));
      var result = !s ? 'Not played' : mine > theirs ? 'Won' : mine < theirs ? 'Lost' : 'Tie';
      tr.appendChild(el('td', 'result ' + result.toLowerCase().replace(' ', '-'), result));
      body.appendChild(tr);
    });

    var ourAwards = (ev.awards || []).filter(function (a) { return a.teamNumber === TEAM; });
    var aw = $('ev-awards'); aw.innerHTML = '';
    if (ourAwards.length) {
      aw.appendChild(el('h3', 'sub-head', 'Awards'));
      var ul = el('ul', 'award-list');
      ourAwards.forEach(function (a) {
        ul.appendChild(el('li', null, (AWARD_NAMES[a.type] || a.type) + (a.placement > 1 ? ', ' + ordinal(a.placement) + ' place' : '')));
      });
      aw.appendChild(ul);
    }

    var src = $('ev-source'); src.innerHTML = '';
    src.appendChild(document.createTextNode(res.live ? 'Live results from ' : 'Saved results from '));
    var a = el('a', null, 'FTCScout'); a.href = 'https://ftcscout.org/events/' + SEASON + '/' + code + '/matches'; a.target = '_blank'; a.rel = 'noopener';
    src.appendChild(a);
    src.appendChild(document.createTextNode(res.live ? '. They update automatically.' : '. FTCScout could not be reached just now.'));
  }

  load().then(render).catch(function () {
    $('ev-meta').textContent = 'We could not load results for this event right now. Try again later, or view them on FTCScout.';
    $('ev-matches').tBodies[0].innerHTML = '';
  }).then(doneLoading);
})();
