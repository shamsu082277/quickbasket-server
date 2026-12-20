import type { RequestHandler } from "express";
import mongoose from "mongoose";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { HealthStatus } from "./health.interface.js";

export const getHealth: RequestHandler = (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  const response: ApiResponse<HealthStatus> = {
    status: databaseConnected ? "success" : "error",
    message: databaseConnected ? "Service is healthy" : "Database is unavailable",
    data: {
      database: databaseConnected ? "connected" : "disconnected",
      timestamp: new Date().toISOString(),
    },
  };

  res.status(databaseConnected ? 200 : 503).json(response);
};
