"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { positionTourCard, type TourStep } from "@/lib/product-tour";
import { findTarget, isPageReady, targetRect, waitUntil } from "./tour-dom";
import "./tour.css";

type Props = {
  steps: TourStep[];
  index: number;
  navigate: (route: string) => void;
  prepareNavigation: (showNavigation: boolean) => void;
  onMove: (direction: 1 | -1) => void;
  onDismiss: () => void;
};

export function TourOverlay({ steps, index, navigate, prepareNavigation, onMove, onDismiss }: Props) {
  const step = steps[index];
  const [resolved, setResolved] = useState<{ id: string; element: HTMLElement } | null>(null);
  const [hasShown, setHasShown] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const hole = useRef<SVGRectElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  const maskId = useId().replace(/:/g, "");
  const target = resolved?.id === step.id ? resolved.element : null;
  const open = hasShown || target !== null;

  useEffect(() => {
    const controller = new AbortController();
    const resolve = async () => {
      prepareNavigation(false);
      if (window.location.pathname !== step.route) navigate(step.route);
      const pageReady = await waitUntil(() => window.location.pathname === step.route && isPageReady(step), controller.signal, 15_000);
      if (controller.signal.aborted) return;
      if (pageReady) prepareNavigation(Boolean(step.navigation));
      const ready = pageReady && await waitUntil(() => Boolean(findTarget(step)), controller.signal, 4_000);
      if (controller.signal.aborted) return;
      const element = ready ? findTarget(step) : null;
      if (!element) {
        setAnnouncement(`${step.title} tidak tersedia. Melanjutkan ke modul berikutnya.`);
        onMove(1);
        return;
      }
      element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      setResolved({ id: step.id, element });
      setHasShown(true);
    };
    void resolve();
    return () => controller.abort();
  }, [step, navigate, prepareNavigation, onMove]);

  useLayoutEffect(() => {
    if (!open || !dialog.current) return;
    const modal = dialog.current;
    if (!modal.open) modal.showModal();
    return () => { if (modal.open) modal.close(); };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    let frame = 0;
    let missingSince = 0;
    let lastTarget: HTMLElement | null = null;
    const update = () => {
      frame = 0;
      if (!card.current || !dialog.current) return;
      const current = target ? findTarget(step) : null;
      const rect = current ? targetRect(current) : null;
      if (current && current !== lastTarget) {
        lastTarget = current;
        current.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      }
      const viewport = window.visualViewport;
      const bounds = { width: viewport?.width ?? window.innerWidth, height: viewport?.height ?? window.innerHeight, left: viewport?.offsetLeft ?? 0, top: viewport?.offsetTop ?? 0 };
      const size = card.current.getBoundingClientRect();
      const position = rect
        ? positionTourCard(rect, size, bounds)
        : { left: (bounds.left + (bounds.width - size.width) / 2), top: Math.max(12, bounds.top + (bounds.height - size.height) / 2) };
      card.current.style.left = `${position.left}px`;
      card.current.style.top = `${position.top}px`;
      // DOM-only geometry updates avoid rerendering the tour on each scroll.
      for (const [key, value] of Object.entries({ x: rect?.left ?? 0, y: rect?.top ?? 0, width: rect?.width ?? 0, height: rect?.height ?? 0 })) hole.current?.setAttribute(key, String(value));
      if (outline.current) {
        outline.current.style.display = rect ? "block" : "none";
        if (rect) Object.assign(outline.current.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      }
      card.current.dataset.targetVisible = String(Boolean(rect));
      if (target && !rect) {
        missingSince ||= Date.now();
        if (Date.now() - missingSince > 4_000) onMove(1);
      } else missingSince = 0;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const resize = () => { prepareNavigation(Boolean(step.navigation)); schedule(); };
    const observer = new ResizeObserver(schedule);
    if (card.current) observer.observe(card.current);
    if (target) observer.observe(target);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    const timer = setInterval(schedule, 200);
    update();
    if (target) heading.current?.focus({ preventScroll: true });
    else dialog.current?.focus({ preventScroll: true });
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule, true);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
    };
  }, [open, target, step, onMove, prepareNavigation]);

  if (!open) return null;
  return createPortal(
    <dialog
      ref={dialog}
      className="product-tour-dialog"
      aria-label="Product Tour AgencyOS"
      aria-modal="true"
      aria-describedby={target ? `${maskId}-description` : undefined}
      tabIndex={-1}
      lang="id"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onKeyDownCapture={(event) => {
        // Keep shell shortcuts (including command search) out of the modal.
        event.stopPropagation();
        if (event.key === "Tab") {
          const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
          const current = document.activeElement instanceof HTMLButtonElement ? buttons.indexOf(document.activeElement) : -1;
          if (current < 0 || (event.shiftKey ? current === 0 : current === buttons.length - 1)) {
            event.preventDefault();
            (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
          }
          return;
        }
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (target && event.key === "ArrowRight") { event.preventDefault(); onMove(1); }
        if (target && event.key === "ArrowLeft") { event.preventDefault(); onMove(-1); }
      }}
    >
      <svg className="product-tour-scrim" aria-hidden="true" width="100%" height="100%">
        <defs><mask id={maskId}><rect width="100%" height="100%" fill="white" /><rect ref={hole} rx="8" fill="black" width="0" height="0" /></mask></defs>
        <rect width="100%" height="100%" fill="rgb(0 0 0 / 0.42)" mask={`url(#${maskId})`} />
      </svg>
      <div ref={outline} className="product-tour-outline" aria-hidden="true" />
      <div ref={card} className="product-tour-card rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-sm" data-tour-card data-target-visible="false">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-muted-foreground">Product Tour <span aria-hidden="true">·</span> {index + 1} dari {steps.length}</p>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Tutup Product Tour" onClick={onDismiss}><X /></Button>
        </div>
        {target ? <div className="product-tour-content mt-2" key={step.id}>
          <h2 ref={heading} tabIndex={-1} className="text-base font-semibold tracking-tight outline-none">{step.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground" id={`${maskId}-description`}>{step.description}</p>
          <p className="mt-3 text-xs text-muted-foreground">Gunakan ← → untuk berpindah. Esc untuk menutup.</p>
        </div> : <output className="my-5 block text-sm text-muted-foreground">Menyiapkan modul berikutnya…</output>}
        <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
          <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>Lewati</Button>
          <div className="flex gap-1.5">
            <Button type="button" variant="outline" size="sm" disabled={index === 0 || !target} onClick={() => onMove(-1)}><ArrowLeft /> Kembali</Button>
            <Button type="button" size="sm" disabled={!target} onClick={() => onMove(1)}>{index === steps.length - 1 ? "Selesai" : "Lanjut"}{index < steps.length - 1 && <ArrowRight />}</Button>
          </div>
        </div>
      </div>
      <output className="sr-only" aria-live="polite">{announcement}</output>
    </dialog>, document.body,
  );
}
