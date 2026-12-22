import request from "supertest";
import { expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";

test("GET /health returns 200 when the database responds", async () => {
  const app = createApp(openDatabase(":memory:"));

  const response = await request(app).get("/health");

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
});

test("GET /health returns 503 when the database fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const db = openDatabase(":memory:");
  const app = createApp(db);
  db.$client.close();

  const response = await request(app).get("/health");

  expect(response.status).toBe(503);
  expect(response.body).toEqual({ status: "error" });
});
