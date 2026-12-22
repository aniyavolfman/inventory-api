import { hashPassword } from "../auth/password.js";
import type { Database } from "../db/database.js";
import { employees } from "../db/schema.js";

/** An Employee without the password hash, safe to return from the API. */
export type Employee = Omit<typeof employees.$inferSelect, "passwordHash">;

/** The columns of `Employee`, for queries. */
export const employeeColumns = {
  id: employees.id,
  username: employees.username,
  fullName: employees.fullName,
  role: employees.role,
  active: employees.active,
  createdAt: employees.createdAt,
};

/** The data of an Employee breaks a rule. The message is safe to show. */
export class EmployeeDataError extends Error {}

/** Throws `EmployeeDataError` if the data is invalid or the username is taken. */
export async function createAdministrator(
  db: Database,
  data: { username: string; fullName: string; password: string },
): Promise<Employee> {
  const username = parseUsername(data.username);
  const fullName = parseFullName(data.fullName);
  const password = parsePassword(data.password);
  const passwordHash = await hashPassword(password);
  const employee = db
    .insert(employees)
    .values({ username, fullName, role: "administrator", passwordHash })
    .onConflictDoNothing({ target: employees.username })
    .returning(employeeColumns)
    .get();
  if (!employee) {
    throw new EmployeeDataError(`Username "${username}" is already taken`);
  }
  return employee;
}

function parseUsername(value: string): string {
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(value)) {
    throw new EmployeeDataError(
      'Username must have 3 to 32 characters: Latin letters, digits, ".", "_" and "-"',
    );
  }
  return value.toLowerCase();
}

function parseFullName(value: string): string {
  const fullName = value.trim();
  const length = countCharacters(fullName);
  if (length < 1 || length > 100) {
    throw new EmployeeDataError("Full name must have 1 to 100 characters");
  }
  return fullName;
}

/** Returns the password unchanged. Throws `EmployeeDataError` if it breaks a rule. */
export function parsePassword(value: string): string {
  const length = countCharacters(value);
  if (length < 15 || length > 128) {
    throw new EmployeeDataError("Password must have 15 to 128 characters");
  }
  return value;
}

/** Counts Unicode code points, so that an emoji is not two characters. */
function countCharacters(value: string): number {
  return [...value].length;
}
