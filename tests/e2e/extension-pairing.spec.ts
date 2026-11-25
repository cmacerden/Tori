import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

test.use({ trace: "off" }); // Never retain capability-bearing extension traffic.
const origin = "http://127.0.0.1:3000";
const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const studentId = "a0310000-0000-4000-8000-000000000002";
const activityId = "a0310000-0000-4000-8000-000000000021";
const classId = "a0310000-0000-4000-8000-000000000011";
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const expiresAt = "2099-01-01T00:00:00Z";
// Synthetic capabilities only. This browser test does not write to Supabase.
const credential = {
  credential: "cd".repeat(32), studentId, activityId, expiresAt, ...version,
  connectionId: "a0310000-0000-4000-8000-000000000041", readinessId: "a0310000-0000-4000-8000-000000000042",
};
const challenge = { challenge: "ab".repeat(32), studentId, activityId, classId, expiresAt, ...version };
const send = (page: Page, command: unknown, timeout = 5_000) => page.evaluate(({ command, timeout }) => new Promise<Record<string, unknown> | null>(resolve => {
  const requestId = crypto.randomUUID();
  const receive = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin || event.data?.channel !== "tori:response" || event.data.requestId !== requestId) return;
    clearTimeout(timer);
    window.removeEventListener("message", receive);
    resolve(event.data);
  };
  const timer = setTimeout(() => { window.removeEventListener("message", receive); resolve(null); }, timeout);
  window.addEventListener("message", receive);
  window.postMessage({ channel: "tori:request", requestId, protocolVersion: 1, command }, location.origin);
}), { command, timeout });

