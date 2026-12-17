"use client";
import { Button } from "../common/Button";

export function DriverLocationControl({ bus, enabled, gps, retryLocation }) {
  const retry = enabled && ["weak", "permission-denied", "unavailable"].includes(gps.state);
  const time = Date.parse(bus?.lastLocationUpdate || "");
  return (
    <section className="mt-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--muted)]" aria-label="Live location controls">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {!enabled ? "Start a shift to share location." : <>
            {Number.isFinite(gps.accuracy) && <span>Accuracy &plusmn;{gps.accuracy} m</span>}
            {Number.isFinite(time) && <span>{gps.state === "sharing" ? "Updated" : "Stale position"} {new Date(time).toLocaleTimeString()}</span>}
            {!Number.isFinite(time) && gps.accuracy == null && !gps.error && "Waiting for the first fix"}
          </>}
        </div>
        {retry && <Button type="button" variant="secondary" className="min-h-11" onClick={retryLocation}>Retry GPS</Button>}
      </div>
      {enabled && gps.error && <p className="mt-1 break-words">{gps.error}</p>}
    </section>
  );
}
