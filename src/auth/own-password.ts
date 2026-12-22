import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";
import { parsePassword } from "../employees/employees.js";
import { hashPassword, verifyPassword } from "./password.js";
import { deleteOtherSessions } from "./sessions.js";

/**
 * Changes the Employee's password and deletes their Sessions, except the one
 * with `sessionToken`. Returns false, changing nothing, if the current password
 * is wrong. Throws `EmployeeDataError` if the new password breaks a rule.
 */
export async function changeOwnPassword(
  db: Database,
  data: {
    employeeId: number;
    sessionToken: string;
    currentPassword: string;
    newPassword: string;
  },
): Promise<boolean> {
  const { employeeId, sessionToken, currentPassword } = data;
  const newPassword = parsePassword(data.newPassword);
  const found = db
    .select({ passwordHash: employees.passwordHash })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .get();
  if (!found || !(await verifyPassword(currentPassword, found.passwordHash))) {
    return false;
  }
  const passwordHash = await hashPassword(newPassword);
  return db.transaction((tx) => {
    // Another request can change the password while this one computes hashes.
    // The verified password is then no longer the current one.
    const { changes } = tx
      .update(employees)
      .set({ passwordHash })
      .where(
        and(
          eq(employees.id, employeeId),
          eq(employees.passwordHash, found.passwordHash),
        ),
      )
      .run();
    if (changes === 0) {
      return false;
    }
    deleteOtherSessions(tx, employeeId, sessionToken);
    return true;
  });
}
