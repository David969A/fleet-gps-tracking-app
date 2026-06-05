const earthRadiusMeters = 6371000;

function toRadians(value) {
  return (value * Math.PI) / 180;
}

export function distanceMeters(first, second) {
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;

  return 2 * earthRadiusMeters * Math.asin(Math.sqrt(haversine));
}

export function isInsideGeofence(point, geofence) {
  return (
    distanceMeters(point, {
      latitude: geofence.centerLatitude,
      longitude: geofence.centerLongitude
    }) <= geofence.radiusMeters
  );
}

