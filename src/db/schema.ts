import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const employees = sqliteTable(
  "employees",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    /** Always in lower case. */
    username: text().notNull().unique(),
    fullName: text("full_name").notNull(),
    role: text({ enum: ["administrator", "storekeeper"] }).notNull(),
    passwordHash: text("password_hash").notNull(),
    active: integer({ mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    check(
      "employees_role_check",
      sql`${table.role} IN ('administrator', 'storekeeper')`,
    ),
  ],
);

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the token. The raw token exists only in the cookie. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const materials = sqliteTable(
  "materials",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    /** Always in upper case. */
    sku: text().notNull().unique(),
    name: text().notNull(),
    unit: text({ enum: ["pcs", "kg", "g", "l", "ml", "m", "cm"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    check(
      "materials_unit_check",
      sql`${table.unit} IN ('pcs', 'kg', 'g', 'l', 'ml', 'm', 'cm')`,
    ),
  ],
);

/** Rows are never changed or deleted, see docs/adr/0002-immutable-movements.md. */
export const movements = sqliteTable(
  "movements",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    materialId: integer("material_id")
      .notNull()
      .references(() => materials.id),
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id),
    type: text({ enum: ["receipt", "withdrawal"] }).notNull(),
    /** Always positive, also for a Withdrawal. */
    quantity: integer().notNull(),
    comment: text(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("movements_material_id_index").on(table.materialId),
    check(
      "movements_type_check",
      sql`${table.type} IN ('receipt', 'withdrawal')`,
    ),
    check("movements_quantity_check", sql`${table.quantity} > 0`),
  ],
);
