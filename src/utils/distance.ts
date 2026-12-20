import type { GeoJSONPoint } from "../interfaces/geo-point.interface.js";

const EARTH_RADIUS_KM = 6371.0088;

export const distanceBetweenPointsKm = (
  from: GeoJSONPoint,
  to: GeoJSONPoint,
): number => {
  const [fromLongitude, fromLatitude] = from.coordinates;
  const [toLongitude, toLatitude] = to.coordinates;
  const radians = (degrees: number): number => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(toLatitude - fromLatitude);
  const longitudeDelta = radians(toLongitude - fromLongitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLatitude)) *
      Math.cos(radians(toLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(haversine));
};
