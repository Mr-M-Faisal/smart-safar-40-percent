const jwt = require('jsonwebtoken');
const User = require('../models/User');

const { sendApiError } = require('../utils/apiError');

const protect = async (req, res, next) => {
  let token;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token provided' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
  }
  try {
    // Avoid an auth lookup buffering beyond the driver's upload timeout during a known outage.
    if (req.method === 'PATCH' && req.route?.path === '/:id/location' && User.db.readyState === 0) {
      return res.status(503).json({ code: 'DATABASE_UNAVAILABLE', message: 'Database temporarily unavailable.' });
    }
    // Read current authorization on every request; never cache roles/assignments.
    const lookup = () => User.findById(decoded.id).select('_id role assignedBus').lean();
    req.user = req.gpsTrace ? await req.gpsTrace.measure('auth_lookup', lookup) : await lookup();

    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized, user no longer exists' });
    }

    next();
  } catch (err) {
    return sendApiError(res, err, 'Unable to check authorization.');
  }
};

const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden: insufficient permissions for this action' });
    }
    next();
  };
};

module.exports = { protect, authorize };