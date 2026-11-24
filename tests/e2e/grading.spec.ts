import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
test.use({ trace: "off", actionTimeout: 15_000 }); // Never retain password/token-bearing network traces.

test("grade pages require a signed-in account", async ({ page }) => {
  for (const route of ["/student/grades", "/teacher/classes/11111111-1111-4111-8111-111111111111/quizzes/22222222-2222-4222-8222-222222222222/grades"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login/);
  }
});

// Opt-in, bounded synthetic fixtures; never an implicit write to a hosted project.
const fixturePath = process.env.TORI_GRADING_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  project: string; classId: string; quizId: string; password: string; attempts: string[];
  actors: Record<"teacher" | "student" | "otherteacher" | "otherstudent", { email: string }>;
} : undefined;
if (fixture) {
  process.loadEnvFile("apps/web/.env.local");
  const target = process.env.TORI_HOSTED_TEST_PROJECT;
  if (!target || fixture.project !== target || new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname !== `${target}.supabase.co` ||
    !Object.values(fixture.actors).every(actor => /^p02-grading-(teacher|student|otherteacher|otherstudent)-[a-f0-9]+@example\.invalid$/.test(actor.email))) {
    throw new Error("Explicit matching development project and synthetic grading fixture required.");
  }
}

test.describe("authenticated grade review", () => {
  test.skip(!fixture, "Provision the synthetic grading fixture and set TORI_GRADING_FIXTURE.");
  const login = async (page: Page, role: keyof NonNullable<typeof fixture>["actors"]) => {
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(fixture!.actors[role].email);
      await page.getByLabel("Password", { exact: true }).fill(fixture!.password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${role.includes("teacher") ? "teacher" : "student"}$`));
  };

  test("review, conflicts, release, highest retake and re-release", async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const teacherContext = await browser.newContext({ baseURL });
    const studentContext = await browser.newContext({ baseURL });
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();
    const url = `/teacher/classes/${fixture!.classId}/quizzes/${fixture!.quizId}/grades`;
    const score = async (expected: string) => {
      await student.goto("/student/grades");
      await expect(student.getByText(`Score: ${expected} / 10.00`, { exact: true })).toBeVisible();
      await expect(student.getByRole("heading", { name: "Synthetic grading quiz", exact: true })).toHaveCount(1);
      await expect(student.getByText("Synthetic essay answer")).toHaveCount(0);
      expect(await student.content()).not.toContain("answerKeys");
    };
    try {
      await login(student, "student");
      await score("7.00");
      await expect(student.getByRole("button", { name: /start/i })).toHaveCount(0);
      await login(teacher, "teacher");
      await teacher.goto(url);
      await teacher.getByRole("button", { name: "Prepare submitted grades", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Submitted grades prepared" })).toBeVisible();
      const attempt2 = teacher.getByRole("region", { name: "Synthetic student attempt 2", exact: true });
      await expect(attempt2.getByRole("button", { name: "Release grade for Synthetic student attempt 2", exact: true })).toBeDisabled();
      await expect(attempt2.getByText("Grade: pending / 5.00")).toBeVisible();
      await score("7.00");

      // Two teacher tabs read revision zero; only the first decision may commit.
      const stale = await teacherContext.newPage();
      await stale.goto(url);
      await teacher.getByLabel("Points for Synthetic essay, Synthetic student attempt 2", { exact: true }).fill("4.00");
      await teacher.getByRole("button", { name: "Confirm points for Synthetic essay, Synthetic student attempt 2", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Grade saved" })).toBeVisible();
      await stale.getByLabel("Points for Synthetic essay, Synthetic student attempt 2", { exact: true }).fill("3.00");
      await stale.getByRole("button", { name: "Confirm points for Synthetic essay, Synthetic student attempt 2", exact: true }).click();
      await expect(stale.getByRole("alert").filter({ hasText: "another tab" })).toBeVisible();
      await score("7.00"); // Finalized 9 is still unreleased.
      await teacher.getByRole("button", { name: "Release grade for Synthetic student attempt 2", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Grade released" })).toBeVisible();
      await score("9.00");
      await teacher.getByRole("button", { name: "Release grade for Synthetic student attempt 3", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Grade released" })).toBeVisible();
      await score("9.00"); // Released lower retake must not replace the best.

      await teacher.getByLabel("Points for Synthetic true statement, Synthetic student attempt 2", { exact: true }).fill("4.00");
      await teacher.getByRole("button", { name: "Save points for Synthetic true statement, Synthetic student attempt 2", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Grade saved" })).toBeVisible();
      await score("7.00"); // Edited grade disappears until re-release.
      await teacher.getByRole("button", { name: "Release grade for Synthetic student attempt 2", exact: true }).click();
      await expect(teacher.getByRole("status").filter({ hasText: "Grade released" })).toBeVisible();
      await score("8.00");
      await expect(teacher.getByText("Synthetic student: 8.00 / 10.00 · attempt 2", { exact: true })).toBeVisible();

      await student.setViewportSize({ width: 375, height: 812 });
      expect(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await teacher.setViewportSize({ width: 375, height: 812 });
      expect(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await Promise.all([teacherContext.close(), studentContext.close()]);
    }
  });

  test("teacher and student role isolation", async ({ page }) => {
    const url = `/teacher/classes/${fixture!.classId}/quizzes/${fixture!.quizId}/grades`;
    await login(page, "student");
    await page.goto(url);
    await expect(page).toHaveURL(/\/student$/);
    await page.getByRole("button", { name: "Log out" }).click();
    await login(page, "otherteacher");
    await page.goto(url);
    await expect(page.getByRole("heading", { name: /Review grades:/ })).toHaveCount(0);
    // A not-found document need not include the dashboard navigation.
    await page.goto("/teacher");
    await page.getByRole("button", { name: "Log out" }).click();
    await login(page, "otherstudent");
    await page.goto("/student/grades");
    await expect(page.getByText("No released grades yet.")).toBeVisible();
    {
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const auth = await db.auth.signInWithPassword({ email: fixture!.actors.student.email, password: fixture!.password });
      expect(auth.error?.code).toBeUndefined();
      const raw = await db.from("question_grades").select("earned").in("attempt_id", fixture!.attempts);
      expect(raw.error?.code).toBeUndefined();
      expect(raw.data).toEqual([]);
      const keys = await db.rpc("read_grading_context", { target_attempt: fixture!.attempts[0] });
      expect(keys.error?.code).toBe("42501");
      await db.auth.signOut();
    }
  });
});
