const Bus = require('../models/Bus');
const Shift = require('../models/Shift');
const User = require('../models/User');
const { runInTransaction } = require('../services/transactionService');
const { parseGpsFix, hasFreshLocation } = require('../utils/gps');
const { getStopsForRoute } = require('../services/routeStopService');
const Route = require('../models/Route');
function publicBus(bus) {
  const { _id, busNumber, route, speed, heading, status, direction, currentStopIndex, lastLocationUpdate, currentLocation } = bus;
  return { _id, busNumber, route: route?.routeName ? { _id: route._id, routeName: route.routeName } : route?._id || route,
    speed, heading, status, direction, currentStopIndex, lastLocationUpdate,
    currentLocation: { latitude: currentLocation?.latitude, longitude: currentLocation?.longitude } };
}
async function adminFleet(req, res) {
  try {
    res.set('Cache-Control', 'private, no-store');
    res.json(await Bus.find({}).select('-recentSpeeds').populate('route', 'routeName').populate('driver', 'name phone').lean());
  } catch (error) { sendApiError(res, error, 'Unable to load fleet.'); }
}
const { ApiError } = require('../utils/apiError');
const { createFleetBus, updateFleetBus, deleteFleetBus } = require('../services/busAssignmentService');
const { sendApiError } = require('../utils/apiError');
const { routeDistanceKm, passedTargets } = require('../utils/routeDistance');
const { estimateEtaMinutes } = require('../utils/eta');
const { haversineDistanceKm } = require('../utils/geo');

// How close (in km) the bus must get to a stop before we consider it
// "reached" and advance to the next one. ~50 meters.
const ARRIVAL_THRESHOLD_KM = 0.05;


const getBusDirection = (bus) => bus.direction === 'return' ? 'return' : 'outbound';

const getStopsInDirection = (stops, direction) => direction === 'return' ? [...stops].reverse() : stops;

const stopSummary = (stop) => stop ? { _id: stop._id, stopName: stop.stopName, stopOrder: stop.stopOrder } : null;

const sameId = (left, right) => left && right && left.toString() === right.toString();

// Works out the next stop for a bus and the ETA to it, in minutes.
// This is the core of the ETA Estimation Module from the proposal:
// - finds the next stop in sequence past currentStopIndex
// - measures remaining distance along the directional route polyline
// - divides by a 5-reading moving average of recent speeds
const calculateNextStopAndETA = async (bus, { session, advance = true, previous } = {}) => {
  const storedStops = await getStopsForRoute(bus.route, { session });
  const direction = getBusDirection(bus);
  const stops = getStopsInDirection(storedStops, direction);

  if (stops.length === 0 || bus.currentLocation.latitude == null) {
    return { direction, currentStop: null, nextStop: null, distanceKm: null, etaMinutes: null, terminalReached: false };
  }

  let nextStop = stops[bus.currentStopIndex] || null;
  let currentStop = stops.find(stop => sameId(stop._id, bus.lastArrival)) || null;
  let terminalReached = false;
  if (!hasFreshLocation(bus)) {
    return { direction, currentStop: stopSummary(currentStop), nextStop: stopSummary(nextStop), distanceKm: null, etaMinutes: null, terminalReached: false };
  }

  const route = await Route.findById(bus.route).select('geometry.' + direction).session(session || null).lean();
  const polyline = route?.geometry?.[direction] || [];
  if (advance && previous) {
    bus.currentStopIndex = passedTargets(polyline, stops, bus.currentStopIndex, previous, {
      latitude: bus.currentLocation.latitude, longitude: bus.currentLocation.longitude,
      time: bus.lastLocationUpdate.getTime(), accuracy: bus.fixAccuracy,
    });
    nextStop = stops[bus.currentStopIndex];
  }

  // A GPS gap can miss intermediate stops. Terminal arrival must still start
  // the return trip even when the stored stop index has not caught up.
  const terminal = stops[stops.length - 1];
  if (advance && stops.length > 1 && (bus.fixAccuracy ?? 0) <= 50 &&
      haversineDistanceKm(bus.currentLocation.latitude, bus.currentLocation.longitude,
        terminal.latitude, terminal.longitude) <= ARRIVAL_THRESHOLD_KM) {
    bus.currentStopIndex = stops.length - 1;
    nextStop = terminal;
  }

  // If the bus is already within range of its current target stop,
  // advance to the one after it (this is what "detects arrival" means).
  if (nextStop) {
    const distToCurrentTarget = haversineDistanceKm(
      bus.currentLocation.latitude,
      bus.currentLocation.longitude,
      nextStop.latitude,
      nextStop.longitude
    );

    if (advance && (bus.fixAccuracy ?? 0) <= 50 && distToCurrentTarget <= ARRIVAL_THRESHOLD_KM && bus.currentStopIndex < stops.length - 1) {
      currentStop = nextStop;
      bus.lastArrival = nextStop._id;
      bus.currentStopIndex += 1;
      nextStop = stops[bus.currentStopIndex];
    } else if ((bus.fixAccuracy ?? 0) <= 50 && distToCurrentTarget <= ARRIVAL_THRESHOLD_KM && bus.currentStopIndex === stops.length - 1) {
      currentStop = nextStop;
      if (advance) bus.lastArrival = nextStop._id;
      terminalReached = true;
    }
  }

  if (!nextStop) {
    // Bus has passed the last stop on the route
    return { direction, currentStop: stopSummary(currentStop), nextStop: null, distanceKm: 0, etaMinutes: 0, terminalReached };
  }

  const distanceKm = routeDistanceKm(polyline, bus.currentLocation, nextStop);


  const etaMinutes = estimateEtaMinutes(distanceKm, bus.recentSpeeds);

  return {
    direction,
    currentStop: stopSummary(currentStop),
    nextStop: stopSummary(nextStop),
    distanceKm: distanceKm == null ? null : Math.round(distanceKm * 100) / 100,
    etaMinutes: etaMinutes != null ? Math.round(etaMinutes * 10) / 10 : null,
    terminalReached,
  };
};

