import { expect, test } from "@playwright/test";

test.use({ trace: "off" });

test("extension setup does not expose a signed-out student page", async ({ page }) => {
  await page.goto("/student/extension");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Pair for readiness" })).toHaveCount(0);
});

test("signed-out Chrome cannot pair, redeem or send contact from a website page", async ({ page }) => {
  await page.goto("/login");
  const results = await page.evaluate(async () => {
    const requests = [
      { path: "pairing", body: { classId: "a0310000-0000-4000-8000-000000000011", activityId: "a0310000-0000-4000-8000-000000000021" } },
      { path: "connection", body: { challenge: "a".repeat(64), studentId: "a0310000-0000-4000-8000-000000000002", activityId: "a0310000-0000-4000-8000-000000000021", protocolVersion: 1, extensionVersion: "0.1.0" } },
      { path: "contact", body: { connectionId: "a0310000-0000-4000-8000-000000000041", protocolVersion: 1, extensionVersion: "0.1.0" } },
      { path: "events", body: { connectionId: "a0310000-0000-4000-8000-000000000041", protocolVersion: 1, extensionVersion: "0.1.0", events: [] } },
    ];
    return Promise.all(requests.map(async ({ path, body }) => {
      const response = await fetch(`/api/monitoring/${path}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      return { status: response.status, cache: response.headers.get("Cache-Control"), body: await response.json() };
    }));
  });
  for (const result of results) {
    expect(result.status).toBe(403);
    expect(result.cache).toContain("no-store");
    expect(Object.keys(result.body)).toEqual(["error"]);
  }
});
