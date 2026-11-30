import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import { EventEmitter } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

assert(process.argv.slice(2).every(arg => ["--smoke", "--minimize-check", "--notification-denied-check"].includes(arg)),
  "Only --smoke, --minimize-check or --notification-denied-check is supported; no personal profile or backend is accepted.");
const smoke = process.argv.includes("--smoke");
const minimizeCheck = process.argv.includes("--minimize-check");
const notificationDeniedCheck = process.argv.includes("--notification-denied-check");
assert([smoke, minimizeCheck, notificationDeniedCheck].filter(Boolean).length <= 1,
  "Run smoke, minimize and notification-denied checks separately.");
const origin = "http://127.0.0.1:3000";
const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const studentId = "a0310000-0000-4000-8000-000000000002";
const activityId = "a0310000-0000-4000-8000-000000000021";
const attemptId = "a0310000-0000-4000-8000-000000000051";
const monitoringSessionId = "a0310000-0000-4000-8000-000000000052";
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const workerUrl = `chrome-extension://${extensionId}/background.js`;
const nonce = randomUUID();
const html = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tori isolated focus check</title>
<style>
body{font:16px/1.6 system-ui,sans-serif;color:#171717;background:#fff;max-width:70ch;margin:2rem auto;padding:0 1rem}
button{font:inherit;min-height:44px;padding:.4rem .8rem;margin:0 .5rem .5rem 0}
button:focus-visible{outline:3px solid #1854a0;outline-offset:3px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f2f2;padding:1rem} li{margin-bottom:.8rem}
</style></head><body><main>
<h1>Tori: isolated laptop check</h1>
<p><strong>Synthetic session, not a real exam.</strong> No login, hosted database, external network or personal Chrome profile.
Keep Chrome/worker DevTools closed. Do not use this window for real accounts.</p>
<p id="status" role="status">Preparing the synthetic active session…</p>
<p id="worker">Watching worker lifecycle without attaching to the worker…</p>
<p><strong>Retry minimize:</strong> Reset → minimize for six seconds → restore → <strong>Stop and show result</strong>.
Stopping freezes the log so switching back to OpenCode does not add another departure.</p>
<button id="reset">Reset synthetic session</button><button id="freeze">Stop and show result</button>
<button id="minimize">Run six-second minimize</button>
<button id="read">Refresh log</button><button id="finish">Finish and close test Chrome</button>
<h2>Result summary</h2>
<p id="counts" aria-live="polite">No result read yet.</p>
<p>For a clean six-second minimize case, look for <strong>1 departure · 1 critical · 1 return</strong>.
These are observed counts, not an automatic pass verdict.</p>
<ol>
<li><strong>Other app:</strong> Alt+Tab to Notepad for 2 seconds, then return and stop to show the result.
Expect departure + return, no critical. Repeat for 6 seconds; expect one critical for that departure.</li>
<li><strong>Minimize:</strong> minimize this Chrome window for 6 seconds, restore it, then stop to show the result.
Expect one merged departure, one critical and a return.</li>
<li><strong>Sleep:</strong> put the laptop to Sleep for 10–15 seconds, wake it, then stop to show the result.
Expect coverage-interrupted without a fabricated sleep duration or critical event covering the sleeping interval.
A known departure before sleep or after wake may have its own records.</li>
<li><strong>Worker:</strong> automatic contact/retry can keep it running. If Chrome suspends it,
switch tabs/apps and return: prior records remain and recovery is marked unknown.
The --smoke self-check supplies a synthetic 60-second retry interval to exercise natural suspension.</li>
<li><strong>Warnings:</strong> note whether the return-to-exam alert appears.
Optionally suppress Chrome alerts using your usual OS notification controls, repeat a 6-second departure,
and restore your original settings. Events must still save. API “accepted” does not mean visible;
OS suppression is not the same as Chrome reporting permission “denied”.</li>
</ol>
<p>Use Reset between cases to get an empty journal. Each reset gives a fresh 15-minute synthetic credential.
Refresh reads the private test journal once; it does not continuously poll or keep the worker awake.</p>
<details><summary>Technical records (optional, last 30)</summary>
<pre id="log" aria-label="Observed synthetic focus records">No records read yet.</pre></details>
</main><script>
for (const button of document.querySelectorAll("button")) button.addEventListener("click", async () => {
  const controls = document.querySelectorAll("button");
  controls.forEach(control => { control.disabled = true; });
  if (button.id === "minimize") document.querySelector("#status").textContent = "Minimizing only this test window for six seconds; it will restore and freeze the result.";
  try {
    const response = await fetch("/__focus_check/action", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Tori-Check": ${JSON.stringify(nonce)} },
      body: JSON.stringify({ action: button.id })
    });
    if (!response.ok) throw new Error("Test control unavailable.");
    const report = await response.json();
    document.querySelector("#log").textContent = JSON.stringify(report, null, 2);
    const totals = report.totals;
    document.querySelector("#counts").textContent =
      "Departures: " + totals.departures + " · Critical events: " + totals.critical + " · Returns: " + totals.returns +
      " · Unknown intervals: " + totals.unknown +
      (totals.lastReturnMs === null ? "" : " · Last observed departure: " + (totals.lastReturnMs / 1000).toFixed(1) + " seconds") +
      (totals.unknown ? " · Unknown interval durations: " + (totals.unknownDurationsNull ? "not measured" : "unexpected measured value") : "") +
      " · Duplicate critical events: " + (totals.duplicateCritical ? "yes—report this" : "none") +
      " · Dropped records: " + report.droppedEvents +
       " · Latest warning API result: " + (totals.warning ?? "none") + " (not proof it was seen)." +
       (report.windowCheck ? " Chrome confirmed: " + report.windowCheck.away + " → " + report.windowCheck.restored + "." : "");
    document.querySelector("#status").textContent = report.paused
      ? "Stopped. Results are frozen; switching to OpenCode will not change them. Reset starts another case."
      : button.id === "reset" ? "Synthetic active session reset. Ready for the next case." : "Still observing. Use Stop and show result when the case is finished.";
  } catch (error) { document.querySelector("#status").textContent = "Check failed: " + error.message; }
  finally { controls.forEach(control => { control.disabled = false; }); }
});
</script></body></html>`;

const dir = await mkdtemp(join(process.env.LOCALAPPDATA, "Temp", "opencode", "tori-focus-manual-"));
let chrome;
let exited;
let cdp;
let credential;
let challenge;
let begin;
let summary;
let freeze;
let minimize;
let windowCheck;
let paused = false;
let idleWindow = false;
let closing = false;
let finish;
const finished = new Promise(resolve => { finish = resolve; });
const onSignal = () => finish();
process.once("SIGINT", onSignal);
process.once("SIGTERM", onSignal);
const server = createServer(async (request, response) => {
  const reply = (status, body, type = "application/json") => {
    response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
    response.end(type === "application/json" ? JSON.stringify(body) : body);
  };
  try {
    const url = new URL(request.url, origin);
    if (request.headers.host !== "127.0.0.1:3000" || url.origin !== origin) {
      if (request.method === "GET" && url.href === "http://tori-check.invalid/") {
        return reply(200, "<!doctype html><title>Other synthetic tab</title><h1>Other synthetic tab</h1><p>Return to the Tori check tab.</p>", "text/html");
      }
      return reply(403, { error: "Only synthetic fixture requests are allowed." });
    }
    if (request.method === "GET" && url.pathname === "/student/extension") return reply(200, html, "text/html");
    if (request.method === "GET" && url.pathname === "/favicon.ico") { response.writeHead(204); return response.end(); }
    let text = "";
    for await (const chunk of request) {
      text += chunk.toString();
      if (Buffer.byteLength(text) > (url.pathname === "/api/monitoring/events" ? 65_536 : 2_048)) return reply(413, { error: "Too large." });
    }
    const body = text ? JSON.parse(text) : null;
    if (request.method === "POST" && request.headers.origin === origin &&
        request.headers["x-tori-check"] === nonce && url.pathname === "/__focus_check/action") {
      assert.deepEqual(Object.keys(body), ["action"]);
      assert(["read", "reset", "freeze", "minimize", "finish"].includes(body.action));
      if (body.action === "reset") await begin();
      if (body.action === "freeze") await freeze();
      if (body.action === "minimize") await minimize();
      reply(200, await summary());
      if (body.action === "finish") finish();
      return;
    }
    if (request.method === "POST" && request.headers.origin === `chrome-extension://${extensionId}` && credential) {
      if (url.pathname === "/api/monitoring/connection") {
        assert.deepEqual(body, { challenge: challenge.challenge, studentId, activityId, ...version });
        return reply(200, credential);
      }
      if (idleWindow && ["/api/monitoring/contact", "/api/monitoring/events"].includes(url.pathname)) {
        assert.equal(request.headers.authorization, `Bearer ${credential.credential}`);
        response.setHeader("Retry-After", "60");
        return reply(429, { error: "Synthetic idle calibration." });
      }
      if (url.pathname === "/api/monitoring/events") {
        assert.equal(request.headers.authorization, `Bearer ${credential.credential}`);
        // Keep the focus-only journal for counts; recovery.spec.ts exercises real acknowledgement removal.
        return reply(503, { error: "Synthetic delivery outage." });
      }
      if (url.pathname === "/api/monitoring/contact") {
        if (paused) return reply(403, { error: "Synthetic check paused." });
        assert.equal(request.headers.authorization, `Bearer ${credential.credential}`);
        assert.deepEqual(body, { connectionId: credential.connectionId, ...version });
        const binding = Object.fromEntries(Object.entries(credential).filter(([key]) => key !== "credential"));
        return reply(200, { ...binding, state: "active", attemptId, monitoringSessionId });
      }
    }
    reply(403, { error: "Only synthetic fixture requests are allowed." });
  } catch { if (!response.headersSent) reply(400, { error: "Invalid synthetic fixture request." }); }
});
// This is a local response-only proxy, never a forwarder: HTTPS tunnels are rejected too.
server.on("connect", (_request, socket) => {
  socket.on("error", () => socket.destroy());
  socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
});
server.on("clientError", (_error, socket) => socket.destroy());
try {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  let executable;
  for (const base of [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean)) {
    const candidate = join(base, "Google", "Chrome", "Application", "chrome.exe");
    if (await access(candidate).then(() => true, () => false)) { executable = candidate; break; }
  }
  assert(executable, "Google Chrome was not found in a standard Windows installation location.");
  if (notificationDeniedCheck) {
    // shortcut: seed a Chromium-specific notifier preference; revisit if Chrome stops honoring it.
    await mkdir(join(dir, "Default"));
    await writeFile(join(dir, "Default", "Preferences"), JSON.stringify({
      message_center: { disabled_extension_ids: [extensionId] },
    }), { flag: "wx" });
  }
  chrome = spawn(executable, [
    `--user-data-dir=${dir}`, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
    "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-sync",
    "--disable-default-apps", "--window-size=1100,900",
    `--proxy-server=http://127.0.0.1:${server.address().port}`, "--proxy-bypass-list=<-loopback>",
    ...(smoke ? ["--headless=new"] : []), "about:blank",
  ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  exited = new Promise(resolve => { chrome.once("exit", resolve); chrome.once("error", resolve); });
  const events = new EventEmitter();
  const pending = new Map();
  let nextId = 0;
  let buffer = "";
  cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Chrome command timed out: ${method}`)); }, 15_000);
    pending.set(id, { resolve, reject, timeout, method });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
  });
  const disconnect = () => {
    for (const item of pending.values()) { clearTimeout(item.timeout); item.reject(new Error("Test Chrome closed.")); }
    pending.clear();
    finish();
  };
  chrome.once("error", disconnect);
  chrome.stdio[3].on("error", disconnect);
  chrome.stdio[4].on("error", disconnect);
  chrome.stdio[4].once("close", disconnect);
  chrome.stdio[4].setEncoding("utf8").on("data", chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf("\0")) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.id) {
        const item = pending.get(message.id);
        if (!item) continue;
        pending.delete(message.id); clearTimeout(item.timeout);
        if (message.error) item.reject(new Error(`${item.method}: ${message.error.message}`));
        else item.resolve(message.result);
      } else events.emit(message.method, message.params, message.sessionId);
    }
  });
  const workers = new Set();
  const lifecycle = new EventEmitter();
  let stops = 0;
  let pageSession;
  const evaluate = async (fn, value) => {
    const result = await cdp("Runtime.evaluate", {
      expression: `(${fn})(${JSON.stringify(value) ?? "undefined"})`, awaitPromise: true, returnByValue: true,
    }, pageSession);
    assert(!result.exceptionDetails, "Synthetic page evaluation failed.");
    return result.result.value;
  };
  const showWorker = () => {
    if (pageSession) void evaluate(text => {
      const label = document.querySelector("#worker");
      if (label) label.textContent = text;
    }, `Worker: ${workers.size ? "running" : "stopped"}. Stops observed: ${stops}. No worker is forcibly stopped by this harness.`).catch(() => undefined);
  };
  const track = ({ targetInfo }) => {
    if (targetInfo.type === "service_worker" && targetInfo.url === workerUrl) { workers.add(targetInfo.targetId); showWorker(); }
  };
  events.on("Target.targetCreated", track);
  events.on("Target.targetInfoChanged", track);
  events.on("Target.targetDestroyed", ({ targetId }) => {
    if (workers.delete(targetId) && !closing) { stops++; showWorker(); lifecycle.emit("stopped"); }
    if (targetId === pageId) finish();
  });
  let pageId;
  await cdp("Target.setDiscoverTargets", { discover: true });
  assert.equal((await cdp("Extensions.loadUnpacked", { path: resolve("apps/extension/dist") })).id, extensionId);
  const otherId = (await cdp("Target.createTarget", { url: "http://tori-check.invalid/" })).targetId;
  pageId = (await cdp("Target.getTargets")).targetInfos.find(target => target.type === "page" && target.url === "about:blank")?.targetId;
  if (!pageId) pageId = (await cdp("Target.createTarget", { url: "about:blank" })).targetId;
  pageSession = (await cdp("Target.attachToTarget", { targetId: pageId, flatten: true })).sessionId;
  await cdp("Page.enable", {}, pageSession);
  const load = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { events.removeListener("Page.loadEventFired", listener); reject(new Error("Synthetic page did not load.")); }, 15_000);
    const listener = (_params, session) => { if (session === pageSession) { clearTimeout(timeout); events.removeListener("Page.loadEventFired", listener); resolve(); } };
    events.on("Page.loadEventFired", listener);
  });
  await cdp("Page.navigate", { url: origin + "/student/extension" }, pageSession);
  await load;
  await cdp("Target.activateTarget", { targetId: pageId });
  assert.equal(await evaluate(() => document.querySelector("h1")?.textContent), "Tori: isolated laptop check",
    "The page must come from the local fixture proxy, never the real app.");
  const readJournal = async () => {
    const data = (await cdp("Extensions.getStorageItems", { id: extensionId, storageArea: "local" }, pageSession)).data;
    assert(!JSON.stringify(data).includes("cd".repeat(32)), "Capabilities must never enter the journal.");
    return data.observer;
  };
  const send = command => evaluate(command => new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const timer = setTimeout(() => { window.removeEventListener("message", receive); reject(new Error("Extension did not respond.")); }, 12_000);
    const receive = event => {
      if (event.source !== window || event.origin !== location.origin || event.data?.channel !== "tori:response" || event.data.requestId !== requestId) return;
      clearTimeout(timer); window.removeEventListener("message", receive); resolve(event.data);
    };
    window.addEventListener("message", receive);
    window.postMessage({ channel: "tori:request", requestId, protocolVersion: 1, command }, location.origin);
  }), command);
  begin = async () => {
    assert.equal((await send({ type: "clear" })).ok, true);
    paused = false;
    windowCheck = undefined;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1_000).toISOString();
    credential = {
      credential: "cd".repeat(32), studentId, activityId, expiresAt, ...version,
      connectionId: "a0310000-0000-4000-8000-000000000041", readinessId: "a0310000-0000-4000-8000-000000000042",
    };
    challenge = { challenge: "ab".repeat(32), studentId, activityId, classId: "a0310000-0000-4000-8000-000000000011", expiresAt, ...version };
    assert.equal((await send({ type: "pair", challenge })).status?.state, "ready");
    assert.equal((await send({ type: "status", studentId })).status?.state, "active");
    assert.equal((await readJournal()).context.attemptId, attemptId);
  };
  freeze = async () => {
    // Sample the visible target once before revoking only the synthetic capability.
    if (paused) return;
    assert.equal((await send({ type: "status", studentId })).status?.state, "active");
    paused = true;
    assert.equal((await send({ type: "status", studentId })).ok, false);
    const session = (await cdp("Extensions.getStorageItems", { id: extensionId, storageArea: "session" }, pageSession)).data;
    assert(!session.binding, "The synthetic capability must be removed before showing frozen results.");
  };
  minimize = async () => {
    await cdp("Target.activateTarget", { targetId: pageId });
    await begin();
    const { windowId, bounds } = await cdp("Browser.getWindowForTarget", { targetId: pageId });
    try {
      await cdp("Browser.setWindowBounds", { windowId, bounds: { windowState: "minimized" } });
      const away = await cdp("Browser.getWindowBounds", { windowId });
      assert.equal(away.bounds.windowState, "minimized", "Chrome did not confirm the target was minimized.");
      await new Promise(resolve => setTimeout(resolve, 6_000));
    } finally {
      await cdp("Browser.setWindowBounds", { windowId, bounds: { windowState: bounds.windowState } });
      await cdp("Target.activateTarget", { targetId: pageId });
    }
    const restored = await cdp("Browser.getWindowBounds", { windowId });
    windowCheck = { away: "minimized", restored: restored.bounds.windowState };
    await freeze();
  };
  summary = async () => {
    const journal = await readJournal();
    const observations = journal?.observations ?? [];
    const critical = observations.filter(event => event.kind === "critical");
    const unknown = observations.filter(event => event.kind === "coverage-interrupted");
    return {
      paused, droppedEvents: journal?.droppedEvents ?? 0, workerStops: stops, windowCheck,
      totals: {
        departures: observations.filter(event => event.kind === "departure").length,
        critical: critical.length, returns: observations.filter(event => event.kind === "return").length,
        unknown: unknown.length, unknownDurationsNull: unknown.every(event => event.durationMs === null),
        lastReturnMs: observations.findLast(event => event.kind === "return")?.durationMs ?? null,
        duplicateCritical: new Set(critical.map(event => event.departureId)).size !== critical.length,
        warning: observations.findLast(event => event.kind === "warning")?.warning ?? null,
      },
      records: observations.slice(-30).map(event => ({
        sequence: event.sequence, kind: event.kind, departure: event.departureId?.slice(0, 8),
        at: event.observedAt, durationMs: event.durationMs, signals: event.signals,
        recovered: event.recovered, clockAnomaly: event.clockAnomaly, warning: event.warning,
      })),
    };
  };
  await begin();
  showWorker();
  await evaluate(() => { document.querySelector("#status").textContent = "Synthetic active session ready. Follow the five cases below."; });
  if (minimizeCheck || notificationDeniedCheck) {
    const workerTargets = (await cdp("Target.getTargets")).targetInfos.filter(target => target.type === "service_worker" && target.url === workerUrl);
    assert(workerTargets.length && workerTargets.every(target => !target.attached),
      "The harness must not attach a debugger to the extension worker.");
    console.log("Chrome:", (await cdp("Browser.getVersion")).product);
    await evaluate(() => { document.querySelector("#minimize").click(); });
    await expect.poll(() => evaluate(() => document.querySelector("#status").textContent),
      { timeout: 15_000 }).toContain("Results are frozen");
    assert((await evaluate(() => document.querySelector("#counts").textContent)).includes("Chrome confirmed: minimized"));
    const report = await summary();
    console.log("Native test-window minimize result:", JSON.stringify(report));
    assert.equal(report.totals.departures, 1);
    assert.equal(report.totals.critical, 1);
    assert.equal(report.totals.returns, 1);
    assert.equal(report.totals.unknown, 0);
    assert.equal(report.totals.duplicateCritical, false);
    assert.equal(report.droppedEvents, 0);
    if (notificationDeniedCheck) {
      const warnings = (await readJournal()).observations.filter(event => event.kind === "warning");
      assert(warnings.some(event => event.warning === "attempted"));
      assert.equal(warnings.filter(event => event.warning === "denied").length, 1);
      assert(!warnings.some(event => ["accepted", "failed"].includes(event.warning)));
      assert.equal(report.totals.warning, "denied");
      console.log("PASS: headed Chrome returned notification permission denied and persisted one departure/critical/return without duplicates or dropped records. Only the disposable profile's notifier preference was changed; no API mock or worker debugger.");
    } else {
      console.log("PASS: headed Chrome confirmed minimize/restore and recorded one departure/critical/return. This does not replace user physical sleep or notification checks.");
    }
  } else if (smoke) {
    assert.equal(await evaluate(() => document.querySelector("h1").textContent), "Tori: isolated laptop check");
    assert.equal(await evaluate(() => fetch("/api/monitoring/contact", { method: "POST", body: "{}" }).then(response => response.status)), 403);
    assert.equal(await evaluate(() => fetch("https://tori-check-denied.invalid/").then(() => false, () => true)), true);
    const workerTargets = (await cdp("Target.getTargets")).targetInfos.filter(target => target.type === "service_worker" && target.url === workerUrl);
    assert(workerTargets.length && workerTargets.every(target => !target.attached),
      "The harness must not attach a debugger to the extension worker.");
    const initialStops = stops;
    idleWindow = true;
    console.log("Self-check: synthetic 60-second retry window; waiting for natural idle stop (up to 65 seconds, worker unattached).");
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { lifecycle.removeListener("stopped", stopped); reject(new Error("Chrome worker did not naturally stop within 65 seconds.")); }, 65_000);
      const stopped = () => { clearTimeout(timeout); resolve(); };
      lifecycle.once("stopped", stopped);
    });
    idleWindow = false;
    assert(stops > initialStops);
    // A native Chrome focus event, not a heartbeat or forced worker start, triggers recovery.
    const recovered = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { events.removeListener("Target.targetCreated", created); reject(new Error("Tab focus did not wake the worker.")); }, 10_000);
      const created = ({ targetInfo }) => {
        if (targetInfo.type === "service_worker" && targetInfo.url === workerUrl) {
          clearTimeout(timeout); events.removeListener("Target.targetCreated", created); resolve();
        }
      };
      events.on("Target.targetCreated", created);
    });
    await cdp("Target.activateTarget", { targetId: otherId });
    await recovered;
    await expect.poll(async () => (await readJournal()).observations.filter(event => event.kind === "critical").length,
      { timeout: 8_000 }).toBe(1);
    await cdp("Target.activateTarget", { targetId: pageId });
    await expect.poll(async () => (await readJournal()).observations.at(-1)?.kind).toBe("return");
    const observations = (await readJournal()).observations;
    assert(observations.find(event => event.kind === "critical").durationMs >= 5_000);
    assert.equal(observations.filter(event => event.kind === "critical").length, 1);
    assert(observations.some(event => event.kind === "coverage-interrupted" && event.recovered));
    assert(observations.some(event => event.kind === "warning" && event.warning === "attempted"));
    await evaluate(() => { document.querySelector("#freeze").click(); });
    await expect.poll(() => evaluate(() => document.querySelector("#log").textContent)).toContain('"records"');
    await expect.poll(() => evaluate(() => document.querySelector("#status").textContent)).toContain("Results are frozen");
    const result = await summary();
    assert.equal(result.paused, true);
    assert.equal(result.totals.critical, 1);
    assert.equal(result.totals.returns, 1);
    assert.equal(result.totals.duplicateCritical, false);
    await evaluate(() => { document.querySelector("#read").click(); });
    await expect.poll(() => evaluate(() => document.querySelector("#counts").textContent)).toContain("Critical events: 1");
    await expect.poll(() => evaluate(() => document.querySelector("#read").disabled)).toBe(false);
    const frozenJournal = await readJournal();
    await cdp("Target.activateTarget", { targetId: otherId });
    await evaluate(() => { document.querySelector("#freeze").click(); });
    await expect.poll(() => evaluate(() => document.querySelector("#freeze").disabled)).toBe(false);
    assert.deepEqual(await readJournal(), frozenJournal, "Leaving after Stop must not add another departure or mutate the result.");
    await cdp("Target.activateTarget", { targetId: pageId });
    console.log("PASS: isolated routing, active context, natural idle stop/wake, unknown recovery, one critical/return, frozen results and plain-language counts. Physical laptop/OS checks not performed.");
  } else {
    console.log("READY: separate synthetic Chrome opened. Follow its five cases; use Finish to close and delete only this temporary profile.");
    await finished;
    if (chrome.exitCode === null) console.log("Synthetic observation summary (not user-confirmed results):",
      JSON.stringify(await summary().catch(() => ({ note: "Chrome closed before the final journal read." }))));
  }
  closing = true;
} finally {
  process.removeListener("SIGINT", onSignal);
  process.removeListener("SIGTERM", onSignal);
  closing = true;
  if (chrome?.exitCode === null) {
    await cdp?.("Browser.close").catch(() => undefined);
    const timeout = setTimeout(() => chrome.kill(), 5_000);
    await exited;
    clearTimeout(timeout);
  }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
