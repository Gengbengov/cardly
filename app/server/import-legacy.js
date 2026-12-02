import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma, updateUserState } from "./db.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const LEGACY_FILE = process.env.CARDLY_LEGACY_DB || path.join(ROOT, "data", "db.json");

function toDate(value) {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function readLegacy() {
  if (!fs.existsSync(LEGACY_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(LEGACY_FILE, "utf8"));
  } catch (error) {
    throw new Error(`Cannot parse ${LEGACY_FILE}: ${error.message}`);
  }
}

async function main() {
  const legacy = readLegacy();
  if (!legacy) {
    console.log(`No legacy database found at ${LEGACY_FILE}. Nothing to import.`);
    return;
  }

  const users = Array.isArray(legacy.users) ? legacy.users : [];
  const sessions = Array.isArray(legacy.sessions) ? legacy.sessions : [];
  let importedUsers = 0;
  let skippedUsers = 0;

  for (const entry of users) {
    if (!entry || !entry.email || !entry.passwordHash || !entry.salt) {
      skippedUsers += 1;
      continue;
    }
    const email = String(entry.email).trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      skippedUsers += 1;
      continue;
    }

    const id = String(entry.id || `user_${randomUUID()}`);
    const createdAt = toDate(entry.createdAt);
    const updatedAt = toDate(entry.updatedAt || entry.createdAt);
    try {
      await prisma.user.create({
        data: {
          id,
          name: String(entry.name || email.split("@")[0] || "Learner"),
          email,
          passwordHash: String(entry.passwordHash),
          salt: String(entry.salt),
          settings: entry.state && entry.state.settings ? entry.state.settings : {},
          createdAt,
          updatedAt
        }
      });
      await updateUserState(id, entry.state || {}, 0);
      importedUsers += 1;
    } catch (error) {
      skippedUsers += 1;
      console.warn(`Skipped ${email}: ${error.message}`);
    }
  }

  let importedSessions = 0;
  for (const session of sessions) {
    if (!session || !session.tokenHash || !session.userId) continue;
    const owner = await prisma.user.findUnique({ where: { id: String(session.userId) } });
    if (!owner) continue;
    const expiresAt = toDate(session.expiresAt);
    if (expiresAt.getTime() <= Date.now()) continue;
    try {
      await prisma.session.upsert({
        where: { tokenHash: String(session.tokenHash) },
        create: {
          tokenHash: String(session.tokenHash),
          userId: String(session.userId),
          createdAt: toDate(session.createdAt),
          expiresAt
        },
        update: { expiresAt }
      });
      importedSessions += 1;
    } catch (error) {
      console.warn(`Skipped session for ${session.userId}: ${error.message}`);
    }
  }

  console.log(
    `Legacy import finished: users imported=${importedUsers}, users skipped=${skippedUsers}, sessions imported=${importedSessions}.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
