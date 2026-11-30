import { chromium, expect, test } from "@playwright/test";
import { build } from "esbuild";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { playerFixture } from "../fixtures/player";
import { monitoringEventBatchSchema } from "../../packages/contracts/src/monitoring";
import { validateAnswer } from "../../packages/contracts/src/questions";
import type { Answers } from "@tori/contracts";

test.use({ trace: "off" });
const origin = "http://127.0.0.1:3000";
const extensionId = "micnaegjnmkjgfgfamcnbhiakoibppba";
const version = { protocolVersion: 1, extensionVersion: "0.1.0" };
const path = `/student/classes/${playerFixture.classId}/activities/${playerFixture.activityId}`;
let bundle: string;
let styles: string;

test.beforeAll(async () => {
  styles = (await readFile("apps/web/src/app/globals.css", "utf8")).split("\n").slice(2).join("\n");
  const result = await build({
    stdin: {
      resolveDir: resolve("."), loader: "tsx",
      contents: `
        import React from "react";
        import {createRoot} from "react-dom/client";
        import {StudentExam} from "./apps/web/src/features/attempts/student-exam";
        createRoot(document.getElementById("root")).render(<StudentExam {...window.__PLAYER_TEST__}/>);
      `,
    },
    bundle: true, write: false, format: "iife", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{
      name: "synthetic-player-actions",
      setup(builder) {
        builder.onResolve({ filter: /server\/attempts\/actions$/ }, () => ({ path: "actions", namespace: "player-test" }));
        builder.onLoad({ filter: /.*/, namespace: "player-test" }, () => ({
          contents: `
            const call = (action,input) => fetch("/__player-test/action",{
              method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,input})
            }).then(r=>{if(!r.ok)throw new Error("offline");return r.json()});
            export const beginPlayerAttempt = input => call("begin",input);
            export const savePlayerAnswers = input => call("save",input);
            export const refreshPlayerAttempt = input => call("refresh",input);
            export const endPlayerAttempt = input => call("end",input);
          `,
        }));
      },
    }],
  });
  bundle = result.outputFiles[0].text;
});

