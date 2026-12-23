// Used by the submit page and the booth.

const NOT_PLAYABLE = [
  [/(^|\.)store\.steampowered\.com$/, 'That is a Steam page. The game has to run right in the browser.'],
  [/(^|\.)(play\.google|apps\.apple)\.com$/, 'That is an app store page. The game has to run right in the browser.'],
  [/^(www\.)?github\.com$/, 'That is a code page. Link to the playable version, for example on GitHub Pages or itch.io.'],
  [/^(www\.|mobile\.)?(x|twitter)\.com$/, 'That is a post. Link straight to the game.'],
  [/^((www|m)\.)?(youtube\.com|youtu\.be)$/, 'That is a video. Link straight to the game.'],
];

export function checkLink(raw) {
  let text = String(raw || '').trim();
  if (!text) return { error: 'Add the link to your game.' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = 'https://' + text;
  let u;
  try { u = new URL(text); } catch { return { error: 'That link is not complete. Copy it from the address bar.' }; }
  if (!/^https?:$/.test(u.protocol)) return { error: 'The link has to start with https://' };
  if (u.username || u.password) return { error: 'Remove the login details from the link.' };
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host === '127.0.0.1' || host.endsWith('.local') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)) {
    return { error: 'That link only works on your own computer. Put the game online first.' };
  }
  for (const [re, error] of NOT_PLAYABLE) if (re.test(host)) return { error };
  return { url: u.href };
}

export async function loadSite(base) {
  return (await fetch(base + 'site.json', { cache: 'no-cache' })).json();
}

// null means the list could not be loaded.
export async function loadGames(site) {
  try {
    const { games } = await (await fetch(site.backend)).json();
    return games.map(g => site.genres.includes(g.genre) ? g : { ...g, genre: site.genres.at(-1) });
  } catch { return null; }
}

// Sent as plain text on purpose: Google Apps Script can't answer the extra
// permission request browsers make for JSON.
export async function send(site, data) {
  return (await fetch(site.backend, { method: 'POST', body: JSON.stringify(data), keepalive: true })).json();
}

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter(k => k != null));
  return n;
}

export const shellColor = (genres, genre) => 'hull-' + (Math.max(0, genres.indexOf(genre)) % 5);
