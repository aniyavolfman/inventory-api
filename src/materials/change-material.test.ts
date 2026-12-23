import request from "supertest";
import { beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

/** Creates an Administrator and the Materials BOLT-M8 (id 1) and NUT-M8 (id 2). */
async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const administrator = await logIn(app);
  const post = (path: string, body: object) =>
    request(app).post(path).set("Cookie", administrator).send(body);
  await post("/materials", { sku: "BOLT-M8", name: "Bolt M8", unit: "pcs" });
  await post("/materials", { sku: "NUT-M8", name: "Nut M8", unit: "pcs" });
  return {
    app,
    administrator,
    post,
    changeMaterial: (
      id: number | string,
      body?: object,
      cookie = administrator,
    ) =>
      request(app).patch(`/materials/${id}`).set("Cookie", cookie).send(body),
    listMaterials: async () =>
      (await request(app).get("/materials").set("Cookie", administrator)).body,
    getHistory: async (id: number) =>
      (
        await request(app)
          .get(`/materials/${id}/movements`)
          .set("Cookie", administrator)
      ).body,
  };
}

test.each([
  [{ sku: "bolt-m8-zn" }, { sku: "BOLT-M8-ZN" }],
  [{ name: "  Болт М8 " }, { name: "Болт М8" }],
  [{ unit: "kg" }, { unit: "kg" }],
  [
    { sku: "A.1_B-2/C", name: "Bolt", unit: "cm" },
    { sku: "A.1_B-2/C", name: "Bolt", unit: "cm" },
  ],
  // The longest values. An emoji is one character, but two UTF-16 units.
  [
    { sku: "A".repeat(32), name: "🔩".repeat(100) },
    { sku: "A".repeat(32), name: "🔩".repeat(100) },
  ],
])(
  "PATCH /materials/:id with %j changes only these fields",
  async (body, changed) => {
    const { changeMaterial, listMaterials } = await setUp();
    const [bolt, nut] = await listMaterials();

    const response = await changeMaterial(1, body);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...bolt, ...changed });
    expect(await listMaterials()).toEqual([response.body, nut]);
  },
);

test("an SKU taken by another Material in any letter case returns 409 and changes nothing", async () => {
  const { changeMaterial, listMaterials } = await setUp();
  const before = await listMaterials();

  const response = await changeMaterial(1, {
    sku: "nut-m8",
    name: "Bolt",
    unit: "kg",
  });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({ error: 'SKU "NUT-M8" is already taken' });
  expect(await listMaterials()).toEqual(before);
});

test("a Material's own SKU in another letter case is accepted", async () => {
  const { changeMaterial, listMaterials } = await setUp();
  const [bolt] = await listMaterials();

  const response = await changeMaterial(1, { sku: "bolt-m8", name: "Bolt" });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({ ...bolt, name: "Bolt" });
});

test("the Unit of a Material with Movements cannot change, also when its Stock is 0", async () => {
  const { post, changeMaterial, listMaterials, getHistory } = await setUp();
  await post("/materials/1/receipts", { quantity: 5 });
  await post("/materials/1/withdrawals", { quantity: 5 });
  const before = await listMaterials();
  const historyBefore = await getHistory(1);

  const refused = await changeMaterial(1, {
    sku: "BOLT-M10",
    name: "Bolt M10",
    unit: "kg",
  });

  expect(refused.status).toBe(409);
  expect(refused.body).toEqual({
    error: "Unit cannot change because the Material has Movements",
  });
  expect(await listMaterials()).toEqual(before);
  expect(await getHistory(1)).toEqual(historyBefore);

  // The Movements of another Material must not count.
  const other = await changeMaterial(2, { unit: "kg" });

  expect(other.status).toBe(200);
  expect(other.body.unit).toBe("kg");
});

test("a Material with Movements keeps its Stock and history when its SKU and name change and the current Unit is sent", async () => {
  const { post, changeMaterial, listMaterials, getHistory } = await setUp();
  await post("/materials/1/receipts", { quantity: 7 });
  await post("/materials/1/withdrawals", { quantity: 3 });
  const [bolt, nut] = await listMaterials();
  const historyBefore = await getHistory(1);

  const response = await changeMaterial(1, {
    sku: "BOLT-M10",
    name: "Bolt M10",
    unit: "pcs",
  });

  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    ...bolt,
    sku: "BOLT-M10",
    name: "Bolt M10",
    stock: 4,
  });
  expect(await listMaterials()).toEqual([response.body, nut]);
  expect(historyBefore).toHaveLength(2);
  expect(await getHistory(1)).toEqual(historyBefore);
});

describe("refused requests", () => {
  // Shared, because password hashing is slow and these requests change nothing.
  let context: Awaited<ReturnType<typeof setUp>>;
  beforeAll(async () => {
    context = await setUp();
  });

  test.each([
    ["no body", undefined],
    ["an empty object", {}],
    ["an array", []],
    ["an unknown field", { name: "Bolt", stock: 5 }],
    ["an SKU that is not a string", { name: "Bolt", sku: 1 }],
    ["a name that is null", { sku: "BOLT", name: null }],
    ["an empty SKU", { name: "Bolt", sku: "" }],
    ["an SKU of 33 characters", { name: "Bolt", sku: "x".repeat(33) }],
    ["an SKU with a space around it", { name: "Bolt", sku: " BOLT" }],
    ["a blank name", { sku: "BOLT", name: "   " }],
    ["a name of 101 characters", { sku: "BOLT", name: "x".repeat(101) }],
    ["an unknown Unit", { name: "Bolt", unit: "t" }],
    ["a Unit in another letter case", { name: "Bolt", unit: "KG" }],
  ])(
    "PATCH /materials/:id with %s returns 400 and changes nothing",
    async (_name, body) => {
      const { changeMaterial, listMaterials } = context;
      const before = await listMaterials();

      const response = await changeMaterial(1, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      expect(await listMaterials()).toEqual(before);
    },
  );

  test("PATCH /materials/:id with malformed JSON returns 400", async () => {
    const response = await request(context.app)
      .patch("/materials/1")
      .set("Cookie", context.administrator)
      .type("json")
      .send("{malformed");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "Malformed JSON" });
  });

  test.each(["3", "0", "-1", "1.0", "1e0", "abc", "99999999999999999999"])(
    "PATCH /materials/%s returns 404",
    async (id) => {
      const response = await context.changeMaterial(id, { name: "Bolt" });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Material not found" });
    },
  );
});

test("a Storekeeper can change a Material", async () => {
  const { app, post, changeMaterial } = await setUp();
  const credentials = {
    username: "petro.s",
    password: "a long enough password",
  };
  await post("/employees", {
    ...credentials,
    fullName: "Petro Shevchenko",
    role: "storekeeper",
  });
  const storekeeper = await logIn(app, credentials);

  const response = await changeMaterial(1, { name: "Bolt" }, storekeeper);

  expect(response.status).toBe(200);
  expect(response.body.name).toBe("Bolt");
});
