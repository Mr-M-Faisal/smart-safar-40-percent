// Display safeguards only; the server remains the source of ETA and stop data.
export const DRIVER_LOCATION_MAX_AGE_MS = 30000;
export const DRIVER_MAX_NEXT_STOP_MINUTES = 120;
export function driverDisplay({ bus, eta, shiftActive, gpsStatus = {}, errors = {}, now = Date.now() }) {
  const updatedAt = new Date(bus?.lastLocationUpdate || "").getTime();
  const age = now - updatedAt;
  const fresh = Number.isFinite(age) && age >= 0 && age <= DRIVER_LOCATION_MAX_AGE_MS;
  const available = shiftActive && fresh && gpsStatus.state === "sharing";
  const labels = {
    starting: "Finding your location", weak: "Weak GPS Signal",
    "permission-denied": "Location Permission Required", unavailable: "Location Services Unavailable",
    offline: "Offline", server: "Server Connection Failed", database: "Database Unavailable",
    "access-ended": "Tracking access ended", rejected: "Position rejected", stopped: "GPS Off",
  };
  const gps = !shiftActive ? "GPS Off" : available ? "GPS Connected" : labels[gpsStatus.state] || "Weak GPS Signal";
  const gpsTone = !shiftActive || gpsStatus.state === "stopped" ? "muted" : available ? "success"
    : ["permission-denied", "access-ended", "unavailable", "server", "database", "offline"].includes(gpsStatus.state) ? "danger" : "warning";
  const minutes = eta?.etaMinutes;
  const validEta = typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 0 && minutes <= DRIVER_MAX_NEXT_STOP_MINUTES;
  const nextStop = errors.eta ? null : eta?.nextStop?.stopName;
  return {
    gps, gpsTone,
    currentLocation: !errors.eta && eta?.currentStop?.stopName || "Not reported",
    nextStop: nextStop || "Not available",
    arrival: !shiftActive || errors.eta || !nextStop ? "Not available"
      : !available || !validEta ? "Not available"
      : minutes <= 1 ? "Arriving" : Math.round(minutes) + " min",
  };
}
