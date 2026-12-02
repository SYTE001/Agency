import "@/lib/test-env";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import prisma from "@/lib/prisma";
import { PROVIDED_DATABASE_URL, TEST_DB_FILE } from "@/lib/test-env";
import { claimProductTour, finishProductTour, getProductTourStatus } from "@/lib/services/product-tour";

const agencyId = "tour-agency-a";
const user = { id: "tour-user-a", agencyId };
const otherUser = { id: "tour-user-b", agencyId };
const otherTenant = { id: "tour-user-c", agencyId: "tour-agency-b" };

before(async () => {
  if (!PROVIDED_DATABASE_URL) execFileSync(process.execPath, [path.join("node_modules", "prisma", "build", "index.js"), "migrate", "deploy", "--schema", "prisma/schema.sqlite.prisma"], { stdio: "pipe" });
  await prisma.agency.createMany({ data: [{ id: agencyId, name: "Tour A", slug: agencyId }, { id: otherTenant.agencyId, name: "Tour B", slug: otherTenant.agencyId }] });
  await prisma.user.createMany({ data: [user, otherUser, otherTenant].map((u) => ({ ...u, email: `${u.id}@tour.test`, name: u.id, role: "viewer", passwordHash: "unused" })) });
});

after(async () => {
  await prisma.$disconnect();
  if (TEST_DB_FILE) {
    fs.rmSync(TEST_DB_FILE, { force: true });
    fs.rmSync(`${TEST_DB_FILE}-journal`, { force: true });
  }
});

describe("per-user Product Tour persistence", () => {
  it("has no history for a new user", async () => {
    assert.equal(await getProductTourStatus(user), null);
  });

  it("atomically grants exactly one automatic start across concurrent tabs", async () => {
    const claims = await Promise.all([claimProductTour(user), claimProductTour(user)]);
    assert.equal(claims.filter(Boolean).length, 1);
    assert.equal(await getProductTourStatus(user), "started");
  });

  it("keeps users and tenants isolated", async () => {
    assert.equal(await getProductTourStatus(otherUser), null);
    assert.equal(await getProductTourStatus(otherTenant), null);
    assert.equal(await getProductTourStatus({ ...user, agencyId: otherTenant.agencyId }), null);
  });

  it("persists dismissal and prevents a repeat automatic launch", async () => {
    await finishProductTour(user, "dismissed");
    assert.equal(await getProductTourStatus(user), "dismissed");
    assert.equal(await claimProductTour(user), false);
  });

  it("does not overwrite a terminal state when replay ends", async () => {
    await finishProductTour(user, "completed");
    assert.equal(await getProductTourStatus(user), "dismissed");
  });

  it("persists completion without allowing a later skip to reset it", async () => {
    await claimProductTour(otherUser);
    await finishProductTour(otherUser, "completed");
    await finishProductTour(otherUser, "dismissed");
    assert.equal(await getProductTourStatus(otherUser), "completed");
    assert.equal(await claimProductTour(otherUser), false);
  });

  it("cannot change another tenant's saved state", async () => {
    await finishProductTour({ ...user, agencyId: otherTenant.agencyId }, "completed");
    assert.equal(await getProductTourStatus(user), "dismissed");
  });
});
