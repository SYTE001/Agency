"use server";

import { requireUser } from "@/lib/auth";
import { claimProductTour, finishProductTour, getProductTourStatus } from "@/lib/services/product-tour";

export async function readTourStatus() {
  return getProductTourStatus(await requireUser());
}

export async function claimTour() {
  return claimProductTour(await requireUser());
}

export async function finishTour(status: "dismissed" | "completed") {
  if (status !== "dismissed" && status !== "completed") throw new Error("Status tour tidak valid.");
  await finishProductTour(await requireUser(), status);
}
