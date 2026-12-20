'use strict';

const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const { independentDatabase } = require('../src/config/db');
const { stopIdentity } = require('../src/services/routeStopService');
const { haversineDistanceKm } = require('../src/utils/geo');
const { runInTransaction } = require('../src/services/transactionService');
const User = require('../src/models/User');
const Route = require('../src/models/Route');
const Stop = require('../src/models/Stop');
const RouteStop = require('../src/models/RouteStop');
const Bus = require('../src/models/Bus');
const Shift = require('../src/models/Shift');

const output = path.resolve(__dirname, '../../output/faisalabad');
const credentialsFile = path.join(output, 'demo-credentials.json');
const lockFile = path.join(output, 'seed.lock');
const geographyFile = path.join(output, 'verified-geography.json');
const targetName = 'smart_safar_40_percent';
const corridors = [
  ['GTS Chowk', 'Jaranwala'],
  ['Railway Station', 'Samundri'],
  ['Abdullahpur', 'Khurrianwala'],
  ['General Bus Stand', 'Chak Jhumra'],
  ['Clock Tower', 'Samanabad'],
  ['D Ground', 'University of Agriculture'],
  ['Millat Chowk', 'Nishatabad'],
  ['GTS Chowk', 'Manawala'],
  ['Jhang Bazaar', 'Faisalabad Airport'],
  ['Abdullahpur', 'Makkuana'],
];
const driverNames = [
  'Ali Hassan', 'Muhammad Usman', 'Ahmed Raza', 'Bilal Ahmed', 'Abdullah Khan',
  'Hamza Ali', 'Muhammad Awais', 'Umar Farooq', 'Zain Ali', 'Hassan Raza',
  'Fahad Iqbal', 'Imran Siddiq', 'Adeel Shah', 'Noman Tariq', 'Kamran Aslam',
  'Saad Latif', 'Usama Bashir', 'Danish Nadeem', 'Adnan Akram', 'Waqas Javed',
  'Sami Qureshi', 'Rizwan Malik', 'Junaid Zafar', 'Salman Arif', 'Asad Mahmood',
  'Faisal Anwar', 'Irfan Saleem', 'Talha Yousaf', 'Shoaib Aziz', 'Shahbaz Akhtar',
];

const number = (value, width = 2) => String(value).padStart(width, '0');
const id = (model, key) => createHash('sha256').update(`smart-safar-faisalabad-v1:${model}:${key}`).digest('hex').slice(0, 24);
const validPoint = (point) => Array.isArray(point) && point.length === 2 &&
  point.every(Number.isFinite) && point[0] >= 30 && point[0] <= 32 &&
  point[1] >= 72 && point[1] <= 75;

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

function target() {
  const env = dotenv.parse(require('node:fs').readFileSync(path.resolve(__dirname, '../.env')));
  const { uri, dbName } = independentDatabase(env);
  if (dbName !== targetName) throw new Error('Database name is outside the Faisalabad seed allowlist.');
  const parsed = new URL(uri);
  const atlas = parsed.protocol === 'mongodb+srv:' && parsed.hostname === 'cluster-fyp.uhaxhxa.mongodb.net';
  const local = parsed.protocol === 'mongodb:' && parsed.host === '127.0.0.1:27017' &&
    parsed.searchParams.get('replicaSet') === 'smartSafarLocal';
  if ((!atlas && !local) || !['', '/', '/' + targetName].includes(parsed.pathname)) {
    throw new Error('Only the approved Phase 1 Atlas cluster or local Phase 1 replica set is allowed.');
  }
  if (parsed.searchParams.has('directConnection') || parsed.searchParams.has('tlsAllowInvalidCertificates') ||
      parsed.searchParams.has('tlsInsecure')) throw new Error('Unsafe or ambiguous database connection options.');
  return { uri, dbName };
}

