require('dotenv').config();
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Route = require('../src/models/Route');
const Stop = require('../src/models/Stop');
const RouteStop = require('../src/models/RouteStop');
const Bus = require('../src/models/Bus');
const Shift = require('../src/models/Shift');

async function seed() {
  if (process.env.PHASE1_SEED_CONFIRM !== 'independent-university-database') throw new Error('Set PHASE1_SEED_CONFIRM=independent-university-database after checking the new database connection.');
  await connectDB();
  // Never erase or merge with existing data. Even an accidental rerun is safe.
  const collections = await mongoose.connection.db.listCollections().toArray();
  for (const { name } of collections) {
    if (await mongoose.connection.db.collection(name).estimatedDocumentCount()) throw new Error('Seed refused: database is not empty.');
  }
  await Promise.all([User, Route, Stop, RouteStop, Bus, Shift].map(model => model.init()));
  const password = process.env.PHASE1_DEMO_PASSWORD || crypto.randomBytes(18).toString('base64url');
  if (password.length < 12) throw new Error('Demo password must have at least 12 characters.');
  const [admin, driver, passenger] = await User.create([
    { name: 'University Admin', email: 'admin@phase1.example', role: 'admin', password },
    { name: 'Demo Driver', email: 'driver@phase1.example', role: 'driver', password },
    { name: 'Demo Passenger', email: 'passenger@phase1.example', role: 'commuter', password },
  ]);
  const route = await Route.create({ routeNumber: 'DEMO-01', routeName: 'Clock Tower - Railway Station (demo)', startPoint: 'Clock Tower', endPoint: 'Railway Station', description: 'Demonstration route. Verify road geometry before field use.' });
  const stops = await Stop.create([
    { stopName: 'Clock Tower', latitude: 31.4187, longitude: 73.0791 },
    { stopName: 'Railway Station', latitude: 31.421, longitude: 73.088 },
  ]);
  await RouteStop.create(stops.map((stop, i) => ({ route: route._id, stop: stop._id, stopOrder: i + 1 })));
  const bus = await Bus.create({ busNumber: 'DEMO-111', route: route._id, driver: driver._id });
  driver.assignedBus = bus._id; await driver.save();
  // No fake active shift or GPS positions. Road geometry uses the existing provider.
  try { await require('../src/services/routeGeometryService').refreshRouteGeometry(route._id); }
  catch { console.log('Road provider unavailable; geometry is explicitly unavailable, ETA remains null.'); }
  console.log('Demo accounts:', [admin, driver, passenger].map(user => user.email).join(', '));
  if (!process.env.PHASE1_DEMO_PASSWORD) console.log('Generated demo password (save securely):', password);
}
seed().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
