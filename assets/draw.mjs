// Picks the next game: genre first, then a game inside it, so one crowded
// genre can't take over. Genres that just had a turn sit out.
export function drawGame(games, recentGenres, random = Math.random) {
  if (!games.length) return null;
  const pick = list => list[Math.floor(random() * list.length)];
  const genres = [...new Set(games.map(g => g.genre))];
  const rest = Math.floor(genres.length / 2);
  const last = [...new Set([...recentGenres].reverse())].filter(g => genres.includes(g)).slice(0, rest);
  const genre = pick(genres.filter(g => !last.includes(g)));
  return pick(games.filter(g => g.genre === genre));
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0');
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
