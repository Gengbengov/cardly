import "dotenv/config";
import { randomBytes } from "node:crypto";
import { findUserByEmail, makeCredentials, prisma } from "./db.js";

const email = String(process.argv[2] || "").trim().toLowerCase();

if (!email) {
  console.error("Usage: node server/reset-password.js user@example.com");
  process.exitCode = 1;
} else {
  const user = await findUserByEmail(email);
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exitCode = 1;
  } else {
    const password = randomBytes(9).toString("base64url");
    const credentials = await makeCredentials(password);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: credentials
      }),
      prisma.session.deleteMany({ where: { userId: user.id } })
    ]);
    console.log(`Password reset for ${user.email}.`);
    console.log(`Temporary password: ${password}`);
    console.log("Give it to the user and ask them to change it after logging in.");
    console.log("All existing sessions for this account were signed out.");
  }
}

await prisma.$disconnect();
