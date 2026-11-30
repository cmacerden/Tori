"use client";
import { useEffect } from "react";
import { requestExtension } from "./extension-bridge";
import { clearOtherDrafts } from "./player-state";

export function ExtensionAccount({ studentId }: { studentId?: string }) {
  useEffect(() => {
    // This is local state cleanup only; it cannot issue readiness or start an exam.
    void requestExtension(studentId ? { type: "identify", studentId } : { type: "clear" }, 1_000).catch(() => undefined);
    try { clearOtherDrafts(localStorage, studentId); } catch { /* Storage may be disabled. The player reports persistence failures. */ }
    const logout = (event: Event) => {
      if (event.target instanceof HTMLFormElement && event.target.hasAttribute("data-tori-logout")) {
        try { clearOtherDrafts(localStorage); } catch { /* Do not block account logout. */ }
      }
    };
    document.addEventListener("submit", logout, true);
    return () => document.removeEventListener("submit", logout, true);
  }, [studentId]);
  return null;
}
