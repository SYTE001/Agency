import "dotenv/config";
import { prisma } from "../lib/prisma";
import { claimProductTour, finishProductTour, getProductTourStatus } from "../lib/services/product-tour";

// The seeded owner represents an account that existed before the tour shipped.
// Marking it complete keeps existing browser regressions focused on their own
// behavior; tour specs create fresh users and verify first-login onboarding.
const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
if (!email) throw new Error("OWNER_EMAIL wajib diisi untuk seed E2E onboarding.");

try {
  const owner = await prisma.user.findUnique({ where: { email }, select: { id: true, agencyId: true } });
  if (!owner) throw new Error(`Owner E2E tidak ditemukan: ${email}`);
  if (await getProductTourStatus(owner) === null) {
    await claimProductTour(owner);
    await finishProductTour(owner, "completed");
  }
} finally {
  await prisma.$disconnect();
}
