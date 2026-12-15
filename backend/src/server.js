require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const { createOriginPolicy } = require('./config/cors');
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const { gpsDiagnostics, observePool } = require('./utils/gpsDiagnostics');
const Bus = require('./models/Bus');
const { calculateNextStopAndETA } = require('./controllers/busController');

const app = express();
const server = http.createServer(app);
const isAllowedOrigin = createOriginPolicy();
const corsOptions = {
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
  credentials: true,
};
const io = new Server(server, {
  cors: corsOptions,
  // CORS alone does not restrict WebSocket upgrades.
  allowRequest: (req, callback) => callback(null, isAllowedOrigin(req.headers.origin)),
});

app.use((req, res, next) => {
  if (!isAllowedOrigin(req.headers.origin)) return res.status(403).json({ message: 'Origin not allowed' });
  next();
});
app.use(cors(corsOptions));
// Defaults skip small bodies, non-compressible MIME types, already encoded
// resources and Cache-Control: no-transform responses.
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use((req,res,next) => { if (process.env.NODE_ENV === 'development' && process.env.GPS_DIAGNOSTICS === '1') observePool(require('mongoose').connection.getClient()); gpsDiagnostics(req,res,next); });

// Make io accessible inside controllers via req.app.get('io')
app.set('io', io);

app.get('/', (req, res) => {
  res.json({ message: 'Smart Public Transit Tracking System API is running' });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/routes', require('./routes/routeRoutes'));
app.use('/api/stops', require('./routes/stopRoutes'));
app.use('/api/buses', require('./routes/busRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('watchBus', async (busId, acknowledge) => {
    if (typeof busId !== 'string' || !/^[a-f0-9]{24}$/i.test(busId)) return;
    await socket.join(`bus:${busId}`);
    try {
      const bus = await Bus.findById(busId);
      if (bus) socket.emit('locationUpdate', {
        busId: bus._id, latitude: bus.currentLocation?.latitude,
        longitude: bus.currentLocation?.longitude, lastLocationUpdate: bus.lastLocationUpdate,
        status: bus.status, speed: bus.speed, heading: bus.heading,
        ...await calculateNextStopAndETA(bus, { advance: false }),
      });
      if (typeof acknowledge === 'function') acknowledge({ ok: Boolean(bus) });
    } catch { if (typeof acknowledge === 'function') acknowledge({ ok: false }); }
  });
  socket.on('unwatchBus', (busId) => { if (typeof busId === 'string') socket.leave(`bus:${busId}`); });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('Set a new JWT_SECRET of at least 32 characters.');
  await connectDB();

  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

if (require.main === module) startServer().catch(error => { console.error(error.message); process.exitCode = 1; });

// Tests can use the actual app and Socket.IO server with an isolated database.
module.exports = { app, server, io, startServer };
