import request from "supertest";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

const STOREKEEPER = {
  username: "petro.s",
  fullName: "Petro Shevchenko",
  role: "storekeeper",
  password: "a long enough password",
};

afterEach(() => {
  vi.useRealTimers();
});

/** Creates an Administrator with the id 1 and Materials with the ids 1 and 2. */
async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const administrator = await logIn(app);
  for (const sku of ["BOLT-M8", "NUT-M8"]) {
    await request(app)
      .post("/materials")
      .set("Cookie", administrator)
      .send({ sku, name: "M8", unit: "pcs" });
  }
  return {
    app,
    administrator,
    recordReceipt: (
      id: number | string,
      body?: object,
      cookie = administrator,
    ) =>
      request(app)
        .post(`/materials/${id}/receipts`)
        .set("Cookie", cookie)
        .send(body),
    getHistory: (id: number | string, cookie = administrator) =>
      request(app).get(`/materials/${id}/movements`).set("Cookie", cookie),
    getStocks: async () => {
      const response = await request(app)
        .get("/materials")
        .set("Cookie", administrator);
      return response.body.map((material: { stock: number }) => material.stock);
    },
  };
}

test("a Receipt is returned with its author, grows the Stock and appears in the history of its Material", async () => {
  const { recordReceipt, getHistory, getStocks } = await setUp();

  const response = await recordReceipt(1, {
    quantity: 5,
    comment: "  Перша поставка ",
  });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: 1,
    type: "receipt",
    quantity: 5,
    comment: "Перша поставка",
    createdAt: expect.stringMatching(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    ),
    employee: { id: 1, username: "anna.k", fullName: "Anna Kovalenko" },
  });
  expect(await getStocks()).toEqual([5, 0]);
  const history = await getHistory(1);
  expect(history.status).toBe(200);
  expect(history.body).toEqual([response.body]);
  const otherHistory = await getHistory(2);
  expect(otherHistory.status).toBe(200);
  expect(otherHistory.body).toEqual([]);
});

// Each test leaves the Material without Movements, so they share one setup.
describe("invalid Receipts", () => {
  let context: Awaited<ReturnType<typeof setUp>>;

  beforeAll(async () => {
    context = await setUp();
  });

  test.each([
    ["no body", undefined],
    ["an array", [5]],
    ["no quantity", { comment: "From the supplier" }],
    ["a quantity of 0", { quantity: 0 }],
    ["a negative quantity", { quantity: -1 }],
    ["a quantity of 1,000,001", { quantity: 1_000_001 }],
    ["a fraction", { quantity: 1.5 }],
    ["a numeric string", { quantity: "5" }],
    ["a quantity of null", { quantity: null }],
    ["a comment that is not a string", { quantity: 5, comment: 1 }],
    ["a comment of null", { quantity: 5, comment: null }],
    ["a comment of 501 characters", { quantity: 5, comment: "x".repeat(501) }],
    ["an author", { quantity: 5, employee: 1 }],
    ["an author id", { quantity: 5, employeeId: 1 }],
    ["a time", { quantity: 5, createdAt: "2026-01-01T08:00:00.000Z" }],
    ["a type", { quantity: 5, type: "receipt" }],
  ])(
    "a Receipt with %s returns 400 and is not recorded",
    async (_name, body) => {
      const { recordReceipt, getHistory, getStocks } = context;

      const response = await recordReceipt(1, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      expect((await getHistory(1)).body).toEqual([]);
      expect(await getStocks()).toEqual([0, 0]);
    },
  );

  test("a Receipt with malformed JSON returns 400", async () => {
    const response = await request(context.app)
      .post("/materials/1/receipts")
      .set("Cookie", context.administrator)
      .type("json")
      .send("{malformed");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "Malformed JSON" });
  });

  test.each(["3", "0", "-1", "1.0", "1e0", "abc", "99999999999999999999"])(
    "the unknown Material %s returns 404 from both endpoints",
    async (id) => {
      const receipt = await context.recordReceipt(id, { quantity: 5 });
      const history = await context.getHistory(id);

      for (const response of [receipt, history]) {
        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: "Material not found" });
      }
    },
  );
});

describe("valid Receipts", () => {
  let context: Awaited<ReturnType<typeof setUp>>;

  beforeAll(async () => {
    context = await setUp();
  });

  test.each([
    ["the smallest quantity", { quantity: 1 }, null],
    ["the largest quantity", { quantity: 1_000_000 }, null],
    ["an empty comment", { quantity: 5, comment: "" }, null],
    ["a blank comment", { quantity: 5, comment: " \n " }, null],
    // An emoji is one character, but two UTF-16 units.
    [
      "a comment of 500 characters after trimming",
      { quantity: 5, comment: ` ${"🔩".repeat(500)} ` },
      "🔩".repeat(500),
    ],
  ])("a Receipt with %s is recorded", async (_name, body, comment) => {
    const response = await context.recordReceipt(1, body);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ quantity: body.quantity, comment });
  });
});

test("the history is newest first, and by id when the times are equal", async () => {
  const { recordReceipt, getHistory, getStocks } = await setUp();
  const start = Date.now();
  // Only the date is fake: requests need real timers. The clock goes back once,
  // so that the order by time differs from the order by id.
  vi.useFakeTimers({ toFake: ["Date"], now: start + 2000 });
  await recordReceipt(1, { quantity: 1 });
  vi.setSystemTime(start + 1000);
  await recordReceipt(1, { quantity: 20 });
  await recordReceipt(1, { quantity: 300 });
  await recordReceipt(2, { quantity: 4000 });

  const history = await getHistory(1);

  expect(
    history.body.map(({ quantity }: { quantity: number }) => quantity),
  ).toEqual([1, 300, 20]);
  expect(await getStocks()).toEqual([321, 4000]);
});

test("a Storekeeper can record a Receipt, which keeps its author after a new full name and deactivation", async () => {
  const { app, administrator, recordReceipt, getHistory } = await setUp();
  await request(app)
    .post("/employees")
    .set("Cookie", administrator)
    .send(STOREKEEPER);
  const storekeeper = await logIn(app, STOREKEEPER);

  const receipt = await recordReceipt(1, { quantity: 5 }, storekeeper);
  const ownHistory = await getHistory(1, storekeeper);
  await request(app)
    .patch("/employees/2")
    .set("Cookie", administrator)
    .send({ fullName: "Petro Bondar", active: false });
  const history = await getHistory(1);

  expect(receipt.status).toBe(201);
  expect(receipt.body.employee).toEqual({
    id: 2,
    username: "petro.s",
    fullName: "Petro Shevchenko",
  });
  expect(ownHistory.status).toBe(200);
  expect(ownHistory.body).toEqual([receipt.body]);
  expect(history.body).toEqual([
    {
      ...receipt.body,
      employee: { id: 2, username: "petro.s", fullName: "Petro Bondar" },
    },
  ]);
});

test("a Movement cannot be changed or deleted", async () => {
  const { app, administrator, recordReceipt, getHistory } = await setUp();
  const receipt = await recordReceipt(1, { quantity: 5 });

  for (const path of [
    "/materials/1/movements/1",
    "/materials/1/receipts/1",
    "/movements/1",
  ]) {
    for (const method of ["put", "patch", "delete"] as const) {
      const response = await request(app)
        [method](path)
        .set("Cookie", administrator)
        .send({ quantity: 1 });
      expect(response.status).toBe(404);
    }
  }

  expect((await getHistory(1)).body).toEqual([receipt.body]);
});
