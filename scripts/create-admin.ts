/**
 * One-off script to create or update a SUPER_ADMIN user.
 *
 * Run: `npx tsx scripts/create-admin.ts`
 *
 * Prompts for email and password interactively. The password is hashed with
 * bcryptjs and stored in User.passwordHash. Existing users with the same
 * email are updated (idempotent).
 *
 * Refuses to run when NODE_ENV=production. Real production admin creation
 * should happen through a deliberate, audited path — not this script.
 *
 * No dependencies beyond what's already in package.json. Uses Node's built-in
 * `readline` for the prompt; no `prompts` or `inquirer` package added.
 */

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const BCRYPT_COST = 10; // standard cost; ~80ms per hash on dev hardware
const MIN_PASSWORD_LENGTH = 12;

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    console.error(
      "[create-admin] Refusing to run: NODE_ENV=production. " +
        "Create production admins through an audited path, not this script.",
    );
    process.exit(2);
  }

  const rl = createInterface({ input, output });
  try {
    const email = (await rl.question("Email: ")).trim().toLowerCase();
    if (!isPlausibleEmail(email)) {
      console.error("[create-admin] That doesn't look like an email address.");
      process.exit(1);
    }

    const name = (await rl.question("Display name (optional): ")).trim() || null;

    // Note: we do NOT mask password input. Doing so portably across Windows
    // PowerShell/CMD/Unix terminals requires extra dependencies or terminal-
    // specific hacks. The script is local-dev only; copy-paste-and-clear is
    // the trade-off. If you need masking later, install `prompts` deliberately.
    const password = await rl.question(
      `Password (will be visible; min ${MIN_PASSWORD_LENGTH} chars): `,
    );
    if (password.length < MIN_PASSWORD_LENGTH) {
      console.error(
        `[create-admin] Password too short. Minimum ${MIN_PASSWORD_LENGTH} chars.`,
      );
      process.exit(1);
    }

    const confirm = await rl.question("Confirm password: ");
    if (password !== confirm) {
      console.error("[create-admin] Passwords do not match.");
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    const prisma = new PrismaClient();
    try {
      const user = await prisma.user.upsert({
        where: { email },
        create: {
          email,
          name,
          passwordHash,
          role: "SUPER_ADMIN",
          isActive: true,
        },
        update: {
          name: name ?? undefined,
          passwordHash, // overwrite the hash on re-run (this is the password-reset path)
          role: "SUPER_ADMIN",
          isActive: true,
        },
        select: { id: true, email: true, role: true },
      });

      console.warn(
        `[create-admin] OK: ${user.email} (id=${user.id}, role=${user.role})`,
      );
    } finally {
      await prisma.$disconnect();
    }
  } finally {
    rl.close();
  }
}

function isPlausibleEmail(s: string): boolean {
  // Deliberately loose: full RFC 5322 validation is famously hard and not
  // useful here. Reject obvious junk; let the DB unique constraint handle
  // duplicates.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

main().catch((err) => {
  console.error("[create-admin] FAILED:", err);
  process.exit(1);
});
