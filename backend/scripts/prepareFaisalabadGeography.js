'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

const directory = path.resolve(__dirname, '../../output/faisalabad');
const source = process.env.FAISALABAD_OSRM_URL || 'https://router.project-osrm.org';
const endpoint = new URL(source);
assert(['https:', 'http:'].includes(endpoint.protocol) && !endpoint.username && !endpoint.password,
  'Use a routing endpoint without embedded credentials.');

async function directions(stops, direction) {
  const ordered = direction === 'outbound' ? stops : [...stops].reverse();
  const coordinates = ordered.map(stop => {
    const point = stop.point;
    assert(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
      point[0] >= 30 && point[0] <= 32 && point[1] >= 72 && point[1] <= 75, 'Invalid Faisalabad stop coordinate.');
    return [point[1], point[0]].join(',');
  });
  const url = new URL(endpoint.href.replace(/\/$/, '') + '/route/v1/driving/' + coordinates.join(';'));
  url.search = new URLSearchParams({ overview: 'full', geometries: 'geojson', steps: 'false', continue_straight: 'true' });
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    headers: { 'User-Agent': 'SmartSafarFYP/1.0 (one-time university mapping demo)' },
  });
  assert(response.ok, `Routing request failed with HTTP ${response.status}.`);
  const data = await response.json();
  const route = data.routes?.[0];
  assert(data.code === 'Ok' && route?.geometry?.type === 'LineString' && route.geometry.coordinates.length >= 3,
    'The provider returned no road line.');
  assert(data.waypoints?.length === ordered.length && data.waypoints.every(waypoint => waypoint.distance <= 350),
    'At least one stop is too far from the returned road.');
  return {
    source: `OSRM driving, ${endpoint.origin}`,
    retrievedAt: new Date().toISOString(),
    distanceKm: route.distance / 1000,
    durationMinutes: route.duration / 60,
    points: route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
  };
}

async function main() {
  const entries = JSON.parse(await fs.readFile(path.join(directory, 'reviewed-stops.json'), 'utf8'));
  assert(Array.isArray(entries) && entries.length === 10, 'Review all ten corridors before routing.');
  const results = [];
  const cachePath = path.join(directory, 'road-cache.json');
  let cache = {};
  try { cache = JSON.parse(await fs.readFile(cachePath, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const entry of entries) {
    assert(entry.start && entry.end && entry.stops?.length >= 8 && entry.stops.length <= 15 &&
      entry.stops.every(stop => stop.name && stop.source), 'Each route needs 8 to 15 reviewed, sourced stops.');
    const result = { ...entry };
    for (const direction of ['outbound', 'return']) {
      const cacheKey = JSON.stringify([source, direction, entry.stops.map(stop => stop.point)]);
      if (!cache[cacheKey]) {
        cache[cacheKey] = await directions(entry.stops, direction);
        const pending = cachePath + '.tmp';
        await fs.writeFile(pending, JSON.stringify(cache));
        await fs.rename(pending, cachePath);
        await delay(1250);
      }
      result[direction] = cache[cacheKey];
    }
    results.push(result);
    console.log(`Cached both directions for ${entry.start} to ${entry.end}.`);
  }
  const target = path.join(directory, 'verified-geography.json');
  await fs.writeFile(target + '.tmp', JSON.stringify(results, null, 2) + '\n');
  await fs.rename(target + '.tmp', target);
}

main().catch(error => {
  console.error(error.code === 'ENOENT' ? 'Missing output/faisalabad/reviewed-stops.json.' : error.message);
  process.exitCode = 1;
});
