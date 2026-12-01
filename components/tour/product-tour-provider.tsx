"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { SessionUser } from "@/lib/auth";
import { claimTour, finishTour, readTourStatus } from "@/app/actions/product-tour";
import { getTourSteps } from "@/lib/product-tour";
import { hasBlockingDialog, waitUntil, workspaceReady } from "./tour-dom";
import { TourOverlay } from "./tour-overlay";

type TourContextValue = { restart: () => void; active: boolean };
const TourContext = createContext<TourContextValue | null>(null);

export function useProductTour() {
  const context = useContext(TourContext);
  if (!context) throw new Error("Product Tour memerlukan ProductTourProvider.");
  return context;
}

export function ProductTourProvider({ user, prepareNavigation, closeNavigation, children }: {
  user: SessionUser;
  prepareNavigation: (showNavigation: boolean) => void;
  closeNavigation: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const steps = useMemo(() => getTourSteps(user.role), [user.role]);
  const [run, setRun] = useState<{ mode: "automatic" | "replay"; index: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const automaticChecked = useRef(false);
  // A tab that first opened on a deep link has already been oriented by the
  // user's own navigation. Keep onboarding suppressed for that tab session
  // (survives reloads, no persistence write); Settings still offers replay.
  const deferredKey = `taos-tour-deferred:${user.id}`;
  const restoreFocus = useRef<HTMLElement | null>(null);
  const pendingSave = useRef<"dismissed" | "completed" | null>(null);

  const save = useCallback(async (status: "dismissed" | "completed") => {
    pendingSave.current = status;
    try {
      await finishTour(status);
      pendingSave.current = null;
      setNotice(null);
    } catch {
      setNotice("Status tour belum tersimpan. Coba simpan lagi saat koneksi tersedia.");
    }
  }, []);

  const end = useCallback((status: "dismissed" | "completed") => {
    if (run?.mode === "automatic") void save(status);
    setRun(null);
    busy.current = false;
    closeNavigation();
    requestAnimationFrame(() => {
      const target = restoreFocus.current;
      if (target?.isConnected && target !== document.body && target.getClientRects().length) target.focus({ preventScroll: true });
      else document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
    });
  }, [run, save, closeNavigation]);

  const restart = useCallback(() => {
    if (busy.current || hasBlockingDialog()) return;
    busy.current = true;
    automaticChecked.current = true;
    restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setRun({ mode: "replay", index: 0 });
  }, []);

  useEffect(() => {
    if (automaticChecked.current) return;
    const controller = new AbortController();
    let cancelled = false;
    const start = async () => {
      try {
        if (sessionStorage.getItem(deferredKey)) {
          automaticChecked.current = true;
          return;
        }
        // The authenticated shell can stream before its page. Do not navigate
        // away from a loading screen or take focus from another dialog.
        if (!await waitUntil(workspaceReady, controller.signal, 60_000)) return;
        if (busy.current || cancelled) return;
        // Do not pull a user away from a deep link on their first visit. The
        // canonical workspace home is the only safe automatic start point.
        if (window.location.pathname.replace(/\/$/, "") !== "/overview") {
          sessionStorage.setItem(deferredKey, "1");
          automaticChecked.current = true;
          return;
        }
        if (await readTourStatus() !== null || cancelled) {
          automaticChecked.current = true;
          return;
        }
        if (!await waitUntil(workspaceReady, controller.signal, 60_000) || busy.current || cancelled) return;
        busy.current = true;
        const claimed = await claimTour();
        automaticChecked.current = true;
        if (!claimed || cancelled) {
          busy.current = false;
          return;
        }
        restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setRun({ mode: "automatic", index: 0 });
      } catch {
        // Persistence being unavailable must never block access to the app.
        busy.current = false;
      }
    };
    void start();
    return () => { cancelled = true; controller.abort(); };
  }, [deferredKey]);

  const move = useCallback((direction: 1 | -1) => {
    if (!run) return;
    const index = run.index + direction;
    if (index >= steps.length) return end("completed");
    if (index < 0) return;
    setRun({ ...run, index });
  }, [run, steps.length, end]);

  const navigate = useCallback((route: string) => {
    router.push(route, { scroll: false });
  }, [router]);

  return (
    <TourContext.Provider value={{ restart, active: run !== null }}>
      {children}
      {run && <TourOverlay
        key={`${user.agencyId}:${user.id}`}
        steps={steps}
        index={run.index}
        navigate={navigate}
        prepareNavigation={prepareNavigation}
        onMove={move}
        onDismiss={() => end("dismissed")}
      />}
      {notice && <div aria-live="polite" className="fixed bottom-4 right-4 z-50 max-w-sm rounded-lg border bg-card p-4 text-sm text-foreground shadow-sm">
        <p>{notice}</p>
        <div className="mt-2 flex gap-4">
          <button type="button" className="underline underline-offset-4" onClick={() => { if (pendingSave.current) void save(pendingSave.current); }}>Simpan lagi</button>
          <button type="button" className="underline underline-offset-4" onClick={() => setNotice(null)}>Tutup</button>
        </div>
      </div>}
    </TourContext.Provider>
  );
}