test("installed Chrome: real bridge, scoped storage, popup, reload, account/logout cleanup and foreign-page denial (synthetic server)", async ({ baseURL }, testInfo) => {
  test.setTimeout(90_000);
  test.skip(baseURL !== origin, "The development extension matches exactly http://127.0.0.1:3000.");
  const dir = await mkdtemp(join(process.env.LOCALAPPDATA!, "Temp", "opencode", "tori-pairing-chrome-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chrome", headless: true,
    ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"], // Test profile/pipe only, never the user's Chrome profile.
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    const loaded = await cdp.send("Extensions.loadUnpacked", { path: resolve("apps/extension/dist") });
    expect(loaded.id).toBe(extensionId);
    let redemptions = 0;
    let contacts = 0;
    let contactState: "ready" | "active" | "error" = "ready";
    await context.route(origin + "/student/extension**", route => route.fulfill({
      contentType: "text/html", body: "<!doctype html><html><body><h1>Synthetic Tori page</h1><form data-tori-logout><button>Log out</button></form></body></html>",
    }));
    await context.route("https://foreign.example/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Unrelated page</h1>" }));
    await context.route(origin + "/api/monitoring/connection", async route => {
      if (route.request().headers().origin !== `chrome-extension://${extensionId}`) {
        await route.fulfill({ status: 403, json: { error: "Wrong origin" } });
        return;
      }
      const input = route.request().postDataJSON();
      expect(input).toEqual({ challenge: challenge.challenge, studentId, activityId, ...version });
      redemptions++;
      await route.fulfill({ json: credential });
    });
    await context.route(origin + "/api/monitoring/contact", async route => {
      expect(route.request().headers().origin).toBe(`chrome-extension://${extensionId}`);
      expect(route.request().headers().authorization).toBe(`Bearer ${credential.credential}`);
      contacts++;
      if (contactState === "error") {
        await route.fulfill({ status: 503, json: { error: "Synthetic outage" } });
        return;
      }
      const safe = Object.fromEntries(Object.entries(credential).filter(([key]) => key !== "credential"));
      await route.fulfill({ json: {
        ...safe, state: contactState,
        attemptId: contactState === "active" ? "a0310000-0000-4000-8000-000000000051" : null,
        monitoringSessionId: contactState === "active" ? "a0310000-0000-4000-8000-000000000052" : null,
      } });
    });
    const page = await context.newPage();
    await page.goto(origin + "/student/extension");
    const storageCdp = await context.newCDPSession(page);
    const readStorage = async (storageArea: "session" | "local") => (await storageCdp.send("Extensions.getStorageItems", { id: extensionId, storageArea })).data;
    expect(await send(page, { type: "status", studentId })).toMatchObject({ ok: true, status: { state: "unpaired" } });
    const paired = await send(page, { type: "pair", challenge });
    expect(paired).toMatchObject({ ok: true, status: { state: "ready", readinessId: credential.readinessId } });
    expect(JSON.stringify(paired)).not.toContain(credential.credential);
    expect(redemptions).toBe(1);
    expect(await readStorage("session")).toMatchObject({
      binding: { credential: { credential: credential.credential } },
    });
    expect(await readStorage("local")).toEqual({});
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    const worlds: { id: number; origin: string; name: string }[] = [];
    storageCdp.on("Runtime.executionContextCreated", ({ context: world }) => { worlds.push(world); });
    await storageCdp.send("Runtime.enable");
    const contentWorld = worlds.find(world => world.origin === `chrome-extension://${extensionId}`);
    expect(contentWorld, "The actual isolated content-script world must exist").toBeDefined();
    const access = await storageCdp.send("Runtime.evaluate", {
      contextId: contentWorld!.id, awaitPromise: true, returnByValue: true,
      expression: "(async () => { try { await chrome.storage.session.get('binding'); return false; } catch { return true; } })()",
    });
    expect(access.result.value, "Content scripts must not read trusted session credentials").toBe(true);

    await page.reload();
    expect(await send(page, { type: "status", studentId })).toMatchObject({ ok: true, status: { state: "ready" } });
    expect(contacts).toBeGreaterThan(0);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const iconPaths = { "16": "icons/icon-16.png", "32": "icons/icon-32.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" };
    const manifest = await popup.evaluate(() => chrome.runtime.getManifest());
    expect(manifest.icons).toEqual(iconPaths);
    expect(manifest.action?.default_icon).toEqual(iconPaths);
    const iconSizes = await popup.evaluate(async () => Promise.all(Object.entries(chrome.runtime.getManifest().icons!).map(async ([size, path]) => {
      const image = new Image();
      image.src = chrome.runtime.getURL(path);
      await image.decode();
      return { size: Number(size), width: image.naturalWidth, height: image.naturalHeight };
    })));
    for (const icon of iconSizes) expect(icon).toEqual({ size: icon.size, width: icon.size, height: icon.size });
    await expect(popup.getByRole("status")).toContainText("Paired for readiness");
    await expect(popup.getByRole("status")).toContainText("not implemented");
    // Chrome initially measures action popups in a narrow viewport before autosizing.
    await popup.setViewportSize({ width: 150, height: 600 });
    expect(await popup.evaluate(() => document.documentElement.getBoundingClientRect().width)).toBe(360);
    expect(await popup.evaluate(() => document.body.getBoundingClientRect().width)).toBe(360);
    await popup.setViewportSize({ width: 360, height: 600 });
    expect(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await popup.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
    await expect(popup.getByRole("link", { name: "Open Tori setup" })).toBeVisible();
    expect(await popup.locator(".brand-mark").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    await popup.getByRole("button", { name: "Check contact" }).focus();
    expect(await popup.getByRole("button", { name: "Check contact" }).evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe("none");
    contactState = "active";
    await popup.getByRole("button", { name: "Check contact" }).click();
    await expect(popup.getByRole("status")).toContainText("Attempt contact confirmed");
    await expect(popup.getByRole("status")).toContainText("not implemented");
    contactState = "error";
    await popup.getByRole("button", { name: "Check contact" }).click();
    await expect(popup.getByRole("status")).toContainText("Contact not confirmed");
    await expect(popup.getByRole("button", { name: "Forget pairing" })).toBeEnabled();
    contactState = "active";
    await popup.getByRole("button", { name: "Check contact" }).click();
    await expect(popup.getByRole("status")).toContainText("Attempt contact confirmed");
    await popup.getByRole("button", { name: "Forget pairing" }).click();
    await expect(popup.getByRole("status")).toContainText("Not paired");
    contactState = "ready";
    await popup.screenshot({ path: testInfo.outputPath("tori-popup.png") });
    await popup.getByText("Extension details", { exact: true }).click();
    await expect(popup.locator("#extension-id")).toHaveText(extensionId);
    expect(await popup.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await readStorage("session")).toEqual({});

    await send(page, { type: "pair", challenge });
    await send(page, { type: "identify", studentId: "a0310000-0000-4000-8000-000000000003" });
    expect(await readStorage("session")).toEqual({});
    await send(page, { type: "pair", challenge });
    await page.locator("form").evaluate(form => form.dispatchEvent(new Event("submit", { bubbles: true })));
    await expect.poll(() => readStorage("session")).toEqual({});
    const previous = redemptions;
    expect(await send(page, { type: "pair", challenge: { ...challenge, extensionVersion: "0.0.1" } }, 300)).toBeNull();
    expect(redemptions).toBe(previous);
    const foreign = await context.newPage();
    await foreign.goto("https://foreign.example/");
    expect(await send(foreign, { type: "pair", challenge }, 300)).toBeNull();
    expect(redemptions).toBe(previous);
    const websiteStatus = await page.evaluate(async () => (await fetch("/api/monitoring/connection", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    })).status);
    expect(websiteStatus).toBe(403);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});
