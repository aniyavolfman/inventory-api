import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

test.each([
  ["get", "/me"],
  ["post", "/logout"],
  ["put", "/me/password"],
  ["get", "/employees"],
  ["post", "/employees"],
  ["patch", "/employees/1"],
  ["put", "/employees/1/password"],
  ["get", "/materials"],
  ["post", "/materials"],
  ["patch", "/materials/1"],
  ["post", "/materials/1/receipts"],
  ["post", "/materials/1/withdrawals"],
  ["get", "/materials/1/movements"],
  ["get", "/unknown"],
  ["post", "/unknown"],
  ["get", "/login"],
  ["get", "/"],
] as const)("%s %s returns 401 without a Session", async (method, path) => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app)[method](path);

  expect(response.status).toBe(401);
  expect(response.body).toEqual({ error: "Authentication required" });
});

test("a malformed body returns 401 without a Session", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app)
    .post("/unknown")
    .type("json")
    .send("{malformed");

  expect(response.status).toBe(401);
});

test.each(["session=forged", "session=", "session", "other=value", ";;="])(
  "the Cookie header %j returns 401",
  async (cookie) => {
    const app = createApp(openDatabase(":memory:"));

    const response = await request(app).get("/me").set("Cookie", cookie);

    expect(response.status).toBe(401);
  },
);

test("GET /me returns the current Employee", async () => {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const cookie = await logIn(app);

  const response = await request(app)
    .get("/me")
    .set("Cookie", `theme=dark; ${cookie}; lang=uk`);

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: 1,
    username: "anna.k",
    fullName: "Anna Kovalenko",
    role: "administrator",
    active: true,
    createdAt: expect.any(String),
  });
});
