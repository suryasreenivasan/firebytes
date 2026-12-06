// Posting page: every member signs in with a personal key. Officers' posts go live right away;
// members' posts wait until an officer approves them here.
(function () {
  var API = window.BLOG_API || '';
  var $ = function (id) { return document.getElementById(id); };
  // The key is never saved: it lives only in this page until you publish, sign out or leave.
  try { localStorage.removeItem('firebytes-posting-key'); } catch (e) {}
  var key = '';
  // photos: new uploads (data URLs) or, when editing, addresses of the post's existing photos.
  var me = null, members = {}, photos = [], editing = null;
  var ROLE_NOTE = {
    captain: 'Captain: your posts go live right away, and you can approve, edit or delete any post',
    officer: 'Officer: your posts go live right away, and you approve members’ posts',
    member: 'Your posts appear on the blog after an officer approves them'
  };

  function photoURL(u) { return /^\/api\//.test(u) ? API + u : u; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function canApprove() { return !!me && (me.role === 'captain' || me.role === 'officer'); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function call(method, path, body) {
    return fetch(API + path, {
      method: method,
      headers: Object.assign({ Authorization: 'Bearer ' + key }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || 'Something went wrong (' + r.status + ').');
        return j;
      });
    });
  }

  // ---- Sign in ----
  function signIn() {
    $('signin-error').textContent = ''; $('signin-error').classList.remove('ok');
    if (!key) { $('signin').hidden = false; $('editor').hidden = true; return; }
    Promise.all([call('GET', '/api/me'), fetch('/data/members.json').then(function (r) { return r.json(); })])
      .then(function (res) {
        me = res[0]; members = res[1] || {};
        var m = members[me.member] || { name: me.member, role: '' };
        var who = $('who'); who.innerHTML = '';
        var img = el('img', 'post-avatar'); img.alt = '';
        img.src = /^https?:/.test(m.photo || '') ? m.photo : '/' + (m.photo || 'logo.png');
        who.appendChild(img);
        var t = el('span');
        t.appendChild(el('b', null, 'Signed in as ' + m.name));
        t.appendChild(el('small', null, ROLE_NOTE[me.role] || ''));
        who.appendChild(t);
        var out = el('button', 'btn btn-ghost', 'Sign out'); out.type = 'button';
        out.addEventListener('click', function () {
          signOut();
        });
        who.appendChild(out);
        stopEditing();
        $('signin').hidden = true; $('editor').hidden = false;
        loadManage();
      })
      .catch(function (e) {
        key = '';
        $('signin').hidden = false; $('editor').hidden = true;
        $('signin-error').textContent = e.message;
      });
  }

  function signOut(message) {
    key = ''; me = null; $('key').value = ''; stopEditing();
    $('signin').hidden = false; $('editor').hidden = true;
    $('signin-error').textContent = message || '';
  }

  $('signin').addEventListener('submit', function (e) {
    e.preventDefault();
    key = $('key').value.trim().toUpperCase();
    signIn();
  });

  // ---- Photos: resized in the browser so uploads stay small (longest side 1600px, JPEG) ----
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(file.name + ' could not be read as a photo.')); };
      img.src = url;
    });
  }

  function drawPreviews() {
    var box = $('previews'); box.innerHTML = '';
    photos.forEach(function (data, i) {
      var f = el('div', 'write-preview');
      var img = el('img'); img.src = /^data:/.test(data) ? data : photoURL(data); img.alt = ''; f.appendChild(img);
      var x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove photo');
      x.addEventListener('click', function () { photos.splice(i, 1); drawPreviews(); });
      f.appendChild(x); box.appendChild(f);
    });
  }

  $('f-photos').addEventListener('change', function (e) {
    var files = [].slice.call(e.target.files || []).slice(0, 6 - photos.length);
    $('post-status').textContent = files.length ? 'Preparing photos…' : '';
    Promise.all(files.map(shrink)).then(function (list) {
      photos = photos.concat(list).slice(0, 6); drawPreviews(); $('post-status').textContent = '';
    }).catch(function (err) { $('post-status').textContent = err.message; });
    e.target.value = '';
  });

  // ---- Editing an existing post: the same form, filled in ----
  function startEditing(p) {
    editing = p;
    $('f-title').value = p.title || ''; $('f-summary').value = p.summary || '';
    $('f-date').value = p.date || ''; $('f-body').value = p.body || '';
    photos = (p.photos || []).slice(0, 6); drawPreviews();
    $('form-head').textContent = 'Editing: ' + p.title;
    $('publish').textContent = 'Save changes';
    $('cancel-edit').hidden = false;
    $('post-status').textContent = '';
    $('post-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function stopEditing() {
    editing = null;
    $('post-form').reset(); photos = []; drawPreviews();
    $('form-head').textContent = 'New post';
    $('publish').textContent = canApprove() ? 'Publish' : 'Send for approval';
    $('cancel-edit').hidden = true;
  }
  $('cancel-edit').addEventListener('click', function () { stopEditing(); $('post-status').textContent = ''; });

  // ---- Publish ----
  $('post-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('publish'); btn.disabled = true;
    if (editing) {
      $('post-status').textContent = 'Saving…';
      call('PUT', '/api/posts/' + encodeURIComponent(editing.id), {
        title: $('f-title').value, summary: $('f-summary').value, date: $('f-date').value,
        body: $('f-body').value, photos: photos
      }).then(function (res) {
        stopEditing();
        $('post-status').textContent = res.status === 'pending'
          ? 'Saved. Your changes will appear on the blog after an officer approves them.'
          : 'Saved. The blog shows your changes within a minute.';
        loadManage();
      }).catch(function (err) {
        $('post-status').textContent = err.message;
      }).then(function () { btn.disabled = false; });
      return;
    }
    $('post-status').textContent = canApprove() ? 'Publishing…' : 'Sending…';
    call('POST', '/api/posts', {
      title: $('f-title').value, summary: $('f-summary').value, date: $('f-date').value,
      body: $('f-body').value, photos: photos
    }).then(function (res) {
      $('post-form').reset(); photos = []; drawPreviews();
      var s = $('post-status');
      var done = res.status === 'pending'
        ? 'Sent for approval. It will appear on the blog once an officer approves it.'
        : 'Published! Your post is on the blog now.';
      signOut();
      var note = $('signin-error'); note.textContent = done + ' Enter your key again to write another post.';
      note.classList.add('ok');
    }).catch(function (err) {
      $('post-status').textContent = err.message;
    }).then(function () { btn.disabled = false; });
  });

  // ---- Your posts, and posts waiting for approval ----
  function loadManage() {
    var box = $('manage'); box.innerHTML = '';
    $('manage-head').textContent = me.role === 'captain' ? 'All posts' : 'Your posts and posts to review';
    call('GET', '/api/manage').then(function (j) {
      var posts = (j.posts || []).filter(function (p) {
        return me.role === 'captain' || p.member === me.member || (canApprove() && p.status === 'pending');
      }).sort(function (a, b) {
        return (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || (b.date || '').localeCompare(a.date || '');
      });
      if (!posts.length) { box.appendChild(el('p', 'muted', 'No posts yet.')); return; }
      posts.forEach(function (p) {
        var pending = p.status === 'pending';
        var mine = p.member === me.member;
        var row = el('div', 'manage-row' + (pending ? ' pending' : ''));
        var info = el('div', 'manage-info');
        if (pending) {
          var d = el('details'); d.appendChild(el('summary', null, p.title));
          d.appendChild(el('p', 'manage-body', p.body));
          info.appendChild(d);
        } else {
          var t = el('a', null, p.title); t.href = '/blog?post=' + (p.legacy || 'p-' + p.id); info.appendChild(t);
        }
        var scheduled = !pending && p.date > today();
        info.appendChild(el('span', 'muted', (pending ? 'Waiting for approval. ' : '') + (scheduled ? 'Scheduled: appears on the blog on ' : '') + p.date + ', by ' + ((members[p.member] || {}).name || p.member)));
        row.appendChild(info);

        var actions = el('div', 'manage-actions');
        if (pending && canApprove()) {
          var ok = el('button', 'btn btn-primary', 'Approve'); ok.type = 'button';
          ok.addEventListener('click', function () {
            call('POST', '/api/posts/' + encodeURIComponent(p.id) + '/approve').then(loadManage).catch(function (err) { alert(err.message); });
          });
          actions.appendChild(ok);
        }
        if (mine || me.role === 'captain') {
          var edit = el('button', 'btn btn-ghost', 'Edit'); edit.type = 'button';
          edit.addEventListener('click', function () { startEditing(p); });
          actions.appendChild(edit);
        }
        if (mine || me.role === 'captain' || (canApprove() && pending)) {
          var label = pending && !mine ? 'Reject' : 'Delete';
          var del = el('button', 'btn btn-ghost', label); del.type = 'button';
          del.addEventListener('click', function () {
            if (!confirm(label + ' "' + p.title + '"? This cannot be undone.')) return;
            call('DELETE', '/api/posts/' + encodeURIComponent(p.id)).then(function () {
              if (editing && editing.id === p.id) stopEditing();
              loadManage();
            }).catch(function (err) { alert(err.message); });
          });
          actions.appendChild(del);
        }
        row.appendChild(actions);
        box.appendChild(row);
      });
    }).catch(function () { box.appendChild(el('p', 'muted', 'Could not load posts right now.')); });
  }

  signIn();
})();
