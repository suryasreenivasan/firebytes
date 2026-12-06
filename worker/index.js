// Firebytes blog API, deployed with the site's Cloudflare Worker.
// Every member posts with a personal key; only SHA-256 hashes of the keys live here (keys.json).
// Captains and officers publish right away and approve members' posts; members' posts wait for approval.
// Posts and photos are stored in one SQLite-backed Durable Object.
import { DurableObject } from 'cloudflare:workers';
import KEYS from './keys.json';
// Each member's Robolyst id, for sign-in alerts (see sendSignInAlert).
import ROBOLYST_IDS from './robolyst-members.json';
// Built-in posts from the website. Each is copied into the blog store once, then managed on /write like any other post.
import BUILT_IN from '../public/data/posts.json';

const canApprove = (who) => who.role === 'captain' || who.role === 'officer';

const ALLOWED_ORIGINS = [
  'https://firebytes32734.com',
  'https://www.firebytes32734.com',
  'http://localhost:8765',
];
const LIMITS = { title: 120, summary: 220, body: 20000, photos: 6, photoBytes: 1_600_000 };

function corsHeaders(request) {
  const origin = request.headers.get('Origin');
  const self = new URL(request.url).origin;
  const h = { Vary: 'Origin' };
  if (origin && (ALLOWED_ORIGINS.includes(origin) || origin === self)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

function describeDevice(ua) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'a web browser';
  const os = /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? browser + ' on ' + os : browser;
}

// The alert text, shared by the email and the Robolyst message.
function signInDetails(request) {
  const cf = request.cf || {};
  const where = [cf.city, cf.region, cf.country].filter(Boolean).join(', ');
  const when = new Date().toLocaleString('en-US', { timeZone: 'America/Phoenix', dateStyle: 'medium', timeStyle: 'short' });
  return { when: when + ' (Arizona time)', where, device: describeDevice(request.headers.get('User-Agent') || '') };
}

const ALERT_INTRO = 'Your Firebytes posting key was just used to sign in to the blog at firebytes32734.com/write.';
const ALERT_ADVICE = "If this was you, you don't need to do anything. If it wasn't, tell a captain right away so they can turn off your key and send you a new one.";

function escapeHtml(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Email from alerts@firebytes32734.com, sent through Resend. Needs the RESEND_API_KEY secret and the member's
// address in the MEMBER_EMAILS secret (JSON: {"member-id": "address", ...}). ALERT_REPLY_TO (optional) is where replies go.
async function emailSignInAlert(env, member, d) {
  let emails = {};
  try { emails = JSON.parse(env.MEMBER_EMAILS || '{}'); } catch (e) { console.log('MEMBER_EMAILS is not valid JSON'); return false; }
  const to = emails[member];
  if (!env.RESEND_API_KEY || !to) return false;
  const rows = [['When', d.when], ['Where', d.where ? 'Near ' + d.where : ''], ['Device', d.device]].filter((r) => r[1]);
  const text = [ALERT_INTRO, rows.map((r) => r[0] + ': ' + r[1]).join('\n'), ALERT_ADVICE, 'Firebytes, FTC Team 32734'].join('\n\n');
  const html = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#1b1f27">' +
    '<h2 style="margin:0 0 12px;font-size:20px">New sign-in with your blog posting key</h2>' +
    '<p style="margin:0 0 16px;line-height:1.5">' + escapeHtml(ALERT_INTRO) + '</p>' +
    '<table style="border-collapse:collapse;margin:0 0 16px">' + rows.map((r) =>
      '<tr><td style="padding:4px 16px 4px 0;color:#667085">' + r[0] + '</td><td style="padding:4px 0"><b>' + escapeHtml(r[1]) + '</b></td></tr>').join('') +
    '</table><p style="margin:0 0 24px;line-height:1.5">' + escapeHtml(ALERT_ADVICE) + '</p>' +
    '<p style="margin:0;color:#667085;font-size:13px">Firebytes, FTC Team 32734 &middot; <a href="https://firebytes32734.com" style="color:#e8590c">firebytes32734.com</a></p></div>';
  const message = { from: 'Firebytes <alerts@firebytes32734.com>', to: [to], subject: 'New sign-in with your Firebytes blog key', text, html };
  if (env.ALERT_REPLY_TO) message.reply_to = env.ALERT_REPLY_TO;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (res.ok) return true;
    console.log('Sign-in email for ' + member + ' failed: ' + res.status + ' ' + (await res.text()).slice(0, 300));
  } catch (e) {
    console.log('Sign-in email for ' + member + ' failed: ' + e.message);
  }
  return false;
}

// Robolyst message (email, push and in-app), used when the email can't be sent. Needs the ROBOLYST_KEY secret.
async function robolystSignInAlert(env, member, d) {
  const recipient = ROBOLYST_IDS[member];
  if (!env.ROBOLYST_KEY || !recipient) return false;
  const body = [ALERT_INTRO,
    'When: ' + d.when + (d.where ? '\nWhere: near ' + d.where : '') + '\nDevice: ' + d.device,
    ALERT_ADVICE].join('\n\n');
  try {
    const res = await fetch('https://robolyst.org/api/v1/announcements', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.ROBOLYST_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'New sign-in with your blog posting key', body, recipientIds: [recipient], send: true }),
    });
    if (res.ok) return true;
    console.log('Sign-in alert for ' + member + ' failed: ' + res.status + ' ' + (await res.text()).slice(0, 300));
  } catch (e) {
    console.log('Sign-in alert for ' + member + ' failed: ' + e.message);
  }
  return false;
}

