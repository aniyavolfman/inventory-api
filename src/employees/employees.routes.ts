import express, { Router } from "express";
import { requireAdministrator } from "../auth/require-administrator.js";
import type { Database } from "../db/database.js";
import { parseStringFields } from "../request-body.js";
import {
  changeEmployee,
  type EmployeeChanges,
  LastAdministratorError,
} from "./change-employee.js";
import {
  createEmployee,
  EmployeeDataError,
  listEmployees,
  UsernameTakenError,
} from "./employees.js";
import { setEmployeePassword } from "./set-password.js";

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

  router.patch(
    "/employees/:id",
    requireAdministrator,
    express.json(),
    (req, res) => {
      const changes = parseChanges(req.body);
      if (!changes) {
        res.status(400).json({
          error:
            "Expected at least one of fullName and role, both strings, and active, a boolean, and no other fields",
        });
        return;
      }
      const id = parseId(req.params.id);
      try {
        const employee =
          id === undefined ? undefined : changeEmployee(db, id, changes);
        if (!employee) {
          res.status(404).json({ error: "Employee not found" });
          return;
        }
        res.json(employee);
      } catch (error) {
        if (!(error instanceof EmployeeDataError)) {
          throw error;
        }
        const status = error instanceof LastAdministratorError ? 409 : 400;
        res.status(status).json({ error: error.message });
      }
    },
  );

  router.put(
    "/employees/:id/password",
    requireAdministrator,
    express.json(),
    async (req, res) => {
      const data = parseStringFields(req.body, ["password"]);
      if (!data) {
        res.status(400).json({
          error: "Expected only password, a non-empty string",
        });
        return;
      }
      const id = parseId(req.params.id);
      try {
        const found =
          id !== undefined &&
          (await setEmployeePassword(db, id, data.password));
        if (!found) {
          res.status(404).json({ error: "Employee not found" });
          return;
        }
      } catch (error) {
        if (!(error instanceof EmployeeDataError)) {
          throw error;
        }
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(204).end();
    },
  );

  return router;
}

/** Returns the body if it has at least one known field and no others. */
function parseChanges(body: unknown): EmployeeChanges | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const types = new Map([
    ["fullName", "string"],
    ["role", "string"],
    ["active", "boolean"],
  ]);
  const fields = Object.entries(body);
  const isValid =
    fields.length > 0 &&
    fields.every(([field, value]) => typeof value === types.get(field));
  return isValid ? body : undefined;
}

/** Returns undefined if the value cannot be the id of an Employee. */
function parseId(value: string | string[]): number | undefined {
  return typeof value === "string" && /^[1-9]\d*$/.test(value)
    ? Number(value)
    : undefined;
}
