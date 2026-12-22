import request from "supertest";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createAdministrator } from "../employees/employees.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
  logIn,
} from "../testing/administrator.js";

const { username, password } = ADMINISTRATOR;

beforeEach(() => {
  // Only the date is fake: requests need real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T08:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const attempt = async (credentials: object = {}) =>
    request(app)
      .post("/login")
      .send({ username, password, ...credentials });
  /** Sends failing logins in parallel and returns their statuses. */
  const fail = async (count: number, name = username) => {
    const responses = await Promise.all(
      Array.from({ length: count }, () =>
        attempt({ username: name, password: "wrong password" }),
      ),
    );
    return responses.map(({ status }) => status);
  };
  return { db, app, attempt, fail };
}

test("after 10 failed logins the correct password gets 429", async () => {
  const { attempt, fail } = await setUp();
  expect(await fail(10)).toEqual(Array(10).fill(401));

  const response = await attempt();

  expect(response.status).toBe(429);
  expect(response.body).toEqual({ error: "Too many failed logins" });
  expect(response.get("Set-Cookie")).toBeUndefined();
});

test("the window starts at the first failed login and lasts 15 minutes", async () => {
  const { attempt, fail } = await setUp();
  await fail(1);
  vi.setSystemTime("2026-01-01T08:05:00.000Z");
  await fail(9);

  const blocked = await attempt();
  expect(blocked.status).toBe(429);
  expect(blocked.get("Retry-After")).toBe("600");

  vi.setSystemTime("2026-01-01T08:14:59.999Z");
  const lastBlocked = await attempt();
  expect(lastBlocked.status).toBe(429);
  expect(lastBlocked.get("Retry-After")).toBe("1");

  vi.setSystemTime("2026-01-01T08:15:00.000Z");
  expect((await attempt()).status).toBe(200);
});

test("a successful login resets the counter", async () => {
  const { attempt, fail } = await setUp();
  await fail(9);
  expect((await attempt()).status).toBe(200);

  expect(await fail(10)).toEqual(Array(10).fill(401));
  expect((await attempt()).status).toBe(429);
});

test("parallel attempts cannot pass the limit", async () => {
  const { fail } = await setUp();

  const statuses = await fail(12);

  expect(statuses.filter((status) => status === 401)).toHaveLength(10);
  expect(statuses.filter((status) => status === 429)).toHaveLength(2);
});

test("attempts in different letter case count toward the same username", async () => {
  const { attempt, fail } = await setUp();
  await fail(5, "ANNA.K");
  await fail(5, "Anna.k");

  expect((await attempt()).status).toBe(429);
});

test("an unknown username is limited like an existing one", async () => {
  const { attempt, fail } = await setUp();
  expect(await fail(10, "nobody")).toEqual(Array(10).fill(401));

  const response = await attempt({ username: "nobody" });

  expect(response.status).toBe(429);
  expect(response.body).toEqual({ error: "Too many failed logins" });
  expect(response.get("Retry-After")).toBe("900");
});

test("a blocked username does not affect other usernames or existing Sessions", async () => {
  const { db, app, attempt, fail } = await setUp();
  const other = { username: "petro.b", password: "another long password" };
  await createAdministrator(db, { ...other, fullName: "Petro Bondar" });
  const cookie = await logIn(app);
  await fail(10);
  expect((await attempt()).status).toBe(429);

  expect((await attempt(other)).status).toBe(200);
  const me = await request(app).get("/me").set("Cookie", cookie);
  expect(me.status).toBe(200);
});

test("a window ends on time even if the clock was set back after an older one", async () => {
  const { attempt, fail } = await setUp();
  await fail(1, "nobody");
  vi.setSystemTime("2026-01-01T07:00:00.000Z");
  await fail(10);
  expect((await attempt()).status).toBe(429);

  vi.setSystemTime("2026-01-01T07:15:00.000Z");

  expect((await attempt()).status).toBe(200);
});
