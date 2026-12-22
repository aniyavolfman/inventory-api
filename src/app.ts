import express from "express";
import type { Database } from "./db/database.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { healthRoutes } from "./health/health.routes.js";

export function createApp(db: Database) {
  const app = express();

  app.use(healthRoutes(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
