import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadinessCheck } from "../../apps/web/src/features/attempts/readiness";

// Vitest's TSX transform uses the classic React runtime; Next uses its own.
beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());

it("keeps pairing discoverable without an activity link and offers context entry", () => {
  const html = renderToStaticMarkup(React.createElement(ReadinessCheck, { studentId: "test" }));
  expect(html).toContain("Pair for readiness");
  expect(html).toContain('name="classId"');
  expect(html).toContain('name="activityId"');
  expect(html).toContain("This does not start an exam");
  expect(html).toContain("Advanced testing options");
});

it("shows pairing without context entry when a target is supplied", () => {
  const html = renderToStaticMarkup(React.createElement(ReadinessCheck, {
    studentId: "test", target: { classId: "class", activityId: "activity" },
  }));
  expect(html).toContain("Pair for readiness");
  expect(html).not.toContain('name="classId"');
});
