// Quick Draw service (Cloudflare Worker with its own small database).
// Takes in games, hands them to the booth, and lets the booth mark or block them.
import { DurableObject } from 'cloudflare:workers';

// Fingerprint of the code in the private booth link. The code itself can't be
// worked out from this, so it is fine for this file to be public.
const BOOTH_KEY_SHA256 = '90c0b2ee7f4960b618ecfb6e32472e439d54a5fc4c27272511cb0a2e7601acf7';
const MAX_PER_HOUR = 60;
const STATUSES = ['waiting', 'played', 'broken', 'blocked', 'removed'];

export default {
  async fetch(request, env) {
    const games = env.GAMES.getByName('all');
    try {
      if (request.method === 'GET') return answer({ games: await games.waiting() });
      if (request.method !== 'POST') return answer({ error: 'Not supported.' }, 405);
      const body = await request.text();
      if (body.length > 5000) return answer({ error: 'That is too much text.' });
      const data = JSON.parse(body);
      if (data.action === 'mark') return answer(await mark(data, games));
      if (data.action === 'submit') return answer(await submit(data, games, env, request.headers.get('cf-connecting-ip') || ''));
    } catch (err) {
      console.error(err);
    }
    return answer({ error: 'Something went wrong. Try again in a minute.' }, request.method === 'GET' ? 500 : 200);
  },
};

// One instance holds all games and handles one change at a time.
export class Games extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      added INTEGER NOT NULL,
      title TEXT NOT NULL,
      creator TEXT NOT NULL,
      genre TEXT NOT NULL,
      url TEXT NOT NULL,
      link_key TEXT NOT NULL UNIQUE,
      name_key TEXT NOT NULL UNIQUE,
      embed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'waiting'
    )`);
  }

  waiting() {
    return this.sql.exec("SELECT id, title, creator, genre, url, embed FROM games WHERE status = 'waiting' ORDER BY id").toArray()
      .map(g => ({ ...g, embed: !!g.embed }));
  }

  // Says why a game can't go in, or null if it can.
  refuse(link, name) {
    const [g] = this.sql.exec('SELECT title, status FROM games WHERE link_key = ? OR name_key = ?', link, name).toArray();
    if (g) {
      return { field: 'url', error: g.status === 'blocked' ? "This game can't be added."
        : g.status === 'waiting' ? `"${g.title}" is already in the draw.` : `"${g.title}" already had its turn.` };
    }
    const { n } = this.sql.exec('SELECT count(*) AS n FROM games WHERE added > ?', Date.now() - 3600_000).one();
    return n >= MAX_PER_HOUR ? { error: 'Lots of games are coming in right now. Try again in an hour.' } : null;
  }

  add(game, link, name, embed) {
    const no = this.refuse(link, name);
    if (no) return no;
    this.sql.exec('INSERT INTO games (added, title, creator, genre, url, link_key, name_key, embed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      Date.now(), game.title, game.creator, game.genre, game.url, link, name, embed ? 1 : 0);
    return { ok: true };
  }

  mark(id, status) {
    if (status === 'removed') this.sql.exec('DELETE FROM games WHERE id = ?', id);
    else this.sql.exec('UPDATE games SET status = ? WHERE id = ?', status, id);
    return { ok: true };
  }
}

async function submit(data, games, env, ip) {
  if (data.website) return { ok: true }; // only spam bots fill in the hidden field
  const { success } = await env.LIMIT.limit({ key: ip });
  if (!success) return { error: 'That was a lot of tries. Wait a minute, then send it again.' };

  const clean = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const game = { title: clean(data.title, 80), creator: clean(data.creator, 60), genre: clean(data.genre, 40), url: clean(data.url, 1000) };
  if (!game.title) return { field: 'title', error: 'Add the title of your game.' };
  if (!game.creator) return { field: 'creator', error: 'Add your name so Belle can shout you out.' };
  if (!game.genre) return { field: 'genre', error: 'Pick a genre.' };
  const link = linkKey(game.url);
  if (!link) return { field: 'url', error: 'That link is not complete. Copy it from the address bar.' };
  const name = nameKey(game);

  const no = await games.refuse(link, name);
  if (no) return no;
  const site = await checkSite(game.url);
  if (site.error) return { field: 'url', error: site.error };
  return games.add(game, link, name, site.embed);
}

async function mark(data, games) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(data.key || '')));
  const hex = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hex !== BOOTH_KEY_SHA256) return { error: 'Your private booth link has the wrong key, so played games are only remembered in this browser.' };
  if (!STATUSES.includes(data.status)) return { error: 'Unknown status.' };
  return games.mark(Number(data.id), data.status);
}

// Is the page there, and does it allow being shown inside the booth?
async function checkSite(url) {
  let r;
  try {
    r = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'Mozilla/5.0 (Quick Draw link check)', accept: 'text/html,*/*' } });
  } catch {
    return { embed: false }; // slow or picky site: it still opens in its own window
  }
  r.body?.cancel().catch(() => {});
  if (r.status === 530) return { error: 'That website could not be found. Check the link for typos.' };
  if (r.status === 404 || r.status === 410) return { error: 'That link leads to a "page not found". Check it and make sure the game is public.' };
  const h = n => r.headers.get(n) || '';
  if (r.ok && h('content-type') && !/html/i.test(h('content-type'))) return { error: 'That link is a download, not a page. The game has to run right in the browser.' };
  const rule = h('content-security-policy').match(/frame-ancestors([^;,]*)/i);
  const allowed = !rule || rule[1].trim().toLowerCase().split(/\s+/).some(a => a === '*' || a === 'https:' || /^(https:\/\/)?\*\.github\.io$/.test(a));
  return {
    embed: (r.url || url).startsWith('https:') && allowed
      && !/deny|sameorigin/i.test(h('x-frame-options'))
      && !/require-corp|credentialless/i.test(h('cross-origin-embedder-policy')),
  };
}

// Two links with the same key are the same game.
function linkKey(url) {
  let u;
  try { u = new URL(url); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return '';
  const host = u.host.toLowerCase().replace(/^www\./, '');
  const path = u.pathname.replace(/\/index\.html?$/i, '/').replace(/\/+$/, '');
  const query = u.search.slice(1).split('&').filter(p => p && !/^(utm_[^=]*|fbclid|gclid|ref|ref_src|si)(=|$)/i.test(p)).sort().join('&');
  const hash = /^#!?\/./.test(u.hash) ? u.hash : '';
  return host + path + (query ? '?' + query : '') + hash;
}

function nameKey(g) {
  const squash = s => s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '') || s;
  return squash(g.title) + '|' + squash(g.creator);
}

function answer(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
}
