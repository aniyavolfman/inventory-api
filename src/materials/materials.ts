import { asc, eq, getTableColumns, sql } from "drizzle-orm";
import { countCharacters } from "../count-characters.js";
import type { Database } from "../db/database.js";
import { materials, movements } from "../db/schema.js";

/** A Material with its Stock, which is computed from its Movements. */
export type Material = typeof materials.$inferSelect & { stock: number };

/** The data of a Material breaks a rule. The message is safe to show. */
export class MaterialDataError extends Error {}

export class SkuTakenError extends MaterialDataError {
  constructor(sku: string) {
    super(`SKU "${sku}" is already taken`);
  }
}

type NewMaterial = { sku: string; name: string; unit: string };

/**
 * Throws `SkuTakenError` if the SKU is taken, and another `MaterialDataError`
 * if the data is invalid.
 */
export function createMaterial(db: Database, data: NewMaterial): Material {
  const sku = parseSku(data.sku);
  const name = parseName(data.name);
  const unit = parseUnit(data.unit);
  const material = db
    .insert(materials)
    .values({ sku, name, unit })
    .onConflictDoNothing({ target: materials.sku })
    .returning()
    .get();
  if (!material) {
    throw new SkuTakenError(sku);
  }
  return { ...material, stock: 0 };
}

/** The Stock of a Material, for queries that join and group its Movements. */
const stock = sql<number>`coalesce(sum(
  case ${movements.type} when 'receipt' then ${movements.quantity} else -${movements.quantity} end
), 0)`;

/** Returns all Materials ordered by SKU. */
export function listMaterials(db: Database): Material[] {
  return db
    .select({ ...getTableColumns(materials), stock })
    .from(materials)
    .leftJoin(movements, eq(movements.materialId, materials.id))
    .groupBy(materials.id)
    .orderBy(asc(materials.sku))
    .all();
}

/**
 * Returns the current Stock of the Material with its Unit, or undefined if
 * there is no Material with this id.
 */
export function getStock(
  db: Pick<Database, "select">,
  id: number,
): Pick<Material, "stock" | "unit"> | undefined {
  return db
    .select({ stock, unit: materials.unit })
    .from(materials)
    .leftJoin(movements, eq(movements.materialId, materials.id))
    .where(eq(materials.id, id))
    .groupBy(materials.id)
    .get();
}

export function parseSku(value: string): string {
  if (!/^[A-Za-z0-9._/-]{1,32}$/.test(value)) {
    throw new MaterialDataError(
      'SKU must have 1 to 32 characters: Latin letters, digits, ".", "_", "-" and "/"',
    );
  }
  return value.toUpperCase();
}

export function parseName(value: string): string {
  const name = value.trim();
  const length = countCharacters(name);
  if (length < 1 || length > 100) {
    throw new MaterialDataError("Name must have 1 to 100 characters");
  }
  return name;
}

export function parseUnit(value: string): Material["unit"] {
  const unit = materials.unit.enumValues.find((unit) => unit === value);
  if (!unit) {
    throw new MaterialDataError(
      `Unit must be one of: ${materials.unit.enumValues.join(", ")}`,
    );
  }
  return unit;
}
