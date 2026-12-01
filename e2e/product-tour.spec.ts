import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

test.setTimeout(180_000);
const agencies: string[] = [];
const password = "tour-e2e-password-1";
const tour = (page: Page) => page.getByRole("dialog", { name: "Product Tour AgencyOS" });

function fixture(command: string, ...args: string[]) {
  return JSON.parse(execFileSync(process.execPath, [path.resolve("node_modules/tsx/dist/cli.mjs"), path.resolve("scripts/tour-e2e-fixture.mts"), command, ...args], { encoding: "utf8" }));
}

async function createUser(role = "owner"): Promise<{ id: string; email: string; agencyId: string }> {
  const user = fixture("create", role);
  agencies.push(user.agencyId);
  return user;
}

async function login(page: Page, email: string) {
  await page.goto("/login");
  await expect(tour(page)).toHaveCount(0);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#submitBtn").click();
  await page.waitForURL("**/overview");
}

async function ready(page: Page, title?: string) {
  await expect(tour(page)).toBeVisible({ timeout: 30_000 });
  if (title) await expect(tour(page).getByRole("heading", { name: title, exact: true })).toBeVisible({ timeout: 25_000 });
  await expect(tour(page).locator("[data-tour-card]")).toHaveAttribute("data-target-visible", "true");
}

async function saved(userId: string): Promise<{ action: string } | null> {
  return fixture("status", userId);
}

test.afterAll(() => { fixture("cleanup", ...agencies); });

test("first login, skip, repeat login, replay, and user isolation", async ({ page }) => {
  const user = await createUser();
  await login(page, user.email);
  await ready(page, "Selamat datang di AgencyOS");
  await expect(page.locator('main [data-tour-page="overview"]')).toBeVisible();
  await tour(page).getByRole("button", { name: "Lewati", exact: true }).click();
  await expect(tour(page)).toHaveCount(0);
  await expect.poll(async () => (await saved(user.id))?.action).toBe("dismissed");
  await page.getByRole("button", { name: /keluar/i }).click();
  await login(page, user.email);
  await expect(page.locator('main [data-tour-page="overview"]')).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(tour(page)).toHaveCount(0);
  await page.goto("/settings/help");
  await page.getByRole("button", { name: "Mulai Product Tour" }).click();
  await ready(page, "Selamat datang di AgencyOS");
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
  expect((await saved(user.id))?.action).toBe("dismissed");
  await expect(page.locator("main")).toBeFocused();
  await page.getByRole("button", { name: /keluar/i }).click();
  const second = await createUser();
  await login(page, second.email);
  await ready(page, "Selamat datang di AgencyOS");
  await tour(page).getByRole("button", { name: "Lewati", exact: true }).click();
});

test("completes every permitted route, supports Back and keyboard, and preserves completion on replay", async ({ page }) => {
  const user = await createUser();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await login(page, user.email);
  await ready(page, "Selamat datang di AgencyOS");
  await page.keyboard.press("ArrowRight");
  await ready(page, "Creators");
  await page.keyboard.press("ArrowLeft");
  await ready(page, "Selamat datang di AgencyOS");
  for (const title of ["Creators", "Brands", "Products", "Campaigns", "Content", "LIVE", "Tasks", "Finance", "Reports", "Settings & bantuan"]) {
    await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
    await ready(page, title);
    await expect(page.locator("main [data-tour-page]").first()).toBeVisible();
  }
  await tour(page).getByRole("button", { name: "Selesai", exact: true }).click();
  await expect(tour(page)).toHaveCount(0);
  await expect.poll(async () => (await saved(user.id))?.action).toBe("completed");
  await page.getByRole("button", { name: "Mulai Product Tour" }).click();
  await ready(page);
  await tour(page).getByRole("button", { name: "Lewati", exact: true }).click();
  expect((await saved(user.id))?.action).toBe("completed");
  expect(errors).toEqual([]);
});

