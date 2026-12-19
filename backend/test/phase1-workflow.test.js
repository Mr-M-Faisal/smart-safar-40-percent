const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { io: client } = require('socket.io-client');
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
// No external routing or production connection in automated simulations.
const geometry = require('../src/services/routeGeometryService');
geometry.queueRouteGeometryRefresh = () => {};
const { server, io } = require('../src/server');
const User = require('../src/models/User'), Route = require('../src/models/Route');
const Stop = require('../src/models/Stop'), RouteStop = require('../src/models/RouteStop');
const Bus = require('../src/models/Bus'), Shift = require('../src/models/Shift');
const dbName = 'smart_safar_40_percent_test_' + crypto.randomBytes(6).toString('hex');
let base, admin, passenger, driver, bus, route, first, terminal;
const password = 'Local-test-password-147';
async function request(url, method = 'GET', body, token) {
  const response = await fetch(base + url, { signal: AbortSignal.timeout(15000), method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await response.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data };
}
async function expect(url, method, body, token, status) {
  const result = await request(url, method, body, token);
  assert.equal(result.status, status, JSON.stringify(result)); return result.data;
}
before(async () => {
  const uri = process.env.TEST_MONGO_URI;
  assert.match(uri || '', /^mongodb:\/\/(127\.0\.0\.1|localhost):27028\//, 'Use disposable localhost:27028 only.');
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  await Promise.all([User, Route, Stop, RouteStop, Bus, Shift].map(model => model.init()));
  const account = await User.create({ name: 'QA Admin', email: 'admin@qa.example', password, role: 'admin' });
  admin = jwt.sign({ id: account._id, role: 'admin' }, process.env.JWT_SECRET);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  if (server.listening) { server.closeAllConnections(); await new Promise(resolve => io.close(resolve)); }
  if (mongoose.connection.readyState === 1) {
    assert.equal(mongoose.connection.name, dbName);
    assert.match(dbName, /^smart_safar_40_percent_test_/);
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

test('UC-01 / FR-01–05 registration, bcrypt, signed JWT, three roles and denied access', async () => {
  passenger = await expect('/api/auth/register', 'POST', { name: 'QA Passenger', email: 'passenger@qa.example', password }, null, 201);
  assert.equal(passenger.role, 'commuter');
  assert.equal(jwt.verify(passenger.token, process.env.JWT_SECRET).id, passenger._id);
  const stored = await User.findById(passenger._id);
  assert.match(stored.password, /^\$2[aby]\$/); assert.notEqual(stored.password, password);
  await expect('/api/auth/register', 'POST', { name: 'Duplicate', email: stored.email, password }, null, 400);
  for (const role of ['driver', 'admin']) await expect('/api/auth/register', 'POST', { name: 'Denied', email: role + '@qa.example', password, role }, null, 400);
  await expect('/api/auth/login', 'POST', { email: stored.email, password: 'wrong' }, null, 400);
  await expect('/api/auth/login', 'POST', { email: stored.email, password }, null, 200);
  await expect('/api/admin/drivers', 'GET', undefined, null, 401);
  await expect('/api/admin/drivers', 'GET', undefined, passenger.token, 403);
  const expired = jwt.sign({ id: stored._id }, process.env.JWT_SECRET, { expiresIn: -1 });
  await expect('/api/auth/profile', 'GET', undefined, expired, 401);
  const registered = jwt.verify(passenger.token, process.env.JWT_SECRET);
  assert.equal(registered.exp - registered.iat, 7 * 86400);
});

test('UC-02 / FR-06–09 route CRUD, shared physical stops, ordered route stops and geometry', async () => {
  await expect('/api/routes', 'POST', {}, admin, 400);
  route = await expect('/api/routes', 'POST', { routeNumber: 'QA-01', routeName: 'QA Route', startPoint: 'Start', endPoint: 'Terminal' }, admin, 201);
  route = await expect('/api/routes/' + route._id, 'PUT', { routeName: 'QA Road Route' }, admin, 200);
  first = await expect('/api/stops', 'POST', { route: route._id, stopName: 'Start', latitude: 31.418, longitude: 73.079, stopOrder: 1 }, admin, 201);
  terminal = await expect('/api/stops', 'POST', { route: route._id, stopName: 'Terminal', latitude: 31.420, longitude: 73.083, stopOrder: 2 }, admin, 201);
  const ordered = await expect('/api/stops/route/' + route._id, 'GET', undefined, null, 200);
  assert.deepEqual(ordered.map(stop => stop.stopOrder), [1, 2]);
  const road = [[31.418, 73.079], [31.418, 73.083], [31.420, 73.083]];
  await Route.updateOne({ _id: route._id }, { $set: { geometry: { outbound: road, return: [...road].reverse() }, geometryStatus: 'ready' } });
  const detail = await expect('/api/routes/' + route._id, 'GET', undefined, null, 200);
  assert.deepEqual(detail.geometry.outbound, road); assert.equal(detail.routeNumber, 'QA-01');
  const temporary = await expect('/api/stops', 'POST', { route: route._id, stopName: 'Temporary', latitude: 31.419, longitude: 73.082, stopOrder: 3 }, admin, 201);
  await expect('/api/stops/' + temporary._id, 'PUT', { route: route._id, routeStopId: temporary.routeStopId, stopName: 'Edited', latitude: 31.419, longitude: 73.082, stopOrder: 3 }, admin, 200);
  await expect('/api/stops/' + temporary._id + '?routeStopId=' + temporary.routeStopId, 'DELETE', undefined, admin, 200);
  assert.equal(await Stop.exists({ _id: temporary._id }), null);
  const disposable = await expect('/api/routes', 'POST', { routeName: 'Delete me', startPoint: 'A', endPoint: 'B' }, admin, 201);
  await expect('/api/routes/' + disposable._id, 'DELETE', undefined, admin, 200);
  assert.equal((await Route.findById(disposable._id)).isActive, false);
});

test('UC-03 / FR-10–12 driver CRUD and transactional assignment conflicts', async () => {
  const created = await expect('/api/admin/drivers', 'POST', { name: 'QA Driver', email: 'driver@qa.example', password }, admin, 201);
  assert.equal(created.password, undefined); assert.equal(created.token, undefined);
  driver = { ...created, ...await expect('/api/auth/login', 'POST', { email: created.email, password }, null, 200) };
  assert.equal(jwt.verify(driver.token, process.env.JWT_SECRET).exp - jwt.verify(driver.token, process.env.JWT_SECRET).iat, 12 * 3600);
  await expect('/api/admin/drivers/' + driver._id, 'PUT', { name: 'QA Updated Driver' }, admin, 200);
  bus = await expect('/api/buses', 'POST', { busNumber: 'QA-111', route: route._id, driver: driver._id }, admin, 201);
  assert.equal(String((await User.findById(driver._id)).assignedBus), bus._id);
  const second = await expect('/api/buses', 'POST', { busNumber: 'QA-222', route: route._id }, admin, 201);
  await expect('/api/buses/' + second._id, 'PUT', { driver: driver._id }, admin, 409);
  await expect('/api/buses/' + bus._id, 'PUT', { busNumber: 'QA-112' }, admin, 200);
  await expect('/api/buses/' + second._id, 'DELETE', undefined, admin, 200);
  await expect('/api/buses', 'POST', { busNumber: 'Denied', route: route._id }, passenger.token, 403);
  await expect('/api/buses/' + bus._id, 'PUT', { availableSeats: 10 }, admin, 400);
  await expect('/api/buses/' + bus._id, 'PUT', { status: 'active' }, admin, 400);
});

test('B03-B07 transaction guards, partial edits and shared stop ordering', async () => {
  const makeRoute = name => expect('/api/routes','POST',{routeName:name,startPoint:'A',endPoint:'B'},admin,201);
  const parent = await makeRoute('QA integrity');
  const secondRoute = await makeRoute('QA shared');
  const url = '/api/routes/' + parent._id;
  for (const patch of [{routeName:''},{routeName:' '},{routeName:{}},{startPoint:null},{endPoint:42},{isActive:'false'}]) {
    await expect(url,'PUT',patch,admin,400);
  }
  assert.equal((await Route.findById(parent._id)).routeName,'QA integrity');
  const missing = String(new mongoose.Types.ObjectId());
  await expect('/api/routes/'+missing,'PUT',{description:'test'},admin,404);
  const data = {route:parent._id,stopName:'Latitude zero',latitude:0,longitude:0,stopOrder:1};
  const count = await Stop.countDocuments();
  for(const latitude of [null,undefined,false,'',' ',[],{},'bad',90.01,-90.01,'Infinity','0x1']){
    await expect('/api/stops','POST',{...data,latitude},admin,400);
  }
  for(const longitude of [null,true,' ',180.01,-180.01]) await expect('/api/stops','POST',{...data,longitude},admin,400);
  for(const stopOrder of [0,-1,1.2,true,[],null]) await expect('/api/stops','POST',{...data,stopOrder},admin,400);
  await expect('/api/stops','POST',{...data,route:missing},admin,404);
  assert.equal(await Stop.countDocuments(),count);
  const inserted = await expect('/api/stops','POST',data,admin,201);
  const shared = await expect('/api/stops','POST',{...data,route:secondRoute._id},admin,201);
  assert.equal(inserted._id,shared._id);
  const stopUrl = '/api/stops/'+inserted._id;
  await expect(stopUrl,'PUT',{routeStopId:inserted.routeStopId,route:missing},admin,404);
  await expect(stopUrl,'PUT',{routeStopId:inserted.routeStopId,longitude:''},admin,400);
  const partial = await expect(stopUrl,'PUT',{routeStopId:inserted.routeStopId,stopOrder:3},admin,200);
  assert.equal(partial.latitude,0);
  assert.equal((await RouteStop.findById(shared.routeStopId)).stopOrder,1);
  const contenders = await Promise.all(['East','West'].map((stopName,i)=>request('/api/stops','POST',{...data,stopName,latitude:i?90:-90,longitude:i?180:-180},admin)));
  assert.deepEqual(contenders.map(r=>r.status).sort(),[201,409]);
  assert.equal(await Stop.countDocuments(),count+2);
  await expect(stopUrl,'PUT',{routeStopId:inserted.routeStopId,stopOrder:1},admin,409);
  await expect(url,'DELETE',undefined,admin,200);
  await expect('/api/stops','POST',{...data,stopOrder:4},admin,409);
  await expect('/api/routes/'+secondRoute._id,'DELETE',undefined,admin,200);
});

test('B11 public list and detail omit driver, admin fleet remains protected',async()=>{
  for(const token of [null,passenger.token]){
    const list=await expect('/api/buses','GET',undefined,token,200);
    const item=await expect('/api/buses/'+bus._id,'GET',undefined,token,200);
    for(const value of [list,item])assert.doesNotMatch(JSON.stringify(value),/"(?:driver|phone|email|password|token|recentSpeeds|__v)":/i);
  }
  await expect('/api/admin/fleet','GET',undefined,passenger.token,403);
  assert.ok((await expect('/api/admin/fleet','GET',undefined,admin,200)).some(row=>row.driver?._id===driver._id));
});

test('UC-04, UC-07 / FR-13–15,18–25 start shift, validate GPS, save, ETA, rooms and reconnect', async () => {
  const url = '/api/buses/' + bus._id + '/location';
  const position = { latitude: 31.418, longitude: 73.079, speed: 20, accuracy: 12, heading: 90 };
  await expect(url, 'PATCH', position, driver.token, 403);
  await expect(url, 'PATCH', position, passenger.token, 403);
  const starts = await Promise.all([request('/api/buses/assigned/start-shift', 'POST', {}, driver.token), request('/api/buses/assigned/start-shift', 'POST', {}, driver.token)]);
  await expect('/api/routes/'+route._id,'DELETE',undefined,admin,409);
  await expect('/api/routes/'+route._id,'PUT',{isActive:false},admin,409);
  assert.equal((await Route.findById(route._id)).isActive,true);
  assert.deepEqual(starts.map(r => r.status).sort(), [201, 409]);
  await expect('/api/buses/' + bus._id, 'PUT', { driver: null }, admin, 409);
  for (const invalid of [{ latitude: 91 }, { longitude: '73' }, { speed: -1 }, { accuracy: 101 }, { heading: 360 }, { timestamp: Date.now() - 60000 }, { timestamp: Date.now() + 60000 }]) await expect(url, 'PATCH', { ...position, ...invalid }, driver.token, 400);
  const sockets = [client(base, { transports: ['websocket'] }), client(base, { transports: ['websocket'] })];
  try {
    for (const socket of sockets) {
      if (!socket.connected) await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
      await new Promise(resolve => socket.emit('watchBus', bus._id, resolve));
    }
    assert.equal(io.sockets.adapter.rooms.get('bus:' + bus._id).size, 2);
    const received = sockets.map(socket => new Promise(resolve => socket.once('locationUpdate', resolve)));
    const start = performance.now();
    const saved = await expect(url, 'PATCH', { ...position, timestamp: Date.now() }, driver.token, 200);
    const updates = await Promise.all(received);
    console.log('LOCAL_SIMULATION_GPS_HTTP_AND_TWO_SOCKET_CLIENTS_MS=' + (performance.now() - start).toFixed(2));
    assert.ok(saved.etaMinutes > 0); assert.equal(saved.nextStop._id, terminal._id);
    assert.ok(saved.distanceKm > 0.55, 'Road distance must exceed direct diagonal distance');
    assert.equal((await Bus.findById(bus._id)).heading, 90);
    for (const update of updates) { assert.equal(update.etaMinutes, saved.etaMinutes); assert.equal(update.latitude, position.latitude); }
    await expect(url, 'PATCH', { ...position, timestamp: Date.parse(saved.lastLocationUpdate) }, driver.token, 422);
    sockets[0].disconnect(); sockets[0].connect();
    await new Promise(resolve => sockets[0].once('connect', resolve));
    const recovery = new Promise(resolve => sockets[0].once('locationUpdate', resolve));
    sockets[0].emit('watchBus', bus._id);
    assert.equal((await recovery).lastLocationUpdate, saved.lastLocationUpdate);
  } finally { sockets.forEach(socket => socket.disconnect()); }
  await Bus.updateOne({ _id: bus._id }, { $set: { lastLocationUpdate: new Date(Date.now() - 31000) } });
  assert.equal((await expect('/api/buses/' + bus._id + '/eta', 'GET', undefined, null, 200)).etaMinutes, null);
});

test('UC-05 / FR-16–17 automatic terminal return and end-shift removal event', async () => {
  // Simulate missed intermediate fixes: terminal detection cannot rely on progress.
  await Bus.updateOne({ _id: bus._id }, { $set: { currentStopIndex: 0 } });
  const url = '/api/buses/' + bus._id + '/location';
  const result = await expect(url, 'PATCH', { latitude: terminal.latitude, longitude: terminal.longitude, speed: 20, accuracy: 10, timestamp: Date.now() }, driver.token, 200);
  assert.equal(result.direction, 'return'); assert.equal(result.nextStop._id, first._id);
  assert.equal((await Shift.findOne({ bus: bus._id, status: 'active' })).direction, 'return');
  const socket = client(base, { transports: ['websocket'] });
  try {
    await new Promise(resolve => socket.once('connect', resolve));
    await new Promise(resolve => socket.emit('watchBus', bus._id, resolve));
    const ended = new Promise(resolve => socket.once('locationUpdate', resolve));
    await expect('/api/buses/assigned/end-shift', 'POST', {}, driver.token, 200);
    assert.equal((await ended).status, 'idle');
  } finally { socket.disconnect(); }
  assert.equal(await Shift.countDocuments({ bus: bus._id, status: 'active' }), 0);
  assert.equal((await Bus.findById(bus._id)).status, 'idle');
  await expect(url, 'PATCH', { latitude: 31.418, longitude: 73.079 }, driver.token, 403);
});

test('UC-06, UC-08 / FR-22–23,26–27 public browsing and protected core dashboard', async () => {
  for (const endpoint of ['/api/routes', '/api/buses']) {
    const samples=[];for(let i=0;i<5;i++){const start=performance.now();await expect(endpoint,'GET',undefined,null,200);samples.push(Number((performance.now()-start).toFixed(2)));}
    console.log('LOCAL_BROWSE_MS '+JSON.stringify({endpoint,fixture:'one route and one bus',samples,median:[...samples].sort((a,b)=>a-b)[2]}));
  }
  const routes = await expect('/api/routes', 'GET', undefined, null, 200); assert.ok(routes.length);
  const buses = await expect('/api/buses', 'GET', undefined, null, 200); assert.ok(buses.length);
  const detail = await expect('/api/buses/' + bus._id, 'GET', undefined, null, 200); assert.equal(detail.busNumber, 'QA-112');
  const dashboard = await expect('/api/admin/dashboard', 'GET', undefined, admin, 200);
  assert.deepEqual(Object.keys(dashboard.sections).sort(), ['buses', 'overview', 'routes', 'stops']);
  assert.equal(dashboard.sections.overview.data.activeShifts, 0);
  assert.equal(dashboard.sections.overview.data.buses.total, 1);
  await expect('/api/admin/dashboard', 'GET', undefined, driver.token, 403);
  for (const name of ['bookingsToday', 'revenue', 'occupancy', 'reports']) assert.equal(JSON.stringify(dashboard).includes(name), false);
});

test('Phase 2 REST and socket operations are absent; only six models remain', async () => {
  for (const url of ['/api/bookings', '/api/reports', '/api/route-alerts', '/api/safety', '/api/admin/analytics/bookings', '/api/admin/analytics/occupancy', '/api/admin/analytics/reports']) await expect(url, 'GET', undefined, admin, 404);
  await expect('/api/auth/google', 'POST', {}, null, 404);
  for (const suffix of ['/seats', '/seats/A1']) await expect('/api/buses/' + bus._id + suffix, 'PATCH', {}, driver.token, 404);
  assert.deepEqual(mongoose.modelNames().sort(), ['Bus', 'Route', 'RouteStop', 'Shift', 'Stop', 'User']);
  const socket = client(base, { transports: ['websocket'] });
  try {
    await new Promise(resolve => socket.once('connect', resolve));
    const serverSocket = io.sockets.sockets.get(socket.id);
    assert.equal(serverSocket.listenerCount('watchDriverBookings'), 0);
  } finally { socket.disconnect(); }
});

test('B03 shift start and route retirement serialize on the route', async () => {
  const url = '/api/routes/' + route._id;
  const start = '/api/buses/assigned/start-shift';
  const [started, retired] = await Promise.all([
    request(start,'POST',{},driver.token), request(url,'DELETE',undefined,admin),
  ]);
  assert.ok((started.status === 201 && retired.status === 409) || (started.status === 409 && retired.status === 200));
  const active = await Shift.exists({ route: route._id, status: 'active' });
  assert.equal(Boolean(active), (await Route.findById(route._id)).isActive);
  if (active) {
    await expect('/api/buses/assigned/end-shift','POST',{},driver.token,200);
    await expect(url,'DELETE',undefined,admin,200);
  }
  await expect(start,'POST',{},driver.token,409);
  assert.equal(await Shift.countDocuments({ route: route._id, status: 'active' }),0);
  await expect(url,'PUT',{isActive:true},admin,200);
});

test('B04 concurrent stop and retirement never leave a partial assignment',async()=>{
  const parent=await expect('/api/routes','POST',{routeName:'Race', startPoint:'A', endPoint:'B'},admin,201);
  const [created,retired]=await Promise.all([
    request('/api/stops','POST',{route:parent._id,stopName:'Race point',latitude:31,longitude:73,stopOrder:1},admin),
    request('/api/routes/'+parent._id,'DELETE',undefined,admin),
  ]);
  assert.equal(retired.status,200);
  assert.ok([201,409].includes(created.status));
  const n=created.status===201?1:0;
  assert.equal(await RouteStop.countDocuments({route:parent._id}),n);
  assert.equal(await Stop.countDocuments({stopName:'Race point'}),n);
  assert.equal(await RouteStop.countDocuments({route: parent._id,stopOrder:1}),n);
});

test('driver and bus deletions clear assignments; deleted driver tokens cannot authenticate', async () => {
  await expect('/api/admin/drivers/' + driver._id, 'DELETE', undefined, admin, 200);
  assert.equal((await Bus.findById(bus._id)).driver, null);
  await expect('/api/auth/profile', 'GET', undefined, driver.token, 401);
  await expect('/api/buses/' + bus._id, 'DELETE', undefined, admin, 200);
});
