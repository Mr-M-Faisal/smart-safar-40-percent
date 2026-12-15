"use client";
import { useEffect, useState } from "react";
import { usableDriverFix } from "../lib/transit/driverGps";
import { gpsTraceId, gpsNow, gpsMark } from "../lib/transit/gpsDiagnostics";
import { busService } from "../services/busService";

const stoppedState = { state: "stopped", status: "Start your shift to share location", error: "" };
const startingState = { state: "starting", status: "GPS Starting", error: "" };
export const GPS_INTERVAL_MS = 5000;

export function useDriverLocation({ bus, enabled, onUpdate, onStatusChange }) {
 const [attempt, setAttempt] = useState(0);
 const [gps, setGps] = useState(() => enabled ? startingState : stoppedState);
 useEffect(() => {
  if (!enabled || !bus?._id) return;
  let active = true;
  const report = next => { if (active) { setGps(next); onStatusChange(next.state, next.error); } };
  queueMicrotask(() => { if (active) report(startingState); });
  if (!window.isSecureContext || !navigator.geolocation) {
   queueMicrotask(() => report({state:"error",status:"Location unavailable",error:"Location is unavailable. Open the secure Smart Safar site in your browser."}));
   return () => { active = false; };
  }
  let busy = false, pending = null, lastSubmitted = 0, signalRevision = 0, lastUploadAt = 0;
  let freshRequest = false;
  let permissionDenied = false, accessEnded = false, previousCallback = null;
  const controller = new AbortController();

  // A bounded latest-fix slot, never a FIFO or a retry of a failed position.
  async function drain() {
   if (busy || (lastUploadAt && Date.now() - lastUploadAt < GPS_INTERVAL_MS)) return;
   busy = true;
   try {
    while (pending && active && navigator.onLine && !permissionDenied && !accessEnded && (!lastUploadAt || Date.now() - lastUploadAt >= GPS_INTERVAL_MS)) {
     const item = pending; pending = null;
     const { coords, timestamp, traceId, receivedAt, revision } = item;
     if (!usableDriverFix(item) || timestamp <= lastSubmitted) {
      gpsMark(traceId,"pending_fix_expired_or_old"); continue;
     }
     lastSubmitted = timestamp;
     lastUploadAt = Date.now();
     const startedAt = gpsNow();
     gpsMark(traceId,"upload_start",{slotWaitMs:startedAt-receivedAt,fixAgeMs:Date.now()-timestamp});
     setGps(current => ({...current,status:"Sending location..."}));
     try {
      const updated = await busService.updateLocation(bus._id, {
       ...(traceId ? {gpsTraceId:traceId} : {}),
       latitude:coords.latitude, longitude:coords.longitude, timestamp, accuracy:coords.accuracy,
       ...(Number.isFinite(coords.heading) && coords.heading >= 0 && coords.heading < 360 ? {heading:coords.heading} : {}),
       ...(Number.isFinite(coords.speed) && coords.speed >= 0 && coords.speed <= 40 ? {speed:coords.speed*3.6} : {}),
      }, {signal:controller.signal});
      gpsMark(traceId,"http_response",{durationMs:gpsNow()-startedAt,serverElapsedMs:updated?._gpsTrace?.serverElapsedMs});
      if (active && !permissionDenied && navigator.onLine && revision === signalRevision) {
       onUpdate(updated); report({state:"sharing",status:"GPS On",error:""});
      }
     } catch (error) {
      gpsMark(traceId,"http_error",{durationMs:gpsNow()-startedAt,status:error.response?.status});
      if (active) {
       accessEnded = [401,403,404,409].includes(error.response?.status);
       if (accessEnded || (!permissionDenied && revision === signalRevision)) {
        report({state:accessEnded?"access-ended":"error",status:"GPS Weak",error:getLocationRequestError(error)});
       }
      }
     }
    }
   } finally {
    busy = false;
    if (!active || !navigator.onLine || permissionDenied || accessEnded) pending = null;
   }
  }
  const acceptPosition = ({coords,timestamp}) => {
   if (!active || permissionDenied || accessEnded) return;
   const traceId = gpsTraceId(), receivedAt = gpsNow();
   gpsMark(traceId,"gps_callback",{fixAgeMs:Date.now()-timestamp,callbackIntervalMs:previousCallback==null?0:receivedAt-previousCallback,accuracyMetres:coords.accuracy,hidden:document.visibilityState==="hidden"?1:0});
   previousCallback = receivedAt;
   if (!usableDriverFix({coords,timestamp})) {
    gpsMark(traceId,"fix_rejected_quality"); signalRevision++;
    report({state:"weak",status:"GPS signal weak",error:"Move to an open area and try again."}); return;
   }
   if (timestamp <= Math.max(lastSubmitted,pending?.timestamp || 0)) { gpsMark(traceId,"fix_rejected_order"); return; }
   if (!navigator.onLine) { report({state:"error",status:"Check your internet",error:""}); return; }
   if (pending) gpsMark(pending.traceId,"pending_fix_replaced");
   pending = {coords,timestamp,traceId,receivedAt,revision:signalRevision};
   if (busy) gpsMark(traceId,"waiting_for_upload_slot");
   return drain();
  };
  const rejectPosition = error => {
   if (!active) return;
   signalRevision++;
   permissionDenied = error.code === 1;
   if (permissionDenied) pending = null;
   report({state:permissionDenied?"permission-denied":"error",status:permissionDenied?"Permission Denied":"GPS Weak",
    error:permissionDenied?"Allow location in your browser settings, then try again.":error.code===3?"Finding your location timed out. Try again with a clear GPS signal.":"Your device cannot determine its location. Check GPS settings and try again."});
  };
  const options = {enableHighAccuracy:true,maximumAge:0,timeout:20000};
  const watcher = navigator.geolocation.watchPosition(acceptPosition, rejectPosition, options);
  // Upload the newest usable fix on the documented five-second cadence.
  // If watchPosition is quiet, request a fresh fix; never redate an old position.
  const cadence = window.setInterval(() => {
   if (!active || permissionDenied || accessEnded || !navigator.onLine) return;
   if (pending) { drain(); return; }
   if (!freshRequest) {
    freshRequest = true;
    navigator.geolocation.getCurrentPosition(position => { freshRequest = false; acceptPosition(position); }, error => { freshRequest = false; rejectPosition(error); }, options);
   }
  }, GPS_INTERVAL_MS);
  const recover = () => { if (active && navigator.onLine && !permissionDenied && !accessEnded && document.visibilityState !== "hidden") setAttempt(value=>value+1); };
  const offline = () => { signalRevision++; pending=null; if (!permissionDenied && !accessEnded) report({state:"error",status:"Check your internet",error:""}); };
  window.addEventListener("offline",offline); window.addEventListener("online",recover); document.addEventListener("visibilitychange",recover);
  return () => {
   window.removeEventListener("offline",offline); window.removeEventListener("online",recover); document.removeEventListener("visibilitychange",recover);
   active=false; pending=null; window.clearInterval(cadence); controller.abort(); navigator.geolocation.clearWatch(watcher);
  };
 }, [enabled,attempt,bus?._id,onUpdate,onStatusChange]);
 function retryLocation() { setGps(startingState); onStatusChange("starting",""); setAttempt(value=>value+1); }
 return {gps:enabled?gps:stoppedState,retryLocation};
}
function getLocationRequestError(error) {
 if (!error.response) return "Unable to send your location. Check your connection and try again.";
 if (error.response.status===401) return "Your session has expired. Sign in again.";
 if (error.response.status===403) return "You no longer have permission to update this bus. Refresh your dashboard.";
 if (error.response.status===404) return "This bus is no longer available. Refresh your dashboard.";
 if (error.response.status===422) return "An older GPS fix was ignored. Waiting for a fresh location.";
 if (error.response.status===409) return "An active shift is required to share location.";
 return "Unable to send your location. Please try again.";
}
