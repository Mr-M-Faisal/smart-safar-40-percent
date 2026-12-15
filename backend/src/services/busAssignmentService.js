const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Shift = require('../models/Shift');
const User = require('../models/User');
const { ApiError } = require('../utils/apiError');
const { assertObjectId, requireObjectBody } = require('../utils/accountValidation');
const { runInTransaction } = require('./transactionService');

const BUS_FIELDS = ['busNumber', 'route', 'driver'];

function busUpdates(body) {
  requireObjectBody(body);
  if (Object.keys(body).some((key) => !BUS_FIELDS.includes(key))) {
    throw new ApiError(400, 'Only editable bus fields can be provided.');
  }
  return body;
}

async function setDriver(bus, driverId, session) {
  let driver = null;
  if (driverId !== null) {
    assertObjectId(driverId, 'Driver ID');
    driver = await User.findById(driverId).select('_id role assignedBus').session(session);
    if (!driver) throw new ApiError(404, 'Driver not found.');
    if (driver.role !== 'driver') throw new ApiError(400, 'The selected user is not a driver.');
    if (driver.assignedBus && !driver.assignedBus.equals(bus._id)) {
      throw new ApiError(409, 'This driver is already assigned to another bus. Unassign that bus first.');
    }
    // Also detect legacy fleet links where assignedBus was never synchronized.
    const otherBus = await Bus.findOne({ driver: driver._id, _id: { $ne: bus._id } }).select('_id').session(session);
    if (otherBus) throw new ApiError(409, 'This driver is already referenced by another bus. Unassign that bus first.');
  }

  // Clear the previous profile and any legacy claims to this bus, preserving
  // profiles that point elsewhere. Never clear another valid bus assignment.
  const previousProfiles = { assignedBus: bus._id };
  if (driver) previousProfiles._id = { $ne: driver._id };
  await User.updateMany(previousProfiles, { $set: { assignedBus: null } }, { session });
  if (driver) {
    // This write also serializes concurrent assignments of the same driver.
    await User.updateOne({ _id: driver._id, role: 'driver' }, { $set: { assignedBus: bus._id } }, { session });
  }
  bus.driver = driver ? driver._id : null;
  // Force a bus write even for a repeated assignment so concurrent requests
  // on the same bus participate in MongoDB's write-conflict detection.
  bus.markModified('driver');
}

async function createFleetBus(body) {
  const values = busUpdates(body);
  const { busNumber, route, driver } = values;
  if (typeof busNumber !== 'string' || !busNumber.trim() || !route) throw new ApiError(400, 'busNumber and route are required');
  assertObjectId(route, 'Route ID');
  return runInTransaction(async (session) => {
    if (!await Route.exists({ _id: route, isActive: true }).session(session)) throw new ApiError(400, 'Select an active route.');
    const bus = new Bus({ busNumber: busNumber.trim(), route });
    await setDriver(bus, driver === undefined || driver === '' ? null : driver, session);
    await bus.save({ session });
    return bus;
  });
}

async function updateFleetBus(id, body) {
  assertObjectId(id, 'Bus ID');
  const updates = busUpdates(body);
  return runInTransaction(async (session) => {
    const bus = await Bus.findById(id).session(session);
    if (!bus) throw new ApiError(404, 'Bus not found.');
    const { driver, ...fields } = updates;
    if (fields.route !== undefined) {
      assertObjectId(fields.route, 'Route ID');
      if (!await Route.exists({ _id: fields.route, isActive: true }).session(session)) throw new ApiError(400, 'Select an active route.');
    }
    if ((Object.hasOwn(updates, 'driver') || Object.hasOwn(fields, 'route')) && await Shift.exists({ bus: bus._id, status: 'active' }).session(session)) throw new ApiError(409, 'End the active shift before changing assignments.');
    bus.set(fields);
    if (Object.hasOwn(updates, 'driver')) await setDriver(bus, driver === '' ? null : driver, session);
    await bus.save({ session });
    return bus;
  });
}
async function deleteFleetBus(id) {
  assertObjectId(id, 'Bus ID');
  return runInTransaction(async (session) => {
    const bus = await Bus.findById(id).select('_id').session(session);
    if (!bus) throw new ApiError(404, 'Bus not found.');
    if (await Shift.exists({ bus: bus._id, status: 'active' }).session(session)) throw new ApiError(409, 'End the active shift before deleting the bus.');
    await User.updateMany({ assignedBus: bus._id }, { $set: { assignedBus: null } }, { session });
    await Bus.deleteOne({ _id: bus._id }, { session });
  });
}

async function removeDriver(id) {
  assertObjectId(id, 'Driver ID');
  return runInTransaction(async (session) => {
    const driver = await User.findOne({ _id: id, role: 'driver' }).select('_id').session(session);
    if (!driver) throw new ApiError(404, 'Driver not found.');
    if (await Shift.exists({ driver: driver._id, status: 'active' }).session(session)) throw new ApiError(409, 'End the active shift before deleting the driver.');
    const buses = await Bus.find({ driver: driver._id }).select('_id').session(session);
    if (buses.length) {
      await User.updateMany({ assignedBus: { $in: buses.map((bus) => bus._id) } }, { $set: { assignedBus: null } }, { session });
    }
    await Bus.updateMany({ driver: driver._id }, { $set: { driver: null } }, { session });
    await User.deleteOne({ _id: driver._id, role: 'driver' }, { session });
  });
}

module.exports = { createFleetBus, updateFleetBus, deleteFleetBus, removeDriver };

