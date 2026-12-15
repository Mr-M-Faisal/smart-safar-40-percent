const { haversineDistanceKm } = require('./geo');

// Stored road geometry uses Leaflet [latitude, longitude] order. Project onto
// each segment, then measure remaining chainage in the direction of travel.
function routeDistanceKm(polyline, position, stop) {
  if (!Array.isArray(polyline) || polyline.length < 2) return null;
  if (polyline.some(p => !Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return null;
  function project(point) {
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
      if (!best || distance < best.distance) best = { distance, chainage: traversed + t * length };
      traversed += length;
    }
    return best;
  }
  const from = project(position), to = project(stop);
  // Do not invent an ETA from a missing route or a position far off the road.
  if (!from || !to || from.distance > 0.5 || to.distance > 0.5 || to.chainage + 0.05 < from.chainage) return null;
  return Math.max(0, to.chainage - from.chainage);
}
module.exports = { routeDistanceKm };
