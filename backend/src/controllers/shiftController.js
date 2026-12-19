const { startDriverShift, endDriverShift } = require('../services/shiftService');
const { sendApiError } = require('../utils/apiError');

const startShift = async (req, res) => {
  try {
    const shift = await startDriverShift(req.user._id);
    req.app.get('io').emit('shiftsChanged');
    res.status(201).json({ message: 'Shift started successfully', shift });
  } catch (error) {
    sendApiError(res, error, 'Server error starting shift');
  }
};

const endShift = async (req, res) => {
  try {
    const shift = await endDriverShift(req.user._id);
    const bus = shift.bus;
    const io = req.app.get('io');
    io.emit('shiftsChanged');
    io.to(`bus:${bus._id}`).emit('locationUpdate', {
      busId: bus._id,
      latitude: bus.currentLocation?.latitude ?? null,
      longitude: bus.currentLocation?.longitude ?? null,
      lastLocationUpdate: bus.lastLocationUpdate,
      status: bus.status,
      direction: bus.direction,
    });
    res.status(200).json({ message: 'Shift ended successfully', shift });
  } catch (error) {
    sendApiError(res, error, 'Server error ending shift');
  }
};

module.exports = { startShift, endShift };
