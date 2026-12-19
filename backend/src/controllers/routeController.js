const Route = require('../models/Route');
const Shift = require('../models/Shift');
const { ApiError, sendApiError } = require('../utils/apiError');
const { runInTransaction } = require('../services/transactionService');

function fields(body, create = false) {
  const values = {};
  for (const key of ['routeName','startPoint','endPoint','routeNumber','description']) {
    const required = ['routeName','startPoint','endPoint'].includes(key);
    if (!Object.hasOwn(body || {}, key) && !(create && required)) continue;
    if (typeof body?.[key] !== 'string' || (required && !body[key].trim())) throw new ApiError(400, 'Provide valid route details.');
    values[key] = body[key].trim();
  }
  if (!create && Object.hasOwn(body || {}, 'isActive')) {
    if (typeof body.isActive !== 'boolean') throw new ApiError(400, 'Invalid route status.');
    values.isActive = body.isActive;
  }
  if (!Object.keys(values).length) throw new ApiError(400, 'Provide route details.');
  return values;
}

async function createRoute(req, res) {
  try { res.status(201).json(await Route.create(fields(req.body, true))); }
  catch (error) { sendApiError(res, error, 'Unable to create route.'); }
}
const getRoutes = async (req, res) => {
  try {
    // Only map consumers opt into stored outbound/return road coordinates.
    const routes = await Route.find({ isActive: true })
      .select(req.query.includeGeometry === 'true' ? '' : '-geometry')
      .sort({ createdAt: -1 }).lean();
    res.status(200).json(routes);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
};

const getRouteById = async (req, res) => {
  try {
    const route = await Route.findById(req.params.id);
    if (!route) {
      return res.status(404).json({ message: "Route not found" });
    }
    res.status(200).json(route);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
};


async function changeRoute(req, res, retire) {
  try {
    const values = retire ? { isActive: false } : fields(req.body);
    const route = await runInTransaction(async session => {
      const updated = await Route.findByIdAndUpdate(req.params.id, { $set: values }, { session, new: true, runValidators: true });
      if (!updated) throw new ApiError(404, 'Route not found.');
      if (values.isActive === false && await Shift.exists({ route: updated._id, status: 'active' }).session(session)) {
        throw new ApiError(409, 'End active shifts before deactivating this route.');
      }
      return updated;
    });
    res.json(retire ? { message: 'Route deleted successfully' } : route);
  } catch (error) { sendApiError(res, error, 'Unable to update route.'); }
}
const updateRoute = (req, res) => changeRoute(req, res, false);
const deleteRoute = (req, res) => changeRoute(req, res, true);

module.exports = {
  createRoute,
  getRoutes,
  getRouteById,
  updateRoute,
  deleteRoute,
};
