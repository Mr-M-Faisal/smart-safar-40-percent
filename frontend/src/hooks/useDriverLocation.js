"use client";
import { useEffect, useState } from "react";
import { usableDriverFix } from "../lib/transit/driverGps";
import { gpsTraceId, gpsNow, gpsMark } from "../lib/transit/gpsDiagnostics";
import { busService } from "../services/busService";

export const GPS_INTERVAL_MS = 5000;
const options = { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 };
const delay = failures => Math.min(60000, GPS_INTERVAL_MS * 2 ** Math.min(failures, 4));
const stopped = { state: "stopped" };
const starting = { state: "starting" };

export function useDriverLocation({ bus, shiftId, startedAt, enabled, onUpdate, onStatusChange }) {
  const [attempt, setAttempt] = useState(0);
  const [gps, setGps] = useState(() => enabled ? starting : stopped);
  useEffect(() => {
    if (!enabled || !bus?._id) return;
    let active = true, ready = false, blocked = false, watcher = null, generation = 0;
    let pending = null, busy = false, controller, dispatchTimer, revision = 0, expiry;
    let retryAt = 0, failures = 0, uploadFailures = 0, uploadAt = 0;
    let lastSubmitted = (Date.parse(startedAt) || 1) - 1, lastCallback = 0, confirmed = 0, accuracy;
    let state = "starting";
    function report(next, error = "") {
      if (!active) return;
      window.clearTimeout(expiry);
      if (next === "sharing") {
        expiry = window.setTimeout(() => report("weak"), Math.max(1, confirmed + options.timeout - Date.now()));
      }
      state = next;
      setGps({ state, error, accuracy });
      onStatusChange(state, error);
    }
    function clearWatch() {
      generation++;
      if (watcher !== null) navigator.geolocation.clearWatch(watcher);
      watcher = null;
    }
    function suspend() {
      clearWatch();
      revision++;
      pending = null;
      retryAt = 0;
      window.clearTimeout(dispatchTimer);
      controller?.abort();
    }
    function offline() {
      if (!active || blocked) return;
      suspend();
      uploadAt = 0;
      uploadFailures = 0;
      report("offline");
    }
    function rejectPosition({ code }) {
      if (code === 1) {
        suspend();
        blocked = true;
        report("permission-denied", "Enable location in browser settings, then retry.");
        return;
      }
      // A provider can signal POSITION_UNAVAILABLE immediately before a valid
      // callback on the same watch. Keep it alive through the backoff window.
      if (retryAt) return;
      if (code === 3) clearWatch();
      retryAt = Date.now() + delay(failures++);
      report(code === 3 ? "weak" : "unavailable", "Retrying automatically.");
    }
    function startWatch() {
      if (!active || !ready || blocked || watcher !== null || !navigator.onLine || document.visibilityState === "hidden") return;
      retryAt = 0;
      lastCallback = Date.now();
      const token = ++generation;
      if (state !== "sharing" || Date.now() - confirmed >= options.timeout) report("starting");
      try {
        const id = navigator.geolocation.watchPosition(
          fix => token === generation && acceptPosition(fix),
          error => token === generation && rejectPosition(error), options);
        if (token === generation) watcher = id;
        else navigator.geolocation.clearWatch(id);
      } catch (error) {
        rejectPosition({ code: error.name === "SecurityError" ? 1 : 2 });
      }
    }

    async function drain() {
      if (!pending || busy || !active || blocked || !navigator.onLine) return;
      // Schedule against the last dispatch, independent of watcher start time.
      window.clearTimeout(dispatchTimer);
      const remaining = uploadAt - Date.now();
      if (remaining > 0) {
        dispatchTimer = window.setTimeout(drain, remaining);
        return;
      }
      const item = pending;
      pending = null;
      const { coords, timestamp, traceId, receivedAt } = item;
      if (!usableDriverFix(item) || timestamp <= lastSubmitted) return;
      busy = true;
      lastSubmitted = timestamp;
      uploadAt = Date.now() + GPS_INTERVAL_MS;
      controller = new AbortController();
      const startedAt = gpsNow();
      gpsMark(traceId, "upload_start", { slotWaitMs: startedAt - receivedAt, fixAgeMs: Date.now() - timestamp });
      try {
        const updated = await busService.updateLocation(bus._id, {
          ...(traceId ? { gpsTraceId: traceId } : {}),
          latitude: coords.latitude, longitude: coords.longitude, timestamp, accuracy: coords.accuracy,
          ...(Number.isFinite(coords.heading) && coords.heading >= 0 && coords.heading < 360 ? { heading: coords.heading } : {}),
          ...(Number.isFinite(coords.speed) && coords.speed >= 0 && coords.speed <= 40 ? { speed: coords.speed * 3.6 } : {}),
        }, { signal: controller.signal });
        gpsMark(traceId, "http_response", { durationMs: gpsNow() - startedAt, serverElapsedMs: updated?._gpsTrace?.serverElapsedMs });
        if (!active || controller.signal.aborted || blocked || !navigator.onLine) return;
        uploadFailures = 0;
        onUpdate(updated);
        confirmed = timestamp;
        if (item.revision === revision) report(usableDriverFix(item) && Date.now() - timestamp < options.timeout ? "sharing" : "weak");
      } catch (error) {
        const status = error.response?.status;
        gpsMark(traceId, "http_error", { durationMs: gpsNow() - startedAt, status });
        if (!active || controller.signal.aborted || blocked) return;
        if ([401, 403, 404].includes(status)) {
          blocked = true;
          suspend();
          report("access-ended", status === 401 ? "Sign in again." : "Check your shift and bus assignment.");
        } else if (!navigator.onLine) offline();
        else if (status === 422 || status === 400) {
          report("rejected", "Waiting for a newer valid position.");
        } else {
          uploadAt = Date.now() + delay(uploadFailures++);
          report(error.response?.data?.code === "DATABASE_UNAVAILABLE" ? "database" : "server", "Upload paused. Retrying automatically.");
        }
      } finally {
        busy = false;
        if (pending) void drain();
      }
    }
    function acceptPosition({ coords, timestamp }) {
      const traceId = gpsTraceId(), receivedAt = gpsNow();
      gpsMark(traceId, "gps_callback", { fixAgeMs: Date.now() - timestamp, callbackIntervalMs: Date.now() - lastCallback,
        accuracyMetres: coords?.accuracy, hidden: document.visibilityState === "hidden" ? 1 : 0 });
      if (timestamp <= Math.max(lastSubmitted, pending?.timestamp || 0)) return;
      lastCallback = Date.now();
      accuracy = Number.isFinite(coords?.accuracy) && coords.accuracy >= 0 ? Math.round(coords.accuracy) : undefined;
      if (!usableDriverFix({ coords, timestamp })) {
        revision++;
        report("weak");
        return;
      }
      retryAt = 0;
      failures = 0;
      if (!navigator.onLine) return offline();
      if (state !== "sharing" && state !== "server" && state !== "database") report("starting");
      if (pending) gpsMark(pending.traceId, "pending_fix_replaced");
      pending = { coords, timestamp, traceId, receivedAt, revision };
      return drain();
    }
    function recover() {
      if (!active || blocked || !navigator.onLine || document.visibilityState === "hidden") return;
      if (retryAt && Date.now() >= retryAt) clearWatch();
      if (watcher !== null && Date.now() - lastCallback >= (state === "starting" ? options.timeout : 20000)) clearWatch();
      if (watcher === null && Date.now() >= retryAt) startWatch();
      if (state === "sharing" && Date.now() - confirmed >= options.timeout) report("weak");
    }
    queueMicrotask(async () => {
      if (!active) return;
      if (!window.isSecureContext || !navigator.geolocation) {
        blocked = true;
        report("unavailable", "Use HTTPS and a browser with location support.");
        return;
      }
      if (navigator.permissions?.query) {
        try {
          const permission = await navigator.permissions.query({ name: "geolocation" });
          if (!active) return;
          if (permission.state === "denied") return rejectPosition({ code: 1 });
        } catch {
          // Browsers without a geolocation permission descriptor report denial via the watch.
        }
      }
      if (!active) return;
      ready = true;
      if (!navigator.onLine) offline();
      else startWatch();
    });
    const cadence = window.setInterval(() => {
      if (!active || blocked || !navigator.onLine) return;
      if (state === "sharing" && Date.now() - confirmed >= options.timeout) report("weak");
      if (document.visibilityState === "hidden") return;
      if (retryAt && Date.now() >= retryAt) clearWatch();
      if (watcher === null) {
        if (Date.now() >= retryAt) startWatch();
      } else if (Date.now() - lastCallback >= options.timeout) {
        rejectPosition({ code: 3 });
      } else if (state === "sharing" && Date.now() - lastCallback >= 20000) {
        // Stationary devices may suppress callbacks. Refresh before expiry, never overlap requests.
        clearWatch();
        startWatch();
      }
    }, GPS_INTERVAL_MS);
    window.addEventListener("offline", offline);
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    return () => {
      active = false;
      suspend();
      window.clearTimeout(expiry);
      window.clearInterval(cadence);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
    };
  }, [enabled, attempt, bus?._id, shiftId, startedAt, onUpdate, onStatusChange]);
  return { gps: enabled ? gps : stopped, retryLocation: () => setAttempt(value => value + 1) };
}
