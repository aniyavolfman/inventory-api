import { eq } from "drizzle-orm";
import { hashPassword } from "../auth/password.js";
import { deleteAllSessions } from "../auth/sessions.js";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";
import { parsePassword } from "./employees.js";

/**
 * Sets a new password for the Employee and deletes all their Sessions. Returns
 * false if there is no Employee with this id. Throws `EmployeeDataError` if the
 * password breaks a rule.
 */
export async function setEmployeePassword(
  db: Database,
  id: number,
  password: string,
): Promise<boolean> {
  const passwordHash = await hashPassword(parsePassword(password));
  return db.transaction((tx) => {
    const { changes } = tx
      .update(employees)
      .set({ passwordHash })
      .where(eq(employees.id, id))
      .run();
    deleteAllSessions(tx, id);
    return changes > 0;
  });
}
