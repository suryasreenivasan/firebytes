// Blog: officers post through a Google Form; approved rows of its Google Sheet show up here.
// Built-in posts live in data/posts.json. Everything is rendered as text, never as HTML.
(function () {
  var listEl = document.getElementById('blog-list');
  var postEl = document.getElementById('blog-post');
  var statusEl = document.getElementById('blog-status');

  // ---- CSV (Google Sheets "Publish to web" output) ----
  function parseCSV(text) {
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); });
  }

  // Find a column by keywords in its header, so the form's exact wording doesn't matter.
  function col(headers, words, avoid) {
    for (var i = 0; i < headers.length; i++) {
      var h = headers[i].toLowerCase().trim();
      if (avoid && avoid.some(function (w) { return h.indexOf(w) !== -1; })) continue;
      if (words.some(function (w) { return h.indexOf(w) !== -1; })) return i;
    }
    return -1;
  }

  // Turn shared photo links into image URLs the page can show.
  function imageURL(link) {
    link = link.trim();
    if (!link) return null;
    var m = link.match(/drive\.google\.com\/(?:open\?id=|file\/d\/|uc\?(?:export=\w+&)?id=)([\w-]{20,})/);
    if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1600';
    if (/^https:\/\/\S+\.(jpe?g|png|webp|gif)(\?\S*)?$/i.test(link)) return link;
    if (/^https:\/\/i\.imgur\.com\//.test(link)) return link;
    return null;
  }

  var MEMBERS = {};

  function fromSheet(text) {
    var rows = parseCSV(text);
    if (rows.length < 2) return [];
    var h = rows[0];
    var cTitle = col(h, ['title']), cAuthor = col(h, ['your name', 'author', 'name'], ['title']), cDate = col(h, ['post date', 'date of']),
        cStamp = col(h, ['timestamp']), cSummary = col(h, ['summary']), cBody = col(h, ['post', 'story', 'body', 'write'], ['date', 'title', 'photo', 'publish', 'summary']),
        cPhotos = col(h, ['photo', 'image', 'picture']), cPub = col(h, ['publish', 'approved']),
        cMember = col(h, ['member']);
    return rows.slice(1).map(function (r) {
      var get = function (i) { return i >= 0 && r[i] ? r[i].trim() : ''; };
      if (cPub >= 0 && !/^y/i.test(get(cPub))) return null;   // only posts a captain marked Yes
      var member = cMember >= 0 ? MEMBERS[get(cMember)] : null;
      if (cMember >= 0 && !member) return null;                 // token didn't match anyone: don't show it
      var date = get(cDate) || get(cStamp);
      var d = new Date(date);
      var photos = [];
      h.forEach(function (_, i) {
        if (i === cPhotos || (cPhotos >= 0 && /photo|image|picture/i.test(h[i]))) {
          get(i).split(/[\s,]+/).forEach(function (l) { var u = imageURL(l); if (u) photos.push(u); });
        }
      });
      return {
        title: get(cTitle), author: member ? member.name : (get(cAuthor) || 'Firebytes'), member: member, date: isNaN(d) ? '' : d.toISOString().slice(0, 10),
        summary: get(cSummary), body: get(cBody), photos: photos
      };
    }).filter(function (p) { return p && p.title && p.body; });
  }

  function slug(p) {
    return (p.date ? p.date + '-' : '') + p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  }
  function fmtDate(s) {
    if (!s) return '';
    if (/^\d{4}-\d{2}$/.test(s)) return new Date(s + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // Paragraphs from blank lines; bare https links become safe links.
  function renderBody(text, into) {
    text.split(/\n\s*\n/).forEach(function (para) {
      var p = el('p');
      para.split(/(https:\/\/[^\s)]+)/).forEach(function (part, i) {
        if (i % 2) { var a = el('a', null, part.replace(/^https:\/\//, '')); a.href = part; a.rel = 'noopener'; a.target = '_blank'; p.appendChild(a); }
        else p.appendChild(document.createTextNode(part));
      });
      into.appendChild(p);
    });
  }

  function byline(p) {
    var b = el('div', 'post-byline');
    var img = el('img', 'post-avatar');
    img.src = p.member ? (/^https?:/.test(p.member.photo) ? p.member.photo : '/' + p.member.photo.replace(/^\//, '')) : '/logo.png?v=2'; img.alt = ''; img.loading = 'lazy';
    b.appendChild(img);
    var t = el('span');
    t.appendChild(el('b', null, p.author));
    if (p.member && p.member.role) t.appendChild(el('small', null, p.member.role));
    b.appendChild(t);
    return b;
  }

  function excerpt(p) {
    if (p.summary) return p.summary;
    var t = p.body.replace(/\s+/g, ' ');
    return t.length > 180 ? t.slice(0, 177).replace(/\s\S*$/, '') + '…' : t;
  }

  function showList(posts) {
    document.title = 'Blog — Firebytes FTC 32734';
    postEl.hidden = true; listEl.hidden = false; listEl.innerHTML = '';
    if (!posts.length) { listEl.appendChild(el('p', 'muted', 'No posts yet.')); return; }
    posts.forEach(function (p) {
      var a = el('a', 'post-card'); a.href = '/blog?post=' + encodeURIComponent(slug(p));
      if (p.photos[0]) { var f = el('div', 'post-thumb'); var img = el('img'); img.src = p.photos[0].replace(/^(\/(?:gallery|robot\/2026|outreach)\/[^\/]+?)(-sm)?\.webp$/, '$1-sm.webp'); img.alt = ''; img.loading = 'lazy'; f.appendChild(img); a.appendChild(f); }
      var b = el('div', 'post-meta');
      b.appendChild(el('time', null, fmtDate(p.date)));
      b.appendChild(el('h3', null, p.title));
      b.appendChild(el('p', null, excerpt(p)));
      b.appendChild(byline(p));
      a.appendChild(b);
      listEl.appendChild(a);
    });
  }

  function showPost(p) {
    document.title = p.title + ' — Firebytes FTC 32734';
    listEl.hidden = true; postEl.hidden = false; postEl.innerHTML = '';
    var back = el('p', 'back-link'); var ba = el('a', null, 'All posts'); ba.href = '/blog'; back.appendChild(ba); postEl.appendChild(back);
    postEl.appendChild(el('time', 'post-date', fmtDate(p.date)));
    postEl.appendChild(el('h2', null, p.title));
    postEl.appendChild(byline(p));
    if (p.photos.length) {
      var g = el('div', 'post-photos' + (p.photos.length === 1 ? ' one' : ''));
      p.photos.forEach(function (u) {
        var btn = el('button', 'post-photo'); btn.type = 'button'; btn.setAttribute('data-lb-item', ''); btn.setAttribute('data-full', u); btn.setAttribute('data-title', p.title);
        var img = el('img'); img.src = u; img.alt = ''; img.loading = 'lazy'; btn.appendChild(img); g.appendChild(btn);
      });
      postEl.appendChild(g);
    }
    var body = el('div', 'post-body'); renderBody(p.body, body); postEl.appendChild(body);
    window.scrollTo(0, 0);
  }

  var members = fetch('/data/members.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
  var builtIn = fetch('/data/posts.json').then(function (r) { return r.json(); }).catch(function () { return []; });
  var sheet = members.then(function (m) {
    MEMBERS = m || {};
    return window.BLOG_SHEET_CSV
      ? fetch(window.BLOG_SHEET_CSV, { cache: 'no-store' }).then(function (r) { return r.text(); }).then(fromSheet).catch(function () { return []; })
      : [];
  });

  Promise.all([sheet, builtIn]).then(function (res) {
    var posts = res[0].concat(res[1]).map(function (p) { p.photos = p.photos || []; if (!p.member && p.memberId) { p.member = MEMBERS[p.memberId]; if (p.member) p.author = p.member.name; } return p; })
      .sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    statusEl.hidden = true;
    var want = new URLSearchParams(location.search).get('post');
    var match = want && posts.filter(function (p) { return slug(p) === want; })[0];
    if (match) showPost(match); else showList(posts);
  });
})();
