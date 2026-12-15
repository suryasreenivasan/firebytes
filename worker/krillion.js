// Krillion helpers for the Firebytes worker.
// - /api/krillion/check: when an answer isn't on the built-in lists, Qwen (Cloudflare Workers AI) decides
//   whether it fits the prompt and how rare it is, using Wikipedia search results as facts. Results are cached.
// - /api/krillion/pack: extra 7-prompt tech dives written by Qwen, stored so they can be replayed.
// - /api/krillion/dive: records a finished dive so players see how many people picked the same answers
//   and how they did against everyone else today.

export const TIERS = ['plankton', 'tooclever', 'schooler', 'rare', 'deepcut', 'krillion'];

// Tried in order, so the game keeps working if Cloudflare retires one of them.
const MODELS = ['@cf/qwen/qwen3-30b-a3b-fp8', '@cf/qwen/qwq-32b', '@cf/qwen/qwen2.5-coder-32b-instruct'];

const LIMITS = { checksPerIp: 200, checksPerDay: 4000, packsPerIp: 12, packsPerDay: 150, divesPerIp: 80 };

const UA = 'FirebytesKrillion/1.0 (https://firebytes32734.com)';

export function krillionTables(sql) {
  sql.exec(`CREATE TABLE IF NOT EXISTS kr_check (prompt TEXT NOT NULL, answer TEXT NOT NULL, valid INTEGER NOT NULL,
    canonical TEXT NOT NULL, tier TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, PRIMARY KEY (prompt, answer))`);
  sql.exec('CREATE TABLE IF NOT EXISTS kr_picks (prompt TEXT NOT NULL, answer TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (prompt, answer))');
  sql.exec('CREATE TABLE IF NOT EXISTS kr_dives (day TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL)');
  sql.exec('CREATE TABLE IF NOT EXISTS kr_packs (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL, at INTEGER NOT NULL)');
  // Early dives with only a few answers per tier.
  sql.exec('DELETE FROM kr_packs WHERE length(data) < 3500 OR id <= 3');
  sql.exec('CREATE TABLE IF NOT EXISTS kr_use (day TEXT NOT NULL, ip TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, ip, kind))');
}

const norm = (s) => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9+#]+/g, ' ').trim();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

// Counts one use of `kind` for this network today. Returns false once the network or the whole site is over its limit.
async function allow(sql, request, day, kind, perIp, perDay) {
  const ip = await hash('kr:' + day + ':' + (request.headers.get('CF-Connecting-IP') || ''));
  const mine = (sql.exec('SELECT n FROM kr_use WHERE day = ? AND ip = ? AND kind = ?', day, ip, kind).toArray()[0] || { n: 0 }).n;
  if (mine >= perIp) return false;
  if (perDay) {
    const all = sql.exec('SELECT COALESCE(SUM(n), 0) AS n FROM kr_use WHERE day = ? AND kind = ?', day, kind).toArray()[0].n;
    if (all >= perDay) return false;
  }
  sql.exec('INSERT INTO kr_use (day, ip, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, ip, kind) DO UPDATE SET n = n + 1', day, ip, kind);
  if (Math.random() < 0.02) sql.exec('DELETE FROM kr_use WHERE day < ?', day);
  return true;
}

// Runs Qwen and returns its text answer (thinking removed), or '' if no model answered.
async function qwen(env, system, user, maxTokens) {
  if (!env.AI) return '';
  for (const model of MODELS) {
    try {
      const out = await env.AI.run(model, {
        messages: [{ role: 'system', content: system }, { role: 'user', content: user + '\n/no_think' }],
        max_tokens: maxTokens, temperature: 0.4,
      });
      let text = out && (out.response ?? (out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content));
      if (text && typeof text === 'object') text = JSON.stringify(text);
      text = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (text) return text;
    } catch (e) {
      console.log('Qwen ' + model + ' failed: ' + e.message);
    }
  }
  return '';
}

