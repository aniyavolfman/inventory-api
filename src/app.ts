import express from "express";
import { loginRoutes, logoutRoutes, meRoutes } from "./auth/auth.routes.js";
import { authenticate } from "./auth/authenticate.js";
import type { Database } from "./db/database.js";
import { employeesRoutes } from "./employees/employees.routes.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { healthRoutes } from "./health/health.routes.js";
import { materialsRoutes } from "./materials/materials.routes.js";

export function createApp(db: Database) {
  const app = express();

  // Public routes
  app.use(healthRoutes(db));
  app.use(loginRoutes(db));

  // Everything below requires a Session. Add new routes here.
  app.use(authenticate(db));
  app.use(logoutRoutes(db));
  app.use(meRoutes(db));
  app.use(employeesRoutes(db));
  app.use(materialsRoutes(db));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
