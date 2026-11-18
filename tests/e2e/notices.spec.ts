import { expect, test } from "@playwright/test";
test("unknown and inherited notice keys cannot break account pages", async ({ page }) => {
  for (const notice of ["constructor", "toString", "__proto__", "unknown"]) {
    const response = await page.goto("/login?notice=" + notice);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  }
});