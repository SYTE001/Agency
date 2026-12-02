import { describe, expect, it } from "vitest";
import { ROLES } from "@/lib/constants";
import { can } from "@/lib/authorization";
import { getTourSteps, positionTourCard } from "@/lib/product-tour";

describe("Product Tour definition", () => {
  it("covers all eleven modules for an owner in workflow order", () => {
    expect(getTourSteps("owner").map((s) => s.id)).toEqual(["overview", "creators", "brands", "products", "campaigns", "content", "live", "tasks", "finance", "reports", "settings"]);
  });

  for (const role of ROLES) {
    it(`only offers permitted routes for ${role}`, () => {
      for (const step of getTourSteps(role)) {
        expect(step.route).toMatch(/^\/[a-z/]+$/);
        if (step.resource) expect(can(role, step.resource, "read")).toBe(true);
      }
      expect(getTourSteps(role).at(-1)?.route).toBe("/settings/help");
    });
  }

  it("omits restricted finance and content modules", () => {
    expect(getTourSteps("creator_manager").some((s) => s.id === "finance")).toBe(false);
    expect(getTourSteps("live_manager").some((s) => s.id === "content")).toBe(false);
    expect(getTourSteps("finance").some((s) => s.id === "live")).toBe(false);
  });
});

describe("Product Tour positioning", () => {
  it("positions beside expanded and collapsed desktop sidebars", () => {
    for (const width of [220, 44]) {
      const target = { left: 8, top: 80, width, height: 36 };
      expect(positionTourCard(target, { width: 344, height: 260 }, { width: 1280, height: 800 })).toEqual({ left: 8 + width + 14, top: 80 });
    }
  });

  it("places the card above bottom drawer links without covering the spotlight", () => {
    const target = { left: 3, top: 650, width: 282, height: 46 };
    const position = positionTourCard(target, { width: 344, height: 260 }, { width: 390, height: 844 });
    expect(position.left).toBe(12);
    expect(position.top + 260).toBeLessThan(target.top);
  });

  it("keeps the card inside small mobile and landscape visual viewports", () => {
    for (const viewport of [{ width: 320, height: 640 }, { width: 844, height: 390 }, { width: 360, height: 400, top: 100, left: 20 }]) {
      const card = { width: Math.min(344, viewport.width - 24), height: 260 };
      const position = positionTourCard({ left: 8, top: 560, width: 272, height: 36 }, card, viewport);
      expect(position.left).toBeGreaterThanOrEqual((viewport.left ?? 0) + 12);
      expect(position.top).toBeGreaterThanOrEqual((viewport.top ?? 0) + 12);
      expect(position.left + card.width).toBeLessThanOrEqual((viewport.left ?? 0) + viewport.width - 12);
      expect(position.top + card.height).toBeLessThanOrEqual((viewport.top ?? 0) + viewport.height - 12);
    }
  });
});
