// 纯函数：不碰 DOM、不发请求、不读存储。这样才能单独测。
// 页面里的一切判断都从这里来。

export const EPOCH = '2026-01-01';
const MS = 86400000;
const R = 6371;

export function dayIndex(dateStr, epoch = EPOCH) {
  return Math.floor((new Date(dateStr + 'T00:00:00Z') - new Date(epoch + 'T00:00:00Z')) / MS);
}

export function dateOf(idx, epoch = EPOCH) {
  return new Date(new Date(epoch + 'T00:00:00Z').getTime() + idx * MS).toISOString().slice(0, 10);
}

// 今天的 dayIndex。切日时区固定为 UTC：改这个常量等于改产品规则，不能随手改。
export function todayIndex(now = new Date(), epoch = EPOCH) {
  return dayIndex(now.toISOString().slice(0, 10), epoch);
}

export function placeFor(idx, places) {
  const pos = ((idx % places.length) + places.length) % places.length;
  return places[pos];
}

const rad = (x) => (x * Math.PI) / 180;

export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export function bearingDeg(from, to) {
  const la1 = rad(from.lat);
  const la2 = rad(to.lat);
  const dLon = rad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180) / Math.PI + 360;
}

export const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
export const POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

export function octant(deg) {
  return Math.round((deg % 360) / 45) % 8;
}

// 对外的提示只有四档，不给公里数：小题库里两个精确距离就能反推答案。
export function heatTier(km) {
  if (km < 500) return 'hot';
  if (km < 3000) return 'warm';
  if (km < 8000) return 'cool';
  return 'cold';
}

export const TIER_LABEL = { hot: 'very close', warm: 'close', cool: 'far', cold: 'very far' };

// 分享用的网格：只编码远近，不编码答案。
export function gridEmoji(km) {
  if (km <= 150) return '🟩';
  if (km < 3000) return '🟨';
  if (km < 8000) return '🟧';
  return '⬛';
}

export function shareText({ idx, guesses, places }) {
  const rows = [];
  for (let i = 0; i < guesses.length; i += 5) rows.push(guesses.slice(i, i + 5));
  const lines = rows.map((row) => row.map((g) => gridEmoji(g.km)).join(''));
  return [
    `Daily Geo #${idx} · ${guesses.length} guess${guesses.length === 1 ? '' : 'es'}`,
    ...lines
  ].join('\n');
}