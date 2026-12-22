import type { RequestHandler } from "express";
import { currentEmployee } from "./authenticate.js";

/**
 * Lets a request pass only from an Administrator. Add it to each
 * Administrator-only endpoint. Works only behind `authenticate`.
 */
export const requireAdministrator: RequestHandler = (_req, res, next) => {
  if (currentEmployee(res).role !== "administrator") {
    res.status(403).json({ error: "Administrator role required" });
    return;
  }
  next();
};
