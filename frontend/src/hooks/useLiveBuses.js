"use client";

import { useEffect, useState } from "react";
import { subscribeToSocketEvent } from "../lib/socket/socket";

import { gpsMark, receivedGpsUpdate } from "../lib/transit/gpsDiagnostics";
import { mergeTelemetry } from "../lib/transit/liveTelemetry";

const LIVE_EVENTS = ["locationUpdate", "busLocation", "busUpdate", "etaUpdate"];

export function useLiveBuses(initialBuses = []) {
  const [buses, setBuses] = useState(initialBuses);

  useEffect(() => {
    const cleanups = LIVE_EVENTS.map((event) => subscribeToSocketEvent(event, (incoming) => {
      const update = receivedGpsUpdate(incoming);
      if (!update?.id && !update?._id && !update?.busId) return;
      gpsMark(update._gpsTrace?.id, "react_state_scheduled");
      setBuses((current) => {
        gpsMark(update._gpsTrace?.id, "react_state_evaluated");
        const id = update.id || update._id || update.busId;
        const existing = current.findIndex((bus) => (bus.id || bus._id || bus.busId) === id);
        if (existing < 0) return mergeTelemetry(null, update) ? [...current, update] : current;
        return current.map((bus, index) => {
          if (index !== existing) return bus;
          const merged = mergeTelemetry(bus, update);
          if (merged === bus) gpsMark(update._gpsTrace?.id, "stale_event_rejected");
          return merged;
        });
      });
    }));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  return buses;
}
