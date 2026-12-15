"use client";

import { createPortal } from "react-dom";

import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import { Button } from "../../common/Button";
import { routeService } from "../../../services/routeService";

export function AddRouteModal({ isOpen, onClose, onCreated }) {
  const [routeNumber, setRouteNumber] = useState("");
  const [routeName, setRouteName] = useState("");
  const [startPoint, setStartPoint] = useState("");
  const [endPoint, setEndPoint] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setRouteNumber("");
      setRouteName("");
      setStartPoint("");
      setEndPoint("");
      setDescription("");
      setError("");
    });
    return () => { active = false; };
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const name = routeName.trim();
    const start = startPoint.trim();
    const end = endPoint.trim();

    if (!name) { setError("Route name is required."); return; }
    if (!start) { setError("Starting point is required."); return; }
    if (!end) { setError("Destination is required."); return; }

    setSubmitting(true);
    try {
      const newRoute = await routeService.create({
        routeNumber: routeNumber.trim(),
        routeName: name,
        startPoint: start,
        endPoint: end,
        description: description.trim(),
      });
      onCreated(newRoute);
      onClose();
    } catch (err) {
      console.error("Failed to create route", err);
      setError(err.response?.data?.message || "Failed to create route. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-route-modal-title"
    >
      <div className="w-full max-w-md max-h-[calc(100dvh_-_2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border)] bg-white p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-ink)]">
              <MapPin size={18} />
            </span>
            <div>
              <h2 id="add-route-modal-title" className="text-lg font-bold text-[var(--foreground)]">
                Add Transit Route
              </h2>
              <p className="text-xs text-[var(--muted)]">Create a new route in the network</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--primary-soft)] hover:text-[var(--foreground)]"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#f4cccc] bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div><label htmlFor="route-number" className="block text-xs font-semibold text-[var(--foreground)] mb-1.5">Route Number</label><input id="route-number" value={routeNumber} onChange={event => setRouteNumber(event.target.value)} className="field-input text-sm" placeholder="e.g. FSD-01" /></div>
          <div>
            <label htmlFor="add-route-name" className="block text-xs font-semibold text-[var(--foreground)] mb-1.5">
              Route Name <span aria-hidden="true" className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="add-route-name"
              type="text"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              className="field-input text-sm"
              placeholder="e.g. Route 5 — City Center"
              required
            />
          </div>

          <div>
            <label htmlFor="add-route-start" className="block text-xs font-semibold text-[var(--foreground)] mb-1.5">
              Starting Point <span aria-hidden="true" className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="add-route-start"
              type="text"
              value={startPoint}
              onChange={(e) => setStartPoint(e.target.value)}
              className="field-input text-sm"
              placeholder="e.g. Ghanta Ghar"
              required
            />
          </div>

          <div>
            <label htmlFor="add-route-end" className="block text-xs font-semibold text-[var(--foreground)] mb-1.5">
              Destination <span aria-hidden="true" className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="add-route-end"
              type="text"
              value={endPoint}
              onChange={(e) => setEndPoint(e.target.value)}
              className="field-input text-sm"
              placeholder="e.g. Millat Chowk"
              required
            />
          </div>

          <div>
            <label htmlFor="add-route-desc" className="block text-xs font-semibold text-[var(--foreground)] mb-1.5">
              Description <span className="text-[var(--muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="add-route-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="field-input text-sm min-h-[72px] resize-none"
              placeholder="Brief route description or notes..."
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating..." : "Create Route"}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
