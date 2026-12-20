export const LIVE_LOCATION_MAX_AGE_MS = 30000;
export function hasFreshTelemetry(bus, now = Date.now()) {
  const time = Date.parse(bus?.lastLocationUpdate || "");
  const position = bus?.position || [bus?.currentLocation?.latitude ?? bus?.latitude, bus?.currentLocation?.longitude ?? bus?.longitude];
  return bus?.status === "active" && !bus.isSaved && !bus.isOfflineCache &&
    Number.isFinite(position[0]) && Math.abs(position[0]) <= 90 &&
    Number.isFinite(position[1]) && Math.abs(position[1]) <= 180 &&
    Number.isFinite(time) && time <= now && now - time < LIVE_LOCATION_MAX_AGE_MS;
}
export function mergeTelemetry(bus, update) {
  if (!update) return bus;
  const before = Date.parse(bus?.lastLocationUpdate || ""), after = Date.parse(update.lastLocationUpdate || "");
  // Shift-end events carry the same last GPS timestamp; never reject an equal-time idle event.
  if (Number.isFinite(before) && after === before && bus.status === "idle" && update.status === "active") return bus;
  if (Number.isFinite(before) && Number.isFinite(after) && after < before) return bus;
  const location = Object.hasOwn(update, "latitude") || Object.hasOwn(update, "currentLocation");
  if (location && !Number.isFinite(after) && update.status !== "idle") return bus;
  if (Number.isFinite(after) && after > Date.now() && update.status !== "idle") return bus;
  const merged = { ...bus, ...update };
  if (!Object.hasOwn(update, "etaMinutes") &&
      (after > before || update.status === "idle" || (update.direction && update.direction !== bus?.direction) || Object.hasOwn(update, "nextStop"))) {
    delete merged.etaMinutes;
    delete merged.eta;
  }
  return merged;
}
export function liveEtaLabel(minutes) {
  return typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 0 || minutes > 120
    ? null : minutes <= 1 ? "Arriving" : Math.round(minutes) + " min";
}

// The shared tick schedules renders. New fixes can arrive between ticks.
export function telemetryNow(tick) {
  return tick ? Date.now() : 0;
}

export function reconcileBus(current, incoming) {
  if (!current || !incoming) return incoming;
  if (incoming.isOfflineCache || incoming.isSaved) return current;
  if (current.isOfflineCache || current.isSaved) return incoming;
  if (mergeTelemetry(current, incoming) === current) return current;
  if (incoming.status === "active" && current.status === "active" &&
      current.lastLocationUpdate && incoming.lastLocationUpdate === current.lastLocationUpdate &&
      current.direction === incoming.direction && !Object.hasOwn(incoming, "etaMinutes")) {
    return { ...current, ...incoming };
  }
  return incoming;
}

export function matchingEta(bus, estimate) {
  if (!bus || bus.status !== "active" || bus.isOfflineCache || bus.isSaved) return null;
  const value = Object.hasOwn(bus, "etaMinutes") ? bus : estimate;
  if (!value || !bus.lastLocationUpdate || value.lastLocationUpdate !== bus.lastLocationUpdate ||
      (value.direction && bus.direction && value.direction !== bus.direction)) return null;
  return value;
}
