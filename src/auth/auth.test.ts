import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
} from "../testing/administrator.js";

const { username, password } = ADMINISTRATOR;

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  return { db, app: createApp(db) };
}

test("POST /login returns the Employee and sets the session cookie", async () => {
  const { app } = await setUp();

  const response = await request(app)
    .post("/login")
    .send({ username, password });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: 1,
    username: "anna.k",
    fullName: "Anna Kovalenko",
    role: "administrator",
    active: true,
    createdAt: expect.stringMatching(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    ),
  });
  const cookies = response.get("Set-Cookie") ?? [];
  expect(cookies).toHaveLength(1);
  const [pair, ...attributes] = cookies[0].split("; ");
  // 256 bits take at least 43 characters in base64url.
  expect(pair).toMatch(/^session=[\w-]{43,}$/);
  expect(attributes).toEqual(
    expect.arrayContaining([
      "HttpOnly",
      "Secure",
      "SameSite=Strict",
      "Path=/",
      "Max-Age=604800",
    ]),
  );
});

test("POST /login accepts the username in any letter case", async () => {
  const { app } = await setUp();

  const response = await request(app)
    .post("/login")
    .send({ username: "ANNA.K", password });

  expect(response.status).toBe(200);
  expect(response.body.username).toBe("anna.k");
});

test("an unknown username and a wrong password get the same 401 at a similar cost", async () => {
  const { app } = await setUp();
  const attempt = async (body: object) => {
    const start = performance.now();
    const response = await request(app).post("/login").send(body);
    return { response, duration: performance.now() - start };
  };

  const wrongPassword = await attempt({ username, password: "wrong password" });
  const unknown = await attempt({ username: "nobody", password });

  for (const { response } of [wrongPassword, unknown]) {
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Invalid username or password" });
    expect(response.get("Set-Cookie")).toBeUndefined();
  }
  // Without a password hash, the unknown username would answer about 100 times
  // faster. The wide margin keeps the test stable on a busy machine.
  expect(unknown.duration).toBeGreaterThan(wrongPassword.duration / 5);
});

test.each([
  ["no body", undefined],
  ["an array", []],
  ["a missing username", { password }],
  ["a missing password", { username }],
  ["a username that is not a string", { username: 1, password }],
  ["a password that is not a string", { username, password: null }],
  ["an empty username", { username: "", password }],
  ["an empty password", { username, password: "" }],
  ["an unknown field", { username, password, role: "administrator" }],
])("POST /login with %s returns 400", async (_name, body) => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).post("/login").send(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
});

test("POST /login with malformed JSON returns 400 without repeating the input", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app)
    .post("/login")
    .type("json")
    .send('{"password": "secret');

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "Malformed JSON" });
});

test("POST /login with a body that is too large returns 413", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app)
    .post("/login")
    .send({ username, password: "x".repeat(200_000) });

  expect(response.status).toBe(413);
  expect(response.body).toEqual({ error: "Payload Too Large" });
});