function validateGeometry(entry, index) {
  const [start, end] = corridors[index];
  assert(entry.start === start && entry.end === end, `Wrong corridor at position ${index + 1}`);
  assert(entry.stops.length >= 8 && entry.stops.length <= 15, `Expected 8 to 15 stops for ${start} to ${end}`);
  assert(entry.stops[0].name === start && entry.stops.at(-1).name === end, 'Endpoint stops must match the corridor');
  const locations = new Set();
  for (const stop of entry.stops) {
    assert(stop.name && stop.source && validPoint(stop.point), 'Each stop needs a name, source and valid point');
    const key = stop.point.map(value => value.toFixed(6)).join(',');
    assert(!locations.has(key), 'Duplicate stop coordinates within one corridor');
    locations.add(key);
  }
  for (const direction of ['outbound', 'return']) {
    const trip = entry[direction];
    assert(trip.source && trip.points.length >= 3 && trip.points.every(validPoint), 'Missing sourced road geometry');
    assert(Number.isFinite(trip.distanceKm) && trip.distanceKm > 0 &&
      Number.isFinite(trip.durationMinutes) && trip.durationMinutes > 0, 'Missing routing distance or duration');
    const ordered = direction === 'outbound' ? entry.stops : [...entry.stops].reverse();
    let previous = 0;
    for (const stop of ordered) {
      const match = trip.points.findIndex((point, i) => i >= previous && haversineDistanceKm(...point, ...stop.point) <= 0.35);
      assert(match >= 0, 'Stop is too far from the road or out of order');
      previous = match;
    }
  }
}

// Original corridor and fleet slots are permanent identity keys, including active assignments.
const fleet = new Map([[1, 2], [2, 5], [3, 7], [5, 13], [6, 16]]);

function makePlan(entries) {
  const models = new Map([[Route, []], [Stop, []], [RouteStop, []], [User, []], [Bus, []]]);
  const stops = new Map();
  const add = (model, key, data, unique) => {
    const item = { _id: id(model.modelName, key), ...data };
    models.get(model).push({ item, unique });
    return item._id;
  };
  entries.forEach(entry => {
    const i = entry.index - 1;
    assert(Number.isInteger(i) && corridors[i], "Invalid corridor index");
    validateGeometry(entry, i);
    const routeNumber = 'FSD-' + number(entry.index);
    const routeKey = 'FSD-DEMO-' + number(entry.index);
    const route = add(Route, routeKey, {
      routeNumber, routeName: `${entry.start} to ${entry.end}`,
      startPoint: entry.start, endPoint: entry.end,
      description: `Estimated driving distance ${entry.outbound.distanceKm.toFixed(1)} km and ${Math.round(entry.outbound.durationMinutes)} min outbound. Road data © OpenStreetMap contributors.`,
      geometry: { outbound: entry.outbound.points, return: entry.return.points },
      geometryStatus: 'ready',
    }, { $or: [{ routeNumber }, { routeName: `${entry.start} to ${entry.end}` }] });
    models.get(Route).at(-1).geography = entry;
    entry.stops.forEach((stop, j) => {
      const [latitude, longitude] = stop.point;
      const original = { stopName: stop.name, latitude, longitude };
      const data = { ...original, stopName: stop.name.replace(/\bDemo\s+/gi, '') };
      const identityKey = stopIdentity(data);
      if (!stops.has(identityKey)) {
        stops.set(identityKey, add(Stop, stopIdentity(original), { ...data, identityKey }, { identityKey }));
      }
      add(RouteStop, `${route}:${j + 1}`, { route, stop: stops.get(identityKey), stopOrder: j + 1 },
        { route, $or: [{ stopOrder: j + 1 }, { stop: stops.get(identityKey) }] });
    });
    const n = fleet.get(entry.index) - 1;
    const busNumber = 'FSD-BUS-' + number(n + 1, 3);
    const email = `driver${number(n + 1)}@example.com`;
    const driver = add(User, email, {
      name: driverNames[n], email, role: 'driver',
      phone: `TEST-DRIVER-${number(n + 1)}`, assignedBus: id('Bus', busNumber),
    }, { email });
    add(Bus, busNumber, { busNumber, route, driver, status: 'idle' }, { busNumber });
  });

  return models;
}

function matchesKey(record, filter) {
  return Object.entries(filter).every(([key, value]) => key === '$or'
    ? value.some(branch => matchesKey(record, branch))
    : String(record[key]) === String(value));
}

