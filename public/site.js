// Show clean addresses: /team.html -> /team, /index.html -> /
if (/\.html$/.test(location.pathname)) {
  history.replaceState(null, '', location.pathname.replace(/(index)?\.html$/, '') + location.search + location.hash);
}

// Shared behaviour for every page: nav, scroll reveal, reels, lightbox.
(function(){
  // ---- Nav ----
  var nav = document.getElementById('nav');
  var burger = document.getElementById('burger');
  var links = document.getElementById('navlinks');
  if (nav) {
    window.addEventListener('scroll', function(){
      nav.classList.toggle('scrolled', window.scrollY > 12);
    }, { passive: true });
  }
  if (burger && links) {
    var setMenu = function(open){
      links.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
    };
    burger.addEventListener('click', function(){ setMenu(!links.classList.contains('open')); });
    links.addEventListener('click', function(e){ if (e.target.tagName === 'A') setMenu(false); });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); burger.focus(); }
    });
  }

  // ---- Scroll reveal ----
  var els = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function(el){ io.observe(el); });
  } else {
    els.forEach(function(el){ el.classList.add('in'); });
  }

  // ---- Reels: tap to play, only one plays at a time ----
  var reels = document.querySelectorAll('.reel-card');
  function stopOthers(except){
    reels.forEach(function(card){
      if (card === except) return;
      var v = card.querySelector('video');
      if (!v.paused) v.pause();
    });
  }
  reels.forEach(function(card){
    var v = card.querySelector('video');
    var btn = card.querySelector('.play');
    function start(){
      if (!v.src) v.src = v.getAttribute('data-src');
      stopOthers(card);
      card.classList.add('playing');
      v.controls = true;
      var p = v.play();
      if (p && p.catch) p.catch(function(){});
    }
    btn.addEventListener('click', start);
    v.addEventListener('play', function(){ stopOthers(card); card.classList.add('playing'); });
    v.addEventListener('ended', function(){ card.classList.remove('playing'); v.controls = false; });
  });

  // ---- Lightbox (gallery photos and team cards) ----
  var groups = document.querySelectorAll('[data-lightbox]');
  if (!groups.length) return;

  var lb = document.createElement('div');
  lb.className = 'lb';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-hidden', 'true');
  lb.innerHTML =
    '<button class="lb-x" type="button" aria-label="Close">&times;</button>' +
    '<button class="lb-nav lb-prev" type="button" aria-label="Previous">&#8249;</button>' +
    '<button class="lb-nav lb-next" type="button" aria-label="Next">&#8250;</button>' +
    '<figure class="lb-stage">' +
      '<div class="lb-frame"><img class="lb-img" alt=""><div class="lb-initial"></div><span class="lb-spin"></span></div>' +
      '<figcaption class="lb-cap"><b></b><span></span><small class="lb-hint">Scroll or double-click to zoom, drag to move around</small></figcaption>' +
    '</figure>';
  document.body.appendChild(lb);

  var img = lb.querySelector('.lb-img');
  var initial = lb.querySelector('.lb-initial');
  var frame = lb.querySelector('.lb-frame');
  var capTitle = lb.querySelector('.lb-cap b');
  var capSub = lb.querySelector('.lb-cap span');
  var closeBtn = lb.querySelector('.lb-x');
  var prevBtn = lb.querySelector('.lb-prev');
  var nextBtn = lb.querySelector('.lb-next');

  var items = [], index = 0, lastFocus = null, token = 0;

  function show(i){
    index = (i + items.length) % items.length;
    var el = items[index];
    var thumb = el.querySelector('img');
    var full = el.getAttribute('data-full');
    var fallback = el.getAttribute('data-fallback');
    var my = ++token;
    resetZoom();

    capTitle.textContent = el.getAttribute('data-title') || '';
    capSub.textContent = el.getAttribute('data-sub') || '';
    lb.classList.toggle('is-person', el.hasAttribute('data-person'));

    if (!full && !thumb) {
      // Team member without a photo: show a big initial instead.
      frame.classList.add('no-photo');
      img.removeAttribute('src');
      initial.textContent = el.getAttribute('data-initial') || '';
      frame.classList.remove('loading');
      return;
    }
    frame.classList.remove('no-photo');
    // Show the already-loaded thumbnail straight away, then swap in the sharp version.
    img.src = thumb ? (thumb.currentSrc || thumb.src) : full;
    if (full && (!thumb || full !== thumb.src)) {
      frame.classList.add('loading');
      var hi = new Image();
      hi.decoding = 'async';
      hi.onload = function(){ if (my === token) { img.src = hi.src; frame.classList.remove('loading'); } };
      hi.onerror = function(){
        if (fallback && hi.src !== fallback) { hi.src = fallback; return; }
        if (my === token) frame.classList.remove('loading');
      };
      hi.src = full;
    }
    var many = items.length > 1;
    prevBtn.hidden = nextBtn.hidden = !many;
  }

  function open(group, el){
    items = Array.prototype.slice.call(group.querySelectorAll('[data-lb-item]'));
    lastFocus = document.activeElement;
    show(items.indexOf(el));
    lb.classList.add('on');
    lb.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('lb-open');
    closeBtn.focus({ preventScroll: true });
  }
  function close(){
    if (!lb.classList.contains('on')) return;
    token++;
    lb.classList.remove('on');
    lb.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lb-open');
    img.removeAttribute('src');
    resetZoom();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  groups.forEach(function(group){
    group.addEventListener('click', function(e){
      var el = e.target.closest('[data-lb-item]');
      if (el && group.contains(el)) { e.preventDefault(); open(group, el); }
    });
    group.addEventListener('keydown', function(e){
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var el = e.target.closest('[data-lb-item]');
      if (el) { e.preventDefault(); open(group, el); }
    });
  });

  closeBtn.addEventListener('click', close);
  // /team?member=Name opens that member's card (blog bylines link here).
  var wantMember = new URLSearchParams(location.search).get('member');
  if (wantMember) {
    var card = Array.prototype.filter.call(document.querySelectorAll('[data-person]'), function(m){ return m.getAttribute('data-title') === wantMember; })[0];
    if (card) { card.scrollIntoView({ block: 'center' }); open(card.closest('[data-lightbox]'), card); }
  }
  prevBtn.addEventListener('click', function(e){ e.stopPropagation(); show(index - 1); });
  nextBtn.addEventListener('click', function(e){ e.stopPropagation(); show(index + 1); });
  // Clicking anywhere on the dimmed backdrop (not the photo or caption) closes it.
  lb.addEventListener('click', function(e){
    if (e.target === lb || e.target.classList.contains('lb-stage')) close();
  });
  document.addEventListener('keydown', function(e){
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(index - 1);
    else if (e.key === 'ArrowRight') show(index + 1);
  });

  // ---- Zoom: scroll wheel zooms toward the cursor, drag to move around, double-click to toggle ----
  var z = 1, tx = 0, ty = 0, drag = null, MAXZ = 5;
  function applyZoom(){
    img.style.transform = z > 1 ? 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')' : '';
    frame.classList.toggle('zoomed', z > 1);
  }
  function clampPan(){
    var w = frame.clientWidth, h = frame.clientHeight;
    tx = Math.min(0, Math.max(w - w * z, tx));
    ty = Math.min(0, Math.max(h - h * z, ty));
  }
  function zoomTo(nz, cx, cy){
    nz = Math.max(1, Math.min(MAXZ, nz));
    var r = frame.getBoundingClientRect();
    var px = cx - r.left, py = cy - r.top;
    tx = px - (px - tx) * (nz / z);
    ty = py - (py - ty) * (nz / z);
    z = nz;
    if (z <= 1.01) { z = 1; tx = ty = 0; }
    clampPan(); applyZoom();
  }
  function resetZoom(){ z = 1; tx = ty = 0; drag = null; applyZoom(); }
  frame.addEventListener('wheel', function(e){
    if (frame.classList.contains('no-photo')) return;
    e.preventDefault();
    zoomTo(z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), e.clientX, e.clientY);
  }, { passive: false });
  frame.addEventListener('dblclick', function(e){
    if (frame.classList.contains('no-photo')) return;
    zoomTo(z > 1 ? 1 : 2.5, e.clientX, e.clientY);
  });
  frame.addEventListener('pointerdown', function(e){
    if (z <= 1) return;
    drag = { x: e.clientX - tx, y: e.clientY - ty, id: e.pointerId };
    frame.setPointerCapture(e.pointerId);
    frame.classList.add('dragging');
    e.preventDefault();
  });
  frame.addEventListener('pointermove', function(e){
    if (!drag || e.pointerId !== drag.id) return;
    tx = e.clientX - drag.x; ty = e.clientY - drag.y; clampPan(); applyZoom();
  });
  function endDrag(){ drag = null; frame.classList.remove('dragging'); }
  frame.addEventListener('pointerup', endDrag);
  frame.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', function(){ if (z > 1) { clampPan(); applyZoom(); } });

  // Swipe left/right on phones to move between photos, swipe down to close.
  var sx = 0, sy = 0, tracking = false;
  lb.addEventListener('touchstart', function(e){
    if (e.touches.length !== 1 || z > 1) { tracking = false; return; }
    tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  lb.addEventListener('touchend', function(e){
    if (!tracking) return;
    tracking = false;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && items.length > 1) show(index + (dx < 0 ? 1 : -1));
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) close();
  }, { passive: true });
})();

