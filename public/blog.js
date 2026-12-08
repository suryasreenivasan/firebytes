// Blog: posts from the blog API (written and managed on /write). data/posts.json is the fallback for the built-in posts.
// Everything is rendered as text, never as HTML.
(function () {
  var API = window.BLOG_API || '';
  var listEl = document.getElementById('blog-list');
  var postEl = document.getElementById('blog-post');
  var statusEl = document.getElementById('blog-status');
  var MEMBERS = {};

  function slug(p) {
    if (p.legacy) return p.legacy;
    if (p.id) return 'p-' + p.id;
    return (p.date ? p.date + '-' : '') + p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  }
  function fmtDate(s) {
    if (!s) return '';
    if (/^\d{4}-\d{2}$/.test(s)) return new Date(s + '-15T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function photoURL(u) { return /^\/api\//.test(u) ? API + u : u; }
  function smallPhoto(u) { return photoURL(u).replace(/^(\/(?:gallery|robot\/2026|outreach)\/[^\/]+?)(-sm)?\.webp$/, '$1-sm.webp'); }
  function memberPhoto(m) { return /^https?:/.test(m.photo) ? m.photo : '/' + m.photo.replace(/^\//, ''); }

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
  function excerpt(p) {
    if (p.summary) return p.summary;
    var t = p.body.replace(/\s+/g, ' ');
    return t.length > 180 ? t.slice(0, 177).replace(/\s\S*$/, '') + '…' : t;
  }
  function byline(p) {
    var b = el('div', 'post-byline');
    var img = el('img', 'post-avatar'); img.alt = ''; img.loading = 'lazy';
    img.src = p.member ? memberPhoto(p.member) : '/logo.png?v=2';
    var t = el('span');
    var name = el('b', null, p.member ? p.member.name : 'Firebytes');
    if (p.member) {
      // Clicking the author's face or name opens their card on the team page.
      var profile = '/team?member=' + encodeURIComponent(p.member.name);
      img.title = 'See ' + p.member.name + ' on the team page';
      [img, name].forEach(function (x) {
        x.classList.add('to-profile');
        x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); location.href = profile; });
      });
    }
    b.appendChild(img);
    t.appendChild(name);
    if (p.member && p.member.role) t.appendChild(el('small', null, p.member.role));
    b.appendChild(t);
    return b;
  }

  // Anonymous likes: this browser gets a random id (never linked to a name), and remembers which posts it liked.
  function clientId() {
    try {
      var id = localStorage.getItem('fb-like-id');
      if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9-]/g, ''); localStorage.setItem('fb-like-id', id); }
      return id;
    } catch (e) { return ''; }
  }
  function likedSet() { try { return JSON.parse(localStorage.getItem('fb-liked') || '{}'); } catch (e) { return {}; } }
  function saveLiked(m) { try { localStorage.setItem('fb-liked', JSON.stringify(m)); } catch (e) {} }
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.1 4c2 0 3.6 1.1 4.9 2.8C13.3 5.1 14.9 4 16.9 4c3.5 0 5.7 3.6 4.4 7.1-1.8 4.8-9.3 9.4-9.3 9.4z"/></svg>';
  function likeButton(p, big) {
    if (!p.id || !API) return null;
    var liked = !!likedSet()[p.id];
    var b = el('button', 'like-btn' + (big ? ' big' : '') + (liked ? ' liked' : '')); b.type = 'button';
    b.innerHTML = HEART; var n = el('span', null, String(p.likes || 0)); b.appendChild(n);
    function label() { b.setAttribute('aria-pressed', liked ? 'true' : 'false'); b.setAttribute('aria-label', (liked ? 'Unlike' : 'Like') + ' this post, ' + (p.likes || 0) + ' likes'); }
    label();
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var want = !liked, id = clientId(); if (!id || b.disabled) return;
      liked = want; p.likes = Math.max(0, (p.likes || 0) + (want ? 1 : -1));
      b.classList.toggle('liked', liked); b.classList.toggle('pop', liked); n.textContent = p.likes; label();
      b.disabled = true;
      fetch(API + '/api/posts/' + encodeURIComponent(p.id) + '/like', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client: id, like: want }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); })
        .then(function (j) { p.likes = j.likes; n.textContent = j.likes; var m = likedSet(); if (j.liked) m[p.id] = 1; else delete m[p.id]; saveLiked(m); label(); })
        .catch(function () { liked = !want; p.likes = Math.max(0, (p.likes || 0) + (want ? -1 : 1)); b.classList.toggle('liked', liked); n.textContent = p.likes; label(); })
        .then(function () { b.disabled = false; });
    });
    return b;
  }

  function showList(posts) {
    document.title = 'Blog — Firebytes FTC 32734';
    postEl.hidden = true; listEl.hidden = false; listEl.innerHTML = '';
    if (!posts.length) { listEl.appendChild(el('p', 'muted', 'No posts yet.')); return; }
    posts.forEach(function (p) {
      var a = el('a', 'post-card'); a.href = '/blog?post=' + encodeURIComponent(slug(p));
      if (p.photos[0]) { var f = el('div', 'post-thumb'); var img = el('img'); img.src = smallPhoto(p.photos[0]); img.alt = ''; img.loading = 'lazy'; f.appendChild(img); a.appendChild(f); }
      var b = el('div', 'post-meta');
      b.appendChild(el('time', null, fmtDate(p.date)));
      b.appendChild(el('h3', null, p.title));
      b.appendChild(el('p', null, excerpt(p)));
      var foot = el('div', 'post-foot'); foot.appendChild(byline(p));
      var lb = likeButton(p); if (lb) foot.appendChild(lb);
      b.appendChild(foot);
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
        var btn = el('button', 'post-photo'); btn.type = 'button'; btn.setAttribute('data-lb-item', ''); btn.setAttribute('data-full', photoURL(u)); btn.setAttribute('data-title', p.title);
        var img = el('img'); img.src = photoURL(u); img.alt = ''; img.loading = 'lazy'; btn.appendChild(img); g.appendChild(btn);
      });
      postEl.appendChild(g);
    }
    var body = el('div', 'post-body'); renderBody(p.body, body); postEl.appendChild(body);
    var lb = likeButton(p, true);
    if (lb) { var end = el('div', 'post-like'); end.appendChild(lb); end.appendChild(el('span', 'muted', 'Like this post? Likes are anonymous.')); postEl.appendChild(end); }
    window.scrollTo(0, 0);
  }

  // Posts dated in the future stay hidden until that day (local time).
  var now = new Date(), TODAY = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  var members = fetch('/data/members.json').then(function (r) { return r.json(); }).catch(function () { return {}; });
  var builtIn = fetch('/data/posts.json').then(function (r) { return r.json(); }).catch(function () { return []; });
  var live = API ? fetch(API + '/api/posts').then(function (r) { return r.json(); }).then(function (j) { return j && j.posts ? j : { posts: [] }; }).catch(function () { return { posts: [] }; }) : Promise.resolve({ posts: [] });

  Promise.all([members, live, builtIn]).then(function (res) {
    MEMBERS = res[0] || {};
    // Once the blog API has imported the built-in posts (seeded), it holds every post, edits included.
    // Until then, or if it can't be reached, the built-in posts come from data/posts.json.
    var posts = (res[1].seeded ? res[1].posts : res[1].posts.concat(res[2])).map(function (p) {
      p.photos = p.photos || [];
      p.member = MEMBERS[p.member || p.memberId] || null;
      return p;
    }).filter(function (p) { return !p.date || p.date <= TODAY; }).sort(function (a, b) { return (b.likes || 0) - (a.likes || 0) || (b.date || '').localeCompare(a.date || '') || (b.created || 0) - (a.created || 0); });
    statusEl.hidden = true;
    var want = new URLSearchParams(location.search).get('post');
    var match = want && posts.filter(function (p) { return slug(p) === want; })[0];
    if (match) showPost(match); else showList(posts);
  });
})();
