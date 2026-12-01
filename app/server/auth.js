import { pbkdf2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const ITERATIONS = 150000;
const KEY_LENGTH = 64;
const DIGEST = "sha512";
const pbkdf2Async = promisify(pbkdf2);

export function newSalt() {
  return randomBytes(16).toString("hex");
}

export async function hashPassword(password, salt) {
  const key = await pbkdf2Async(String(password), salt, ITERATIONS, KEY_LENGTH, DIGEST);
  return key.toString("hex");
}

export async function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(await hashPassword(password, salt), "hex");
  const expected = Buffer.from(String(expectedHash || ""), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function newToken() {
  return randomBytes(32).toString("hex");
}
