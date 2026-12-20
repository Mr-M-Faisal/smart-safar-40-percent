"use client";
import { useEffect, useSyncExternalStore } from "react";
import { telemetryNow, LIVE_LOCATION_MAX_AGE_MS } from "../lib/transit/liveTelemetry";
// One lightweight expiry clock shared by all visible telemetry consumers.
const listeners = new Set();
let now = 0, timer;
function subscribe(listener) {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => { now = Date.now(); listeners.forEach(notify => notify()); }, 1000);
  }
  return () => { listeners.delete(listener); if (!listeners.size) { clearInterval(timer); timer = null; } };
}
const snapshot = () => now;
const serverSnapshot = () => 0;
export function useTelemetryNow(records) {
  const tick = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const current = telemetryNow(tick);
  const list = Array.isArray(records) ? records : [records];
  let deadline = Infinity;
  for (const record of list) {
    const end = Date.parse(record?.lastLocationUpdate || "") + LIVE_LOCATION_MAX_AGE_MS;
    if (end > current && end <= current + LIVE_LOCATION_MAX_AGE_MS) deadline = Math.min(deadline, end);
  }
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const timeout = setTimeout(() => {
      now = Date.now();
      listeners.forEach(notify => notify());
    }, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timeout);
  }, [deadline]);
  return current;
}
