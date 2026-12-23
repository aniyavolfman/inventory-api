import express, { Router } from "express";
import type { Database } from "../db/database.js";
import { parseStringFields } from "../request-body.js";
import {
  createMaterial,
  listMaterials,
  MaterialDataError,
  SkuTakenError,
} from "./materials.js";

export function materialsRoutes(db: Database) {
  const router = Router();

  router.get("/materials", (_req, res) => {
    res.json(listMaterials(db));
  });

  router.post("/materials", express.json(), (req, res) => {
    const data = parseStringFields(req.body, ["sku", "name", "unit"]);
    if (!data) {
      res.status(400).json({
        error: "Expected only sku, name and unit, all non-empty strings",
      });
      return;
    }
    try {
      res.status(201).json(createMaterial(db, data));
    } catch (error) {
      if (!(error instanceof MaterialDataError)) {
        throw error;
      }
      const status = error instanceof SkuTakenError ? 409 : 400;
      res.status(status).json({ error: error.message });
    }
  });

  return router;
}
