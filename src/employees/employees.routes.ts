import express, { Router } from "express";
import { requireAdministrator } from "../auth/require-administrator.js";
import type { Database } from "../db/database.js";
import { parseStringFields } from "../request-body.js";
import {
  createEmployee,
  EmployeeDataError,
  listEmployees,
  UsernameTakenError,
} from "./employees.js";

export function employeesRoutes(db: Database) {
  const router = Router();

  router.get("/employees", requireAdministrator, (_req, res) => {
    res.json(listEmployees(db));
  });

  router.post(
    "/employees",
    requireAdministrator,
    express.json(),
    async (req, res) => {
      const data = parseStringFields(req.body, [
        "username",
        "fullName",
        "role",
        "password",
      ]);
      if (!data) {
        res.status(400).json({
          error:
            "Expected only username, fullName, role and password, all non-empty strings",
        });
        return;
      }
      try {
        res.status(201).json(await createEmployee(db, data));
      } catch (error) {
        if (!(error instanceof EmployeeDataError)) {
          throw error;
        }
        const status = error instanceof UsernameTakenError ? 409 : 400;
        res.status(status).json({ error: error.message });
      }
    },
  );

  return router;
}
