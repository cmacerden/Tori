# Isolated physical Chrome checks

Updated: 2026-11-30. **Status:** Task 2 manual harness; physical results require user confirmation. This is not a real exam or a hosted authorization check.

## Run

From the repository root on this Windows laptop:

```powershell
npm.cmd run build:extension
node tests/manual/focus-chrome.mjs
```

No dev server, Supabase fixture or login is needed. The Windows-only script opens a **separate temporary Google Chrome profile**, loads the normal extension bundle with its stable public ID, and supplies synthetic pairing/active-contact responses through a response-only local HTTP fixture proxy. The proxy never forwards requests and rejects HTTPS tunnels, including accidental access to the real localhost app or hosted backend. Only this test Chrome uses it; no system proxy or notification settings change. No production code, manifest permissions or personal Chrome profile is changed.

Chrome debugging uses private process pipes, not an open debug TCP port. Only the test document is attached; the extension worker remains **unattached**. This matters: Playwright automatically attaches to workers, which prevented natural idle termination in the first harness self-check. The manual harness uses direct Chrome protocol messages instead; the existing Playwright tests remain useful for forced-stop and bridge mechanics.

The test page is deliberately labeled synthetic. It exposes no production Start bypass. Do not log in or use real accounts in this window.

After returning to the target tab, use **Stop and show result** before switching
back to OpenCode. It samples the target, removes only the synthetic capability and
freezes the journal. The page confirms **Stopped. Results are frozen**. You can
then read the plain-language totals without adding a departure when you leave to
report them. **Reset synthetic session** clears only this isolated profile's
pairing/journal and starts a new 15-minute synthetic session for the next case.

**Refresh log** reads once without sending a worker heartbeat; it does **not**
stop observation. Do not use the browser's refresh button for reading results.
Technical records are collapsed and optional. **Finish and close test Chrome**
closes that profile and deletes its temporary directory. Closing the test window
or pressing Ctrl+C in its terminal also ends it. No persistent report is written;
the finish output is a bounded synthetic observation summary, not a pass/fail
verdict.

## Cases (about 5–8 minutes)

Keep worker/Chrome DevTools closed. Before each case, return to the target tab and
use **Reset synthetic session**, then wait for **Synthetic active session reset**.
After returning from the case, use **Stop and show result**. Wait for **Results
are frozen**, then report the totals. Run just one case at a time.

1. **Other application.** Alt+Tab to Notepad for about two seconds, then return. Expect departure/return without a critical event. Reset, repeat for six seconds, return: one departure ID with exactly one critical event and a return. No other-app name/content should appear in the journal.
2. **Minimize.** Minimize the test Chrome window for six seconds, restore it and return to the target tab. Click **Stop and show result**. For a clean case, expect **Departures: 1 · Critical events: 1 · Returns: 1**, duplicate critical events **none**, and dropped records **0**—not separate tab/window critical events. Report unknown intervals and the observed duration too; extra intervals need interpretation, not an automatic fail or pass.
   Alternatively, **Run six-second minimize** resets the synthetic case, minimizes
   only this exact test window through Chrome's native window API, restores it
   after six seconds and freezes the result. The summary includes Chrome's
   confirmed window states. This helps diagnose which window/timing was tested;
   it does not manufacture extension observations or change monitoring thresholds.
3. **Laptop sleep/wake.** Put the laptop to Sleep for 10–15 seconds and wake it. Expect `coverage-interrupted` with `durationMs: null`, not a critical event or return duration invented for the sleeping interval. A separately observed departure before sleep or after wake can still have records.
4. **Worker suspension.** Automatic contact/retry can keep the worker running; a running worker is not a failure. If Chrome suspends it, switch to the other synthetic tab and back. Expect retained records and a recovered uncertainty marker, not an invented continuous duration. The `--smoke` case creates a synthetic 60-second server retry window to exercise natural suspension without a heartbeat waking it first.
5. **Warnings.** Note whether the return-to-exam notification actually appears. If comfortable, temporarily suppress Chrome alerts with your usual OS settings, repeat a six-second departure and restore the original settings. Events must continue to persist. `warning: accepted` means Chrome accepted the API request, **not** that the alert was seen. OS suppression does not prove Chrome returned `denied`; report these separately. Skip notification-setting changes if they would disrupt your work.

Report each as **Works / Fails / Not checked**, with a short comment for anything unexpected. Do not infer pass from an automated log or from seeing the readiness popup.

## Agent self-check

```powershell
node tests/manual/focus-chrome.mjs --smoke
```

This headless assert-based check exercises isolated routing, page controls, synthetic active binding, natural worker idle termination during a synthetic 60-second rate-limit retry (event wait, up to 65 seconds), tab-event wake, recovery uncertainty, one critical/return, readable counts and frozen journal stability after leaving the target. Focus-only runs return synthetic upload failures so observation counts stay visible; delivery/acknowledgement is checked separately in `tests/e2e/recovery.spec.ts`. It does not sleep/minimize the laptop, focus another application or confirm visible/suppressed OS notifications. It leaves no Chrome profile behind.

For a short **headed native-window** minimize regression, run
`node tests/manual/focus-chrome.mjs --minimize-check`. It opens its own profile,
clicks the minimize control, confirms Chrome's minimized/restored states and
asserts exactly one departure/critical/return with no unknown intervals, duplicate
criticals or dropped events. It closes only its own profile. This is agent-driven
native Chrome evidence, separate from the user's physical result and notification
visibility.

The implementation boundary and pending gates remain in the [monitoring protocol](monitoring-protocol.md#local-focus-observations-task-2-partial) and [implementation progress](implementation-progress.md). Do not check off Task 2 until all required evidence is recorded.

## Actual Chrome notification denial

```powershell
node tests/manual/focus-chrome.mjs --notification-denied-check
```

This headed assert-based check creates a fresh disposable profile with Chrome's
`message_center.disabled_extension_ids` preference containing only Tori's public
extension ID. Chrome's extension notifier setting is separate from the site
Notifications control, which can be locked as “Allowed by extension.”
The test does not mock the API, alter the manifest, attach worker DevTools or
change personal Chrome/Windows settings.

It uses the same native six-second minimize/restore case and requires a persisted
warning attempt followed by exactly one `denied` result, one departure, one critical
event and one return, with no unknown intervals, duplicate criticals or dropped
records. It closes Chrome and removes only its temporary profile. A pass establishes
real installed-Chrome behavior under a seeded notifier preference, not a user
denying a permission prompt, OS suppression or hosted authorization.

The preference is Chromium-specific; assertions must fail rather than substitute
a mock if a future Chrome version stops honoring it. Its implementation is in
[Chromium's notifier state tracker](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/notifications/notifier_state_tracker.cc)
and [extension notification API](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/extensions/api/notifications/notifications_api.cc).