// ---- Instagram reels: show a loading card until each embed has rendered ----
(function(){
  var embeds = document.querySelectorAll('.ig-embed');
  if (!embeds.length) return;
  embeds.forEach(function(box){
    var skel = document.createElement('div');
    skel.className = 'ig-skel';
    skel.setAttribute('aria-hidden', 'true');
    skel.innerHTML = '<div class="ig-skel-head"><span class="ig-skel-avatar"></span>' +
      '<div style="flex:1;display:grid;gap:6px"><span class="ig-skel-line" style="width:45%"></span>' +
      '<span class="ig-skel-line" style="width:28%"></span></div></div>' +
      '<div class="ig-skel-body"><span class="ig-skel-ring"></span>Loading reel</div>';
    box.appendChild(skel);

    var stableTimer = null, lastH = 0;
    function ready(){ box.classList.add('is-ready'); clearInterval(poll); }
    // Instagram swaps the placeholder for an iframe, then resizes it a few times.
    // Reveal it once it is rendered and its height has stopped changing.
    var poll = setInterval(function(){
      var f = box.querySelector('iframe.instagram-media-rendered');
      if (!f) return;
      var h = f.offsetHeight;
      if (h > 150 && h === lastH) { if (!stableTimer) stableTimer = setTimeout(ready, 250); }
      else { clearTimeout(stableTimer); stableTimer = null; }
      lastH = h;
    }, 150);
    // Never leave the spinner up forever: show the reel, or the link if Instagram failed.
    setTimeout(function(){
      if (box.classList.contains('is-ready')) return;
      clearInterval(poll);
      box.classList.add(box.querySelector('iframe') ? 'is-ready' : 'is-failed');
    }, 12000);
  });
})();

