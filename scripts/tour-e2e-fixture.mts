import { randomUUID } from "node:crypto";

// Playwright transforms tests to CommonJS; Prisma's generated ESM clients must
// run under the same tsx loader used by the existing integration test suite.
const databaseUrl = process.env.TEST_DATABASE_URL ?? "file:./prisma/e2e-test.db";
if (!databaseUrl.startsWith("file:") && !/\/agency-os-test-db(\?|$)/.test(databaseUrl)) throw new Error("Product Tour E2E requires an isolated database.");
process.env.DATABASE_URL = databaseUrl;
process.env.DB_PROVIDER = databaseUrl.startsWith("file:") ? "sqlite" : "postgresql";

const { default: prisma } = await import("../lib/prisma");
const [command, ...args] = process.argv.slice(2);
try {
  let result: unknown;
  if (command === "create") {
    const { hashPassword } = await import("../lib/password");
    const id = randomUUID();
    const agency = await prisma.agency.create({ data: { name: "Tour E2E", slug: `tour-e2e-${id}` } });
    result = await prisma.user.create({ data: { agencyId: agency.id, email: `tour-${id}@agency.test`, name: "Pengguna Tour", role: args[0] ?? "owner", passwordHash: await hashPassword("tour-e2e-password-1") }, select: { id: true, email: true, agencyId: true } });
  } else if (command === "status") {
    result = await prisma.activity.findFirst({ where: { entityType: "ProductTour", entityId: args[0] }, select: { action: true } });
  } else if (command === "cleanup") {
    const agencies = await prisma.agency.findMany({ where: { id: { in: args }, slug: { startsWith: "tour-e2e-" } }, select: { id: true } });
    const ids = agencies.map((agency) => agency.id);
    await prisma.activity.deleteMany({ where: { agencyId: { in: ids } } });
    await prisma.user.deleteMany({ where: { agencyId: { in: ids } } });
    await prisma.agency.deleteMany({ where: { id: { in: ids } } });
    result = { cleaned: ids.length };
  } else throw new Error("Unknown tour fixture command.");
  process.stdout.write(JSON.stringify(result));
} finally {
  await prisma.$disconnect();
}
