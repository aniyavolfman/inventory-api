import { expect, test } from "vitest";
import { loadConfig } from "./config.js";

test("uses the defaults when no variables are set", () => {
  expect(loadConfig({})).toEqual({
    port: 3000,
    databasePath: "./data/inventory.db",
  });
});

test("reads PORT and DATABASE_PATH", () => {
  expect(loadConfig({ PORT: "8080", DATABASE_PATH: "/tmp/shop.db" })).toEqual({
    port: 8080,
    databasePath: "/tmp/shop.db",
  });
});

test.each(["abc", "0", "65536", "-1", "80.5", "3000abc"])(
  "rejects PORT=%s with a clear message",
  (port) => {
    expect(() => loadConfig({ PORT: port })).toThrow(
      `Invalid PORT "${port}": expected an integer from 1 to 65535`,
    );
  },
);
