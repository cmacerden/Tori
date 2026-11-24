import { beforeEach, describe, expect, it, vi } from "vitest";
const { files, existsSync, writeFileSync } = vi.hoisted(() => ({
  files: new Map<string, string>(), existsSync: vi.fn(() => false),
  writeFileSync: vi.fn((path: string, content: string) => { files.set(path, content); }),
}));
vi.mock("node:fs", () => ({ mkdirSync: vi.fn(), existsSync, writeFileSync }));
const root = ".superpowers/sdd/2026-11-19-tori-p02-built-in-exams/grading-fixture";
beforeEach(() => {
  vi.resetModules();
  files.clear();
  existsSync.mockReturnValue(false);
  vi.spyOn(process, "loadEnvFile").mockImplementation(() => {});
  process.env.TORI_HOSTED_TEST_PROJECT = "synthetic";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://synthetic.supabase.co";
});
describe("bounded grading browser fixture", () => {
  it("creates three finalized synthetic attempts, seed and bounded cleanup", async () => {
    await import("../../tests/hosted/prepare-grading-fixture.mjs");
    const fixture = JSON.parse(files.get(root + ".json")!);
    expect(fixture.attempts).toHaveLength(3);
    expect(Object.keys(fixture.actors)).toHaveLength(4);
    for (const actor of Object.values(fixture.actors) as { email: string }[]) expect(actor.email).toMatch(/@example\.invalid$/);
    const sql = files.get(root + "-seed.sql")!;
    expect(sql.match(/insert into private.final_answers/g)).toHaveLength(3);
    expect(sql).toContain("first_started_at");
    expect(sql).toContain("'final',200,500,true");
    expect(sql).toContain("'final',0,500,false");
    expect(files.get(root + "-cleanup.sql")).toContain(`where id = '${fixture.classId}' and teacher_id = '${fixture.actors.teacher.id}'`);
  });
  it("does not replace an existing fixture", async () => {
    existsSync.mockReturnValue(true);
    await expect(import("../../tests/hosted/prepare-grading-fixture.mjs")).rejects.toThrow(/cleaned up/);
  });
  it("refuses a different hosted project", async () => {
    process.env.TORI_HOSTED_TEST_PROJECT = "different";
    await expect(import("../../tests/hosted/prepare-grading-fixture.mjs")).rejects.toThrow(/matching development project/);
  });
});
