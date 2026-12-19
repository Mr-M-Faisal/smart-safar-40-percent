export function getTransitId(item) {
  return item?._id || item?.id || item?.busId;
}

export function getRouteId(route) {
  return route?._id || route?.id || route;
}

const text = value => typeof value === "string" && value.trim() ? value.trim() : null;
export function stopFields(stop, fallbackId) {
  const raw = text(stop);
  const idOnly = raw && /^[a-f0-9]{24}$/i.test(raw);
  return {
    nextStop: idOnly ? null : raw || text(stop?.stopName) || text(stop?.name),
    nextStopId: text(stop?._id) || text(stop?.id) || (idOnly ? raw : text(fallbackId)),
  };
}

export function getRouteName(route) {
  return text(route?.routeName) || text(route?.name) || "Transit route";
}

export function getBusPosition(bus) {
  if (Array.isArray(bus.position)) return bus.position;
  if (Number.isFinite(bus.latitude) && Number.isFinite(bus.longitude)) return [bus.latitude, bus.longitude];
  if (bus.currentLocation?.latitude != null && bus.currentLocation?.longitude != null) {
    return [bus.currentLocation.latitude, bus.currentLocation.longitude];
  }
  return null;
}

export function getEtaLabel(eta) {
  if (!eta || eta.etaMinutes == null) return null;
  return eta.etaMinutes <= 1 ? "Arriving" : `${Math.round(eta.etaMinutes)} min`;
}

export function normalizeBus(bus, eta, routeMap = {}) {
  const route = { ...routeMap[getRouteId(bus.route)], ...(typeof bus.route === "object" && bus.route ? bus.route : {}) };
  const direction = eta?.direction === "return" || bus.direction === "return" ? "return" : "outbound";
  const origin = direction === "return" ? route?.endPoint : route?.startPoint;
  const destination = direction === "return" ? route?.startPoint : route?.endPoint;
  return {
    ...bus,
    id: getTransitId(bus),
    number: text(bus.busNumber) || text(bus.number) || "Transit bus",
    routeId: route._id || route.id || getRouteId(bus.route),
    route: getRouteName(route),
    routeName: getRouteName(route),
    routeStart: route?.startPoint,
    routeEnd: route?.endPoint,
    direction,
    directionLabel: origin && destination ? `${origin} → ${destination}` : null,
    status: bus.status || "Status unavailable",
    eta: getEtaLabel(eta || bus) || text(bus.eta),
    ...(eta && Object.hasOwn(eta, "nextStop") ? stopFields(eta.nextStop) : stopFields(bus.nextStop, bus.nextStopId)),
    position: getBusPosition(bus),
  };
}
