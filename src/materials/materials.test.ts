import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

const BOLT = { sku: "BOLT-M8", name: "Bolt M8", unit: "pcs" };

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const administrator = await logIn(app);
  return {
    app,
    administrator,
    createMaterial: (body?: object, cookie = administrator) =>
      request(app).post("/materials").set("Cookie", cookie).send(body),
    listMaterials: (cookie = administrator) =>
      request(app).get("/materials").set("Cookie", cookie),
  };
}

test("POST /materials creates a Material with the SKU in upper case", async () => {
  const { createMaterial } = await setUp();

  const response = await createMaterial({
    sku: "bolt-M8",
    name: "  Болт М8 ",
    unit: "pcs",
  });

  expect(response.status).toBe(201);
  expect(response.body).toEqual({
    id: 1,
    sku: "BOLT-M8",
    name: "Болт М8",
    unit: "pcs",
    stock: 0,
    createdAt: expect.stringMatching(
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
    ),
  });
});

test("GET /materials returns an empty array when there are no Materials", async () => {
  const { listMaterials } = await setUp();

  const response = await listMaterials();

  expect(response.status).toBe(200);
  expect(response.body).toEqual([]);
});

test("GET /materials returns all Materials ordered by SKU", async () => {
  const { createMaterial, listMaterials } = await setUp();
  const c = await createMaterial({ ...BOLT, sku: "c-1" });
  const a = await createMaterial({ ...BOLT, sku: "A-1" });
  const b = await createMaterial({ ...BOLT, sku: "b-1" });

  const response = await listMaterials();

  expect(response.status).toBe(200);
  expect(response.body).toEqual([a.body, b.body, c.body]);
  expect(response.body[0].sku).toBe("A-1");
});

test("POST /materials with a taken SKU in another letter case returns 409", async () => {
  const { createMaterial, listMaterials } = await setUp();
  const existing = await createMaterial(BOLT);

  const response = await createMaterial({
    sku: "bolt-m8",
    name: "Another bolt",
    unit: "kg",
  });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: 'SKU "BOLT-M8" is already taken' });
  expect((await listMaterials()).body).toEqual([existing.body]);
});

test.each([
  ["no body", undefined],
  ["an array", []],
  ["a missing SKU", { ...BOLT, sku: undefined }],
  ["a missing name", { ...BOLT, name: undefined }],
  ["a missing Unit", { ...BOLT, unit: undefined }],
  ["an unknown field", { ...BOLT, stock: 5 }],
  ["an SKU that is not a string", { ...BOLT, sku: 1 }],
  ["an empty SKU", { ...BOLT, sku: "" }],
  ["an SKU of 33 characters", { ...BOLT, sku: "x".repeat(33) }],
  ["an SKU with a space around it", { ...BOLT, sku: " BOLT-M8" }],
  ["an SKU with a line break at the end", { ...BOLT, sku: "BOLT-M8\n" }],
  ["an SKU with Cyrillic letters", { ...BOLT, sku: "БОЛТ-8" }],
  ["a blank name", { ...BOLT, name: "   " }],
  ["a name of 101 characters", { ...BOLT, name: "x".repeat(101) }],
  ["an unknown Unit", { ...BOLT, unit: "t" }],
  ["a Unit in another letter case", { ...BOLT, unit: "KG" }],
])("POST /materials with %s returns 400", async (_name, body) => {
  const { createMaterial, listMaterials } = await setUp();

  const response = await createMaterial(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
  expect((await listMaterials()).body).toEqual([]);
});

test("POST /materials with malformed JSON returns 400", async () => {
  const { app, administrator } = await setUp();

  const response = await request(app)
    .post("/materials")
    .set("Cookie", administrator)
    .type("json")
    .send("{malformed");

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: "Malformed JSON" });
});

test.each([
  ["an SKU of 1 character", { sku: "7" }],
  ["an SKU of 32 characters", { sku: "X".repeat(32) }],
  ["every kind of character in the SKU", { sku: "A.1_B-2/C" }],
  ["a name of 1 character", { name: "Б" }],
  // An emoji is one character, but two UTF-16 units.
  ["a name of 100 characters", { name: "🔩".repeat(100) }],
])("POST /materials accepts %s", async (_name, fields) => {
  const { createMaterial } = await setUp();

  const response = await createMaterial({ ...BOLT, ...fields });

  expect(response.status).toBe(201);
  expect(response.body).toMatchObject(fields);
});

test.each(["pcs", "kg", "g", "l", "ml", "m", "cm"])(
  "POST /materials accepts the Unit %s",
  async (unit) => {
    const { createMaterial } = await setUp();

    const response = await createMaterial({ ...BOLT, unit });

    expect(response.status).toBe(201);
    expect(response.body.unit).toBe(unit);
  },
);

test("two Materials can have the same name", async () => {
  const { createMaterial } = await setUp();
  await createMaterial(BOLT);

  const response = await createMaterial({ ...BOLT, sku: "BOLT-M8-ZN" });

  expect(response.status).toBe(201);
  expect(response.body.name).toBe(BOLT.name);
});

test("a Storekeeper can create and list Materials", async () => {
  const { app, administrator, createMaterial, listMaterials } = await setUp();
  const credentials = {
    username: "petro.s",
    password: "a long enough password",
  };
  await request(app)
    .post("/employees")
    .set("Cookie", administrator)
    .send({
      ...credentials,
      fullName: "Petro Shevchenko",
      role: "storekeeper",
    });
  const storekeeper = await logIn(app, credentials);

  const created = await createMaterial(BOLT, storekeeper);
  const listed = await listMaterials(storekeeper);

  expect(created.status).toBe(201);
  expect(listed.status).toBe(200);
  expect(listed.body).toEqual([created.body]);
});
