// Firebytes blog API, deployed with the site's Cloudflare Worker.
// Every member posts with a personal key; only SHA-256 hashes of the keys live here (keys.json).
// Captains and officers publish right away and approve members' posts; members' posts wait for approval.
// Posts and photos are stored in one SQLite-backed Durable Object.
import { DurableObject } from 'cloudflare:workers';
import KEYS from './keys.json';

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
    h['Access-Control-Allow-Methods'] = 'GET, POST, DELETE, OPTIONS';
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

export default {
  async fetch(request, env) {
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

export class BlogStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY, member TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL, date TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'published')`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS images (
      id TEXT PRIMARY KEY, post TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL)`);
  }

  photosFor(postId) {
    return this.sql.exec('SELECT id FROM images WHERE post = ? ORDER BY seq', postId).toArray().map((r) => '/api/img/' + r.id);
  }

  listPosts(where = "status = 'published'", ...args) {
    return this.sql.exec(`SELECT id, member, title, summary, body, date, created, status FROM posts WHERE ${where} ORDER BY date DESC, created DESC`, ...args)
      .toArray().map((p) => ({ ...p, photos: this.photosFor(p.id) }));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

    if (request.method === 'GET' && parts[1] === 'health') return json({ ok: true });

    if (request.method === 'GET' && parts[1] === 'posts' && parts.length === 2) {
      return json({ posts: this.listPosts() }, 200, { 'Cache-Control': 'public, max-age=30' });
    }

    if (request.method === 'GET' && parts[1] === 'img' && parts[2]) {
      const row = this.sql.exec('SELECT type, data FROM images WHERE id = ?', parts[2]).toArray()[0];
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
      const title = cleanText(input.title, LIMITS.title);
      const summary = cleanText(input.summary, LIMITS.summary);
      const body = cleanText(input.body, LIMITS.body);
      if (!title || !body) return json({ error: 'A post needs a title and some text.' }, 400);
      const today = new Date().toISOString().slice(0, 10);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : today;

      const photos = Array.isArray(input.photos) ? input.photos.slice(0, LIMITS.photos) : [];
      const decoded = [];
      for (const p of photos) {
        const b64 = typeof p === 'string' ? p.replace(/^data:image\/[a-z]+;base64,/, '') : '';
        let bytes;
        try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return json({ error: 'One of the photos could not be read.' }, 400); }
        if (bytes.length > LIMITS.photoBytes) return json({ error: 'One of the photos is too large.' }, 400);
        const type = sniffImage(bytes);
        if (!type) return json({ error: 'Photos must be JPEG, PNG or WebP.' }, 400);
        decoded.push({ bytes, type });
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
