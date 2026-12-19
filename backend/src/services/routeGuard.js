const Route = require('../models/Route');
const { ApiError } = require('../utils/apiError');

// A real write makes concurrent retirement, shift starts and stop edits
// conflict on the same route. A transaction retry reads the new state.
async function lockActiveRoute(id, session) {
  const route = await Route.findOneAndUpdate({ _id: id, isActive: true },
    { $inc: { __v: 1 } }, { session, timestamps: false }).select('_id');
  if (!route) {
    if (!await Route.exists({ _id: id }).session(session)) throw new ApiError(404, 'Route not found.');
    throw new ApiError(409, 'The route is inactive.');
  }
}
module.exports = { lockActiveRoute };
