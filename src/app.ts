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
import addressRouter from "./modules/address/address.route.js";
import cartRouter from "./modules/cart/cart.route.js";
import orderRouter from "./modules/order/order.route.js";
import paymentRouter from "./modules/payment/payment.route.js";
import analyticsRouter from "./modules/analytics/analytics.route.js";
import assistantRouter from "./modules/assistant/assistant.route.js";
import categoryRouter from "./modules/category/category.route.js";
import { stripeWebhookController } from "./modules/payment/payment.controller.js";

const app = express();

const corsOrigin =
  env.CORS_ORIGIN === "*" ? "*" : env.CORS_ORIGIN.split(",").map((origin) => origin.trim());

app.use(requestLogger);
app.use(cors({ origin: corsOrigin }));
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" }),
  stripeWebhookController,
);
app.post("/api/auth/register", express.json({ limit: "1mb" }));
app.use(express.json());

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
app.use("/api/shops", shopRouter);
app.use("/api/products", productRouter);
app.use("/api/addresses", addressRouter);
app.use("/api/cart", cartRouter);
app.use("/api/orders", orderRouter);
app.use("/api/payments", paymentRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/assistant", assistantRouter);
app.use("/api/categories", categoryRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