async function syntheticPlayer() {
  const dir = await mkdtemp(join(process.env.LOCALAPPDATA!, "Temp", "opencode", "tori-player-chrome-"));
  const context = await chromium.launchPersistentContext(dir, {
    channel: "chrome", headless: true, ignoreDefaultArgs: ["--disable-extensions"],
    args: ["--enable-unsafe-extension-debugging"],
  });
  const cdp = await context.browser()!.newBrowserCDPSession();
  expect((await cdp.send("Extensions.loadUnpacked", { path: resolve("apps/extension/dist") })).id).toBe(extensionId);
  const state = structuredClone(playerFixture);
  const now = Date.now();
  state.serverNow = state.startedAt = state.lastContactAt = new Date(now).toISOString();
  state.deadlineAt = new Date(now + 20 * 60_000).toISOString();
  const credential = {
    ...version, connectionId: "a0450000-0000-4000-8000-000000000041",
    readinessId: "a0450000-0000-4000-8000-000000000042",
    studentId: state.studentId, activityId: state.activityId,
    credential: "ab".repeat(32), expiresAt: new Date(now + 15 * 60_000).toISOString(),
  };
  const controls = { offline: false, started: false, bindingActive: false, starts: 0, resumes: 0, recovered: [] as Answers[], finalAnswers: {} as Answers };
  // Response-only fixture: every request is intercepted; nothing reaches Next or Supabase.
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === "chrome-extension:") return route.continue();
    if (url.origin !== origin) return route.abort();
    if (url.pathname === path) return route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><head><title>Player synthetic check</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/__player-test/styles.css"></head><body><main class="wrap dashboard" id="root"></main><script>window.__PLAYER_TEST__=${JSON.stringify({
        studentId: state.studentId,
        activity: { classId: state.classId, activityId: state.activityId, title: state.snapshot.title,
          state: "published", durationMinutes: 20, actualItemCount: 6, attemptLimit: 2,
          attemptsUsed: controls.started ? 1 : 0, activeAttemptId: controls.started && state.state === "in_progress" ? state.attemptId : null,
          latestAttemptId: controls.started ? state.attemptId : null },
      })}</script><script src="/__player-test/bundle.js"></script></body></html>`,
    });
    if (url.pathname === "/__player-test/bundle.js") return route.fulfill({ contentType: "text/javascript", body: bundle });
    if (url.pathname === "/__player-test/styles.css") return route.fulfill({ contentType: "text/css", body: styles });
    if (controls.offline) return route.abort("internetdisconnected");
    if (url.pathname === "/__player-test/action") {
      const { action, input } = request.postDataJSON();
      if (action === "begin") {
        expect(input).toEqual({ classId: state.classId, activityId: state.activityId, readinessId: credential.readinessId });
        if (controls.started) controls.resumes++;
        else { controls.started = true; controls.starts++; }
        controls.bindingActive = true;
      } else if (action === "save") {
        const questions = state.snapshot.sections.flatMap(section => section.items.map(item => item.question));
        for (const [id, answer] of Object.entries(input.answers)) {
          const question = questions.find(item => item.id === id);
          expect(question).toBeDefined();
          validateAnswer(question, answer);
        }
        if (Date.now() >= Date.parse(state.deadlineAt!)) {
          controls.recovered.push(input.answers);
          return route.fulfill({ json: { data: { revision: state.revision, savedAt: new Date().toISOString(), late: true } } });
        }
        expect(input.expectedRevision).toBe(state.revision);
        state.answers = input.answers; state.revision++;
        return route.fulfill({ json: { data: { revision: state.revision, savedAt: new Date().toISOString(), late: false } } });
      } else if (action === "end") {
        expect(input).toEqual({ attemptId: state.attemptId, intent: "submit" });
        state.state = "submitted"; state.endedAt = new Date().toISOString();
        controls.finalAnswers = structuredClone(state.answers);
      } else expect(action).toBe("refresh");
      if (state.state === "in_progress" && Date.now() >= Date.parse(state.deadlineAt!)) {
        state.state = "timed_out"; state.endedAt = new Date().toISOString();
        controls.finalAnswers = structuredClone(state.answers);
      }
      state.serverNow = new Date().toISOString();
      return route.fulfill({ json: { data: state } });
    }
    if (url.pathname === "/api/monitoring/pairing") return route.fulfill({ json: {
      ...version, challenge: "cd".repeat(32), studentId: state.studentId, classId: state.classId,
      activityId: state.activityId, expiresAt: new Date(Date.now() + 60_000).toISOString(),
    } });
    expect(request.headers().origin).toBe(`chrome-extension://${extensionId}`);
    if (url.pathname === "/api/monitoring/connection") {
      controls.bindingActive = false;
      return route.fulfill({ json: credential });
    }
    expect(request.headers().authorization).toBe(`Bearer ${credential.credential}`);
    if (state.state !== "in_progress") return route.fulfill({ status: 403, json: {} });
    state.lastContactAt = new Date().toISOString();
    if (url.pathname === "/api/monitoring/events") {
      const batch = monitoringEventBatchSchema.parse(request.postDataJSON());
      return route.fulfill({ json: { connectionId: credential.connectionId, acceptedIds: batch.events.map(event => event.id) } });
    }
    expect(url.pathname).toBe("/api/monitoring/contact");
    const { credential: _secret, ...safe } = credential;
    void _secret;
    return route.fulfill({ json: {
      ...safe, state: controls.bindingActive ? "active" : "ready",
      attemptId: controls.bindingActive ? state.attemptId : null,
      monitoringSessionId: controls.bindingActive ? state.monitoringSessionId : null,
    } });
  });
  const page = await context.newPage();
  page.on("dialog", dialog => { void dialog.accept(); });
  await page.goto(origin + path);
  return { page, state, controls, context, cleanup: async () => { await context.close(); await rm(dir, { recursive: true, force: true }); } };
}

