import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import SqliteDatabase from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

// The same relative path is correct from both src/db and dist/db.
const migrationsFolder = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

export type Database = ReturnType<typeof openDatabase>;

/** Opens the database, creating the file if needed, and applies pending migrations. */
export function openDatabase(path: string) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = drizzle(new SqliteDatabase(path));
  migrate(db, { migrationsFolder });
  return db;
}
