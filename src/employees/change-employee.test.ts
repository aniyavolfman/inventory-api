import request from "supertest";
import { beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

const STOREKEEPER = {
  username: "petro.s",
  fullName: "Petro Shevchenko",
  role: "storekeeper",
  password: "a long enough password",
};

/** Creates an Administrator with the id 1 and a Storekeeper with the id 2. */
async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const administrator = await logIn(app);
  const createEmployee = (body: object) =>
    request(app).post("/employees").set("Cookie", administrator).send(body);
  await createEmployee(STOREKEEPER);
  return {
    app,
    createEmployee,
    changeEmployee: (
      id: number | string,
      body?: object,
      cookie = administrator,
    ) =>
      request(app).patch(`/employees/${id}`).set("Cookie", cookie).send(body),
    listEmployees: async () =>
      (await request(app).get("/employees").set("Cookie", administrator)).body,
    getMe: (cookie: string) => request(app).get("/me").set("Cookie", cookie),
  };
}

test.each([
  [{ fullName: "  Petro Bondar " }, { fullName: "Petro Bondar" }],
  [{ role: "administrator" }, { role: "administrator" }],
  [{ active: false }, { active: false }],
  [
    { fullName: "Petro Bondar", role: "administrator", active: false },
    { fullName: "Petro Bondar", role: "administrator", active: false },
  ],
])(
  "PATCH /employees/:id with %j changes only these fields",
  async (body, changed) => {
    const { changeEmployee, listEmployees } = await setUp();
    const [administrator, storekeeper] = await listEmployees();

    const response = await changeEmployee(2, body);

    expect(response.status).toBe(200);
    // toEqual also proves that there is no password hash.
    expect(response.body).toEqual({ ...storekeeper, ...changed });
    expect(await listEmployees()).toEqual([administrator, response.body]);
  },
);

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
    ["a username", { fullName: "Petro Bondar", username: "petro.b" }],
    ["a password", { fullName: "Petro Bondar", password: "x".repeat(15) }],
    ["a full name that is not a string", { fullName: 1 }],
    ["a blank full name", { fullName: "   " }],
    ["a long full name", { fullName: "x".repeat(101) }],
    ["an unknown Role", { fullName: "Petro Bondar", role: "manager" }],
    ["a Role that is null", { fullName: "Petro Bondar", role: null }],
    ["active as a string", { fullName: "Petro Bondar", active: "false" }],
    ["active as a number", { fullName: "Petro Bondar", active: 0 }],
  ])(
    "PATCH /employees/:id with %s returns 400 and changes nothing",
    async (_name, body) => {
      const { changeEmployee, listEmployees } = context;
      const before = await listEmployees();

      const response = await changeEmployee(2, body);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ error: expect.any(String) });
      expect(await listEmployees()).toEqual(before);
    },
  );

  test.each(["3", "0", "-2", "2.0", "2e0", "abc", "99999999999999999999"])(
    "PATCH /employees/%s returns 404",
    async (id) => {
      const { changeEmployee } = context;

      const response = await changeEmployee(id, { fullName: "Petro Bondar" });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: "Employee not found" });
    },
  );
});

test("a Storekeeper gets 403 on PATCH /employees/:id and changes nothing", async () => {
  const { app, changeEmployee, listEmployees } = await setUp();
  const before = await listEmployees();
  const storekeeper = await logIn(app, STOREKEEPER);

  const response = await changeEmployee(
    2,
    { role: "administrator" },
    storekeeper,
  );

  expect(response.status).toBe(403);
  expect(await listEmployees()).toEqual(before);
});

test("a Role change applies from the next request, without a new login", async () => {
  const { app, changeEmployee } = await setUp();
  const petro = await logIn(app, STOREKEEPER);
  const listAsPetro = () => request(app).get("/employees").set("Cookie", petro);
  expect((await listAsPetro()).status).toBe(403);

  await changeEmployee(2, { role: "administrator" });
  expect((await listAsPetro()).status).toBe(200);

  await changeEmployee(2, { role: "storekeeper" });
  expect((await listAsPetro()).status).toBe(403);
});

test("deactivation ends all Sessions of the Employee and no others, also after activation", async () => {
  const { app, changeEmployee, listEmployees, getMe } = await setUp();
  const devices = [
    await logIn(app, STOREKEEPER),
    await logIn(app, STOREKEEPER),
  ];

  await changeEmployee(2, { active: false });
  for (const cookie of devices) {
    expect((await getMe(cookie)).status).toBe(401);
  }
  // The Administrator's Session still works.
  expect(await listEmployees()).toHaveLength(2);

  await changeEmployee(2, { active: true });
  for (const cookie of devices) {
    expect((await getMe(cookie)).status).toBe(401);
  }
});

test("changes other than deactivation keep the Employee's Sessions", async () => {
  const { app, changeEmployee, getMe } = await setUp();
  const petro = await logIn(app, STOREKEEPER);

  await changeEmployee(2, { fullName: "Petro Bondar", active: true });

  expect((await getMe(petro)).status).toBe(200);
});

test("a Deactivated Employee cannot log in until activation", async () => {
  const { app, changeEmployee } = await setUp();
  const { username, password } = STOREKEEPER;
  const attempt = (password: string) =>
    request(app).post("/login").send({ username, password });
  const wrongPassword = await attempt("a wrong password");

  await changeEmployee(2, { active: false });
  const deactivated = await attempt(password);

  expect(deactivated.status).toBe(401);
  expect(deactivated.body).toEqual(wrongPassword.body);
  expect(deactivated.get("Set-Cookie")).toBeUndefined();

  await changeEmployee(2, { active: true });
  expect((await attempt(password)).status).toBe(200);
});

test("a Deactivated Employee stays in the list and keeps the username", async () => {
  const { changeEmployee, createEmployee, listEmployees } = await setUp();

  await changeEmployee(2, { active: false });

  expect(await listEmployees()).toMatchObject([
    { username: "anna.k", active: true },
    { username: "petro.s", active: false },
  ]);
  expect((await createEmployee(STOREKEEPER)).status).toBe(409);
});

test.each([
  { active: false },
  { role: "storekeeper" },
  { fullName: "Anna Bondar", role: "storekeeper", active: false },
])(
  "the last active Administrator gets 409 on changing themselves with %j",
  async (body) => {
    const { changeEmployee, createEmployee, listEmployees } = await setUp();
    await createEmployee({
      ...STOREKEEPER,
      username: "former.admin",
      role: "administrator",
    });
    // A Deactivated Administrator does not count as active.
    await changeEmployee(3, { active: false });
    const before = await listEmployees();

    const response = await changeEmployee(1, body);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: "At least one active Administrator must remain",
    });
    // This also proves that the Administrator's Session still works.
    expect(await listEmployees()).toEqual(before);
  },
);

test("the last active Administrator can change their full name", async () => {
  const { changeEmployee } = await setUp();

  const response = await changeEmployee(1, {
    fullName: "Anna Bondar",
    role: "administrator",
    active: true,
  });

  expect(response.status).toBe(200);
});

test.each([{ active: false }, { role: "storekeeper" }])(
  "an Administrator can change themselves with %j while another one is active",
  async (body) => {
    const { app, changeEmployee } = await setUp();
    await changeEmployee(2, { role: "administrator" });
    const petro = await logIn(app, STOREKEEPER);

    expect((await changeEmployee(1, body)).status).toBe(200);
    // The other Administrator is now the last one.
    expect((await changeEmployee(2, body, petro)).status).toBe(409);
  },
);
