const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Shift = require('../models/Shift');
const { getStopsForRoutes } = require('./routeStopService');
async function overviewData() {
  const [statuses, totalRoutes, activeShifts] = await Promise.all([
    Bus.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Route.countDocuments({ isActive: true }), Shift.countDocuments({ status: 'active' }),
  ]);
  const buses = { total: 0, active: 0, idle: 0, maintenance: 0 };
  for (const item of statuses) { buses.total += item.count; if (Object.hasOwn(buses, item._id)) buses[item._id] = item.count; }
  return { buses, routes: { total: totalRoutes }, activeShifts };
}
async function sectionResult(read) {
  try { return { status: 'ready', data: await read() }; }
  catch { return { status: 'error', message: 'This dashboard section is unavailable. Please retry.' }; }
}
async function dashboardData(section = 'all') {
  const tasks = {};
  if (section === 'all' || section === 'overview') tasks.overview = sectionResult(overviewData);
  if (section === 'all' || section === 'transit') {
    const routes = Route.find({ isActive: true }).select('routeName routeNumber startPoint endPoint geometry').sort({ createdAt: -1 }).lean().exec();
    tasks.buses = sectionResult(() => Bus.find({}).select('busNumber driver route speed heading currentLocation lastLocationUpdate status direction').populate('route', 'routeName').populate('driver', 'name').lean().exec());
    tasks.routes = sectionResult(() => routes);
    tasks.stops = sectionResult(async () => getStopsForRoutes((await routes).map(route => route._id)));
  }
  return Object.fromEntries(await Promise.all(Object.entries(tasks).map(async ([key,result]) => [key,await result])));
}
module.exports = { overviewData, dashboardData };
