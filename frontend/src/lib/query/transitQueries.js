import { QueryClient } from "@tanstack/react-query";
import api from "../api/axios";
import { API_PATHS } from "../../config/api";

import { reconcileBus } from "../transit/liveTelemetry";

let browserClient;
export function getQueryClient() {
  const create = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60000, gcTime: 30 * 60000, refetchOnWindowFocus: false, refetchOnReconnect: false, networkMode: "always" }, mutations: { retry: false } } });
  if (typeof window === "undefined") return create();
  return browserClient ||= create();
}
const publicKinds = new Set(["routes", "geometry", "route", "stops", "busMetadata"]);
export function isPublicQuery(query) { return Array.isArray(query?.queryKey) && query.queryKey[0] === "transit" && publicKinds.has(query.queryKey[1]); }
export async function restoreQueries() {}
export async function persistQueries() {}
function options(kind, id, url, params, staleTime = 60000) {
  return { queryKey: ["transit", kind, id], staleTime, queryFn: async ({ signal }) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("An internet connection is required.");
    const client = getQueryClient();
    const key = ["transit", kind, id];
    const initial = client.getQueryData(key);
    const data = (await api.get(url, { params, signal })).data;
    const current = client.getQueryData(key);
    if (kind === "eta" && current !== initial) return current ?? data;
    if (kind === "bus" && current !== initial) return reconcileBus(current, data);
    if (kind === "buses" && current !== initial && Array.isArray(current)) {
      const known = new Map(current.map(bus => [bus._id, bus]));
      return data.map(bus => reconcileBus(known.get(bus._id), bus));
    }
    return data;
  } };
}
export const transitQueries = {
  routes: (params = {}) => options("routes", params, API_PATHS.routes, params),
  geometry: () => options("geometry", "all", API_PATHS.routes, { includeGeometry: true }, 15 * 60000),
  route: (id) => options("route", String(id), API_PATHS.routes + "/" + id, undefined, 15 * 60000),
  stops: (id) => options("stops", String(id), API_PATHS.stops + "/route/" + id),
  buses: (params = {}) => options("buses", params, API_PATHS.buses, params, 15000),
  busMetadata: (id) => ({ queryKey: ["transit", "busMetadata", String(id)], queryFn: () => null, staleTime: Infinity }),
  bus: (id) => options("bus", String(id), API_PATHS.buses + "/" + id, undefined, 10000),
  eta: (id) => options("eta", String(id), API_PATHS.buses + "/" + id + "/eta", undefined, 10000),
};
export async function readQuery(options) {
  await restoreQueries();
  const client = getQueryClient();
  return client.fetchQuery(options);
}
export async function invalidateTransit(kinds) {
  await restoreQueries();
  const client = getQueryClient();
  const predicate = (query) => query.queryKey[0] === "transit" && kinds.includes(query.queryKey[1]);
  await client.cancelQueries({ predicate });
  await client.invalidateQueries({ predicate, refetchType: "none" });
  await persistQueries();
  await client.refetchQueries({ predicate, type: "active" });
}
