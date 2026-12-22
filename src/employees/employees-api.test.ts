import request from "supertest";
import { expect, test } from "vitest";
import { createApp } from "../app.js";
import { openDatabase } from "../db/database.js";
import { createTestAdministrator, logIn } from "../testing/administrator.js";

const STOREKEEPER = {
  username: "petro.s",
  fullName: "Petro Shevchenko",
  role: "storekeeper",
  password: "a long enough password",
};

async function setUp() {
  const db = openDatabase(":memory:");
  await createTestAdministrator(db);
  const app = createApp(db);
  const administrator = await logIn(app);
  return {
    app,
    administrator,
    createEmployee: (body?: object, cookie = administrator) =>
      request(app).post("/employees").set("Cookie", cookie).send(body),
    listEmployees: (cookie = administrator) =>
      request(app).get("/employees").set("Cookie", cookie),
  };
}

test.each(["storekeeper", "administrator"])(
  "POST /employees creates an Employee with the Role %s who can log in",
  async (role) => {
    const { app, createEmployee } = await setUp();

    const response = await createEmployee({
      ...STOREKEEPER,
      username: "Petro.S",
      fullName: "  Petro Shevchenko ",
      role,
    });

    expect(response.status).toBe(201);
    // toEqual also proves that there is no password hash.
    expect(response.body).toEqual({
      id: 2,
      username: "petro.s",
      fullName: "Petro Shevchenko",
      role,
      active: true,
      createdAt: expect.stringMatching(
        /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,
      ),
    });
    const cookie = await logIn(app, STOREKEEPER);
    const me = await request(app).get("/me").set("Cookie", cookie);
    expect(me.body).toEqual(response.body);
  },
);

test("POST /employees with a taken username in another letter case returns 409", async () => {
  const { createEmployee } = await setUp();

  const response = await createEmployee({ ...STOREKEEPER, username: "ANNA.K" });

  expect(response.status).toBe(409);
  expect(response.body).toEqual({
    error: 'Username "anna.k" is already taken',
  });
});

test.each([
  ["no body", undefined],
  ["an array", []],
  ["a missing username", { ...STOREKEEPER, username: undefined }],
  ["a missing full name", { ...STOREKEEPER, fullName: undefined }],
  ["a missing Role", { ...STOREKEEPER, role: undefined }],
  ["a missing password", { ...STOREKEEPER, password: undefined }],
  ["an unknown field", { ...STOREKEEPER, active: false }],
  ["a full name that is not a string", { ...STOREKEEPER, fullName: 1 }],
  ["an invalid username", { ...STOREKEEPER, username: "petro s" }],
  ["a blank full name", { ...STOREKEEPER, fullName: "   " }],
  ["an unknown Role", { ...STOREKEEPER, role: "manager" }],
  ["a Role in another letter case", { ...STOREKEEPER, role: "Storekeeper" }],
  ["a short password", { ...STOREKEEPER, password: "x".repeat(14) }],
])("POST /employees with %s returns 400", async (_name, body) => {
  const { createEmployee } = await setUp();

  const response = await createEmployee(body);

  expect(response.status).toBe(400);
  expect(response.body).toEqual({ error: expect.any(String) });
  // The refused request did not take the username.
  expect((await createEmployee(STOREKEEPER)).status).toBe(201);
});

test("GET /employees returns all Employees", async () => {
  const { createEmployee, listEmployees } = await setUp();
  await createEmployee(STOREKEEPER);

  const response = await listEmployees();

  expect(response.status).toBe(200);
  // toEqual also proves that there is no password hash.
  expect(response.body).toEqual([
    {
      id: 1,
      username: "anna.k",
      fullName: "Anna Kovalenko",
      role: "administrator",
      active: true,
      createdAt: expect.any(String),
    },
    {
      id: 2,
      username: "petro.s",
      fullName: "Petro Shevchenko",
      role: "storekeeper",
      active: true,
      createdAt: expect.any(String),
    },
  ]);
});

test("a Storekeeper gets 403 on Employee management and can still use GET /me", async () => {
  const { app, createEmployee, listEmployees } = await setUp();
  await createEmployee(STOREKEEPER);
  const storekeeper = await logIn(app, STOREKEEPER);

  const created = await createEmployee(
    { ...STOREKEEPER, username: "accomplice", role: "administrator" },
    storekeeper,
  );
  const listed = await listEmployees(storekeeper);
  const me = await request(app).get("/me").set("Cookie", storekeeper);

  for (const response of [created, listed]) {
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: "Administrator role required" });
  }
  expect(me.status).toBe(200);
  expect((await listEmployees()).body).toHaveLength(2);
});
