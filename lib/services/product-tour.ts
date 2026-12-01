import { createHash } from "node:crypto";
import prisma from "@/lib/prisma";
import { PRODUCT_TOUR_VERSION, type TourStatus } from "@/lib/product-tour";

type TourUser = { id: string; agencyId: string };

// A deterministic Activity ID gives automatic launch an atomic, cross-tab claim.
// This reuses the existing indexed, tenant-scoped store without a schema change.
function recordId(user: TourUser) {
  return `tour_${createHash("sha256").update(JSON.stringify([PRODUCT_TOUR_VERSION, user.agencyId, user.id])).digest("hex")}`;
}

function scope(user: TourUser) {
  return { id: recordId(user), agencyId: user.agencyId, entityType: "ProductTour", entityId: user.id, actorId: user.id };
}

export async function getProductTourStatus(user: TourUser): Promise<TourStatus | null> {
  const record = await prisma.activity.findFirst({ where: scope(user), select: { action: true } });
  return record ? record.action as TourStatus : null;
}

export async function claimProductTour(user: TourUser): Promise<boolean> {
  try {
    await prisma.activity.create({ data: { ...scope(user), action: "started", details: `Product Tour v${PRODUCT_TOUR_VERSION}` } });
    return true;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return false;
    throw error;
  }
}

export async function finishProductTour(user: TourUser, status: "dismissed" | "completed") {
  // Replay is read-only. Completion is monotonic, even when two tabs finish late.
  await prisma.activity.updateMany({ where: { ...scope(user), action: "started" }, data: { action: status } });
}