// Tells a member their posting key was just used to sign in, like a new sign-in alert from Google:
// by email from alerts@firebytes32734.com, or on Robolyst if the email can't be sent.
async function sendSignInAlert(env, member, request) {
  const d = signInDetails(request);
  if (await emailSignInAlert(env, member, d)) return;
  await robolystSignInAlert(env, member, d);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      // The website lives at firebytes32734.com; this Worker address only serves the blog API.
      if (url.hostname.endsWith('.workers.dev')) {
        return Response.redirect('https://firebytes32734.com' + url.pathname + url.search, 301);
      }
      return env.ASSETS.fetch(request);
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) });
    const stub = env.BLOG.get(env.BLOG.idFromName('blog'));
    const res = await stub.fetch(request);
    // A successful sign-in on /write: alert the member without slowing the sign-in down.
    if (request.method === 'GET' && url.pathname === '/api/me' && res.ok) {
      const who = await res.clone().json().catch(() => null);
      if (who && who.member) ctx.waitUntil(sendSignInAlert(env, who.member, request));
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(corsHeaders(request))) out.headers.set(k, v);
    return out;
  },
};

async function memberFor(request) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer\s+(\S{10,100})$/);
  if (!m) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1].trim().toUpperCase()));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return KEYS[hex] || null;
}

