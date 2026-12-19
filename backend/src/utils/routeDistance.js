const { haversineDistanceKm } = require('./geo');

// Stored road geometry uses Leaflet [latitude, longitude] order. Project onto
// each segment, then measure remaining chainage in the direction of travel.
function projectRoad(polyline, point) {
  if (!Array.isArray(polyline) || polyline.length < 2) return null;
  if (polyline.some(p => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  const alternatives = [];
  if (!Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude)) return null;
  let traversed = 0, best = null;
  const scale = Math.cos(point.latitude * Math.PI / 180);
  for (let i = 1; i < polyline.length; i++) {
    const a = polyline[i - 1], b = polyline[i];
    const dx = (b[1] - a[1]) * scale, dy = b[0] - a[0];
    const length = haversineDistanceKm(a[0], a[1], b[0], b[1]);
    const denominator = dx * dx + dy * dy;
    const t = denominator ? Math.max(0, Math.min(1, ((point.longitude - a[1]) * scale * dx + (point.latitude - a[0]) * dy) / denominator)) : 0;
    const distance = haversineDistanceKm(point.latitude, point.longitude, a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]));
    const candidate = { distance, chainage: traversed + t * length };
    if (!best || distance < best.distance) best = candidate;
    if (distance < 0.1) alternatives.push(candidate);
    traversed += length;
  }
  // Overlapping legs are ambiguous. Do not infer passage from the nearest leg alone.
  best.ambiguous = alternatives.some(p => p.distance <= best.distance + 0.025 && Math.abs(p.chainage - best.chainage) > 0.1);
  return best;
}

function passedTargets(line, stops, index, previous, current) {
  if (!previous || !Number.isFinite(previous.time) || !Number.isFinite(current.time)) return index;
  const seconds = (current.time - previous.time) / 1000;
  const error = Math.max(previous.accuracy ?? 25, current.accuracy ?? 25);
  if (seconds <= 0 || seconds > 300 || error > 50) return index;
  const a = projectRoad(line, previous), b = projectRoad(line, current);
  if (![a,b].every(p => p && !p.ambiguous && p.distance <= 0.06)) return index;
  const metres = (b.chainage - a.chainage) * 1000;
  if (metres <= Math.max(10, error) || metres > 40 * seconds + 2 * error) return index;
  let last = -Infinity;
  while (index < stops.length - 1) {
    const stop = projectRoad(line, stops[index]);
    if (!stop || stop.ambiguous || stop.distance > 0.06 || stop.chainage <= last ||
        b.chainage - stop.chainage <= 0.05 + error / 1000) break;
    last = stop.chainage;
    index++;
  }
  return index;
}

function routeDistanceKm(polyline, position, stop) {
  const from = projectRoad(polyline, position), to = projectRoad(polyline, stop);
  // Do not invent an ETA from a missing route or a position far off the road.
  if (!from || !to || from.distance > 0.5 || to.distance > 0.5 || to.chainage + 0.05 < from.chainage) return null;
  return Math.max(0, to.chainage - from.chainage);
}
module.exports = { routeDistanceKm, passedTargets };