// Pulls the first JSON object out of a model reply.
function readJson(text) {
  const s = String(text || '').replace(/```(?:json)?/g, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

const strip = (html) => String(html || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

// Wikipedia facts about an answer: the top search hits, and the opening of the best one.
async function wikipedia(answer, prompt) {
  const facts = [];
  try {
    const q = encodeURIComponent(answer);
    const r = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=4&srprop=snippet&format=json&origin=*&srsearch=' + q, { headers: { 'User-Agent': UA } });
    const hits = ((await r.json()).query || {}).search || [];
    for (const h of hits) facts.push('- ' + h.title + ': ' + strip(h.snippet));
    // Also look the answer up next to the prompt's subject, which helps with short or ambiguous words.
    const topic = String(prompt).replace(/^name (a|an|the|one|some)?\s*/i, '').split(/[,(]/)[0].slice(0, 60);
    const r2 = await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&srprop=snippet&format=json&origin=*&srsearch=' + encodeURIComponent(answer + ' ' + topic), { headers: { 'User-Agent': UA } });
    for (const h of (((await r2.json()).query || {}).search || [])) if (!hits.some((x) => x.title === h.title)) facts.push('- ' + h.title + ': ' + strip(h.snippet));
    if (hits[0]) {
      const s = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(hits[0].title.replace(/ /g, '_')), { headers: { 'User-Agent': UA } });
      if (s.ok) { const j = await s.json(); if (j.extract) facts.unshift('Top article "' + hits[0].title + '": ' + j.extract.slice(0, 700)); }
    }
  } catch (e) {
    console.log('Wikipedia lookup failed: ' + e.message);
  }
  return facts.slice(0, 8).join('\n');
}

const TIER_GUIDE = `Rarity tiers (how many players would think of it):
- plankton: the obvious answer almost everyone types
- tooclever: feels clever but lots of people think of it
- schooler: reasonably common, many people know it
- rare: real and correct but uncommon
- deepcut: obscure, needs real knowledge of the subject
- krillion: extremely obscure yet clearly correct, a delightful find`;

async function check(store, request, day) {
  let input;
  try { input = await request.json(); } catch { return json({ error: 'Could not read that.' }, 400); }
  const prompt = String(input.prompt || '').slice(0, 160).trim();
  const answer = String(input.answer || '').replace(/\s+/g, ' ').trim().slice(0, 48);
  if (!prompt || !answer || !norm(answer)) return json({ error: 'Could not read that.' }, 400);
  const key = norm(answer), pkey = norm(prompt);
  const hit = store.sql.exec('SELECT valid, canonical, tier, why FROM kr_check WHERE prompt = ? AND answer = ?', pkey, key).toArray()[0];
  if (hit) return json({ valid: !!hit.valid, canonical: hit.canonical, tier: hit.tier, why: hit.why, cached: true });
  if (!(await allow(store.sql, request, day, 'check', LIMITS.checksPerIp, LIMITS.checksPerDay))) return json({ error: 'busy' }, 429);

  const hint = String(input.hint || '').slice(0, 160);
  const ex = input.examples && typeof input.examples === 'object' ? input.examples : {};
  const examples = TIERS.map((t) => t + ': ' + (Array.isArray(ex[t]) ? ex[t].slice(0, 8).map((x) => String(x).slice(0, 40)).join(', ') : '')).join('\n');
  const facts = await wikipedia(answer, prompt);
  const system = 'You are the answer judge for Krillion, a trivia game. Players get a prompt like "Name a type of robot" and type one answer. '
    + 'Accept an answer only if it truly fits the prompt. Be generous with spelling mistakes, plurals and different wording, but reject made-up words, '
    + 'random text, jokes, things that do not fit, answers that are far too vague, and anything rude. Use the Wikipedia facts to check whether the thing is real '
    + 'and what it is; if the facts do not mention it, rely on what you know. Reply with JSON only.';
  const user = `Prompt: ${prompt}\nHint: ${hint}\nPlayer's answer: "${answer}"\n\n${TIER_GUIDE}\n\nAnswers we already have for this prompt, by tier:\n${examples}\n\n`
    + `Wikipedia facts:\n${facts || '(none found)'}\n\n`
    + 'Return exactly: {"valid": true or false, "canonical": "the answer written properly, short", "tier": "one of plankton, tooclever, schooler, rare, deepcut, krillion", "why": "under 12 words"}';
  const reply = readJson(await qwen(store.env, system, user, 300));
  if (!reply || typeof reply.valid !== 'boolean') return json({ error: 'no-judge' }, 503);
  const tier = TIERS.includes(reply.tier) ? reply.tier : 'schooler';
  const canonical = String(reply.canonical || answer).replace(/\s+/g, ' ').trim().slice(0, 48) || answer;
  const why = String(reply.why || '').slice(0, 120);
  store.sql.exec('INSERT OR REPLACE INTO kr_check (prompt, answer, valid, canonical, tier, why, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    pkey, key, reply.valid ? 1 : 0, canonical, tier, why, Date.now());
  return json({ valid: reply.valid, canonical, tier, why });
}

// Drops the junk a model sometimes pads lists with: runs of the same character,
// and runs of three or more answers that only differ in their last word ("magnetic levitation x/y/z").
function tidy(list) {
  const bad = (x) => /(.)\1{3,}/.test(x);
  const kept = list.filter((x) => !bad(x));
  const stem = (x) => x.split(' ').slice(0, -1).join(' ');
  const ends = (x) => { const w = x.split(' '); return w.length > 2 ? w[0] + ' * ' + w[w.length - 1] : ''; };
  const n = {};
  for (const x of kept) { const k = stem(x); if (k) n[k] = (n[k] || 0) + 1; }
  const first = new Set();
  for (const x of kept) { const k = ends(x); if (k) n[k] = (n[k] || 0) + 1; }
  return kept.filter((x) => { for (const k of [stem(x), ends(x)]) { if (!k || n[k] < 3) continue; if (first.has(k)) return false; first.add(k); } return true; });
}

// Checks a pack Qwen wrote and tidies it. Returns null if it isn't usable.
function cleanPack(p) {
  const qs = p && Array.isArray(p.questions) ? p.questions : null;
  if (!qs || qs.length < 7) return null;
  const out = [];
  for (const q of qs) {
    if (!q || typeof q.text !== 'string' || !q.a || typeof q.a !== 'object') continue;
    const a = {}; let total = 0; const seen = new Set();
    for (const t of TIERS) {
      a[t] = (Array.isArray(q.a[t]) ? q.a[t] : []).map((x) => norm(typeof x === 'string' ? x : x && typeof x === 'object' ? Object.values(x).find((v) => typeof v === 'string') : '')).filter((x) => x && x.length <= 40 && !seen.has(x) && seen.add(x));
      a[t] = tidy(a[t]).slice(0, 40);
      total += a[t].length;
    }
    if (total < 16 || !a.plankton.length || !a.krillion.length) continue;
    out.push({ topic: String(q.topic || 'Tech').slice(0, 24), text: q.text.trim().slice(0, 90), hint: String(q.hint || '').trim().slice(0, 110), a });
    if (out.length === 7) break;
  }
  return out.length === 7 ? out : null;
}

const tidyPack = (qs) => qs.map((q) => ({ ...q, a: Object.fromEntries(TIERS.map((t) => [t, tidy(q.a[t] || [])])) }));

async function makePack(store) {
  const recent = store.sql.exec('SELECT data FROM kr_packs ORDER BY id DESC LIMIT 12').toArray()
    .flatMap((r) => { try { return JSON.parse(r.data).map((q) => q.text); } catch { return []; } });
  const system = 'You write prompts for Krillion, a trivia game where players have 25 seconds to name one thing that fits a prompt, and rarer correct answers score more. Reply with JSON only.';
  // Step 1: seven prompts.
  const ask = 'Write 9 new Krillion prompts, all about technology: robotics, engineering, computers, programming, electronics, the internet, space technology, '
    + 'inventions, gadgets, video game hardware, famous engineers and similar. Use 9 different subjects. Make them specific and a little playful, with a twist, '
    + 'like "Name a robot from a movie", "Name something with a circuit board inside", "Name a programming language named after a person or thing", '
    + '"Name a company that has built a rocket", "Name a gadget that was popular before 2005". Each must have dozens of correct answers, from obvious to obscure. '
    + 'Each starts with "Name a" or "Name an" or "Name something", under 70 characters, with a hint under 90 characters saying what counts. The hint must never name an answer. '
    + 'Every prompt must be about facts that can be checked, so each answer is clearly right or wrong.'
    + (recent.length ? '\n\nDo not repeat these earlier prompts:\n' + recent.slice(0, 60).join('\n') : '')
    + '\n\nReturn exactly: {"prompts": [{"topic": "one or two words", "text": "Name a ...", "hint": "..."}]}';
  const head = readJson(await qwen(store.env, system, ask, 1200));
  const prompts = head && Array.isArray(head.prompts) ? head.prompts.filter((q) => q && typeof q.text === 'string').slice(0, 9) : [];
  if (prompts.length < 7) { store.lastPackError = 'prompts: ' + prompts.length; return null; }
  // Step 2: the answers for every prompt, all at once.
  const lists = await Promise.all(prompts.map((q) => qwen(store.env, system,
    'Prompt: ' + q.text + '\nHint: ' + (q.hint || '') + '\n\n' + TIER_GUIDE
    + '\n\nList real, correct answers in every tier: about 6 plankton, 6 tooclever, 7 schooler, 7 rare, 6 deepcut, 4 krillion. Answers are short and lowercase. '
    + 'Every answer must be a real thing you are sure exists and fits the prompt. Never invent names, never number or pad answers, and never list '
    + 'several answers that only differ by one word. Fewer correct answers are better than more doubtful ones. No answer may appear twice.'
    + '\n\nReturn exactly: {"a": {"plankton": [], "tooclever": [], "schooler": [], "rare": [], "deepcut": [], "krillion": []}}', 1600)
    .then((t) => { const j = readJson(t); return j && (j.a || j); })
    // Step 3: a second pass checks the list and keeps only answers it is sure about.
    .then((a) => !a || typeof a !== 'object' ? a : qwen(store.env, 'You fact-check answer lists for a trivia game. Reply with JSON only.',
      'Prompt: ' + q.text + '\nCandidate answers by rarity tier:\n' + JSON.stringify(a)
      + '\n\nRemove every answer that does not truly fit the prompt, that you are not sure is real, or that is a made-up or padded name. '
      + 'Keep the tiers as they are. Return exactly: {"a": {"plankton": [], "tooclever": [], "schooler": [], "rare": [], "deepcut": [], "krillion": []}}', 1400)
      .then((t) => { const j = readJson(t); const r = j && (j.a || j); return r && TIERS.some((x) => Array.isArray(r[x]) && r[x].length) ? r : a; }))));
  const cleaned = cleanPack({ questions: prompts.map((q, i) => ({ ...q, a: lists[i] })) });
  if (!cleaned) {
    store.lastPackError = 'sample: ' + JSON.stringify(lists[0]).slice(0, 300) + ' answers: ' + lists.map((a) => (a && typeof a === 'object' ? TIERS.map((t) => (Array.isArray(a[t]) ? a[t].length : 0)).join('/') : 'none')).join(', ');
    return null;
  }
  store.sql.exec('INSERT INTO kr_packs (data, at) VALUES (?, ?)', JSON.stringify(cleaned), Date.now());
  const id = store.sql.exec('SELECT last_insert_rowid() AS id').toArray()[0].id;
  return { id, questions: cleaned };
}

async function pack(store, request, url, day) {
  const seen = new Set(String(url.searchParams.get('seen') || '').split(',').map(Number).filter(Number.isInteger));
  const rows = store.sql.exec('SELECT id, data FROM kr_packs ORDER BY id').toArray().filter((r) => !seen.has(r.id));
  // Mostly hand out a dive nobody on this browser has played; make a fresh one when they've played them all.
  if (rows.length) {
    const r = rows[Math.floor(Math.random() * rows.length)];
    return json({ id: r.id, questions: tidyPack(JSON.parse(r.data)) });
  }
  if (!(await allow(store.sql, request, day, 'pack', LIMITS.packsPerIp, LIMITS.packsPerDay))) {
    const all = store.sql.exec('SELECT id, data FROM kr_packs ORDER BY RANDOM() LIMIT 1').toArray()[0];
    if (all) return json({ id: all.id, questions: tidyPack(JSON.parse(all.data)), replay: true });
    return json({ error: 'busy' }, 429);
  }
  const made = await makePack(store);
  if (!made) return json({ error: 'no-pack', why: store.lastPackError || '' }, 503);
  return json(made);
}

async function dive(store, request, day) {
  let input;
  try { input = await request.json(); } catch { return json({ error: 'Could not read that.' }, 400); }
  const score = Number(input.score);
  if (!Number.isInteger(score) || score < 0 || score > 700) return json({ error: 'That score does not look right.' }, 400);
  const picks = (Array.isArray(input.picks) ? input.picks : []).slice(0, 7)
    .map((p) => ({ prompt: norm(p && p.prompt).slice(0, 160), answer: norm(p && p.answer).slice(0, 48) }));
  const ok = await allow(store.sql, request, day, 'dive', LIMITS.divesPerIp, 0);
  // How many other players picked each answer (before this dive is counted).
  const counts = picks.map((p) => p.prompt && p.answer
    ? (store.sql.exec('SELECT n FROM kr_picks WHERE prompt = ? AND answer = ?', p.prompt, p.answer).toArray()[0] || { n: 0 }).n : 0);
  let better = null, players = 0;
  if (input.daily) {
    players = store.sql.exec('SELECT COUNT(*) AS n FROM kr_dives WHERE day = ?', day).toArray()[0].n;
    const below = store.sql.exec('SELECT COUNT(*) AS n FROM kr_dives WHERE day = ? AND score < ?', day, score).toArray()[0].n;
    better = players ? Math.round(below / players * 100) : null;
  }
  if (ok) {
    for (const p of picks) if (p.prompt && p.answer) store.sql.exec('INSERT INTO kr_picks (prompt, answer, n) VALUES (?, ?, 1) ON CONFLICT (prompt, answer) DO UPDATE SET n = n + 1', p.prompt, p.answer);
    if (input.daily) store.sql.exec('INSERT INTO kr_dives (day, score, at) VALUES (?, ?, ?)', day, score, Date.now());
    if (Math.random() < 0.02) store.sql.exec('DELETE FROM kr_dives WHERE day < ?', day);
  }
  // Today's scores in 50-point steps, for the curve on the results screen.
  const hist = new Array(15).fill(0);
  for (const r of store.sql.exec('SELECT MIN(score / 50, 14) AS b, COUNT(*) AS n FROM kr_dives WHERE day = ? GROUP BY b', day).toArray()) hist[r.b] = r.n;
  return json({ counts, better, players, hist });
}

// Handles /api/krillion/*. Returns null for anything else.
export async function handleKrillion(store, request, url, parts, day) {
  if (parts[1] !== 'krillion') return null;
  if (request.method === 'POST' && parts[2] === 'check') return check(store, request, day);
  if (request.method === 'GET' && parts[2] === 'pack') return pack(store, request, url, day);
  if (request.method === 'POST' && parts[2] === 'dive') return dive(store, request, day);
  return json({ error: 'Not found' }, 404);
}
