# Hosted authenticated pairing check (Stage 3, Task 1)

This checks a real signed-in student pairing through the website/extension against
the hosted project, followed by SQL authenticated-role start/resume using that
browser-created readiness. It is not a browser exam start or a concurrent-start
test, and does not by itself complete Task 1. It uses **synthetic accounts only**.
Nothing here grants monitoring coverage; behavior monitoring is Task 2.

## Before you start

- Localhost is running at `http://127.0.0.1:3000` and the extension is loaded in
  laptop Chrome (owl icon, pairing-only popup).
- Migration `202611190007_monitoring_protocol.sql` is applied (already confirmed).
- You are signed out of Tori in the test Chrome profile unless a step says otherwise.

## 1. Create two synthetic users

In the hosted Supabase dashboard, **Authentication → Users → Add user**, create two
confirmed users (no invitation email) with a test-only password you choose:

- `p03-hosted-teacher@example.com`
- `p03-hosted-student@example.com`

Do not reuse a real account. Do not send me the password or the service-role key.

## 2. Run the fixture

Run [tests/db/hosted-browser-fixture.sql](../tests/db/hosted-browser-fixture.sql)
in the hosted SQL Editor. Unlike the earlier rollback-only `pairing.sql`, this
**commits** data. The final two `SELECT`s print the values to use below:

- class ID: `a0410000-0000-4000-8000-000000000011`
- activity ID: `a0410000-0000-4000-8000-000000000021`

If it errors because the users are missing, finish step 1 first. Do not run it
twice without cleaning up.

## 3. Browser checks

Log in as `p03-hosted-student@example.com`, then open:

```
http://127.0.0.1:3000/student/extension?classId=a0410000-0000-4000-8000-000000000011&activityId=a0410000-0000-4000-8000-000000000021
```

Report each result using the numbered format at the end.

1. **Pair for readiness** — click it. Expected: "Last contact confirmed: paired for
   readiness", an expiry time and the no-monitoring-coverage note; no Start button.
2. **Popup contact** — open the Tori toolbar popup and click **Check contact**.
   Expected: "Paired for readiness", a credential expiry time, and the explicit
   note that monitoring is not implemented.
3. **Persistence** — reload the setup tab and click **Check extension**. Expected:
   it still reports the paired/contact state, not "unpaired". Do this before the
   provisional credential expires (60 seconds); expiry is expected to require re-pairing.
4. **Wrong activity** — open the same URL with `activityId=a0410000-0000-4000-8000-000000000099` and click **Pair for readiness**. Expected: failure ("Pairing unavailable…").
5. **Signed out** — log out and open the setup URL. Expected: a login prompt, not the pairing controls.
6. **Foreign-page denial** — covered by the agent's installed-Chrome synthetic-server
   test. Merely opening a foreign page is not proof of message denial; do not report
   a manual pass without exercising a foreign-page request.

## 4. Atomic start from the browser-created readiness

Do **not** rerun the seed fixture or use the old verification block. Verification
is now in [tests/db/hosted-browser-verify.sql](../tests/db/hosted-browser-verify.sql).

1. Paste the **whole verification file** into a new Supabase SQL Editor tab.
   Leave the editor role set to **postgres**. Do not run yet.
2. In Chrome, return to the valid activity setup URL above. Log in as the synthetic
   student, click **Pair for readiness**, then **Check extension**.
3. Switch back to Supabase and click **Run within 15 seconds**. Start requires
   contact within 20 seconds and the provisional pairing expires after 60 seconds.
4. Expected: no exception and the `PASS: start, replay denial, atomic binding,
   resume, revocation, active contact and ended-contact denial` result (the
   dashboard may show only its final success/no-rows message because of rollback).
   If it errors, copy the exact error, not any credential.

The script selects only the newest fresh pairing for the synthetic activity,
grants temporary-table access to the tested roles, captures the subject before
switching role, and checks exact attempt/session IDs. It starts/resumes/submits
inside one transaction and **rolls back everything it changes**. New resume
capabilities stay in temporary SQL state and are never printed. The original
browser pairing may expire naturally while this runs.

If the error asks for fresh browser pairing, re-pair and repeat steps 2–3. If it
reports the per-minute challenge limit, wait at least one minute before re-pairing.
Do not remove expiry checks or extend readiness timestamps to make the test pass.

This is a sequential SQL-role test, not evidence of authenticated browser
start/resume or post-wrapper concurrency. Those gates remain separate and pending.

## 5. Ten concurrent authenticated HTTP starts

This bounded probe hits the **Stage 3 wrapper** through ten simultaneous student
RPCs with ten distinct synthetic readiness/credential rows. Unlike step 4, it
**commits one test attempt**; clean it up in step 6. No secret API key is used by
the probe. Do not re-run the seed if any part of the test fails; clean up and
recreate the fixture before retrying.

1. Keep the synthetic student, class and published activity from step 2. In
   the same hosted project's SQL Editor, paste
   [tests/db/hosted-concurrency-seed.sql](../tests/db/hosted-concurrency-seed.sql)
   into a **new tab**. Do not Run yet.
2. In a PowerShell terminal at the Tori repo root, set the project ref to
   the part before `.supabase.co` in your *hosted* project URL. Set a disposable
   password privately (not in chat or source control):

   ```powershell
   $env:TORI_HOSTED_TEST_PROJECT = '<your-development-project-ref>'
   $env:TORI_HOSTED_STUDENT_EMAIL = 'p03-hosted-student@example.com'
   $env:TORI_HOSTED_STUDENT_PASSWORD = Read-Host 'Synthetic student password'
   node tests/hosted/pairing-concurrency.mjs
   ```

3. The probe signs in and waits at `Run hosted-concurrency-seed.sql NOW...`.
   In the SQL Editor, **Run the seed**, confirm it committed, then return to
   the terminal and press **Enter within 15 seconds**. Ten HTTP starts fire
   simultaneously. Expect `PASS: ten simultaneous authenticated HTTP starts
   created one attempt/session`; other pre-issued credentials can be denied
   with `42501` when the winning start revokes them, while any successful
   later starts must resume the same attempt. There is no student Start
   button; this is test-only direct RPC usage with synthetic accounts.
4. If it errors, copy only the error/code and tell me; do **not** paste the
   password, JWT, key, challenge, cookie or credential. Don't rerun the seed.
   The SQL Editor's role cannot create simultaneous HTTP calls, so a single
   SQL transaction would not prove this race.

After the check, remove the password from that PowerShell session with
`Remove-Item Env:TORI_HOSTED_STUDENT_PASSWORD`. The probe signs out and never
prints credentials, but the test password remains in process environment until
removed or the terminal is closed.

## 6. Clean up

Keep the fixture until the remaining Task 1 checks are finished. Then run
[tests/db/hosted-browser-cleanup.sql](../tests/db/hosted-browser-cleanup.sql).
Confirm `remaining_synthetic_users = 0`. The extension's own session pairing can be
cleared with **Forget pairing** in the popup.

## Report format

Reply with one line per item, e.g. `1 Works; 2 Works; 3 Fails — popup says unpaired; …`.
Use `Works`, `Fails` (with what you saw), or `Not checked`. Only report results you
actually observed. I will record them in `docs/implementation-progress.md` and only
then check off P03 Task 1 only once its other gates, including concurrency, pass.
