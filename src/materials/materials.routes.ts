import express, { type RequestHandler, Router } from "express";
import { currentEmployee } from "../auth/authenticate.js";
import type { Database } from "../db/database.js";
import { parseId } from "../path-id.js";
import { parseStringFields } from "../request-body.js";
import {
  changeMaterial,
  type MaterialChanges,
  UnitChangeError,
} from "./change-material.js";
import {
  createMaterial,
  listMaterials,
  MaterialDataError,
  SkuTakenError,
} from "./materials.js";
import {
  InsufficientStockError,
  listMovements,
  MovementDataError,
  type NewMovement,
  recordReceipt,
  recordWithdrawal,
} from "./movements.js";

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

  router.patch("/materials/:id", express.json(), (req, res) => {
    const changes = parseChanges(req.body);
    if (!changes) {
      res.status(400).json({
        error:
          "Expected at least one of sku, name and unit, all strings, and no other fields",
      });
      return;
    }
    const id = parseId(req.params.id);
    try {
      const material =
        id === undefined ? undefined : changeMaterial(db, id, changes);
      if (!material) {
        res.status(404).json({ error: "Material not found" });
        return;
      }
      res.json(material);
    } catch (error) {
      if (!(error instanceof MaterialDataError)) {
        throw error;
      }
      const isConflict =
        error instanceof SkuTakenError || error instanceof UnitChangeError;
      const status = isConflict ? 409 : 400;
      res.status(status).json({ error: error.message });
    }
  });

  router.post(
    "/materials/:id/receipts",
    express.json(),
    movementHandler(db, recordReceipt),
  );

  router.post(
    "/materials/:id/withdrawals",
    express.json(),
    movementHandler(db, recordWithdrawal),
  );

  router.get("/materials/:id/movements", (req, res) => {
    const id = parseId(req.params.id);
    const history = id === undefined ? undefined : listMovements(db, id);
    if (!history) {
      res.status(404).json({ error: "Material not found" });
      return;
    }
    res.json(history);
  });

  return router;
}

/** Returns the body if it has at least one known field and no others. */
function parseChanges(body: unknown): MaterialChanges | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const knownFields = ["sku", "name", "unit"];
  const fields = Object.entries(body);
  const isValid =
    fields.length > 0 &&
    fields.every(
      ([field, value]) =>
        knownFields.includes(field) && typeof value === "string",
    );
  return isValid ? body : undefined;
}

/** Handles a request to record a Movement with the given function. */
function movementHandler(
  db: Database,
  record: typeof recordReceipt,
): RequestHandler<{ id: string }> {
  return (req, res) => {
    const data = parseNewMovement(req.body);
    if (!data) {
      res.status(400).json({
        error:
          "Expected only quantity, a number, and optionally comment, a string",
      });
      return;
    }
    const id = parseId(req.params.id);
    try {
      const movement =
        id === undefined
          ? undefined
          : record(db, id, currentEmployee(res).id, data);
      if (!movement) {
        res.status(404).json({ error: "Material not found" });
        return;
      }
      res.status(201).json(movement);
    } catch (error) {
      if (!(error instanceof MovementDataError)) {
        throw error;
      }
      const status = error instanceof InsufficientStockError ? 409 : 400;
      res.status(status).json({ error: error.message });
    }
  };
}

/** Returns the body if it has a quantity, maybe a comment, and nothing else. */
function parseNewMovement(body: unknown): NewMovement | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { quantity, comment, ...unknownFields } = body as Record<
    string,
    unknown
  >;
  const isValid =
    typeof quantity === "number" &&
    (comment === undefined || typeof comment === "string") &&
    Object.keys(unknownFields).length === 0;
  return isValid ? { quantity, comment } : undefined;
}