async function inspectPlan(models, session) {
  const missing = [];
  const counts = {};
  for (const [model, rows] of models) {
    counts[model.modelName] = { planned: rows.length, existing: 0, missing: 0 };
    if (!rows.length) continue;
    const selectors = rows.flatMap(({ item, unique }) => [{ _id: item._id }, unique]);
    const matchesForModel = await model.find({ $or: selectors }).session(session).lean();
    for (const { item, unique, geography } of rows) {
      const matches = matchesForModel.filter(row => String(row._id) === item._id || matchesKey(row, unique));
      if (matches.some(row => String(row._id) !== item._id)) {
        throw new Error(`An existing ${model.modelName} conflicts with the demo dataset. No records were overwritten.`);
      }
      if (!matches.length) {
        missing.push({ model, item });
        counts[model.modelName].missing++;
        continue;
      }
      const saved = matches[0];
      for (const key of ['route','stop','stopOrder','assignedBus','driver','role','email','routeNumber','identityKey','busNumber']) {
        if (item[key] !== undefined && String(saved[key]) !== String(item[key])) {
          throw new Error(`Existing seeded ${model.modelName} has a changed ${key}. Repair it manually before reseeding.`);
        }
      }
      if (model === Route && (saved.geometryStatus !== 'ready' ||
          !saved.geometry?.outbound?.every(validPoint) || saved.geometry.outbound.length < 3 ||
          !saved.geometry?.return?.every(validPoint) || saved.geometry.return.length < 3)) {
        throw new Error('A seeded route no longer has valid road geometry.');
      }
      if (model === Stop) {
        assert(validPoint([saved.latitude, saved.longitude]), 'Invalid stored coordinates');
        assert(haversineDistanceKm(saved.latitude, saved.longitude, item.latitude, item.longitude) < 0.001, 'Stored stop location changed');
      }
      if (model === Route) {
        validateGeometry({ ...geography, outbound: { ...geography.outbound, points: saved.geometry.outbound },
          return: { ...geography.return, points: saved.geometry.return } }, geography.index - 1);
      }
      counts[model.modelName].existing++;
    }
  }
  return { counts, missing };
}

let applyLock;