// ---- Season schedule: once FTCScout has an event's results, turn its card into a link ----
(function(){
  var cards = document.querySelectorAll('[data-ftc-event]');
  if (!cards.length || !window.fetch) return;
  var q = '{ teamByNumber(number:32734){ events(season:2026){ eventCode event{ name started finished } ' +
          'stats{ ... on TeamEventStats2026 { rank wins losses ties } } } } }';
  fetch('https://api.ftcscout.org/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q }) })
    .then(function(r){ return r.json(); })
    .then(function(j){
      var events = (j.data && j.data.teamByNumber && j.data.teamByNumber.events) || [];
      cards.forEach(function(card){
        var key = card.getAttribute('data-ftc-event').toLowerCase();
        var ev = events.filter(function(e){ return e.event && e.event.name.toLowerCase().indexOf(key) !== -1; })[0];
        if (!ev || !ev.event.started) return;
        var a = document.createElement('a');
        a.className = card.className; a.href = '/event?code=' + encodeURIComponent(ev.eventCode);
        while (card.firstChild) a.appendChild(card.firstChild);
        card.parentNode.replaceChild(a, card);
        var tag = a.querySelector('.tag'); if (tag) tag.textContent = ev.event.finished ? 'See results' : 'Live results';
        var p = a.querySelector('p'); var st = ev.stats;
        if (p && st && ev.event.finished) p.textContent = 'Ranked ' + st.rank + (['th','st','nd','rd'][(st.rank % 100 - 20) % 10] || ['th','st','nd','rd'][st.rank % 100] || 'th') + ' with a ' + st.wins + '–' + st.losses + (st.ties ? '–' + st.ties : '') + ' record. See every match.';
      });
    })
    .catch(function(){ /* leave the cards as they are */ });
})();

// Count this page view for the team's site stats. No cookies and nothing stored on the device;
// the stats server keeps only daily totals.
(function(){
  try {
    if (!/firebytes32734\.com$/.test(location.hostname) || !navigator.sendBeacon) return;
    navigator.sendBeacon('https://firebytes.suryasreenivasan0.workers.dev/api/hit',
      JSON.stringify({ path: location.pathname, ref: document.referrer || '' }));
  } catch (e) {}
})();
