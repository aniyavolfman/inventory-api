import { asc } from "drizzle-orm";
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

export class UsernameTakenError extends EmployeeDataError {
  constructor(username: string) {
    super(`Username "${username}" is already taken`);
  }
}

type NewEmployee = {
  username: string;
  fullName: string;
  role: string;
  password: string;
};

/** Throws `EmployeeDataError` if the data is invalid or the username is taken. */
export function createAdministrator(
  db: Database,
  data: Omit<NewEmployee, "role">,
): Promise<Employee> {
  return createEmployee(db, { ...data, role: "administrator" });
}

/**
 * Throws `UsernameTakenError` if the username is taken, and another
 * `EmployeeDataError` if the data is invalid.
 */
export async function createEmployee(
  db: Database,
  data: NewEmployee,
): Promise<Employee> {
  const username = parseUsername(data.username);
  const fullName = parseFullName(data.fullName);
  const role = parseRole(data.role);
  const password = parsePassword(data.password);
  const passwordHash = await hashPassword(password);
  const employee = db
    .insert(employees)
    .values({ username, fullName, role, passwordHash })
    .onConflictDoNothing({ target: employees.username })
    .returning(employeeColumns)
    .get();
  if (!employee) {
    throw new UsernameTakenError(username);
  }
  return employee;
}

/** Returns all Employees, including Deactivated Employees, oldest first. */
export function listEmployees(db: Database): Employee[] {
  return db
    .select(employeeColumns)
    .from(employees)
    .orderBy(asc(employees.id))
    .all();
}

function parseUsername(value: string): string {
  if (!/^[A-Za-z0-9._-]{3,32}$/.test(value)) {
    throw new EmployeeDataError(
      'Username must have 3 to 32 characters: Latin letters, digits, ".", "_" and "-"',
    );
  }
  return value.toLowerCase();
}

/** Returns the trimmed name. Throws `EmployeeDataError` if it breaks a rule. */
export function parseFullName(value: string): string {
  const fullName = value.trim();
  const length = countCharacters(fullName);
  if (length < 1 || length > 100) {
    throw new EmployeeDataError("Full name must have 1 to 100 characters");
  }
  return fullName;
}

/** Throws `EmployeeDataError` if the Role is unknown. */
export function parseRole(value: string): Employee["role"] {
  const role = employees.role.enumValues.find((role) => role === value);
  if (!role) {
    throw new EmployeeDataError(
      `Role must be one of: ${employees.role.enumValues.join(", ")}`,
    );
  }
  return role;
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
