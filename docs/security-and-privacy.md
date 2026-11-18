# Foundation security and privacy

Status: Implemented boundaries need real database and email verification before use.

- Verified email/password identifies users. A database profile supplies one immutable Student/Teacher role.
- Auth metadata, form values and URLs never authorize ownership or roles. Server guards and RLS both check access.
- Next.js Server Actions protect form mutations against cross-origin requests. PKCE handles verification/reset callbacks; redirects stay on Tori.
- Enrollment uses random 128-bit codes with private database-keyed digests, row locks and database rate limits. Rotate a leaked code.
- Private schema tables are not exposed through the Data API. Table writes are denied to browser roles; narrow functions authorize each mutation.
- Local environment files and keys are ignored. The app uses no elevated Supabase key. Only the strictly local fixture runner requires a service-role key.
- Logs and fixtures must not contain real students, passwords, tokens or class codes.
- Account/class data exists only after the local database is connected. No monitoring data is collected by the foundation.
- Later monitoring must follow the approved 90-day detailed-event retention and teacher-only completed reports. This stage does not establish monitoring coverage.

Hosted SMTP, deletion/retention jobs, backups, extension pairing and deployment remain later gates. See the [approved design](superpowers/specs/2026-11-18-tori-design.md) for product rules.
Logout clears this device's session before attempting token revocation; outages show a limited-revocation notice. Malformed notice parameters are ignored. Database query failures show a retryable error, rather than sending an existing account to role setup or reporting a class as missing.