test("restricted roles see only permitted modules and Help without admin tabs", async ({ page }) => {
  const user = await createUser("live_manager");
  const paths: string[] = [];
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) paths.push(new URL(frame.url()).pathname); });
  await login(page, user.email);
  await ready(page);
  for (const title of ["Creators", "Brands", "Products", "Campaigns", "LIVE", "Tasks", "Reports", "Settings & bantuan"]) {
    await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
    await ready(page, title);
  }
  await tour(page).getByRole("button", { name: "Selesai", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "Pengaturan", exact: true });
  await expect(nav.getByRole("link")).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Bantuan & Panduan" })).toBeVisible();
  expect(paths).not.toContain("/content");
  expect(paths).not.toContain("/finance");
  expect(paths).not.toContain("/settings");
});

for (const mode of ["light", "dark"] as const) {
  test(`mobile drawer, focus containment, responsive positioning, and ${mode} theme`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    await page.addInitScript((theme) => localStorage.setItem("taos-theme", theme), mode);
    const user = await createUser();
    await login(page, user.email);
    await ready(page);
    await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
    await ready(page, "Creators");
    await expect(page.getByRole("dialog", { name: "Menu navigasi" })).toBeVisible();
    const box = await tour(page).locator("[data-tour-card]").boundingBox();
    if (!box) throw new Error("Tour card has no bounding box.");
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(await tour(page).evaluate((element) => element.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Pencarian global" })).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
    await page.keyboard.press("Shift+Tab");
    expect(await tour(page).evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`tour-mobile-${mode}.png`) });
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page, "Creators");
    await page.screenshot({ path: testInfo.outputPath(`tour-desktop-${mode}.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page, "Creators");
    if (mode === "dark") {
      for (const title of ["Brands", "Products", "Campaigns", "Content", "LIVE", "Tasks", "Finance", "Reports", "Settings & bantuan"]) {
        await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
        await ready(page, title);
      }
      await page.screenshot({ path: testInfo.outputPath("tour-mobile-settings.png") });
    }
    await page.keyboard.press("Escape");
    await expect(tour(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Buka menu", exact: true })).toBeVisible();
  });
}

test("does not hijack a new user's deep-linked destination", async ({ page }) => {
  const user = await createUser();
  await page.goto("/login?next=%2Fcreators");
  await page.locator("#email").fill(user.email);
  await page.locator("#password").fill(password);
  await page.locator("#submitBtn").click();
  await page.waitForURL("**/creators");
  await page.waitForTimeout(1_500);
  await expect(tour(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/creators$/);
  expect(await saved(user.id)).toBe(null);
  await page.goto("/overview");
  await expect(page.locator('main [data-tour-page="overview"]')).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(tour(page)).toHaveCount(0);
  await page.goto("/settings/help");
  await page.getByRole("button", { name: "Mulai Product Tour" }).click();
  await ready(page, "Selamat datang di AgencyOS");
  await tour(page).getByRole("button", { name: "Lewati", exact: true }).click();
  expect(await saved(user.id)).toBe(null);
});

test("waits for route content before displaying the next tooltip", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === "/creators", async (route) => {
    await gate;
    await route.continue();
  });
  const user = await createUser();
  await login(page, user.email);
  await ready(page);
  await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
  await expect(tour(page).getByRole("status").filter({ hasText: "Menyiapkan" })).toBeVisible();
  await expect(tour(page).getByRole("heading", { name: "Creators", exact: true })).toHaveCount(0);
  await expect(tour(page).getByRole("button", { name: "Lanjut", exact: true })).toBeDisabled();
  release();
  await ready(page, "Creators");
  await tour(page).getByRole("button", { name: "Lewati", exact: true }).click();
});

test("collapsed sidebar, hidden target, and recovery", async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem("taos-sidebar-collapsed", "1"));
  const user = await createUser();
  await login(page, user.email);
  await ready(page);
  await page.addStyleTag({ content: '[data-tour-nav="creators"] { display: none !important; }' });
  await tour(page).getByRole("button", { name: "Lanjut", exact: true }).click();
  await ready(page, "Brands");
  await expect(tour(page).getByRole("heading", { name: "Creators", exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("tour-collapsed.png") });
  await tour(page).getByRole("button", { name: "Tutup Product Tour" }).click();
  await expect(tour(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("taos-sidebar-collapsed"))).toBe("1");
});