async function main() {
  const requestedMode = process.argv[2] || 'dry';
  if (!['inspect', 'validate', 'dry', 'apply', 'verify', 'execute'].includes(requestedMode)) throw new Error('Expected inspect, validate, dry, apply, verify or execute.');
  const entries = (await readJson(geographyFile, [])).filter(entry => fleet.has(entry.index));
  assert.equal(entries.length, fleet.size, 'Incomplete five-route geography cache');
  assert(Array.isArray(entries) && entries.length > 0, 'No verified corridors in the local cache');
  assert.equal(new Set(entries.map(entry => entry.index)).size, entries.length, 'Duplicate corridor IDs in cache');
  if (requestedMode === 'validate') {
    const counts = {};
    for (const [model, rows] of makePlan(entries)) {
      for (const { item } of rows) {
        await new model(model === User ? { ...item, password: 'validation-placeholder' } : item).validate();
      }
      counts[model.modelName] = rows.length;
    }
    console.log(JSON.stringify({ validated: counts, incomplete: [...fleet.keys()].filter(i => !entries.some(entry => entry.index === i)) }));
    return;
  }
  const { uri, dbName } = target();
  if (requestedMode === 'apply' || requestedMode === 'execute') {
    await fs.mkdir(output, { recursive: true });
    applyLock = await fs.open(lockFile, 'wx');
  }
  for (let attempt = 1; ; attempt++) {
    try {
      await mongoose.connect(uri, { dbName, autoIndex: false, autoCreate: false, family: 4, serverSelectionTimeoutMS: 30000, connectTimeoutMS: 12000 });
      break;
    } catch (error) {
      if (attempt === 3 || !/Selection|Network|TIMEOUT|SERVFAIL|ECONNRESET|EAI_AGAIN/.test(error.name + (error.code || ''))) throw error;
      await mongoose.disconnect();
      console.error(`Connection attempt ${attempt} timed out or was interrupted. Retrying.`);
      await sleep(attempt * 1500);
    }
  }
  assert.equal(mongoose.connection.db.databaseName, targetName);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert(hello.setName || hello.msg === 'isdbgrid', 'A transaction-capable replica set is required.');
  const inventory = async () => {
    const counts = {};
    for (const model of [Route, Stop, RouteStop, User, Bus, Shift]) counts[model.modelName] = await model.countDocuments();
    counts.Driver = await User.countDocuments({ role: 'driver' });
    counts.Commuter = await User.countDocuments({ role: 'commuter' });
    return counts;
  };
  console.log(JSON.stringify({ database: dbName, mode: requestedMode, before: await inventory() }));
  const admins = await User.find({role:'admin'}).select('_id name email role').lean();
  if (requestedMode === 'inspect') console.log(JSON.stringify({admins, roles: await User.aggregate([{$group:{_id:'$role',count:{$sum:1}}}])}));
  assert.equal(admins.length, 1, 'Expected one existing administrator');
  if (requestedMode === 'inspect') return;
  const credentials = await readJson(credentialsFile, {});
  const selected = new Set(process.argv.slice(3).map(Number));
  const routeEntries = entries.filter(entry => !selected.size || selected.has(entry.index));
  assert(routeEntries.length, 'No verified corridors match the selected IDs');
  const jobs = routeEntries.map(entry => ({ label: entry.index, entries: [entry] }));
  assert.equal(routeEntries.length, selected.size || fleet.size, 'Unknown fleet corridor');

  const failed = new Set();
  const modes = requestedMode === 'execute' ? ['dry', 'apply', 'verify'] : [requestedMode];
  for (const mode of modes) {
    for (const job of jobs) {
      if (failed.has(job.label)) continue;
      try {
        const models = makePlan(job.entries);
        const plan = await inspectPlan(models, null);
        if (mode === 'verify') {
          assert.equal(plan.missing.length, 0, 'Some seed records are missing');
          // An existing assigned bus may already be in service.
          for (const { item } of models.get(Bus)) {
            const active = await Shift.findOne({ bus: item._id, status: 'active' }).lean();
            if (active) {
              assert.equal(String(active.driver), item.driver);
              assert.equal(String(active.route), item.route);
            }
          }
          for (const { item } of models.get(User)) {
            assert.equal(typeof credentials[item.email], 'string', 'Missing local fixture credential');
            assert(await (await User.findById(item._id)).matchPassword(credentials[item.email]), 'Fixture credential does not match');
          }
          console.log(JSON.stringify({ corridor: job.label, verified: plan.counts, verifiedAccounts: models.get(User).length }));
          continue;
        }
        for (const { model, item } of plan.missing) {
          if (model !== User) { await new model(item).validate(); continue; }
          const password = mode === 'apply' ? (credentials[item.email] ??= randomBytes(24).toString('base64url')) : 'dry-run-validation-only';
          await new User({ ...item, password }).validate();
        }
        if (mode === 'dry' || !plan.missing.length) {
          console.log(JSON.stringify({ corridor: job.label, plan: plan.counts, writes: 0 }));
          continue;
        }
        const temp = credentialsFile + '.' + process.pid;
        await fs.writeFile(temp, JSON.stringify(credentials, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
        await fs.rename(temp, credentialsFile);
        const inserted = await runInTransaction(async session => {
          const checked = await inspectPlan(models, session);
          const result = {};
          for (const { model, item } of checked.missing) {
            const data = model === User ? { ...item, password: credentials[item.email] } : item;
            await new model(data).save({ session });
            result[model.modelName] = (result[model.modelName] || 0) + 1;
          }
          return result;
        });
        console.log(JSON.stringify({ corridor: job.label, inserted }));
      } catch (error) {
        const detail = error.name === 'AssertionError' || (error.name === 'Error' && !error.code)
          ? error.message : error.name;
        failed.add(job.label);
        console.error(JSON.stringify({ corridor: job.label, mode, failed: detail }));
        process.exitCode = 1;
      }
    }
    console.log(JSON.stringify({ database: dbName, mode, after: await inventory() }));
  }
}

main().catch(error => {
  // Driver errors can contain hosts or connection metadata.
  if (error.code === 'EEXIST') {
    console.error('An apply lock already exists. Check that no other seed is running before clearing a stale lock.');
    process.exitCode = 1;
    return;
  }
  const safe = ['AssertionError', 'Error'].includes(error.name) && !error.code && !/mongodb|\d{2,5}@/i.test(error.message);
  console.error(safe ? error.message : `Seed failed (${error.name}${error.code ? ': ' + error.code : ''}). Check Atlas access and fixture files.`);
  process.exitCode = 1;
}).finally(async () => {
  try { await mongoose.disconnect(); }
  finally {
    if (applyLock) {
      await applyLock.close();
      await fs.unlink(lockFile);
    }
  }
});
