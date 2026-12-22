import {
  randomBytes,
  type ScryptOptions,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify<
  string,
  Buffer,
  number,
  ScryptOptions,
  Buffer<ArrayBuffer>
>(scrypt);

// OWASP Password Storage Cheat Sheet, checked in December 2026.
const PARAMETERS = { N: 2 ** 17, r: 8, p: 1 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;

/** Returns `scrypt$N$r$p$salt$key`, so that the parameters can be raised later. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, KEY_BYTES, PARAMETERS);
  const { N, r, p } = PARAMETERS;
  return [
    "scrypt",
    N,
    r,
    p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  const [, N, r, p, salt, key] = passwordHash.split("$");
  const expected = Buffer.from(key, "base64");
  const actual = await deriveKey(
    password,
    Buffer.from(salt, "base64"),
    expected.length,
    { N: Number(N), r: Number(r), p: Number(p) },
  );
  return timingSafeEqual(actual, expected);
}

function deriveKey(
  password: string,
  salt: Buffer,
  length: number,
  { N, r, p }: typeof PARAMETERS,
) {
  // scrypt needs 128 * N * r bytes and a little more. Node.js allows 32 MiB by default.
  return scryptAsync(password, salt, length, { N, r, p, maxmem: 256 * N * r });
}
