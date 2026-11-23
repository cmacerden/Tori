# ADR 0002: Hosted Supabase through the dashboard

Date: 2026-11-20. Status: Accepted by explicit user direction.

Use hosted Supabase through its web dashboard. Docker/local Supabase is not required. This supersedes ADR 0001's local setup requirement; product scope and security rules stay unchanged.

Connect Next.js with the project URL and publishable key. Apply versioned migrations through SQL Editor after checking existing schema/history. Configure hosted Auth and redirect URLs in the dashboard, separately from local CLI settings.

Use Free only, without automatic upgrades. Verify email delivery, provider eligibility and quotas before enrollment or deployment.

Keep local test safeguards. Hosted fixtures need a separately reviewed development-project target and bounded cleanup. Do not reset a hosted database or use real student data.

Costs: development needs internet access and hosted configuration. Local-only tests cannot establish hosted RLS, concurrency or email behavior. Those checks remain pending.
