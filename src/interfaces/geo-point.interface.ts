export type LocalityType = "city" | "town" | "village" | "rural";

export interface GeoJSONPoint {
  type: "Point";
  coordinates: [longitude: number, latitude: number];
}
