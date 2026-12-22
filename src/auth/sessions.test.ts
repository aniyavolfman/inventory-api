import request from "supertest";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { employees, sessions } from "../db/schema.js";
import {
  ADMINISTRATOR,
  createTestAdministrator,
  logIn,
} from "../testing/administrator.js";

const LOGIN_TIME = new Date("2026-01-01T08:00:00.000Z");

beforeEach(() => {
  // Only the date is fake: requests need real timers.
  vi.useFakeTimers({ toFake: ["Date"], now: LOGIN_TIME });
});

afterEach(() => {
  vi.useRealTimers();
});

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const getMeStatus = async (cookie: string) =>
    (await request(app).get("/me").set("Cookie", cookie)).status;
  return { db, app, getMeStatus };
}

test("a Session stops working seven days after login, even when it is used", async () => {
  const { app, getMeStatus } = await setUp();
  const cookie = await logIn(app);

  vi.setSystemTime("2026-01-05T08:00:00.000Z");
  expect(await getMeStatus(cookie)).toBe(200);
  vi.setSystemTime("2026-01-08T07:59:59.999Z");
  expect(await getMeStatus(cookie)).toBe(200);
  vi.setSystemTime("2026-01-08T08:00:00.000Z");
  expect(await getMeStatus(cookie)).toBe(401);
});

test("deleting the Session row revokes access", async () => {
  const { db, app, getMeStatus } = await setUp();
  const cookie = await logIn(app);

  db.delete(sessions).run();

  expect(await getMeStatus(cookie)).toBe(401);
});

test("a second login does not end the first Session", async () => {
  const { app, getMeStatus } = await setUp();
  const first = await logIn(app);
  const second = await logIn(app);

  expect(second).not.toBe(first);
  expect(await getMeStatus(first)).toBe(200);
  expect(await getMeStatus(second)).toBe(200);
});

test("a login deletes expired Sessions and keeps valid ones", async () => {
  const { db, app, getMeStatus } = await setUp();
  await logIn(app);
  vi.setSystemTime("2026-01-04T08:00:00.000Z");
  const valid = await logIn(app);
  vi.setSystemTime("2026-01-08T08:00:00.000Z");

  await logIn(app);

  expect(db.select().from(sessions).all()).toHaveLength(2);
  expect(await getMeStatus(valid)).toBe(200);
});

test("the database contains neither the raw password nor the raw token", async () => {
  const { db, app } = await setUp();
  const token = (await logIn(app)).slice("session=".length);

  const stored = JSON.stringify([
    db.select().from(employees).all(),
    db.select().from(sessions).all(),
  ]);

  expect(stored).toContain(ADMINISTRATOR.username);
  expect(stored).not.toContain(ADMINISTRATOR.password);
  expect(stored).not.toContain(token);
});
