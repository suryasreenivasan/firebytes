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
// Names for emails about new posts.
import MEMBERS from '../public/data/members.json';
// Website updates to tell the team about. Each one is emailed once (see notifyDue).
import UPDATES from '../public/data/updates.json';
// Krillion: Qwen + Wikipedia answer checks, extra tech dives, answer counts.
import { krillionTables, handleKrillion } from './krillion.js';

const TAKEN_DOWN = ['2026-12-20-what-instagram-has-done-for-our-outreach'];

// Today's date in Arizona, as YYYY-MM-DD.
function azToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });
}

// Sends a Robolyst announcement (email, push and in-app) to the given members. Needs the ROBOLYST_KEY secret.
// Aimed at named members, so it stays off the team Discord.
async function robolystAnnounce(env, title, body, recipientIds, what) {
  if (!env.ROBOLYST_KEY || !recipientIds.length) return false;
  try {
    const res = await fetch('https://robolyst.org/api/v1/announcements', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.ROBOLYST_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: title.slice(0, 140), body, recipientIds, send: true }),
    });
    if (res.ok) return true;
    console.log(what + ' failed: ' + res.status + ' ' + (await res.text()).slice(0, 300));
  } catch (e) {
    console.log(what + ' failed: ' + e.message);
  }
  return false;
}

