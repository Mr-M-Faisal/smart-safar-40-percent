const mongoose = require('mongoose');
const Stop = require('../models/Stop');
const Route = require('../models/Route');
const RouteStop = require('../models/RouteStop');
const {
  cleanText,
  findOrCreatePhysicalStop, stopIdentity,
  getStopsForRoute,
  getStopsForRoutes,
  publicRouteStop,
} = require('../services/routeStopService');
const { queueRouteGeometryRefresh } = require('../services/routeGeometryService');

const { ApiError, sendApiError } = require('../utils/apiError');
const { runInTransaction } = require('../services/transactionService');
const { lockActiveRoute } = require('../services/routeGuard');

function numeric(value, limit) {
  if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) value = Number(value);
  if (!Number.isFinite(value) || Math.abs(value) > limit) throw new ApiError(400, 'Invalid coordinates or stop order.');
  return value;
}
function identifier(value) {
  if (!mongoose.isObjectIdOrHexString(value)) throw new ApiError(400, 'Invalid route or assignment ID.');
  return String(value);
}

async function saveAssignment(req, session, editing) {
  const body = req.body || {};
  let source, assignment;
  if (editing) {
    source = await Stop.findById(req.params.id).select('+route +stopOrder').session(session);
    if (!source) throw new ApiError(404, 'Stop not found.');
    const filter = { stop: source._id };
    if (body.routeStopId !== undefined) filter._id = identifier(body.routeStopId);
    else if (body.originalRoute || body.route) filter.route = identifier(body.originalRoute || body.route);
    const matches = await RouteStop.find(filter).limit(2).session(session);
    if (matches.length > 1) throw new ApiError(400, 'Select a route assignment.');
    assignment = matches[0];
    if (!assignment && source.route && !filter._id && (!filter.route || filter.route === String(source.route))) {
      assignment = new RouteStop({ route: source.route, stop: source._id, stopOrder: source.stopOrder });
    }
    if (!assignment) throw new ApiError(404, 'Route stop assignment not found.');
  }
  const read = key => Object.hasOwn(body, key) ? body[key] : source?.[key];
  const route = identifier(Object.hasOwn(body,'route') ? body.route : assignment?.route);
  const order = numeric(Object.hasOwn(body,'stopOrder') ? body.stopOrder : assignment?.stopOrder, Number.MAX_SAFE_INTEGER);
  if (!Number.isInteger(order) || order < 1 || typeof read('stopName') !== 'string' || !cleanText(read('stopName'))) {
    throw new ApiError(400, 'A stop name and positive integer order are required.');
  }
  const data = { stopName: read('stopName'), latitude: numeric(read('latitude'),90),
    longitude: numeric(read('longitude'),180), location: read('location') || '' };
  const routes = [...new Set([route, String(assignment?.route || route)])].sort();
  for (const id of routes) await lockActiveRoute(id, session);
  const other = assignment ? { _id: { $ne: assignment._id } } : {};
  const legacy = source ? { _id: { $ne: source._id } } : {};
  if (await RouteStop.exists({ route, stopOrder: order, ...other }).session(session) ||
      await Stop.exists({ route, stopOrder: order, ...legacy }).session(session)) {
    throw new ApiError(409, 'This order is already occupied on the selected route.');
  }
  const identityKey = stopIdentity(data);
  let stop = await Stop.findOne({ identityKey }).session(session);
  if (!stop && source && !await RouteStop.exists({ stop: source._id, ...other }).session(session)) {
    Object.assign(source, data, { identityKey });
    stop = await source.save({ session });
  }
  if (!stop) stop = await findOrCreatePhysicalStop(data, { session });
  if (await RouteStop.exists({ route, stop: stop._id, ...other }).session(session)) {
    throw new ApiError(409, 'This physical stop is already assigned to the selected route.');
  }
  // Serialize reuse against deletion of the final assignment on another route.
  await Stop.updateOne({ _id: stop._id }, { $inc: { __v: 1 } }, { session, timestamps: false });
  assignment ||= new RouteStop();
  Object.assign(assignment, { route, stop: stop._id, stopOrder: order });
  await assignment.save({ session });
  if (source?.route && routes.includes(String(source.route))) {
    await Stop.updateOne({ _id: source._id }, { $unset: { route: 1, stopOrder: 1 } }, { session });
  }
  if (source && !stop._id.equals(source._id) && !await RouteStop.exists({ stop: source._id }).session(session)) {
    await Stop.deleteOne({ _id: source._id, route: { $exists: false } }, { session });
  }
  return { routes, result: publicRouteStop({ ...assignment.toObject(), stop }) };
}
async function saveStop(req, res, editing) {
  try {
    const { routes, result } = await runInTransaction(session => saveAssignment(req, session, editing));
    for (const id of routes) queueRouteGeometryRefresh(id);
    res.status(editing ? 200 : 201).json(result);
  } catch (error) { sendApiError(res, error, 'Unable to save stop.'); }
}
const createStop = (req,res) => saveStop(req,res,false);
const updateStop = (req,res) => saveStop(req,res,true);

// @route   GET /api/stops/route/:routeId
const getStopsByRoute = async (req, res) => {
  try {
    res.status(200).json(await getStopsForRoute(req.params.routeId));
  } catch {
    res.status(500).json({ message: 'Server error fetching stops' });
  }
};

// @route   GET /api/stops/:id
const getStopById = async (req, res) => {
  try {
    const stop = await Stop.findById(req.params.id);
    if (!stop) return res.status(404).json({ message: 'Stop not found' });
    const assignments = await RouteStop.find({ stop: stop._id }).sort({ stopOrder: 1 }).populate('route', 'routeName');
    res.status(200).json({ ...stop.toObject(), routes: assignments.map((item) => ({ route: item.route, stopOrder: item.stopOrder, routeStopId: item._id })) });
  } catch {
    res.status(500).json({ message: 'Server error fetching stop' });
  }
};


async function deleteStop(req, res) {
  try {
    const filter = { stop: req.params.id };
    if (req.query.routeStopId) filter._id = identifier(req.query.routeStopId);
    else filter.route = identifier(req.query.route);
    const result = await runInTransaction(async session => {
      const assignment = await RouteStop.findOneAndDelete(filter, { session });
      if (!assignment) throw new ApiError(404, 'Route stop assignment not found.');
      await lockActiveRoute(assignment.route, session);
      await Stop.updateOne({ _id: filter.stop }, { $inc: { __v: 1 } }, { session, timestamps: false });
      const used = await RouteStop.exists({ stop: filter.stop }).session(session);
      if (!used) await Stop.deleteOne({ _id: filter.stop }, { session });
      return { route: assignment.route, physicalStopDeleted: !used };
    });
    queueRouteGeometryRefresh(result.route);
    res.json({ message: 'Stop removed from route', physicalStopDeleted: result.physicalStopDeleted });
  } catch (error) { sendApiError(res, error, 'Unable to delete stop.'); }
}

async function getGroupedStops(req, res) {
  res.set('Cache-Control', 'private, no-store');
  try {
    const routes = await Route.find({ isActive: true }).select('routeName startPoint endPoint').sort({ createdAt: -1 }).lean();
    const stops = await getStopsForRoutes(routes.map((route) => route._id));
    const grouped = new Map(routes.map((route) => [String(route._id), { route, stops: [] }]));
    for (const stop of stops) grouped.get(String(stop.route))?.stops.push(stop);
    res.json([...grouped.values()]);
  } catch { res.status(500).json({ message: 'Unable to load route stops.' }); }
}

module.exports = { getGroupedStops, createStop, getStopsByRoute, getStopById, updateStop, deleteStop };
