import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { employees } from "../db/schema.js";
import { ADMINISTRATOR } from "../testing/administrator.js";
import { createAdministrator } from "./employees.js";

test("createAdministrator creates an Administrator who can log in", async () => {
  const db = openDatabase(":memory:");
  const password = "  пароль із пробілами  ";

  await createAdministrator(db, {
    username: "Anna_K",
    fullName: "  Anna Kovalenko ",
    password,
  });
  const response = await request(createApp(db))
    .post("/login")
    .send({ username: "anna_k", password });

  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({
    username: "anna_k",
    fullName: "Anna Kovalenko",
    role: "administrator",
  });
});

test("createAdministrator refuses a taken username in any letter case and accepts another", async () => {
  const db = openDatabase(":memory:");
  await createAdministrator(db, ADMINISTRATOR);

  await expect(
    createAdministrator(db, { ...ADMINISTRATOR, username: "ANNA.K" }),
  ).rejects.toThrow('Username "anna.k" is already taken');
  await expect(
    createAdministrator(db, { ...ADMINISTRATOR, username: "second" }),
  ).resolves.toMatchObject({ username: "second", role: "administrator" });
});

test.each([
  ["username", "ab", /^Username/],
  ["username", "a".repeat(33), /^Username/],
  ["username", "anna k", /^Username/],
  ["username", "анна", /^Username/],
  // The Kelvin sign becomes a Latin "k" in lower case.
  ["username", "anna.\u212A", /^Username/],
  ["username", "anna\n", /^Username/],
  ["fullName", "   ", /^Full name/],
  ["fullName", "x".repeat(101), /^Full name/],
  ["password", "x".repeat(14), /^Password/],
  ["password", "x".repeat(129), /^Password/],
])("createAdministrator refuses %s %j", async (field, value, message) => {
  const db = openDatabase(":memory:");

  await expect(
    createAdministrator(db, { ...ADMINISTRATOR, [field]: value }),
  ).rejects.toThrow(message);
});

test.each([
  ["username", "a-1"],
  ["username", "a".repeat(32)],
  ["fullName", "x"],
  ["fullName", "x".repeat(100)],
  ["password", "x".repeat(15)],
  ["password", "x".repeat(128)],
])("createAdministrator accepts %s %j", async (field, value) => {
  const db = openDatabase(":memory:");

  await expect(
    createAdministrator(db, { ...ADMINISTRATOR, [field]: value }),
  ).resolves.toMatchObject({ id: 1 });
});

test("the database refuses an unknown Role", async () => {
  const db = openDatabase(":memory:");
  await createAdministrator(db, ADMINISTRATOR);

  expect(() =>
    db
      .update(employees)
      .set({ role: "manager" as "storekeeper" })
      .run(),
  ).toThrow(/CHECK constraint failed/);
});