// @route   POST /api/buses/assigned/return-trip
// @desc    Start the authenticated driver's return trip at the outbound terminal
// @access  Private (driver)
const startReturnTrip = async (req, res) => {
  try {
    if (!req.user.assignedBus) return res.status(400).json({ message: 'No bus assigned.' });

    const bus = await Bus.findById(req.user.assignedBus);
    if (!bus) return res.status(404).json({ message: 'Assigned bus not found.' });
    if (!sameId(bus.driver, req.user._id)) return res.status(403).json({ message: 'Forbidden: this bus is not assigned to you.' });
    if (!bus.route) return res.status(400).json({ message: 'No route assigned.' });
    if (!await Shift.exists({ driver: req.user._id, bus: bus._id, status: 'active' })) {
      return res.status(409).json({ message: 'Start an active shift before starting a return trip.' });
    }
    if (getBusDirection(bus) === 'return') return res.status(409).json({ message: 'Return trip has already started.' });

    const stops = await getStopsForRoute(bus.route);
    if (stops.length < 2) return res.status(400).json({ message: 'Return trip is not available for this route.' });

    const terminal = stops[stops.length - 1];
    const atTerminal = bus.currentLocation.latitude != null && bus.currentLocation.longitude != null &&
      bus.currentStopIndex === stops.length - 1 &&
      haversineDistanceKm(bus.currentLocation.latitude, bus.currentLocation.longitude, terminal.latitude, terminal.longitude) <= ARRIVAL_THRESHOLD_KM;
    if (!atTerminal) return res.status(409).json({ message: 'Return trip can only start at the terminal.' });

    const updated = await Bus.findOneAndUpdate(
      { _id: bus._id, driver: req.user._id, direction: { $ne: 'return' }, currentStopIndex: stops.length - 1 },
      { $set: { direction: 'return', currentStopIndex: 0 } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ message: 'Return trip has already started.' });

    const etaInfo = await calculateNextStopAndETA(updated);
    await updated.save();
    const payload = {
      busId: updated._id,
      latitude: updated.currentLocation.latitude,
      longitude: updated.currentLocation.longitude,
      lastLocationUpdate: updated.lastLocationUpdate,
      status: updated.status,
      ...etaInfo,
    };
    req.app.get('io').to(`bus:${updated._id}`).emit('locationUpdate', payload);
    res.status(200).json({ ...updated.toObject(), ...etaInfo });
  } catch {
    res.status(500).json({ message: 'Server error starting return trip' });
  }
};

// @route   POST /api/buses
const createBus = async (req, res) => {
  try {
    const bus = await createFleetBus(req.body);
    res.status(201).json(bus);
  } catch (error) {
    sendApiError(res, error, 'Server error creating bus', 'A bus with this bus number already exists.');
  }
};

// @route   GET /api/buses
const getBuses = async (req, res) => {
  try {
    const filter = {};
    if (req.query.route) filter.route = req.query.route;

    const buses = await Bus.find(filter)
      .select('-recentSpeeds')
      .populate('route', 'routeName')
      .lean();

    res.set?.('Cache-Control', 'no-store');
    res.status(200).json(buses.map(publicBus));
  } catch {
    res.status(500).json({ message: 'Server error fetching buses' });
  }
};

// @route   GET /api/buses/:id
const getBusById = async (req, res) => {
  try {
    const bus = await Bus.findById(req.params.id)
      .populate('route', 'routeName');

    if (!bus) {
      return res.status(404).json({ message: 'Bus not found' });
    }
    res.set('Cache-Control', 'no-store');
    res.status(200).json(publicBus(bus));
  } catch {
    res.status(500).json({ message: 'Server error fetching bus' });
  }
};

