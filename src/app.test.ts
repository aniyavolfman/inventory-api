import request from "supertest";
import { expect, test, vi } from "vitest";
import { createApp } from "./app.js";
import { openDatabase } from "./db/database.js";
import { createTestAdministrator, logIn } from "./testing/administrator.js";

test("an unknown path returns 404 as JSON with a Session", async () => {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const cookie = await logIn(app);

  const response = await request(app).get("/unknown").set("Cookie", cookie);

  expect(response.status).toBe(404);
  expect(response.body).toEqual({ error: "Not found" });
});

test("an unexpected error returns 500 without details and logs them", async () => {
  const error = new Error("secret detail");
  // No route can fail unexpectedly yet, so make the health check's own error
  // logging throw. The second call comes from the error handler.
  const log = vi
    .spyOn(console, "error")
    .mockImplementationOnce(() => {
      throw error;
    })
    .mockImplementation(() => {});
  const db = openDatabase(":memory:");
  const app = createApp(db);
  db.$client.close();

  const response = await request(app).get("/health");

  expect(response.status).toBe(500);
  expect(response.body).toEqual({ error: "Internal server error" });
  expect(log).toHaveBeenLastCalledWith(expect.any(String), error);
});
