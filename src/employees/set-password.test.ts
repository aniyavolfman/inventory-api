import request from "supertest";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
  logIn,
} from "../testing/administrator.js";
import { createEmployee } from "./employees.js";

const STOREKEEPER = {
  username: "petro.s",
  fullName: "Petro Shevchenko",
  role: "storekeeper",
  password: "a long enough password",
};
const newPassword = "  нова фраза-пароль  ";

/** Creates an Administrator with the id 1 and a Storekeeper with the id 2. */
async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  await createEmployee(db, STOREKEEPER);
  const app = createApp(db);
  const administrator = await logIn(app);
  return {
    db,
    app,
    administrator,
    setPassword: (id: number | string, body?: object, cookie = administrator) =>
      request(app)
        .put(`/employees/${id}/password`)
        .set("Cookie", cookie)
        .send(body),
    getMeStatus: async (cookie: string) =>
      (await request(app).get("/me").set("Cookie", cookie)).status,
    getLoginStatus: async (username: string, password: string) =>
      (await request(app).post("/login").send({ username, password })).status,
  };
}

test("PUT /employees/:id/password replaces the password", async () => {
  const { setPassword, getLoginStatus } = await setUp();

  const response = await setPassword(2, { password: newPassword });

  expect(response.status).toBe(204);
  expect(await getLoginStatus(STOREKEEPER.username, newPassword)).toBe(200);
  expect(await getLoginStatus(STOREKEEPER.username, STOREKEEPER.password)).toBe(
    401,
  );
});

test("a new password ends all Sessions of the Employee and no others", async () => {
  const { app, administrator, setPassword, getMeStatus } = await setUp();
  const devices = [
    await logIn(app, STOREKEEPER),
    await logIn(app, STOREKEEPER),
  ];

  await setPassword(2, { password: newPassword });

  for (const cookie of devices) {
    expect(await getMeStatus(cookie)).toBe(401);
  }
  expect(await getMeStatus(administrator)).toBe(200);
});

test("Administrators who set their own password lose all their Sessions", async () => {
  const { app, administrator, setPassword, getMeStatus, getLoginStatus } =
    await setUp();
  const other = await logIn(app);
  const petro = await logIn(app, STOREKEEPER);

  const response = await setPassword(1, { password: newPassword });

  expect(response.status).toBe(204);
  expect(await getMeStatus(administrator)).toBe(401);
  expect(await getMeStatus(other)).toBe(401);
  expect(await getMeStatus(petro)).toBe(200);
  expect(await getLoginStatus(ADMINISTRATOR.username, newPassword)).toBe(200);
});

test("a new password that cannot end the Sessions keeps the old password", async () => {
  const { db, app, setPassword, getLoginStatus } = await setUp();
  await logIn(app, STOREKEEPER);
  db.$client.exec(`
    CREATE TRIGGER refuse_delete BEFORE DELETE ON sessions
    BEGIN SELECT RAISE(ABORT, 'refused'); END
  `);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await setPassword(2, { password: newPassword });

  log.mockRestore();
  expect(response.status).toBe(500);
  expect(await getLoginStatus(STOREKEEPER.username, STOREKEEPER.password)).toBe(
    200,
  );
  expect(await getLoginStatus(STOREKEEPER.username, newPassword)).toBe(401);
});

describe("refused requests", () => {
  // Shared, because password hashing is slow and these requests change nothing.
  let context: Awaited<ReturnType<typeof setUp>>;
  let storekeeper: string;
  beforeAll(async () => {
    context = await setUp();
    storekeeper = await logIn(context.app, STOREKEEPER);
  });

  async function expectNothingChanged() {
    const { username, password } = STOREKEEPER;
    expect(await context.getMeStatus(storekeeper)).toBe(200);
    expect(await context.getLoginStatus(username, password)).toBe(200);
  }

  test.each([
    ["no body", undefined],
    ["an empty object", {}],
    ["an array", []],
    ["an empty password", { password: "" }],
    ["a password that is not a string", { password: 1 }],
    ["an unknown field", { password: newPassword, username: "petro.b" }],
    ["a short password", { password: "x".repeat(14) }],
    ["a long password", { password: "x".repeat(129) }],
  ])(
    "PUT /employees/:id/password with %s returns 400 and changes nothing",
    async (_name, body) => {
      const response = await context.setPassword(2, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      await expectNothingChanged();
    },
  );

  test.each(["3", "0", "-2", "2.0", "2e0", "abc", "99999999999999999999"])(
    "PUT /employees/%s/password returns 404",
    async (id) => {
      const response = await context.setPassword(id, { password: newPassword });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Employee not found" });
      await expectNothingChanged();
    },
  );

  test("a Storekeeper gets 403 on PUT /employees/:id/password and changes nothing", async () => {
    const response = await context.setPassword(
      2,
      { password: newPassword },
      storekeeper,
    );

    expect(response.status).toBe(403);
    await expectNothingChanged();
  });
});
