import request from "supertest";
import { expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
  logIn,
} from "../testing/administrator.js";
import { verifyPassword } from "./password.js";

// Keeps the real functions and lets a test act while one of them runs.
vi.mock("./password.js", { spy: true });

const { username, password } = ADMINISTRATOR;

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const cookie = await logIn(app);
  const changePassword = (newPassword: string) =>
    request(app)
      .put("/me/password")
      .set("Cookie", cookie)
      .send({ currentPassword: password, newPassword });
  return { app, cookie, changePassword };
}

/** Runs the action after the next password check, before its result is used. */
async function afterNextVerification(action: () => Promise<void>) {
  const { verifyPassword: verify } =
    await vi.importActual<typeof import("./password.js")>("./password.js");
  vi.mocked(verifyPassword).mockImplementationOnce(async (...args) => {
    const result = await verify(...args);
    await action();
    return result;
  });
}

test("a login with the old password fails if the password changes meanwhile", async () => {
  const { app, changePassword } = await setUp();
  await afterNextVerification(async () => {
    expect((await changePassword("the new password")).status).toBe(204);
  });

  const response = await request(app)
    .post("/login")
    .send({ username, password });

  expect(response.status).toBe(401);
  expect(response.get("Set-Cookie")).toBeUndefined();
});

test("a login fails if the Employee is deactivated meanwhile", async () => {
  const { app, cookie } = await setUp();
  const storekeeper = {
    username: "petro.s",
    fullName: "Petro Shevchenko",
    role: "storekeeper",
    password: "a long enough password",
  };
  const created = await request(app)
    .post("/employees")
    .set("Cookie", cookie)
    .send(storekeeper);
  await afterNextVerification(async () => {
    const deactivated = await request(app)
      .patch(`/employees/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ active: false });
    expect(deactivated.status).toBe(200);
  });

  const response = await request(app)
    .post("/login")
    .send({ username: storekeeper.username, password: storekeeper.password });

  expect(response.status).toBe(401);
  expect(response.get("Set-Cookie")).toBeUndefined();
});

test("a password change fails if the password changes meanwhile", async () => {
  const { app, changePassword } = await setUp();
  await afterNextVerification(async () => {
    expect((await changePassword("the first password")).status).toBe(204);
  });

  const response = await changePassword("the second password");

  expect(response.status).toBe(403);
  await expect(
    logIn(app, { username, password: "the first password" }),
  ).resolves.toEqual(expect.any(String));
});
