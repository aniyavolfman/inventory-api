import { and, eq } from "drizzle-orm";
import express, { type CookieOptions, Router } from "express";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";
import { EmployeeDataError, employeeColumns } from "../employees/employees.js";
import { currentEmployee, currentSessionToken } from "./authenticate.js";
import { LoginLimiter } from "./login-limit.js";
import { changeOwnPassword } from "./own-password.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  createSession,
  deleteSession,
  SESSION_COOKIE,
  SESSION_LIFETIME_MS,
} from "./sessions.js";

const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "strict",
  path: "/",
};

export function loginRoutes(db: Database) {
  const router = Router();
  const limiter = new LoginLimiter();

  router.post("/login", express.json(), async (req, res) => {
    const credentials = parseStringFields(req.body, ["username", "password"]);
    if (!credentials) {
      res.status(400).json({
        error: "Expected only username and password, both non-empty strings",
      });
      return;
    }
    const username = credentials.username.toLowerCase();
    const { password } = credentials;
    const retryAfter = limiter.countAttempt(username);
    if (retryAfter !== undefined) {
      res.set("Retry-After", String(retryAfter));
      res.status(429).json({ error: "Too many failed logins" });
      return;
    }
    const found = db
      .select({ ...employeeColumns, passwordHash: employees.passwordHash })
      .from(employees)
      .where(eq(employees.username, username))
      .get();
    if (!found) {
      // Costs the same as a wrong password, so that the response time does not
      // reveal whether the username exists.
      await hashPassword(password);
    }
    if (
      !found ||
      !(await verifyPassword(password, found.passwordHash)) ||
      // The password can change while the old one is verified. A Session created
      // after that would survive the change. Nothing can run between this check
      // and createSession, because both are synchronous.
      !hasPasswordHash(db, found.id, found.passwordHash)
    ) {
      res.status(401).json({ error: "Invalid username or password" });
      return;
    }

    limiter.reset(username);
    const { passwordHash: _, ...employee } = found;
    res.cookie(SESSION_COOKIE, createSession(db, employee.id), {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: SESSION_LIFETIME_MS,
    });
    res.json(employee);
  });

  return router;
}

export function logoutRoutes(db: Database) {
  const router = Router();

  router.post("/logout", (_req, res) => {
    deleteSession(db, currentSessionToken(res));
    res.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS);
    res.status(204).end();
  });

  return router;
}

export function meRoutes(db: Database) {
  const router = Router();

  router.get("/me", (_req, res) => {
    res.json(currentEmployee(res));
  });

  router.put("/me/password", express.json(), async (req, res) => {
    const passwords = parseStringFields(req.body, [
      "currentPassword",
      "newPassword",
    ]);
    if (!passwords) {
      res.status(400).json({
        error:
          "Expected only currentPassword and newPassword, both non-empty strings",
      });
      return;
    }
    try {
      const changed = await changeOwnPassword(db, {
        employeeId: currentEmployee(res).id,
        sessionToken: currentSessionToken(res),
        ...passwords,
      });
      if (!changed) {
        res.status(403).json({ error: "Wrong current password" });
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
  });

  return router;
}

function hasPasswordHash(db: Database, id: number, passwordHash: string) {
  const found = db
    .select({ id: employees.id })
    .from(employees)
    .where(and(eq(employees.id, id), eq(employees.passwordHash, passwordHash)))
    .get();
  return found !== undefined;
}

/** Returns the body if it has exactly these fields, all non-empty strings. */
function parseStringFields<Field extends string>(
  body: unknown,
  fields: Field[],
): Record<Field, string> | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const values = body as Record<string, unknown>;
  const isValid =
    Object.keys(values).length === fields.length &&
    fields.every(
      (field) =>
        Object.hasOwn(values, field) &&
        typeof values[field] === "string" &&
        values[field] !== "",
    );
  return isValid ? (values as Record<Field, string>) : undefined;
}
