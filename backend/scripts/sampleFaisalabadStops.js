'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { haversineDistanceKm } = require('../src/utils/geo');

const output = path.resolve(__dirname, '../../output/faisalabad');
const service = 'https://routing.openstreetmap.de/routed-car';
const cacheFile = path.join(output, 'verified-geography.json');
const distance = (a, b) => haversineDistanceKm(...a, ...b);

function sampleLine(line, maxGapKm = 0.04) {
  const samples = [{ point: line[0], km: 0 }];
  let km = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = distance(a, b);
    if (!length) continue;
    const steps = Math.ceil(length / maxGapKm);
    for (let j = 1; j <= steps; j++) {
      const fraction = j / steps;
      samples.push({ point: a.map((value, k) => value + (b[k] - value) * fraction), km: km + length * fraction });
    }
    km += length;
  }
  return samples;
}

async function fetchTrip(index, direction, anchors) {
  const file = path.join(output, `osrm-${index}-${direction}.json`);
  const coordinates = anchors.map(({ point }) => [point[1], point[0]].join(',')).join(';');
  const url = `${service}/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`;
  let data;
  try {
    const cached = JSON.parse(await fs.readFile(file, 'utf8'));
    if (cached.url === url) data = cached.data;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (!data) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': 'SmartSafarFYP/1.0 (one-time university demonstration)' },
    });
    assert(response.ok, `OSRM HTTP ${response.status}`);
    data = await response.json();
    assert(data.code === 'Ok' && data.routes?.[0]?.geometry?.coordinates?.length >= 3, 'No OSRM road line');
    assert(data.waypoints?.length === anchors.length && data.waypoints.every(point => point.distance < 500),
      'Endpoint road snap exceeds 500 metres');
    await fs.writeFile(file, JSON.stringify({ url, retrievedAt: new Date().toISOString(), data }));
    await delay(1250);
  }
  const route = data.routes[0];
  const points = route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]);
  assert(points.every(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)), 'Invalid road coordinates');
  const samples = sampleLine(points);
  return {
    source: url, distanceKm: route.distance / 1000, durationMinutes: route.duration / 60,
    points: samples.map(sample => sample.point), samples,
  };
}

function stopsAlongRoad(entry, outbound, inbound) {
  const count = 9;
  const first = outbound.samples[0];
  const last = outbound.samples.at(-1);
  assert(distance(first.point, inbound.samples.at(-1).point) <= 0.045 &&
    distance(last.point, inbound.samples[0].point) < 0.15, 'Directions use incompatible endpoints');
  const candidates = outbound.samples.slice(1, -1).flatMap(sample => {
    let nearest = { gap: Infinity };
    for (const other of inbound.samples) {
      const gap = distance(sample.point, other.point);
      if (gap < nearest.gap) nearest = { gap, returnKm: other.km };
    }
    return nearest.gap <= 0.045 ? [{ ...sample, returnKm: nearest.returnKm }] : [];
  });
  const stops = [{ name: entry.start, point: first.point, source: entry.anchors[0].source }];
  let previous = { km: 0, returnKm: inbound.samples.at(-1).km };
  const spacing = last.km / (count - 1);
  for (let i = 1; i < count - 1; i++) {
    const target = i * spacing;
    const best = candidates.filter(point => point.km > previous.km + spacing * 0.3 &&
      point.returnKm < previous.returnKm && point.returnKm > 0 &&
      Math.abs(point.km - target) < spacing * 0.75)
      .sort((a, b) => Math.abs(a.km - target) - Math.abs(b.km - target))[0];
    if (!best) continue;
    stops.push({ name: `${entry.road} Demo Stop ${String(i).padStart(2, '0')}`, point: best.point, source: outbound.source });
    previous = best;
  }
  stops.push({ name: entry.end, point: last.point, source: entry.anchors[1].source });
  if (stops.length < 8) {
    // Avoid stops on the branches where one-way roads split the two directions.
    // Spread points across usable shared portions instead of forcing a detour.
    const shared = [];
    let lastShared = { km: 0, returnKm: inbound.samples.at(-1).km };
    const minimumGap = Math.min(0.30, spacing * 0.25);
    for (const candidate of candidates) {
      if (candidate.km - lastShared.km < minimumGap ||
          lastShared.returnKm - candidate.returnKm < minimumGap ||
          last.km - candidate.km < minimumGap || candidate.returnKm < minimumGap) continue;
      shared.push(candidate);
      lastShared = candidate;
    }
    if (shared.length < 6) return null;
    const stopCount = Math.min(7, shared.length);
    stops.splice(1, stops.length - 2, ...Array.from({ length: stopCount }, (_, i) => {
      const sample = shared[Math.round(i * (shared.length - 1) / (stopCount - 1))];
      return { name: `${entry.road} Demo Stop ${String(i + 1).padStart(2, '0')}`, point: sample.point, source: outbound.source };
    }));
  }
  return stops;
}

async function main() {
  const entries = JSON.parse(await fs.readFile(path.join(output, 'corridor-anchors.json'), 'utf8'));
  let previous = [];
  try { previous = JSON.parse(await fs.readFile(cacheFile, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const results = new Map(previous.map(route => [route.index, route]));
  for (const entry of entries) {
    if (results.has(entry.index) && !process.argv.includes('--refresh')) continue;
    try {
      const outbound = await fetchTrip(entry.index, 'outbound', entry.anchors);
      let inbound = await fetchTrip(entry.index, 'return', [...entry.anchors].reverse());
      let stops = stopsAlongRoad(entry, outbound, inbound);
      if (!stops) {
        // A two-anchor return may choose a different corridor. Route it through
        // sampled outbound waypoints so both directions actually serve the stops.
        const first = outbound.samples[0];
        const last = outbound.samples.at(-1);
        const waypoints = [first];
        for (let i = 1; i < 8; i++) {
          const target = last.km * i / 8;
          waypoints.push(outbound.samples.find(sample => sample.km >= target));
        }
        waypoints.push(last);
        inbound = await fetchTrip(entry.index, 'return-via-stops', [...waypoints].reverse());
        assert(inbound.distanceKm <= outbound.distanceKm * 1.8, 'Return through shared stops is excessively long');
        stops = stopsAlongRoad(entry, outbound, inbound);
        assert(stops, 'Too few ordered points shared by the outbound and return roads');
      }
      delete outbound.samples;
      delete inbound.samples;
      results.set(entry.index, { index: entry.index, start: entry.start, end: entry.end, stops, outbound, return: inbound });
      const pending = cacheFile + '.tmp';
      await fs.writeFile(pending, JSON.stringify([...results.values()].sort((a, b) => a.index - b.index), null, 2));
      await fs.rename(pending, cacheFile);
      console.log(JSON.stringify({ corridor: entry.index, stops: stops.length, km: outbound.distanceKm }));
    } catch (error) {
      console.error(`Corridor ${entry.index}: ${error.cause?.code || error.message}`);
      process.exitCode = 1;
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
