import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
test.use({ trace: "off" }); // Never retain password/token-bearing network traces.

test("quiz authoring requires a signed-in teacher", async ({ page }) => {
  await page.goto("/teacher/classes/11111111-1111-4111-8111-111111111111/quizzes/new");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Create a quiz" })).toHaveCount(0);
});

// This suite requires separately provisioned, bounded synthetic hosted fixtures.
// It never creates users, reads service keys or relaxes the local DB guards.
const fixturePath = process.env.TORI_QUIZ_BROWSER_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  project: string; classId: string; password: string; actors: Record<"teacherA" | "teacherB" | "student", { email: string }>;
} : undefined;
if (fixture) {
  process.loadEnvFile("apps/web/.env.local");
  const target = process.env.TORI_HOSTED_TEST_PROJECT;
  if (!target || fixture.project !== target || new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname !== `${target}.supabase.co` ||
    !Object.values(fixture.actors).every(actor => /^p02-(teachera|teacherb|student)-[a-f0-9]+@example\.invalid$/.test(actor.email))) {
    throw new Error("Explicit matching development project and synthetic fixture required.");
  }
}
test.describe("authenticated quiz authoring", () => {
  test.skip(!fixture, "Provision synthetic fixtures and set TORI_QUIZ_BROWSER_FIXTURE.");

  test("saves unfinished work, previews six types, publishes, copies and closes", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(fixture!.actors.teacherA.email);
    await page.getByLabel("Password", { exact: true }).fill(fixture!.password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/teacher$/);
    await page.goto(`/teacher/classes/${fixture!.classId}/quizzes/new`);
    await expect(page.getByText("Synthetic quiz browser check", { exact: true })).toBeVisible();
    await page.getByLabel("Quiz title").fill("Synthetic mixed quiz");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    await page.getByRole("link", { name: "Open saved quiz" }).click();
    await expect(page).toHaveURL(/\/quizzes\/[a-f0-9-]{36}$/);
    await expect(page.getByLabel("Quiz title")).toHaveValue("Synthetic mixed quiz");
    const savedUrl = page.url();
    await page.getByLabel("Prompt", { exact: true }).fill("Choose a cell");
    await page.getByLabel("Points", { exact: true }).fill("5");
    await page.getByLabel("Question type").selectOption("boolean");
    await expect(page.getByLabel("Points", { exact: true })).toHaveValue("5");
    await page.getByLabel("Question type").selectOption("choice");
    await expect(page.getByLabel("Points", { exact: true })).toHaveValue("5");
    await page.getByLabel("Options (one per line)").fill("Animal\nPlant");
    await page.getByLabel("Correct option number").fill("2");
    await page.getByRole("button", { name: "Check quiz preview" }).click();
    let preview = page.getByRole("region", { name: "Quiz preview" });
    await expect(preview).toBeVisible();
    await expect(preview.getByRole("radio")).toHaveCount(2);
    await preview.getByRole("radio", { name: "Plant" }).check();
    await expect(preview.getByRole("radio", { name: "Plant" })).toBeChecked();
    await preview.screenshot({ path: ".superpowers/sdd/2026-11-19-tori-p02-built-in-exams/quiz-preview.png" });
    await expect(page.getByLabel("Prompt", { exact: true })).toHaveValue("Choose a cell");
    await expect(page.getByLabel("Correct option number")).toHaveValue("2");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Draft saved" })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Options (one per line)")).toHaveValue("Animal\nPlant");

    for (const [index, type] of ["boolean", "short", "long", "blanks", "matching"].entries()) {
      await page.getByRole("button", { name: "Add question", exact: true }).click();
      const fields = page.getByRole("group", { name: `Question ${index + 2}`, exact: true });
      await fields.getByLabel("Question type").selectOption(type);
      await fields.getByLabel("Prompt", { exact: true }).fill(`Synthetic ${type}`);
      if (type === "short" || type === "long") await fields.getByLabel("Points", { exact: true }).fill("2.25");
      if (type === "short") await fields.getByLabel("Accepted answers (one per line)").fill("private-answer");
      if (type === "blanks") await fields.getByLabel("Answers (one blank per line; separate alternatives with |)").fill("cell|Cell\nwall");
      if (type === "matching") await fields.getByLabel("Correct pairs (one left = right pair per line)").fill("A=Zebra\nB=Apple");
    }
    await page.getByRole("button", { name: "Check quiz preview" }).click();
    preview = page.getByRole("region", { name: "Quiz preview" });
    await expect(preview.getByRole("radio")).toHaveCount(4);
    await expect(preview.getByRole("textbox")).toHaveCount(4);
    await expect(preview.getByRole("combobox")).toHaveCount(2);
    await expect(preview).not.toContainText("private-answer");
    await page.getByRole("button", { name: "Publish quiz", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Quiz published" })).toBeVisible();
    await page.goto(savedUrl);
    await expect(page.getByText("Status: published.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("Question type")).toHaveCount(6);
    await page.getByRole("button", { name: "Copy as new quiz" }).click();
    await expect(page).not.toHaveURL(savedUrl);
    await expect(page.getByText("Status: draft.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("Question type")).toHaveCount(6);
    await page.goto(savedUrl);
    await page.getByRole("button", { name: "Close to new attempts" }).click();
    await expect(page.getByText("Status: closed.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish quiz", exact: true })).toHaveCount(0);
    await page.goto(`/teacher/classes/${fixture!.classId}`);
    await expect(page.getByRole("link", { name: "Synthetic mixed quiz", exact: true }).first()).toBeVisible();
  });

  for (const actor of ["teacherB", "student"] as const) {
    test(`${actor} cannot open another teacher's builder`, async ({ page }) => {
      await page.goto("/login");
      await page.getByLabel("Email", { exact: true }).fill(fixture!.actors[actor].email);
      await page.getByLabel("Password", { exact: true }).fill(fixture!.password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(actor === "student" ? /\/student$/ : /\/teacher$/);
      const response = await page.goto(`/teacher/classes/${fixture!.classId}/quizzes/new`);
      if (actor === "teacherB") expect(response?.status()).toBe(404);
      else await expect(page).toHaveURL(/\/student$/);
      await expect(page.getByRole("button", { name: "Publish quiz", exact: true })).toHaveCount(0);
    });
  }
});
