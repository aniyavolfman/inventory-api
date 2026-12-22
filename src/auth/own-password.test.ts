import request from "supertest";
import { expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createAdministrator } from "../employees/employees.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
  logIn,
} from "../testing/administrator.js";

const { username, password: currentPassword } = ADMINISTRATOR;
const newPassword = "  нова фраза-пароль  ";

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  return {
    db,
    app,
    getMeStatus: async (cookie: string) =>
      (await request(app).get("/me").set("Cookie", cookie)).status,
    getLoginStatus: async (password: string) =>
      (await request(app).post("/login").send({ username, password })).status,
    changePassword: (cookie: string, body?: object) =>
      request(app).put("/me/password").set("Cookie", cookie).send(body),
  };
}

test("PUT /me/password replaces the password", async () => {
  const { app, changePassword, getLoginStatus } = await setUp();
  const cookie = await logIn(app);

  const response = await changePassword(cookie, {
    currentPassword,
    newPassword,
  });

  expect(response.status).toBe(204);
  expect(await getLoginStatus(newPassword)).toBe(200);
  expect(await getLoginStatus(currentPassword)).toBe(401);
});

test("a password change ends the Employee's other Sessions only", async () => {
  const { db, app, changePassword, getMeStatus } = await setUp();
  const colleague = { ...ADMINISTRATOR, username: "colleague" };
  await createAdministrator(db, colleague);
  const current = await logIn(app);
  const other = await logIn(app);
  const colleagues = await logIn(app, colleague);

  await changePassword(current, { currentPassword, newPassword });

  expect(await getMeStatus(current)).toBe(200);
  expect(await getMeStatus(other)).toBe(401);
  expect(await getMeStatus(colleagues)).toBe(200);
});

test("a wrong current password returns 403 and changes nothing", async () => {
  const { app, changePassword, getLoginStatus, getMeStatus } = await setUp();
  const current = await logIn(app);
  const other = await logIn(app);

  const response = await changePassword(current, {
    currentPassword: "wrong password",
    newPassword,
  });

  expect(response.status).toBe(403);
  expect(response.body).toEqual({ error: "Wrong current password" });
  expect(await getMeStatus(other)).toBe(200);
  expect(await getLoginStatus(currentPassword)).toBe(200);
  expect(await getLoginStatus(newPassword)).toBe(401);
});

test.each([
  ["no body", undefined],
  ["an array", []],
  ["a missing current password", { newPassword }],
  ["a missing new password", { currentPassword }],
  ["an empty current password", { currentPassword: "", newPassword }],
  ["a new password that is not a string", { currentPassword, newPassword: 1 }],
  ["an unknown field", { currentPassword, newPassword, username }],
  ["a short new password", { currentPassword, newPassword: "x".repeat(14) }],
  ["a long new password", { currentPassword, newPassword: "x".repeat(129) }],
])(
  "PUT /me/password with %s returns 400 and changes nothing",
  async (_name, body) => {
    const { app, changePassword, getLoginStatus, getMeStatus } = await setUp();
    const current = await logIn(app);
    const other = await logIn(app);

    const response = await changePassword(current, body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
    expect(await getMeStatus(other)).toBe(200);
    expect(await getLoginStatus(currentPassword)).toBe(200);
  },
);

test("a password change that cannot end the other Sessions keeps the old password", async () => {
  const { db, app, changePassword, getLoginStatus } = await setUp();
  const current = await logIn(app);
  await logIn(app);
  db.$client.exec(`
    CREATE TRIGGER refuse_delete BEFORE DELETE ON sessions
    BEGIN SELECT RAISE(ABORT, 'refused'); END
  `);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  const response = await changePassword(current, {
    currentPassword,
    newPassword,
  });

  log.mockRestore();
  expect(response.status).toBe(500);
  expect(await getLoginStatus(currentPassword)).toBe(200);
  expect(await getLoginStatus(newPassword)).toBe(401);
});
