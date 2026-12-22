import { eq } from "drizzle-orm";
import express, { Router } from "express";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";
import { employeeColumns } from "../employees/employees.js";
import { currentEmployee } from "./authenticate.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  createSession,
  SESSION_COOKIE,
  SESSION_LIFETIME_MS,
} from "./sessions.js";

export function loginRoutes(db: Database) {
  const router = Router();

  router.post("/login", express.json(), async (req, res) => {
    const credentials = parseCredentials(req.body);
    if (!credentials) {
      res.status(400).json({
        error: "Expected only username and password, both non-empty strings",
      });
      return;
    }
    const { username, password } = credentials;
    const found = db
      .select({ ...employeeColumns, passwordHash: employees.passwordHash })
      .from(employees)
      .where(eq(employees.username, username.toLowerCase()))
      .get();
    if (!found) {
      // Costs the same as a wrong password, so that the response time does not
      // reveal whether the username exists.
      await hashPassword(password);
    }
    if (!found || !(await verifyPassword(password, found.passwordHash))) {
      res.status(401).json({ error: "Invalid username or password" });
      return;
    }

    const { passwordHash: _, ...employee } = found;
    res.cookie(SESSION_COOKIE, createSession(db, employee.id), {
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_LIFETIME_MS,
    });
    res.json(employee);
  });

  return router;
}

export function meRoutes() {
  const router = Router();

  router.get("/me", (_req, res) => {
    res.json(currentEmployee(res));
  });

  return router;
}

function parseCredentials(body: unknown) {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const { username, password, ...unknownFields } = body as Record<
    string,
    unknown
  >;
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username === "" ||
    password === "" ||
    Object.keys(unknownFields).length > 0
  ) {
    return undefined;
  }
  return { username, password };
}
