import { expect, test } from "@playwright/test";
test("account entry has registration, verification guidance, and password recovery", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();
  await expect(page.getByLabel("I am a")).toBeVisible();
  await expect(page.getByText("Verify your email before joining a class or starting an exam.")).toBeVisible();
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
});
test("private pages do not expose another role's classroom without authentication", async ({ page }) => {
  for (const url of ["/dashboard", "/teacher", "/student", "/teacher/classes/00000000-0000-0000-0000-000000000001"]) {
    await page.goto(url);
    await expect(page).toHaveURL(/\/login/);
  }
});