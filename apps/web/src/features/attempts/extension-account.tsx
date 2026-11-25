"use client";
import { useEffect } from "react";
import { requestExtension } from "./extension-bridge";

export function ExtensionAccount({ studentId }: { studentId?: string }) {
  useEffect(() => {
    // This is local state cleanup only; it cannot issue readiness or start an exam.
    void requestExtension(studentId ? { type: "identify", studentId } : { type: "clear" }, 1_000).catch(() => undefined);
  }, [studentId]);
  return null;
}