// @route   GET /api/buses/:id/eta
// @desc    Get this bus's next stop and estimated time of arrival
// @access  Public
const getBusETA = async (req, res) => {
  try {
    const bus = await Bus.findById(req.params.id);
    if (!bus) {
      return res.status(404).json({ message: 'Bus not found' });
    }

    const result = await calculateNextStopAndETA(bus, { advance: false });
    res.status(200).json({ ...result, lastLocationUpdate: bus.lastLocationUpdate });
  } catch {
    res.status(500).json({ message: 'Server error calculating ETA' });
  }
};

// @route   PATCH /api/buses/:id/location
// @desc    Update a bus's live GPS location (called by the driver app).
//          Optionally accepts `speed` in km/h, as sent by the HTML5
//          Geolocation API on the driver's device.
// @access  Private (driver)
const updateBusLocation = async (req, res) => {
  const trace = req.gpsTrace;
  const measured = (stage,work) => trace ? trace.measure(stage,work) : work();
  trace?.mark("controller_enter");
  try {
    // Capture once: transaction retries must not turn an old fix into a newer one.
    const fix = parseGpsFix(req.body);
    trace?.mark("validation_complete");
    const { bus, etaInfo } = await measured("transaction_total", () => runInTransaction(async (session) => {
      trace?.attempt();
      const driver = await measured('driver_query', () => User.findOne({ _id: req.user._id, role: 'driver' }).select('assignedBus').session(session).lean());
      const bus = await measured('bus_query', () => Bus.findById(req.params.id).session(session));
      if (!bus) throw new ApiError(404, 'Bus not found');
      if (!driver || !sameId(driver.assignedBus, bus._id) || !sameId(bus.driver, driver._id)) {
        throw new ApiError(403, 'Forbidden: this bus is not assigned to you.');
      }
      const shift = await measured('shift_query', () => Shift.findOne({ driver: driver._id, bus: bus._id, status: 'active' }).session(session));
      if (!shift) throw new ApiError(403, 'Start an active shift before updating location.');
      if (fix.timestamp < shift.startedAt.getTime() ||
          (bus.lastLocationUpdate && fix.timestamp <= bus.lastLocationUpdate.getTime())) {
        throw new ApiError(422, 'This GPS fix predates the active shift or a location already accepted.');
      }
      const previous = { latitude: bus.currentLocation.latitude, longitude: bus.currentLocation.longitude,
        time: bus.lastLocationUpdate?.getTime(), accuracy: bus.fixAccuracy };
      bus.fixAccuracy = req.body.accuracy ?? null;
      bus.currentLocation = { latitude: fix.latitude, longitude: fix.longitude };
      bus.lastLocationUpdate = new Date(fix.timestamp);
      bus.status = 'active';
      if (fix.speed != null) bus.recentSpeeds = [...bus.recentSpeeds, fix.speed].slice(-5);
      bus.speed = fix.speed ?? null;
      bus.heading = fix.heading ?? null;
      let etaInfo = await measured('route_progress_eta', () => calculateNextStopAndETA(bus, { session, previous }));
      if (etaInfo.terminalReached && bus.direction !== 'return') {
        bus.direction = 'return'; bus.currentStopIndex = 0;
        shift.direction = 'return'; await shift.save({ session });
        etaInfo = await calculateNextStopAndETA(bus, { session });
      }
      // The bus write conflicts with shift end and reassignment. A retry rechecks
      // authorization, the shift and capture order against the committed state.
      await measured("mongo_save", () => bus.save({ session }));
      return { bus, etaInfo };
    }));
    trace?.mark("committed");
    const diagnostic = trace ? { _gpsTrace: trace.payload() } : {};
    trace?.mark('socket_emit_start');
    req.app.get('io').to('bus:' + bus._id).emit('locationUpdate', {
      ...diagnostic,
      busId: bus._id,
      latitude: bus.currentLocation.latitude,
      longitude: bus.currentLocation.longitude,
      lastLocationUpdate: bus.lastLocationUpdate,
      status: bus.status,
      speed: bus.speed, heading: bus.heading,
      ...etaInfo,
    });
    trace?.mark("socket_emit_complete");
    res.status(200).json({ ...bus.toObject(), ...etaInfo, ...diagnostic });
  } catch (error) {
    sendApiError(res, error, 'Server error updating bus location');
  }
};

// @route   PUT /api/buses/:id
const updateBus = async (req, res) => {
  try {
    const bus = await updateFleetBus(req.params.id, req.body);
    res.status(200).json(bus);
  } catch (error) {
    sendApiError(res, error, 'Server error updating bus', 'A bus with this bus number already exists.');
  }
};

// @route   DELETE /api/buses/:id
const deleteBus = async (req, res) => {
  try {
    await deleteFleetBus(req.params.id);
    res.status(200).json({ message: 'Bus deleted' });
  } catch (error) {
    sendApiError(res, error, 'Server error deleting bus');
  }
};

module.exports = {
  adminFleet,
  calculateNextStopAndETA,
  createBus,
  getBuses,
  getBusById,
  getBusETA,
  updateBusLocation,
  startReturnTrip,
  updateBus,
  deleteBus,
};


