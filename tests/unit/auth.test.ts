import { describe, expect, it } from "vitest";
import { registrationSchema } from "../../packages/contracts/src/auth";
import { resolveActor, safeNext } from "../../apps/web/src/server/auth/policy";
const verified = { id: "a", email_confirmed_at: "2026-11-19T00:00:00Z", user_metadata: { role: "teacher" } };
describe("verified actor boundary", () => {
  it("ignores editable role metadata without a stored profile", () => expect(resolveActor(verified, null)).toBeNull());
  it("rejects unverified accounts", () => expect(resolveActor({ ...verified, email_confirmed_at: null }, { id: "a", role: "teacher", display_name: "A" })).toBeNull());
  it("rejects another identity's profile", () => expect(resolveActor(verified, { id: "b", role: "teacher", display_name: "B" })).toBeNull());
  it("uses the stored role", () => expect(resolveActor(verified, { id: "a", role: "student", display_name: "A" })).toEqual({ id: "a", role: "student", name: "A" }));
  it("rejects unknown roles", () => expect(resolveActor(verified, { id: "a", role: "admin", display_name: "A" })).toBeNull());
});
describe("redirect boundary", () => {
  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "/%2f%2fevil.test", "/login\r\nLocation: https://evil.test"])("rejects unsafe destination %s", value => expect(safeNext(value)).toBe("/dashboard"));
  it("keeps a safe application path", () => expect(safeNext("/reset-password")).toBe("/reset-password"));
});
describe("registration", () => {
  const valid = { name: "Student A", email: "a@example.test", password: "a-long-test-password", role: "student" };
  it.each([{ ...valid, role: "admin" }, { ...valid, password: "short" }, { ...valid, name: " " }, { ...valid, email: "bad" }])("rejects invalid registration %j", input => expect(registrationSchema.safeParse(input).success).toBe(false));
});
it("does not misclassify a failed profile lookup as missing role setup", () => {
  expect(() => resolveActor(verified, null, true)).toThrow("Profile lookup unavailable");
});