const { overviewData } = require('../services/dashboardService');
const Shift = require('../models/Shift');

// @route   GET /api/admin/overview
// @desc    High-level fleet snapshot for the dashboard home screen
// @access  Private (admin)
const getFleetOverview = async (req, res) => {
  try {
    res.status(200).json(await overviewData());
  } catch (err) {
    res.status(500).json({ message: 'Server error fetching fleet overview', error: err.message });
  }
};

const getShifts = async (req, res) => {
  try {
    const shifts = await Shift.find({})
      .populate('driver', 'name email phone')
      .populate('bus', 'busNumber status direction')
      .populate('route', 'routeName startPoint endPoint')
      .sort({ startedAt: -1 });
    res.status(200).json(shifts);
  } catch (err) {
    res.status(500).json({ message: 'Server error fetching shifts' });
  }
};

module.exports = {
  getFleetOverview,
  getShifts,
};
