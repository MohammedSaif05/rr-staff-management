import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../lib/auth/password";

async function prompt(rl: readline.Interface, label: string): Promise<string> {
  const answer = await rl.question(label);
  return answer.trim();
}

async function promptHidden(label: string): Promise<string> {
  if (!input.isTTY) {
    throw new Error(
      "Interactive password prompt requires a TTY. Provide SEED_ADMIN_PASSWORD in the environment for non-interactive bootstrap."
    );
  }
  output.write(label);
  return new Promise<string>((resolve) => {
    let buffer = "";
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");

    const onData = (ch: string) => {
      if (ch === "\n" || ch === "\r" || ch === "\u0004") {
        input.setRawMode(false);
        input.pause();
        input.removeListener("data", onData);
        output.write("\n");
        resolve(buffer);
      } else if (ch === "\u0003") {
        input.setRawMode(false);
        output.write("\nCancelled.\n");
        process.exit(1);
      } else if (ch === "\u007f" || ch === "\b") {
        if (buffer.length > 0) {
          buffer = buffer.slice(0, -1);
        }
      } else {
        buffer += ch;
      }
    };

    input.on("data", onData);
  });
}

async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL or DIRECT_URL is missing. Add your fresh Prisma Postgres URLs to .env first."
    );
  }

  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    let username = process.env.SEED_ADMIN_USERNAME?.trim() ?? "";
    let email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
    let password = process.env.SEED_ADMIN_PASSWORD ?? "";
    let fullName = process.env.SEED_ADMIN_NAME?.trim() ?? "Company Administrator";

    if (!username || !email || !password) {
      const rl = readline.createInterface({ input, output });
      try {
        if (!username) username = await prompt(rl, "Admin username: ");
        if (!email) email = (await prompt(rl, "Admin email: ")).toLowerCase();
        if (!process.env.SEED_ADMIN_NAME) {
          const enteredName = await prompt(rl, "Full name (optional): ");
          if (enteredName) fullName = enteredName;
        }
      } finally {
        rl.close();
      }
      if (!password) {
        password = await promptHidden("Admin password (min 12 chars): ");
      }
    }

    if (username.length < 3) {
      throw new Error("Username must be at least 3 characters.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Provide a valid admin email address.");
    }
    if (password.length < 12) {
      throw new Error("Admin password must be at least 12 characters long.");
    }

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ username }, { email }],
      },
      select: { id: true, username: true, email: true },
    });

    if (existing) {
      console.log(
        `An account already exists for username "${existing.username}" or email "${existing.email}". No changes made.`
      );
      return;
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          email,
          fullName,
          passwordHash,
          role: "ADMIN",
          isActive: true,
        },
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
        },
      });

      await tx.companySettings.upsert({
        where: { id: "default" },
        update: {},
        create: {
          id: "default",
          companyName: "Refined Radiance",
          currency: process.env.DEFAULT_CURRENCY || "QAR",
          timezone: process.env.COMPANY_TIMEZONE || "Asia/Qatar",
          salaryDivisorMethod: "FIXED_30",
          weeklyOffConfiguration: {
            mode: "UNCONFIGURED",
            description:
              "Confirm 6-working-days / 1-paid-OFF-day rule in Settings before running payroll.",
            offWeekdays: [],
          },
          enableHalfDay: true,
          halfDayAbsenceWeight: "0.50",
          publicHolidayPolicy: "PAID_NO_DEDUCTION",
          overtimeRoundingMinutes: 1,
          roundingMode: "HALF_UP",
          roundingStage: "LINE_ITEM",
          prorationPolicy: "BY_DIVISOR_DAYS",
          policyConfirmed: false,
        },
      });

      return user;
    });

    console.log(
      `Admin account created successfully: ${created.username} (${created.email}) [${created.role}]`
    );
    console.log(
      "If you passed SEED_ADMIN_PASSWORD via environment, clear it now."
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Failed to seed admin account:", err instanceof Error ? err.message : err);
  process.exit(1);
});

