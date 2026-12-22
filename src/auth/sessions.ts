import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte, ne } from "drizzle-orm";
import type { Database } from "../db/database.js";
import { employees, sessions } from "../db/schema.js";
import { type Employee, employeeColumns } from "../employees/employees.js";

export const SESSION_COOKIE = "session";
export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Creates a Session and returns its raw token, which is not stored.
 * Also deletes all expired Sessions.
 */
export function createSession(db: Database, employeeId: number): string {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
  db.delete(sessions).where(lte(sessions.expiresAt, now)).run();
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), employeeId, expiresAt })
    .run();
  return token;
}

/** Returns the Employee whose valid Session has this token. */
export function findSessionEmployee(
  db: Database,
  token: string,
): Employee | undefined {
  return db
    .select(employeeColumns)
    .from(sessions)
    .innerJoin(employees, eq(employees.id, sessions.employeeId))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .get();
}

/** Deletes the Session with this token, which revokes the token. */
export function deleteSession(db: Database, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}

/** Deletes all Sessions of the Employee. */
export function deleteAllSessions(
  db: Pick<Database, "delete">,
  employeeId: number,
): void {
  db.delete(sessions).where(eq(sessions.employeeId, employeeId)).run();
}

/** Deletes the Sessions of the Employee, except the one with this token. */
export function deleteOtherSessions(
  db: Pick<Database, "delete">,
  employeeId: number,
  token: string,
): void {
  db.delete(sessions)
    .where(
      and(
        eq(sessions.employeeId, employeeId),
        ne(sessions.tokenHash, hashToken(token)),
      ),
    )
    .run();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
