import { and, eq } from "drizzle-orm";
import { deleteAllSessions } from "../auth/sessions.js";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";
import {
  type Employee,
  EmployeeDataError,
  employeeColumns,
  parseFullName,
  parseRole,
} from "./employees.js";

export class LastAdministratorError extends EmployeeDataError {
  constructor() {
    super("At least one active Administrator must remain");
  }
}

/** At least one field must be present. */
export type EmployeeChanges = {
  fullName?: string;
  role?: string;
  active?: boolean;
};

/**
 * Changes the given fields, deletes all Sessions on deactivation, and returns
 * the Employee, or undefined if there is no Employee with this id. Throws
 * `LastAdministratorError` if no active Administrator would remain, and another
 * `EmployeeDataError` if the data is invalid.
 */
export function changeEmployee(
  db: Database,
  id: number,
  { fullName, role, active }: EmployeeChanges,
): Employee | undefined {
  const changes = {
    fullName: fullName === undefined ? undefined : parseFullName(fullName),
    role: role === undefined ? undefined : parseRole(role),
    active,
  };
  const removesAdministrator =
    changes.active === false || changes.role === "storekeeper";
  // "immediate" takes the write lock before the check, so that another process
  // cannot change the Administrators between the check and the update.
  return db.transaction(
    (tx) => {
      if (removesAdministrator && isLastAdministrator(tx, id)) {
        throw new LastAdministratorError();
      }
      const employee = tx
        .update(employees)
        .set(changes)
        .where(eq(employees.id, id))
        .returning(employeeColumns)
        .get();
      if (changes.active === false) {
        deleteAllSessions(tx, id);
      }
      return employee;
    },
    { behavior: "immediate" },
  );
}

/** Tells if this Employee is the only active Administrator. */
function isLastAdministrator(db: Pick<Database, "select">, id: number) {
  const administrators = db
    .select({ id: employees.id })
    .from(employees)
    .where(and(eq(employees.role, "administrator"), eq(employees.active, true)))
    .limit(2)
    .all();
  return administrators.length === 1 && administrators[0].id === id;
}
