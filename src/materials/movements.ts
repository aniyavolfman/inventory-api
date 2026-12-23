import { desc, eq } from "drizzle-orm";
import { countCharacters } from "../count-characters.js";
import type { Database } from "../db/database.js";
import { employees, materials, movements } from "../db/schema.js";
import { getStock } from "./materials.js";

/** A Movement with its author, as the API returns it. */
export type Movement = Pick<
  typeof movements.$inferSelect,
  "id" | "type" | "quantity" | "comment" | "createdAt"
> & {
  employee: Pick<typeof employees.$inferSelect, "id" | "username" | "fullName">;
};

/** The data of a Movement breaks a rule. The message is safe to show. */
export class MovementDataError extends Error {}

export class InsufficientStockError extends MovementDataError {
  constructor(stock: number, unit: string) {
    super(`Only ${stock} ${unit} in stock`);
  }
}

export type NewMovement = { quantity: number; comment?: string };

/**
 * Records a Receipt by this Employee and returns it, or returns undefined if
 * there is no Material with this id. Throws `MovementDataError` if the data is
 * invalid.
 */
export function recordReceipt(
  db: Database,
  materialId: number,
  employeeId: number,
  data: NewMovement,
): Movement | undefined {
  const quantity = parseQuantity(data.quantity);
  const comment = parseComment(data.comment);
  if (!materialExists(db, materialId)) {
    return undefined;
  }
  return insertMovement(db, {
    materialId,
    employeeId,
    type: "receipt",
    quantity,
    comment,
  });
}

/**
 * Records a Withdrawal by this Employee and returns it, or returns undefined if
 * there is no Material with this id. Throws `InsufficientStockError` if the
 * Withdrawal is larger than the Stock, and another `MovementDataError` if the
 * data is invalid.
 */
export function recordWithdrawal(
  db: Database,
  materialId: number,
  employeeId: number,
  data: NewMovement,
): Movement | undefined {
  const quantity = parseQuantity(data.quantity);
  const comment = parseComment(data.comment);
  // "immediate" takes the write lock before the check, so that another process
  // cannot withdraw the same Stock between the check and the insert.
  return db.transaction(
    (tx) => {
      const current = getStock(tx, materialId);
      if (!current) {
        return undefined;
      }
      if (quantity > current.stock) {
        throw new InsufficientStockError(current.stock, current.unit);
      }
      return insertMovement(tx, {
        materialId,
        employeeId,
        type: "withdrawal",
        quantity,
        comment,
      });
    },
    { behavior: "immediate" },
  );
}

/**
 * Returns all Movements of the Material, newest first, or undefined if there is
 * no Material with this id.
 */
export function listMovements(
  db: Database,
  materialId: number,
): Movement[] | undefined {
  if (!materialExists(db, materialId)) {
    return undefined;
  }
  return selectMovements(db)
    .where(eq(movements.materialId, materialId))
    .orderBy(desc(movements.createdAt), desc(movements.id))
    .all();
}

function parseQuantity(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > 1_000_000) {
    throw new MovementDataError(
      "Quantity must be a whole number from 1 to 1000000",
    );
  }
  return value;
}

/** Returns the trimmed comment, or null if it is missing or blank. */
function parseComment(value = ""): string | null {
  const comment = value.trim();
  if (countCharacters(comment) > 500) {
    throw new MovementDataError("Comment must have at most 500 characters");
  }
  return comment || null;
}

function insertMovement(
  db: Pick<Database, "insert" | "select">,
  values: typeof movements.$inferInsert,
): Movement | undefined {
  const { id } = db
    .insert(movements)
    .values(values)
    .returning({ id: movements.id })
    .get();
  return selectMovements(db).where(eq(movements.id, id)).get();
}

function selectMovements(db: Pick<Database, "select">) {
  return db
    .select({
      id: movements.id,
      type: movements.type,
      quantity: movements.quantity,
      comment: movements.comment,
      createdAt: movements.createdAt,
      employee: {
        id: employees.id,
        username: employees.username,
        fullName: employees.fullName,
      },
    })
    .from(movements)
    .innerJoin(employees, eq(employees.id, movements.employeeId));
}

function materialExists(db: Database, id: number): boolean {
  const material = db
    .select({ id: materials.id })
    .from(materials)
    .where(eq(materials.id, id))
    .get();
  return material !== undefined;
}
