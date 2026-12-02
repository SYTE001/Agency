import type { Rect, TourStep } from "@/lib/product-tour";

export function isVisible(element: HTMLElement) {
  if (!element.isConnected || !element.getClientRects().length) return false;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.visibility === "hidden" || style.display === "none" || style.opacity === "0") return false;
  }
  return true;
}

export function hasBlockingDialog() {
  return [...document.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"][aria-modal="true"]')].some(isVisible);
}

export function workspaceReady() {
  return [...document.querySelectorAll<HTMLElement>("main [data-tour-page]")].some(isVisible) &&
    !document.querySelector(".login-nav-in-flight, .splash-active") && !hasBlockingDialog();
}

export function waitUntil(check: () => boolean, signal: AbortSignal, timeout = 10_000): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const start = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const finish = (value: boolean) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      resolve(value);
    };
    const abort = () => finish(false);
    const tick = () => {
      if (signal.aborted) return finish(false);
      if (check()) return finish(true);
      if (Date.now() - start >= timeout) return finish(false);
      timer = setTimeout(tick, 80);
    };
    signal.addEventListener("abort", abort, { once: true });
    tick();
  });
}

export function pageSelector(step: TourStep) {
  return `main [data-tour-page="${step.id}"]`;
}

export function isPageReady(step: TourStep) {
  return [...document.querySelectorAll<HTMLElement>(pageSelector(step))].some(isVisible);
}

export function findTarget(step: TourStep): HTMLElement | null {
  if (!isPageReady(step)) return null;
  const selector = step.navigation ? `[data-tour-nav="${step.id}"]` : pageSelector(step);
  return [...document.querySelectorAll<HTMLElement>(selector)].find(isVisible) ?? null;
}

export function targetRect(target: HTMLElement): Rect | null {
  const r = target.getBoundingClientRect();
  const padding = 5;
  const left = Math.max(2, r.left - padding);
  const top = Math.max(2, r.top - padding);
  const right = Math.min(window.innerWidth - 2, r.right + padding);
  const bottom = Math.min(window.innerHeight - 2, r.bottom + padding);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}
