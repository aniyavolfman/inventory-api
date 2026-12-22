import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

test("POST /logout ends only the current Session and clears the cookie", async () => {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const current = await logIn(app);
  const other = await logIn(app);

  const response = await request(app).post("/logout").set("Cookie", current);

  expect(response.status).toBe(204);
  const cookies = response.get("Set-Cookie") ?? [];
  expect(cookies).toHaveLength(1);
  const [pair, ...attributes] = cookies[0].split("; ");
  expect(pair).toBe("session=");
  expect(attributes).toEqual(
    expect.arrayContaining([
      "Path=/",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
      "HttpOnly",
      "Secure",
      "SameSite=Strict",
    ]),
  );
  const getMe = (cookie: string) =>
    request(app).get("/me").set("Cookie", cookie);
  expect((await getMe(current)).status).toBe(401);
  expect((await getMe(other)).status).toBe(200);
});