test("installed Chrome: same-tab readiness, six controls, autosave, resume and submit (synthetic services)", async () => {
  const fixture = await syntheticPlayer();
  const { page, state, controls } = fixture;
  try {
    await page.getByRole("button", { name: "Check readiness and start", exact: true }).click();
    await expect(page.getByText("Monitoring session active", { exact: false })).toBeVisible();
    const question = (prompt: string) => page.getByRole("group", { name: prompt, exact: false });
    await question("True or false?").getByLabel("False", { exact: true }).check();
    await question("Choose one").getByLabel("Two", { exact: true }).check();
    await question("Short response").getByLabel("Your answer").fill("short");
    await question("Long response").getByLabel("Your answer").fill("long");
    await question("Complete the blanks").getByLabel("Blank 1").fill("a");
    await question("Complete the blanks").getByLabel("Blank 2").fill("b");
    await question("Match both rows").getByLabel("Left A").selectOption("r1");
    await question("Match both rows").getByLabel("Left B").selectOption("r2");
    const expected = { q1: false, q2: "o2", q3: "short", q4: "long", q5: { b1: "a", b2: "b" }, q6: { l1: "r1", l2: "r2" } };
    await expect.poll(() => state.answers).toEqual(expected);
    await expect(page.getByText("All answers saved to the server.", { exact: true })).toBeVisible();
    await page.screenshot({ path: "test-results/task4-player.png", fullPage: true });
    await page.reload();
    await page.getByRole("button", { name: "Check readiness and resume", exact: true }).click();
    await expect(question("Short response").getByLabel("Your answer")).toHaveValue("short");
    expect(controls.starts).toBe(1); expect(controls.resumes).toBe(1);
    await page.getByRole("button", { name: "Submit quiz", exact: true }).click();
    await page.getByRole("button", { name: "Confirm submission", exact: true }).click();
    await expect(page.getByText("Tori asleep · Monitoring ended", { exact: true })).toBeVisible();
    expect(controls.finalAnswers).toEqual(expected);
    await expect(question("Short response").getByLabel("Your answer")).toBeDisabled();
    await page.setViewportSize({ width: 768, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await fixture.cleanup(); }
});

test("installed Chrome: failed offline save, server expiry and separate recovered answer draft (synthetic services)", async () => {
  const fixture = await syntheticPlayer();
  const { page, state, controls } = fixture;
  try {
    await page.getByRole("button", { name: "Check readiness and start", exact: true }).click();
    const answer = page.getByRole("group", { name: "Short response", exact: false }).getByLabel("Your answer");
    await expect(answer).toBeEnabled();
    controls.offline = true;
    await answer.fill("offline answer");
    await expect(page.getByText("Save not confirmed. Your draft is kept; retry when connected.", { exact: true })).toBeVisible();
    expect(state.answers).toEqual({});
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("tori:attempt-draft:")).length)).toBe(1);
    state.deadlineAt = new Date(Date.now() - 1000).toISOString();
    controls.offline = false;
    await page.getByRole("button", { name: "Refresh server status", exact: true }).click();
    await expect(page.getByText("Time ended", { exact: true })).toBeVisible();
    await expect(answer).toHaveValue("offline answer");
    await expect(answer).toBeDisabled();
    await page.getByRole("button", { name: "Send recovered draft for review", exact: true }).click();
    await expect(page.getByText("Recovered draft sent for teacher review. Submitted answers were not changed.", { exact: true })).toBeVisible();
    expect(controls.recovered).toEqual([{ q3: "offline answer" }]);
    expect(controls.finalAnswers).toEqual({});
    expect(state.state).toBe("timed_out");
  } finally { await fixture.cleanup(); }
});
