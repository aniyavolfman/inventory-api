import type { Express } from "express";
import request from "supertest";
import type { Database } from "../db/database.js";
import { createAdministrator } from "../employees/employees.js";

export const ADMINISTRATOR = {
  username: "anna.k",
  fullName: "Anna Kovalenko",
  password: "correct horse battery",
};

type Credentials = { username: string; password: string };

/** Creates an Administrator who can log in with the ADMINISTRATOR credentials. */
export function createTestAdministrator(db: Database) {
  return createAdministrator(db, ADMINISTRATOR);
}

/** Logs in and returns the Cookie header for later requests. */
export async function logIn(
  app: Express,
  { username, password }: Credentials = ADMINISTRATOR,
) {
  const response = await request(app)
    .post("/login")
    .send({ username, password });
  const cookie = response.get("Set-Cookie")?.[0]?.split(";")[0];
  if (response.status !== 200 || !cookie) {
    throw new Error(`Login failed with status ${response.status}`);
  }
  return cookie;
}
