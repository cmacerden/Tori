import { expect, it } from "vitest";
import { createInviteCode } from "../../apps/web/src/server/classes/codes";
it("creates 128-bit URL-safe codes with a separate keyed digest", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const invite = createInviteCode("a".repeat(32));
    expect(invite.code).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(invite.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(seen.has(invite.code)).toBe(false);
    seen.add(invite.code);
  }
});
it("refuses a missing or weak server secret", () => {
  expect(() => createInviteCode("")).toThrow();
  expect(() => createInviteCode("weak")).toThrow();
});