function sniffImage(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

function cleanText(v, max) {
  return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '';
}

// Same address the blog has always used for built-in posts, so old links keep working.
function legacySlug(p) {
  return (p.date ? p.date + '-' : '') + String(p.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

// Turns uploaded photos (data URLs) into bytes, or returns an error message.
function decodePhoto(p) {
  const b64 = typeof p === 'string' ? p.replace(/^data:image\/[a-z]+;base64,/, '') : '';
  let bytes;
  try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return { error: 'One of the photos could not be read.' }; }
  if (bytes.length > LIMITS.photoBytes) return { error: 'One of the photos is too large.' };
  const type = sniffImage(bytes);
  if (!type) return { error: 'Photos must be JPEG, PNG or WebP.' };
  return { bytes, type };
}

function readPost(input) {
  const title = cleanText(input.title, LIMITS.title);
  const summary = cleanText(input.summary, LIMITS.summary);
  const body = cleanText(input.body, LIMITS.body);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : new Date().toISOString().slice(0, 10);
  return { title, summary, body, date };
}

export class BlogStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY, member TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL, date TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'published')`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS images (
      id TEXT PRIMARY KEY, post TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL)`);
    // Added later: a photo can point at a picture on the website (url) instead of stored bytes,
    // and built-in posts keep their old address (legacy).
    try { this.sql.exec('ALTER TABLE images ADD COLUMN url TEXT'); } catch (e) {}
    try { this.sql.exec('ALTER TABLE posts ADD COLUMN legacy TEXT'); } catch (e) {}
    this.sql.exec('CREATE TABLE IF NOT EXISTS seeded (key TEXT PRIMARY KEY)');
    this.seedBuiltIn();
  }

  // Copies each built-in post in once. A post that was edited or deleted here is never copied again.
  seedBuiltIn() {
    (Array.isArray(BUILT_IN) ? BUILT_IN : []).forEach((p, i) => {
      if (!p || !p.title || !p.body) return;
      const key = legacySlug(p);
      if (this.sql.exec('SELECT key FROM seeded WHERE key = ?', key).toArray().length) return;
      const id = crypto.randomUUID();
      this.sql.exec('INSERT INTO posts (id, member, title, summary, body, date, created, status, legacy) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        id, p.memberId || 'surya-sreenivasan', p.title, p.summary || '', p.body, p.date || '', i, 'published', key);
      (p.photos || []).slice(0, LIMITS.photos).forEach((u, n) => {
        this.sql.exec('INSERT INTO images (id, post, seq, type, data, url) VALUES (?, ?, ?, ?, ?, ?)',
          crypto.randomUUID(), id, n, 'url', new Uint8Array(0).buffer, String(u));
      });
      this.sql.exec('INSERT INTO seeded (key) VALUES (?)', key);
    });
  }

  photoRows(postId) {
    return this.sql.exec('SELECT id, url FROM images WHERE post = ? ORDER BY seq', postId).toArray()
      .map((r) => ({ id: r.id, src: r.url || '/api/img/' + r.id }));
  }

  photosFor(postId) {
    return this.photoRows(postId).map((r) => r.src);
  }

  listPosts(where = "status = 'published'", ...args) {
    return this.sql.exec(`SELECT id, member, title, summary, body, date, created, status, legacy FROM posts WHERE ${where} ORDER BY date DESC, created DESC`, ...args)
      .toArray().map((p) => ({ ...p, photos: this.photosFor(p.id) }));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

    if (request.method === 'GET' && parts[1] === 'health') return json({ ok: true });

    if (request.method === 'GET' && parts[1] === 'posts' && parts.length === 2) {
      return json({ posts: this.listPosts(), seeded: true }, 200, { 'Cache-Control': 'public, max-age=30' });
    }

    if (request.method === 'GET' && parts[1] === 'img' && parts[2]) {
      const row = this.sql.exec('SELECT type, data FROM images WHERE id = ? AND url IS NULL', parts[2]).toArray()[0];
      if (!row) return json({ error: 'Not found' }, 404);
      return new Response(row.data, {
        headers: { 'Content-Type': row.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
      });
    }

    if (request.method === 'GET' && parts[1] === 'me') {
      const who = await memberFor(request);
      return who ? json({ member: who.id, role: who.role }) : json({ error: 'That posting key is not valid.' }, 401);
    }

    if (request.method === 'GET' && parts[1] === 'manage') {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      const posts = canApprove(who) ? this.listPosts('1 = 1') : this.listPosts('member = ?', who.id);
      return json({ posts });
    }

    if (request.method === 'POST' && parts[1] === 'posts' && parts[2] && parts[3] === 'approve') {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      if (!canApprove(who)) return json({ error: 'Only officers and captains can approve posts.' }, 403);
      const found = this.sql.exec('SELECT id FROM posts WHERE id = ?', parts[2]).toArray()[0];
      if (!found) return json({ error: 'That post no longer exists.' }, 404);
      this.sql.exec("UPDATE posts SET status = 'published' WHERE id = ?", parts[2]);
      return json({ approved: parts[2] });
    }

    if (request.method === 'POST' && parts[1] === 'posts' && parts.length === 2) {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      let input;
      try { input = await request.json(); } catch { return json({ error: 'Could not read the post.' }, 400); }
      const { title, summary, body, date } = readPost(input);
      if (!title || !body) return json({ error: 'A post needs a title and some text.' }, 400);

      const photos = Array.isArray(input.photos) ? input.photos.slice(0, LIMITS.photos) : [];
      const decoded = [];
      for (const p of photos) {
        const img = decodePhoto(p);
        if (img.error) return json({ error: img.error }, 400);
        decoded.push(img);
      }

      const id = crypto.randomUUID();
      const status = canApprove(who) ? 'published' : 'pending';
      this.sql.exec('INSERT INTO posts (id, member, title, summary, body, date, created, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id, who.id, title, summary, body, date, Date.now(), status);
      decoded.forEach((img, i) => {
        this.sql.exec('INSERT INTO images (id, post, seq, type, data) VALUES (?, ?, ?, ?, ?)',
          crypto.randomUUID(), id, i, img.type, img.bytes.buffer);
      });
      return json({ id, status, photos: this.photosFor(id) }, 201);
    }

    // Edit a post: authors can edit their own, captains can edit any post.
    // photos is the new list in order: addresses of photos the post already has, or new uploads (data URLs).
    if (request.method === 'PUT' && parts[1] === 'posts' && parts[2] && parts.length === 3) {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      const post = this.sql.exec('SELECT member, status FROM posts WHERE id = ?', parts[2]).toArray()[0];
      if (!post) return json({ error: 'That post no longer exists.' }, 404);
      if (post.member !== who.id && who.role !== 'captain') return json({ error: 'You can only edit your own posts.' }, 403);
      let input;
      try { input = await request.json(); } catch { return json({ error: 'Could not read the post.' }, 400); }
      const { title, summary, body, date } = readPost(input);
      if (!title || !body) return json({ error: 'A post needs a title and some text.' }, 400);

      const existing = new Map(this.photoRows(parts[2]).map((r) => [r.src, r.id]));
      const wanted = Array.isArray(input.photos) ? input.photos.slice(0, LIMITS.photos) : [];
      const plan = [];
      for (const p of wanted) {
        if (typeof p === 'string' && existing.has(p)) { plan.push({ keep: existing.get(p) }); continue; }
        const img = decodePhoto(p);
        if (img.error) return json({ error: img.error }, 400);
        plan.push({ add: img });
      }
      const kept = new Set(plan.filter((x) => x.keep).map((x) => x.keep));
      for (const id of existing.values()) if (!kept.has(id)) this.sql.exec('DELETE FROM images WHERE id = ?', id);
      plan.forEach((x, i) => {
        if (x.keep) this.sql.exec('UPDATE images SET seq = ? WHERE id = ?', i, x.keep);
        else this.sql.exec('INSERT INTO images (id, post, seq, type, data) VALUES (?, ?, ?, ?, ?)',
          crypto.randomUUID(), parts[2], i, x.add.type, x.add.bytes.buffer);
      });

      // A member's edit to a published post goes back for approval.
      const status = canApprove(who) ? post.status : 'pending';
      this.sql.exec('UPDATE posts SET title = ?, summary = ?, body = ?, date = ?, status = ? WHERE id = ?',
        title, summary, body, date, status, parts[2]);
      return json({ id: parts[2], status, photos: this.photosFor(parts[2]) });
    }

    if (request.method === 'DELETE' && parts[1] === 'posts' && parts[2]) {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      const post = this.sql.exec('SELECT member, status FROM posts WHERE id = ?', parts[2]).toArray()[0];
      if (!post) return json({ error: 'That post no longer exists.' }, 404);
      // Authors can delete their own posts, officers can reject posts waiting for approval, captains can delete anything.
      const allowed = post.member === who.id || who.role === 'captain' || (canApprove(who) && post.status === 'pending');
      if (!allowed) return json({ error: 'You can only delete your own posts.' }, 403);
      this.sql.exec('DELETE FROM images WHERE post = ?', parts[2]);
      this.sql.exec('DELETE FROM posts WHERE id = ?', parts[2]);
      return json({ deleted: parts[2] });
    }

    return json({ error: 'Not found' }, 404);
  }
}