// The Arizona date n days before today, as YYYY-MM-DD.
function daysAgo(n) {
  return new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Phoenix' });
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Games with a daily high score, and the most a real run could plausibly score.
const SCORE_GAMES = { 'pollen-run': 2000, 'thruster-flight': 5000, 'parts-sort': 50000, 'autonomous-dash': 200000, 'pit-memory': 50000, 'krillion': 700 };

// High-score names are shown to everyone, so keep them clean. Checked after undoing common
// letter swaps (0 -> o, 1 -> i, $ -> s ...) and squashing repeated letters.
const BAD_ROOTS = ['fuck', 'fuk', 'fck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'asshole', 'bastard', 'slut', 'whore', 'faggot',
  'nigg', 'retard', 'porn', 'penis', 'vagina', 'boob', 'titty', 'jizz', 'piss', 'wank', 'twat', 'nazi', 'hitler', 'kkk', 'chink',
  'kike', 'tranny', 'molest', 'pedophile', 'horny', 'dildo', 'semen', 'nude', 'naked', 'stfu', 'gtfo', 'wtf', 'killyourself',
  'suicide', 'damn', 'bollock', 'douche', 'skank', 'milf', 'negro', 'wetback', 'beaner', 'shlong', 'cumshot', 'blowjob', 'handjob', 'butthead', 'butthole', 'dumbass', 'jackass', 'smartass', 'fatass', 'dipshit', 'loser', 'stupid', 'idiot', 'moron'];
// Short words that are only a problem on their own (so "Grape", "Torpedo" and "Essex" are fine).
const BAD_WORDS = ['ass', 'arse', 'tit', 'tits', 'hell', 'butt', 'poop', 'pee', 'balls', 'cum', 'sex', 'sexy', 'anal', 'anus', 'rape',
  'pedo', 'hoe', 'hoes', 'thot', 'simp', 'spic', 'coon', 'gook', 'cock', 'crap', 'fag', 'dyke', 'kys', 'prick', 'bloody'];
function cleanName(raw) {
  const name = String(raw || '').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16) return { error: 'Pick a name between 2 and 16 characters.' };
  if (!/^[A-Za-z0-9 ._'-]+$/.test(name)) return { error: 'Use letters, numbers, spaces, dots, dashes or underscores.' };
  if (!/[A-Za-z]/.test(name)) return { error: 'Your name needs at least one letter.' };
  const flat = name.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's')
    .replace(/7/g, 't').replace(/8/g, 'b').replace(/9/g, 'g');
  const squash = (s) => s.replace(/(.)\1+/g, '$1');
  const joined = flat.replace(/[^a-z]/g, ''), words = flat.split(/[^a-z]+/).filter(Boolean);
  const hit = BAD_ROOTS.some((w) => joined.includes(w) || squash(joined).includes(w))
    || words.some((w) => BAD_WORDS.includes(w) || BAD_WORDS.includes(squash(w)) || BAD_WORDS.includes(w.replace(/s$/, '')));
  if (hit) return { error: 'Keep it friendly. Try a different name.' };
  return { name };
}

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
  if (!recipient) return false;
  const body = [ALERT_INTRO,
    'When: ' + d.when + (d.where ? '\nWhere: near ' + d.where : '') + '\nDevice: ' + d.device,
    ALERT_ADVICE].join('\n\n');
  return robolystAnnounce(env, 'New sign-in with your blog posting key', body, [recipient], 'Sign-in alert for ' + member);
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
    // Internal routes are only for the scheduled job below, never from the internet.
    if (url.pathname.startsWith('/api/internal')) return json({ error: 'Not found' }, 404);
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

  // Runs every hour (wrangler.jsonc triggers): emails the team about scheduled posts that just went live
  // and about website updates that haven't been sent yet.
  async scheduled(event, env, ctx) {
    const stub = env.BLOG.get(env.BLOG.idFromName('blog'));
    ctx.waitUntil(stub.fetch('https://blog.internal/api/internal/notify', { method: 'POST' }));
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
    // Anonymous likes: voter is a hash of a random id the reader's browser made, ip a hash of their network,
    // so nobody's name or address is stored.
    this.sql.exec('CREATE TABLE IF NOT EXISTS likes (post TEXT NOT NULL, voter TEXT NOT NULL, ip TEXT NOT NULL, PRIMARY KEY (post, voter))');
    // notified = 1 once the team has been emailed about the post. Posts that were already live when this
    // was added count as sent, so nobody gets emails about old posts.
    let added = false;
    try { this.sql.exec('ALTER TABLE posts ADD COLUMN notified INTEGER NOT NULL DEFAULT 0'); added = true; } catch (e) {}
    if (added) this.sql.exec("UPDATE posts SET notified = 1 WHERE status = 'published' AND date <= ?", azToday());
    // Website updates already emailed to the team (ids from public/data/updates.json).
    this.sql.exec('CREATE TABLE IF NOT EXISTS announced (id TEXT PRIMARY KEY)');
    this.seedBuiltIn();
    this.removeTakenDown();
    // Site stats: page views per day and page, and how many different visitors came each day.
    // A visitor is a one-way hash of their network + browser + the day, so no address is stored
    // and nobody can be followed from one day to the next.
    this.sql.exec('CREATE TABLE IF NOT EXISTS views (day TEXT NOT NULL, path TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, path))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS visitors (day TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (day, id))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS sources (day TEXT NOT NULL, host TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, host))');
    // Today's #1 score for each game (Arizona day), with the name the player picked.
    this.sql.exec('CREATE TABLE IF NOT EXISTS scores (day TEXT NOT NULL, game TEXT NOT NULL, score INTEGER NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (day, game))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS score_tries (day TEXT NOT NULL, ip TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, ip))');
    krillionTables(this.sql);
  }

  async countVisit(request) {
    let input = {};
    try { input = JSON.parse(await request.text()); } catch {}
    const ua = request.headers.get('User-Agent') || '';
    if (!ua || /bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(ua)) return;
    let path = typeof input.path === 'string' ? input.path.replace(/(index)?\.html$/, '').replace(/\/+$/, '') || '/' : '';
    if (!/^\/[a-z0-9\-\/]{0,60}$/i.test(path) || path === '/stats') return;
    path = path.toLowerCase();
    const day = azToday();
    this.sql.exec('INSERT INTO views (day, path, n) VALUES (?, ?, 1) ON CONFLICT (day, path) DO UPDATE SET n = n + 1', day, path);
    const id = (await sha256('visitor:' + day + ':' + (request.headers.get('CF-Connecting-IP') || '') + ':' + ua)).slice(0, 24);
    this.sql.exec('INSERT OR IGNORE INTO visitors (day, id) VALUES (?, ?)', day, id);
    let host = '';
    try { host = new URL(String(input.ref || '')).hostname.replace(/^www\./, '').toLowerCase(); } catch {}
    if (host && !/firebytes32734\.com$/.test(host) && /^[a-z0-9.\-]{1,80}$/.test(host)) {
      this.sql.exec('INSERT INTO sources (day, host, n) VALUES (?, ?, 1) ON CONFLICT (day, host) DO UPDATE SET n = n + 1', day, host);
    }
    // Visitor hashes are only needed to count the day; drop old ones.
    if (Math.random() < 0.02) this.sql.exec('DELETE FROM visitors WHERE day < ?', daysAgo(100));
  }

  statsReport() {
    const today = azToday(), since = daysAgo(29);
    const byDay = {};
    for (let i = 29; i >= 0; i--) byDay[daysAgo(i)] = { views: 0, visitors: 0 };
    for (const r of this.sql.exec('SELECT day, SUM(n) AS v FROM views WHERE day >= ? GROUP BY day', since).toArray()) if (byDay[r.day]) byDay[r.day].views = r.v;
    for (const r of this.sql.exec('SELECT day, COUNT(*) AS v FROM visitors WHERE day >= ? GROUP BY day', since).toArray()) if (byDay[r.day]) byDay[r.day].visitors = r.v;
    const sum = (from) => this.sql.exec('SELECT COALESCE(SUM(n), 0) AS v FROM views WHERE day >= ?', from).toArray()[0].v;
    const people = (from) => this.sql.exec('SELECT COUNT(*) AS v FROM visitors WHERE day >= ?', from).toArray()[0].v;
    return {
      today,
      totals: {
        today: { views: sum(today), visitors: people(today) },
        week: { views: sum(daysAgo(6)), visitors: people(daysAgo(6)) },
        month: { views: sum(since), visitors: people(since) },
        allTime: { views: this.sql.exec('SELECT COALESCE(SUM(n), 0) AS v FROM views').toArray()[0].v },
      },
      days: Object.entries(byDay).map(([day, v]) => ({ day, ...v })),
      pages: this.sql.exec('SELECT path, SUM(n) AS views FROM views WHERE day >= ? GROUP BY path ORDER BY views DESC LIMIT 25', since).toArray(),
      sources: this.sql.exec('SELECT host, SUM(n) AS visits FROM sources WHERE day >= ? GROUP BY host ORDER BY visits DESC LIMIT 15', since).toArray(),
      scores: this.todayScores(),
      allTime: this.allTimeScores(),
    };
  }

  todayScores() {
    const out = {};
    for (const r of this.sql.exec('SELECT game, score, name FROM scores WHERE day = ?', azToday()).toArray()) out[r.game] = { score: r.score, name: r.name };
    return out;
  }

  // The best score ever for each game (the earliest one wins a tie).
  allTimeScores() {
    const out = {};
    for (const r of this.sql.exec('SELECT game, score, name, at FROM scores ORDER BY score DESC, at ASC').toArray()) if (!out[r.game]) out[r.game] = { score: r.score, name: r.name };
    return out;
  }

  // Built-in posts that were taken off the blog (by their old address). Removed along with their photos and likes.
  removeTakenDown() {
    for (const key of TAKEN_DOWN) {
      for (const r of this.sql.exec('SELECT id FROM posts WHERE legacy = ?', key).toArray()) {
        this.sql.exec('DELETE FROM images WHERE post = ?', r.id);
        this.sql.exec('DELETE FROM likes WHERE post = ?', r.id);
        this.sql.exec('DELETE FROM posts WHERE id = ?', r.id);
      }
    }
  }

  // Emails the team (through Robolyst) about posts that are live now and haven't been announced yet,
  // and about new entries in public/data/updates.json.
  async notifyDue() {
    if (!this.env.ROBOLYST_KEY || this.notifying) return;
    this.notifying = true;
    try {
      const everyone = [...new Set(Object.values(ROBOLYST_IDS))];
      const due = this.sql.exec("SELECT id, member, title, summary, body, date, legacy FROM posts WHERE status = 'published' AND notified = 0 AND date <= ? ORDER BY date, created", azToday()).toArray();
      for (const p of due) {
        this.sql.exec('UPDATE posts SET notified = 1 WHERE id = ?', p.id);
        const author = (MEMBERS[p.member] || {}).name || 'A Firebytes member';
        const link = 'https://firebytes32734.com/blog?post=' + encodeURIComponent(p.legacy || 'p-' + p.id);
        const teaser = p.summary || (p.body.length > 280 ? p.body.slice(0, 277).replace(/\s\S*$/, '') + '…' : p.body);
        const body = author + ' just posted on the Firebytes blog: "' + p.title + '"\n\n' + teaser + '\n\nRead it here: ' + link;
        const ok = await robolystAnnounce(this.env, 'New blog post: ' + p.title, body, everyone, 'Blog post email for ' + p.id);
        if (!ok) this.sql.exec('UPDATE posts SET notified = 0 WHERE id = ?', p.id);
      }
      for (const u of Array.isArray(UPDATES) ? UPDATES : []) {
        if (!u || !u.id || !u.title || (u.date && u.date > azToday())) continue;
        if (this.sql.exec('SELECT id FROM announced WHERE id = ?', u.id).toArray().length) continue;
        this.sql.exec('INSERT INTO announced (id) VALUES (?)', u.id);
        const body = (u.text || '') + (u.link ? '\n\nTake a look: ' + u.link : '');
        const ok = await robolystAnnounce(this.env, 'Website update: ' + u.title, body, everyone, 'Website update email ' + u.id);
        if (!ok) this.sql.exec('DELETE FROM announced WHERE id = ?', u.id);
      }
    } finally {
      this.notifying = false;
    }
  }

  // Run the emails in the background so saving a post stays fast.
  notifySoon() {
    this.ctx.waitUntil(this.notifyDue().catch((e) => console.log('notify failed: ' + e.message)));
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
    return this.sql.exec(`SELECT id, member, title, summary, body, date, created, status, legacy,
      (SELECT COUNT(*) FROM likes WHERE likes.post = posts.id) AS likes FROM posts WHERE ${where} ORDER BY date DESC, created DESC`, ...args)
      .toArray().map((p) => ({ ...p, photos: this.photosFor(p.id) }));
  }

  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]

    if (request.method === 'GET' && parts[1] === 'health') return json({ ok: true });

    // From the hourly scheduled job only (the Worker blocks /api/internal from the internet).
    if (request.method === 'POST' && parts[1] === 'internal' && parts[2] === 'notify') {
      await this.notifyDue();
      return json({ ok: true });
    }

    // A page view from the website (sent with navigator.sendBeacon from site.js).
    if (request.method === 'POST' && parts[1] === 'hit') {
      await this.countVisit(request);
      return new Response(null, { status: 204 });
    }

    // Site stats, for officers and captains.
    if (request.method === 'GET' && parts[1] === 'stats') {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      if (!canApprove(who)) return json({ error: 'Only officers and captains can see site stats.' }, 403);
      return json(this.statsReport());
    }

    const kr = await handleKrillion(this, request, url, parts, azToday());
    if (kr) return kr;

    // Today's #1 and the all-time #1 for every game.
    if (request.method === 'GET' && parts[1] === 'scores' && parts.length === 2) {
      return json({ day: azToday(), scores: this.todayScores(), allTime: this.allTimeScores() }, 200, { 'Cache-Control': 'public, max-age=10' });
    }

    // Officers and captains can take down a #1 for a game (for example, a rude name that got through).
    // Default: today's #1. With ?all=1: the all-time #1, plus any other scores under that same name for the game.
    if (request.method === 'DELETE' && parts[1] === 'scores' && parts[2] && parts.length === 3) {
      const who = await memberFor(request);
      if (!who) return json({ error: 'That posting key is not valid.' }, 401);
      if (!canApprove(who)) return json({ error: 'Only officers and captains can remove scores.' }, 403);
      if (!SCORE_GAMES[parts[2]]) return json({ error: 'Unknown game.' }, 404);
      if (url.searchParams.get('all') === '1') {
        const top = this.allTimeScores()[parts[2]];
        if (top) this.sql.exec('DELETE FROM scores WHERE game = ? AND name = ?', parts[2], top.name);
      } else this.sql.exec('DELETE FROM scores WHERE day = ? AND game = ?', azToday(), parts[2]);
      console.log('Score removed for ' + parts[2] + ' by ' + who.id);
      return json({ ok: true, scores: this.todayScores(), allTime: this.allTimeScores() });
    }

    // Claim today's #1 for a game: { score, name }. Only accepted if it beats the current #1.
    if (request.method === 'POST' && parts[1] === 'scores' && parts[2] && parts.length === 3) {
      const game = parts[2];
      if (!SCORE_GAMES[game]) return json({ error: 'Unknown game.' }, 404);
      let input;
      try { input = await request.json(); } catch { return json({ error: 'Could not read that.' }, 400); }
      const score = Number(input.score);
      if (!Number.isInteger(score) || score <= 0 || score > SCORE_GAMES[game]) return json({ error: 'That score does not look right.' }, 400);
      const checked = cleanName(input.name);
      if (checked.error) return json({ error: checked.error }, 400);
      const day = azToday();
      const ip = (await sha256('scores:' + day + ':' + (request.headers.get('CF-Connecting-IP') || ''))).slice(0, 24);
      const tries = (this.sql.exec('SELECT n FROM score_tries WHERE day = ? AND ip = ?', day, ip).toArray()[0] || { n: 0 }).n;
      if (tries >= 60) return json({ error: 'Too many high scores from this network today.' }, 429);
      this.sql.exec('INSERT INTO score_tries (day, ip, n) VALUES (?, ?, 1) ON CONFLICT (day, ip) DO UPDATE SET n = n + 1', day, ip);
      const cur = this.sql.exec('SELECT score, name FROM scores WHERE day = ? AND game = ?', day, game).toArray()[0];
      if (cur && cur.score >= score) return json({ error: 'Someone beat that score already today.', best: cur }, 409);
      this.sql.exec('INSERT OR REPLACE INTO scores (day, game, score, name, at) VALUES (?, ?, ?, ?, ?)', day, game, score, checked.name, Date.now());
      if (Math.random() < 0.05) { this.sql.exec('DELETE FROM score_tries WHERE day < ?', day); }
      return json({ ok: true, best: { score, name: checked.name }, allTime: this.allTimeScores() });
    }

    // Like or unlike a post, anonymously. client is a random id the reader's browser made.
    if (request.method === 'POST' && parts[1] === 'posts' && parts[2] && parts[3] === 'like') {
      let input;
      try { input = await request.json(); } catch { return json({ error: 'Could not read that.' }, 400); }
      const client = typeof input.client === 'string' ? input.client : '';
      if (!/^[A-Za-z0-9-]{16,64}$/.test(client)) return json({ error: 'Could not read that.' }, 400);
      const post = this.sql.exec("SELECT id FROM posts WHERE id = ? AND status = 'published'", parts[2]).toArray()[0];
      if (!post) return json({ error: 'That post no longer exists.' }, 404);
      const hash = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
      const voter = await hash('like:' + client);
      const ip = await hash('ip:' + (request.headers.get('CF-Connecting-IP') || '') + ':' + post.id);
      if (input.like) {
        const already = this.sql.exec('SELECT 1 FROM likes WHERE post = ? AND voter = ?', post.id, voter).toArray().length;
        // A cap per network per post, so one person can't pile on likes (a whole school can still like it).
        const fromIp = this.sql.exec('SELECT COUNT(*) AS n FROM likes WHERE post = ? AND ip = ?', post.id, ip).toArray()[0].n;
        if (!already && fromIp >= 40) return json({ error: 'Too many likes from this network.' }, 429);
        this.sql.exec('INSERT OR IGNORE INTO likes (post, voter, ip) VALUES (?, ?, ?)', post.id, voter, ip);
      } else {
        this.sql.exec('DELETE FROM likes WHERE post = ? AND voter = ?', post.id, voter);
      }
      const likes = this.sql.exec('SELECT COUNT(*) AS n FROM likes WHERE post = ?', post.id).toArray()[0].n;
      return json({ likes, liked: !!input.like });
    }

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
      this.notifySoon();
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
      if (status === 'published') this.notifySoon();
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
      // Moving a scheduled post's date to today publishes it, so tell the team.
      if (status === 'published') this.notifySoon();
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
      this.sql.exec('DELETE FROM likes WHERE post = ?', parts[2]);
      this.sql.exec('DELETE FROM posts WHERE id = ?', parts[2]);
      return json({ deleted: parts[2] });
    }

    return json({ error: 'Not found' }, 404);
  }
}
