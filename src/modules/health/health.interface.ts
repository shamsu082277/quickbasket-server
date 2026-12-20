export interface HealthStatus {
  database: "connected" | "disconnected";
  timestamp: string;
}
