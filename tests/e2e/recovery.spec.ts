import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { monitoringEventBatchSchema, type MonitoringObservation } from "@tori/contracts";
import { interrupt, queueLimit, type ObserverState } from "../../apps/extension/src/background/focus-observer";

test.use({ trace: "off" });
const origin = "http://127.0.0.1:3000";
const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const id = (n: number) => `a0330000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const send = (page: Page, command: unknown) => page.evaluate(command => new Promise<{
  ok: boolean; status?: {
    state: string; recoveryProposal?: { grantId: string; secretHash: string; attemptIds: string[] };
  };
}>(resolve => {
  const requestId = crypto.randomUUID();
  const receive = (event: MessageEvent) => {
    if (event.source !== window || event.origin !== location.origin || event.data?.channel !== "tori:response" ||
        event.data.requestId !== requestId) return;
    clearTimeout(timer); window.removeEventListener("message", receive); resolve(event.data);
  };
  const timer = setTimeout(() => { window.removeEventListener("message", receive); resolve({ ok: false }); }, 5_000);
  window.addEventListener("message", receive);
  window.postMessage({ channel: "tori:request", requestId, protocolVersion: 1, command }, location.origin);
}), command);

test("installed Chrome: renewal, offline restart, overflow and lost acknowledgement (synthetic server)", async ({ baseURL }) => {
  test.setTimeout(100_000);
  test.skip(baseURL !== origin, "The extension matches the exact development origin.");
  const dir = await mkdtemp(join(process.env.LOCALAPPDATA!, "Temp", "opencode", "tori-recovery-chrome-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chrome", headless: true, ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    expect((await cdp.send("Extensions.loadUnpacked", { path: resolve("apps/extension/dist") })).id).toBe(extensionId);
    const credential = {
      ...version, connectionId: id(1), readinessId: id(2), studentId: id(3), activityId: id(4),
      expiresAt: "2099-01-01T00:00:00Z", credential: "ab".repeat(32),
    };
    const safe = Object.fromEntries(Object.entries(credential).filter(([key]) => key !== "credential"));
    let active = false;
    let offline = true;
    let loseAck = true;
    let requests = 0;
    let retries = 0;
    let overflowRetries = 0;
    let contacts = 0;
    let originalExpiry = 0;
    let renewedExpiry: string | undefined;
    const stored = new Map<string, MonitoringObservation>();
    const overflowCounts = new Map<string, number>();
    // Everything is response-only synthetic traffic; no request reaches Supabase or the dev server.
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/student/extension") return route.fulfill({
        contentType: "text/html", body: "<!doctype html><h1>Synthetic Tori recovery check</h1>",
      });
      if (request.headers().origin !== `chrome-extension://${extensionId}`) return route.fulfill({ status: 403, body: "{}" });
      if (url.pathname === "/api/monitoring/connection") return route.fulfill({ json: credential });
      expect(request.headers().authorization).toBe(`Bearer ${credential.credential}`);
      if (url.pathname === "/api/monitoring/contact") {
        contacts++;
        let expiresAt = credential.expiresAt;
        if (active) {
          if (!originalExpiry) {
            originalExpiry = Date.now() + 6_000;
            expiresAt = new Date(originalExpiry).toISOString();
          } else {
            renewedExpiry ??= new Date(Date.now() + 15 * 60_000).toISOString();
            expiresAt = renewedExpiry;
          }
        }
        return route.fulfill({ json: {
          ...safe, expiresAt, state: active ? "active" : "ready", attemptId: active ? id(5) : null,
          monitoringSessionId: active ? id(6) : null,
        } });
      }
      if (url.pathname === "/api/monitoring/events") {
        expect(Date.now()).toBeGreaterThan(originalExpiry); // Upload works beyond the initial lease.
        requests++;
        const batch = monitoringEventBatchSchema.parse(request.postDataJSON());
        expect(new TextEncoder().encode(request.postData()!).byteLength).toBeLessThanOrEqual(65_536);
        if (offline) return route.abort("internetdisconnected");
        for (const event of batch.events) {
          expect(event).toMatchObject({ studentId: id(3), activityId: id(4), attemptId: id(5), monitoringSessionId: id(6) });
          if (stored.has(event.id)) { expect(event).toEqual(stored.get(event.id)); retries++; }
          else stored.set(event.id, event);
        }
        const overflow = batch.overflow;
        if (overflow) {
          expect(overflow).toMatchObject({ studentId: id(3), activityId: id(4), attemptId: id(5), monitoringSessionId: id(6) });
          const previous = overflowCounts.get(overflow.id);
          if (previous !== undefined) overflowRetries++;
          overflowCounts.set(overflow.id, Math.max(previous ?? 0, overflow.evictedCount));
        }
        // The server committed; the response was lost. The next upload must retry these IDs.
        if (loseAck) { loseAck = false; return route.abort("connectionreset"); }
        return route.fulfill({ json: {
          connectionId: batch.connectionId, acceptedIds: batch.events.map(event => event.id),
          ...(overflow && { acceptedOverflow: { id: overflow.id, evictedCount: overflow.evictedCount } }),
        } });
      }
      return route.fulfill({ status: 403, body: "{}" });
    });
    const page = await context.newPage();
    await page.goto(origin + "/student/extension");
    const pageCdp = await context.newCDPSession(page);
    const journal = async () => (await pageCdp.send("Extensions.getStorageItems", {
      id: extensionId, storageArea: "local",
    })).data as { observer?: ObserverState };
    const queued = async () => ((await journal()).observer?.observations ?? []).filter(event => event.attemptId === id(5));
    expect(await send(page, { type: "pair", challenge: {
      ...version, challenge: "cd".repeat(32), studentId: id(3), activityId: id(4), classId: id(7), expiresAt: credential.expiresAt,
    } })).toMatchObject({ ok: true, status: { state: "ready" } });
    await page.waitForTimeout(10_500); // Provisional pairing must not automatically contact or collect.
    expect(contacts).toBe(0);
    expect(requests).toBe(0);
    expect(await queued()).toEqual([]);
    active = true;
    expect(await send(page, { type: "status", studentId: id(3) })).toMatchObject({ ok: true, status: { state: "active" } });
    await expect.poll(async () => {
      const { data } = await pageCdp.send("Extensions.getStorageItems", { id: extensionId, storageArea: "session" });
      return renewedExpiry !== undefined && data.binding?.credential?.expiresAt === renewedExpiry;
    }).toBe(true);
    const state = (await journal()).observer!;
    const time = new Date().toISOString();
    const evictedId = id(20);
    const seed: MonitoringObservation = {
      ...state.context, id: evictedId, sequence: 1, kind: "coverage-interrupted", observedAt: time,
      departureId: null, departureAt: null, durationMs: null, signals: [], warning: null, recovered: false, clockAnomaly: false,
    };
    // Generate scoped notices using the reducer, then seed only the notices so this
    // transport test does not repeatedly transfer a full 5,000-event journal via CDP.
    const old = { ...seed, id: id(24), attemptId: id(21), monitoringSessionId: id(22), connectionId: id(23) };
    const clock = { wall: Date.now(), mono: 0 };
    const withOverflow = interrupt({ ...state, sequence: queueLimit,
      observations: [seed, old, ...Array.from({ length: queueLimit - 2 }, (_, i) => ({
        ...old, id: id(100 + i), sequence: i + 2,
      }))],
    }, clock, false);
    const loss = withOverflow.overflow.find(item => item.report.attemptId === id(5))!.report;
    const withOldOverflow = interrupt(withOverflow, clock, false);
    await pageCdp.send("Extensions.setStorageItems", {
      id: extensionId, storageArea: "local",
      // Chrome's protocol accepts JSON objects here; Playwright's generated value type is narrower.
      values: { observer: { ...state, overflow: withOldOverflow.overflow } } as never,
    });
    const other = await context.newPage();
    await other.goto(origin + "/student/extension");
    await other.bringToFront();
    await expect.poll(async () => (await queued()).filter(event => event.kind === "critical").length, { timeout: 8_000 }).toBe(1);
    await expect.poll(() => requests, { timeout: 15_000 }).toBeGreaterThan(0);
    const persisted = await queued();
    expect(persisted.some(event => event.kind === "departure")).toBe(true);
    expect(persisted.some(event => event.id === evictedId)).toBe(false);
    expect(loss).toMatchObject({ evictedCount: 1 });
    expect((await journal()).observer?.overflow.some(item => item.report.id === loss.id)).toBe(true);
    expect(JSON.stringify(await journal())).not.toContain(credential.credential);
    const worker = (await cdp.send("Target.getTargets")).targetInfos.find(target =>
      target.type === "service_worker" && target.url === `chrome-extension://${extensionId}/background.js`);
    expect(worker).toBeDefined();
    expect((await cdp.send("Target.closeTarget", { targetId: worker!.targetId })).success).toBe(true);
    await page.bringToFront();
    await expect.poll(async () => (await queued()).some(event => event.kind === "coverage-interrupted" && event.recovered),
      { timeout: 8_000 }).toBe(true);
    for (const event of persisted) expect((await queued()).some(item => item.id === event.id)).toBe(true);
    expect((await journal()).observer?.overflow.some(item => item.report.id === loss.id)).toBe(true);
    offline = false;
    await expect.poll(() => retries, { timeout: 35_000 }).toBeGreaterThan(0);
    await expect.poll(async () => (await queued()).length, { timeout: 20_000 }).toBe(0);
    expect(overflowRetries).toBeGreaterThan(0);
    expect([...overflowCounts]).toEqual([[loss.id, 1]]);
    expect((await journal()).observer?.overflow.map(item => item.report.attemptId)).toEqual([id(21)]);
    const delivered = [...stored.values()];
    expect(delivered.filter(event => event.kind === "critical")).toHaveLength(1);
    expect(delivered.some(event => event.kind === "coverage-interrupted" && event.recovered && event.durationMs === null)).toBe(true);
    for (const event of persisted) expect(stored.get(event.id)).toEqual(event);
    const previousContacts = contacts;
    await expect.poll(() => contacts, { timeout: 15_000 }).toBeGreaterThan(previousContacts);
    expect(await send(page, { type: "clear" })).toMatchObject({ ok: true });
    expect((await journal()).observer).toBeUndefined();
    const finalRequests = requests;
    await page.waitForTimeout(10_500);
    expect(requests).toBe(finalRequests);
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("installed Chrome: after-end recovery uses a separate grant and skips contact", async ({ baseURL }) => {
  test.setTimeout(100_000);
  test.skip(baseURL !== origin, "The extension matches the exact development origin.");
  const dir = await mkdtemp(join(process.env.LOCALAPPDATA!, "Temp", "opencode", "tori-after-end-chrome-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chrome", headless: true, ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  try {
    const cdp = await context.browser()!.newBrowserCDPSession();
    expect((await cdp.send("Extensions.loadUnpacked", { path: resolve("apps/extension/dist") })).id).toBe(extensionId);
    const credential = {
      ...version, connectionId: id(1), readinessId: id(2), studentId: id(3), activityId: id(4),
      expiresAt: "2099-01-01T00:00:00Z", credential: "ab".repeat(32),
    };
    const safe = Object.fromEntries(Object.entries(credential).filter(([key]) => key !== "credential"));
    let active = false;
    let contacts = 0;
    let recovered = 0;
    const secrets: { recovery?: string } = {};
    let afterEnd = false;
    let afterEndAt = "";
    const recoveredEvents: string[] = [];
    await context.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === "chrome-extension:") return route.continue();
      if (url.origin !== origin) return route.abort();
      if (url.pathname === "/student/extension") return route.fulfill({
        contentType: "text/html", body: "<!doctype html><h1>Synthetic after-end recovery check</h1>",
      });
      if (request.headers().origin !== `chrome-extension://${extensionId}`) return route.fulfill({ status: 403, body: "{}" });
      if (url.pathname === "/api/monitoring/connection") return route.fulfill({ json: credential });
      if (url.pathname === "/api/monitoring/contact") {
        if (afterEnd) return route.fulfill({ status: 403, body: "{}" });
        contacts++;
        return route.fulfill({ json: {
          ...safe, state: active ? "active" : "ready", attemptId: active ? id(5) : null,
          monitoringSessionId: active ? id(6) : null,
        } });
      }
      if (url.pathname === "/api/monitoring/events") {
        expect(afterEnd).toBe(true);
        expect(request.headers().authorization).toBe(`Bearer ${secrets.recovery}`);
        const batch = monitoringEventBatchSchema.parse(request.postDataJSON());
        expect(batch).toMatchObject({ recovery: true, connectionId: expect.any(String) });
        expect(batch.events.map(event => event.id)).toEqual([id(30)]);
        expect(Date.parse(batch.events[0].observedAt)).toBeLessThanOrEqual(Date.parse(afterEndAt));
        recovered++;
        recoveredEvents.push(...batch.events.map(event => event.id));
        return route.fulfill({ json: { connectionId: batch.connectionId, acceptedIds: batch.events.map(event => event.id) } });
      }
      return route.fulfill({ status: 403, body: "{}" });
    });
    const page = await context.newPage();
    await page.goto(origin + "/student/extension");
    const pageCdp = await context.newCDPSession(page);
    const session = async () => (await pageCdp.send("Extensions.getStorageItems", {
      id: extensionId, storageArea: "session",
    })).data as Record<string, unknown>;
    const journal = async () => (await pageCdp.send("Extensions.getStorageItems", {
      id: extensionId, storageArea: "local",
    })).data as { observer?: ObserverState };
    expect(await send(page, { type: "pair", challenge: {
      ...version, challenge: "ef".repeat(32), studentId: id(3), activityId: id(4), classId: id(7), expiresAt: credential.expiresAt,
    } })).toMatchObject({ ok: true, status: { state: "ready" } });
    active = true;
    expect(await send(page, { type: "status", studentId: id(3) })).toMatchObject({ ok: true, status: { state: "active" } });
    await expect.poll(async () => (await journal()).observer?.context.attemptId, { timeout: 8_000 }).toBe(id(5));
    const state = (await journal()).observer!;
    const observedAt = new Date(Date.now() - 1_000).toISOString();
    afterEndAt = new Date().toISOString();
    const event = {
      ...state.context, id: id(30), sequence: 1, kind: "coverage-interrupted" as const, observedAt,
      departureId: null, departureAt: null, durationMs: null, signals: [], warning: null, recovered: false, clockAnomaly: false,
    };
    await pageCdp.send("Extensions.setStorageItems", {
      id: extensionId, storageArea: "local",
      values: { observer: { ...state, observations: [event] } } as never,
    });
    // Simulate the server ending the attempt; the journal must remain available to recovery.
    await pageCdp.send("Extensions.setStorageItems", {
      id: extensionId, storageArea: "session", values: { binding: null } as never,
    });
    afterEnd = true;
    const proposal = (await send(page, { type: "prepare-recovery", studentId: id(3) })).status?.recoveryProposal;
    expect(proposal?.attemptIds).toEqual([id(5)]);
    secrets.recovery = ((await session()).recoveryOffer as { credential?: string } | undefined)?.credential;
    expect(secrets.recovery).toMatch(/^[0-9a-f]{64}$/);
    const grant = {
      ...state.context, connectionId: proposal!.grantId, endedAt: afterEndAt,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    };
    expect(await send(page, { type: "recover", grant })).toMatchObject({ ok: true, status: { state: "unpaired" } });
    expect(((await session()).recovery as { credential?: string } | undefined)?.credential).toBe(secrets.recovery);
    await expect.poll(() => recovered, { timeout: 15_000 }).toBe(1);
    await expect.poll(async () => (await journal()).observer?.observations.length, { timeout: 15_000 }).toBe(0);
    await expect.poll(async () => (await session()).recovery, { timeout: 15_000 }).toBeUndefined();
    expect(((await session()).recoveryCutoffs as Record<string, string> | undefined)?.[id(5)]).toBe(afterEndAt);
    expect(recoveredEvents).toEqual([id(30)]);
    expect(contacts).toBeGreaterThan(0);
    expect(await send(page, { type: "prepare-recovery", studentId: id(3) })).toMatchObject({ ok: true, status: { state: "unpaired" } });
  } finally {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  }
});
