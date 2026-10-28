// Opt-in development diagnostics. Never record coordinates, identities or tokens.
export const gpsDiagnosticsEnabled = () => process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_GPS_DIAGNOSTICS === "1";
export const gpsNow = () => typeof performance === "undefined" ? 0 : performance.now();
export const gpsTraceId = () => gpsDiagnosticsEnabled() ? crypto.randomUUID() : undefined;
export function gpsMark(id, stage, metrics = {}) {
 if (!gpsDiagnosticsEnabled() || !id || typeof window === "undefined") return;
 const allowed = ["fixAgeMs","callbackIntervalMs","accuracyMetres","hidden","slotWaitMs","durationMs","serverElapsedMs","status","sinceReceiptMs"];
 const record = { id, stage, monoMs: gpsNow(), ...Object.fromEntries(Object.entries(metrics).filter(([key,value])=>allowed.includes(key) && typeof value==="number" && Number.isFinite(value))) };
 const records = window.__SMART_SAFAR_GPS_TRACE__ ||= [];
 records.push(record); if (records.length > 500) records.shift();
 console.debug("[gps-latency]", record);
}
export function receivedGpsUpdate(update) {
 if (!gpsDiagnosticsEnabled() || !update?._gpsTrace?.id) return update;
 const receivedMono = gpsNow();
 gpsMark(update._gpsTrace.id, "socket_receive", { serverElapsedMs: update._gpsTrace.serverElapsedMs });
 return { ...update, _gpsTrace: { id: update._gpsTrace.id, receivedMono } };
}
export function traceMarkerPosition(marker, position, trace) {
 if (!gpsDiagnosticsEnabled() || !trace?.id || !marker) return () => {};
 const check = stage => {
  const actual = marker.getLatLng();
  if (actual.lat !== position[0] || actual.lng !== position[1]) return;
  gpsMark(trace.id, stage, { sinceReceiptMs: gpsNow() - trace.receivedMono });
 };
 check("leaflet_position");
 const frame = requestAnimationFrame(() => check("leaflet_frame_opportunity"));
 return () => cancelAnimationFrame(frame);
}
