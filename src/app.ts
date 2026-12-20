import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { requestLogger } from "./middlewares/request-logger.js";
import authRouter from "./modules/auth/auth.route.js";
import healthRouter from "./modules/health/health.route.js";
import shopRouter from "./modules/shop/shop.route.js";
import productRouter from "./modules/product/product.route.js";

const app = express();

const corsOrigin =
  env.CORS_ORIGIN === "*" ? "*" : env.CORS_ORIGIN.split(",").map((origin) => origin.trim());

app.use(requestLogger);
app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/shops", shopRouter);
app.use("/api/products", productRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
