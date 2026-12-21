"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { C } from "./theme";

/**
 * Fresh data without leaving the page: the refresh button in the top bar, pull-to-refresh on phones
 * (the installed iPhone app has no browser reload), and an automatic refresh when the app comes back
 * to the front after a while. Pages are re-read from the server; nothing typed in a form is lost.
 */

const SPIN = "@keyframes dp-spin{to{transform:rotate(360deg)}}";
function Arrow({ size = 18, spin = false, turn = 0 }: { size?: number; spin?: boolean; turn?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
      style={{ animation: spin ? "dp-spin .8s linear infinite" : undefined, transform: spin ? undefined : `rotate(${turn}deg)`, transition: spin ? undefined : "transform .1s" }}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" />
    </svg>
  );
}

export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" onClick={() => start(() => router.refresh())} disabled={pending} aria-label={pending ? "Refreshing" : "Refresh"} title="Refresh"
      style={{ width: 40, height: 40, flex: "none", borderRadius: 10, border: `1px solid ${C.line}`, background: "#fff", display: "grid", placeItems: "center", color: C.ink, cursor: pending ? "wait" : "pointer" }}>
      <style>{SPIN}</style>
      <Arrow spin={pending} />
    </button>
  );
}

const PULL = 70; // pixels of pull that trigger a refresh

/** Pull down at the top of the page to refresh (touch screens). Also refreshes when the app returns after 30 seconds away. */
export function PullToRefresh({ scroller = ".dp-main" }: { scroller?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [pull, setPull] = useState(0);
  const startY = useRef<number | null>(null);
  const startX = useRef(0);
  const pullRef = useRef(0);
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    const el = document.querySelector<HTMLElement>(scroller);
    if (!el) return;
    const down = (e: TouchEvent) => {
      // Only from the very top, and not inside dialogs, menus or fields.
      const t = e.target as HTMLElement;
      if (el.scrollTop > 0 || e.touches.length !== 1 || t.closest("[role=dialog], input, textarea, select, .dp-no-pull")) { startY.current = null; return; }
      startY.current = e.touches[0].clientY; startX.current = e.touches[0].clientX;
    };
    const move = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current, dx = Math.abs(e.touches[0].clientX - startX.current);
      if (dy <= 0 || dx > dy || el.scrollTop > 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = Math.min(dy * 0.5, PULL * 1.4);
      setPull(pullRef.current);
    };
    const up = () => {
      if (startY.current !== null && pullRef.current >= PULL) start(() => router.refresh());
      startY.current = null; pullRef.current = 0; setPull(0);
    };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchmove", move, { passive: true });
    el.addEventListener("touchend", up);
    el.addEventListener("touchcancel", up);
    return () => { el.removeEventListener("touchstart", down); el.removeEventListener("touchmove", move); el.removeEventListener("touchend", up); el.removeEventListener("touchcancel", up); };
  }, [scroller, router]);

  // Back to the app after a while (phone unlocked, switched back from WhatsApp or Maps): show fresh data.
  useEffect(() => {
    const vis = () => {
      if (document.visibilityState === "hidden") { hiddenAt.current = Date.now(); return; }
      if (hiddenAt.current && Date.now() - hiddenAt.current > 30_000) start(() => router.refresh());
      hiddenAt.current = null;
    };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [router]);

  const show = pending || pull > 8;
  if (!show) return null;
  const ready = pull >= PULL;
  return (
    <div role="status" aria-live="polite" style={{ position: "fixed", top: `calc(env(safe-area-inset-top, 0px) + ${pending ? 64 : 16 + pull}px)`, left: "50%", transform: "translateX(-50%)", zIndex: 60,
      display: "flex", alignItems: "center", gap: 8, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 999, padding: "8px 14px", boxShadow: "0 6px 20px rgba(0,0,0,.12)",
      fontSize: 13.5, fontWeight: 600, color: C.ink, pointerEvents: "none" }}>
      <style>{SPIN}</style>
      <Arrow size={16} spin={pending} turn={pending ? 0 : Math.round((pull / PULL) * 270)} />
      {pending ? "Refreshing…" : ready ? "Release to refresh" : "Pull to refresh"}
    </div>
  );
}
