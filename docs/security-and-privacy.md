# Foundation security and privacy

Status: Implemented boundaries need real database and email verification before use.

- Verified email/password identifies users. A database profile supplies one immutable Student/Teacher role.
- Auth metadata, form values and URLs never authorize ownership or roles. Server guards and RLS both check access.
- Next.js Server Actions protect form mutations against cross-origin requests. PKCE handles verification/reset callbacks; redirects stay on Tori.
- Enrollment uses random 128-bit codes with private database-keyed digests, row locks and database rate limits. Rotate a leaked code.
- Private schema tables are not exposed through the Data API. Table writes are denied to browser roles; narrow functions authorize each mutation.
- Local environment files and keys are ignored. Ordinary website features use the user's Supabase client. The existing `server-only` service-role client is limited to extension redemption, contact, active ingestion and recovery-upload RPCs; no elevated key may reach browser or extension bundles. Ingested observations, recovery grants and transport gaps are private and not directly readable by browser roles. See the [monitoring protocol](monitoring-protocol.md).
- Logs and fixtures must not contain real students, passwords, tokens or class codes.
- Account/class data exists only after the database is connected. The extension stores one scoped token/tab binding in trusted Chrome session storage; page scripts/content scripts cannot read it. Only confirmed active attempts collect minimal local focus observations, stored separately in trusted local storage without credentials or browsing content. Readiness alone collects none. After an attempt ends, the verified student may ask the extension to generate a separate 24-hour-capped recovery secret; only its hash is registered server-side, and recovery cannot change submission, answers, deadlines or grades. See the [monitoring protocol](monitoring-protocol.md) for permissions, recovery-window expiry and shared-device cleanup boundaries.
- Later monitoring must follow the approved 90-day detailed-event retention and teacher-only completed reports. This stage does not establish monitoring coverage.

Hosted SMTP, deletion/retention jobs, backups, complete extension pairing and deployment remain later gates. Pairing backend behavior is defined in the [monitoring protocol](monitoring-protocol.md); its hosted migration/rollback checks passed by user confirmation, but authenticated Chrome extension checks remain pending. See the [approved design](superpowers/specs/2026-11-18-tori-design.md) for product rules.
Logout clears this device's session before attempting token revocation; outages show a limited-revocation notice. Malformed notice parameters are ignored. Database query failures show a retryable error, rather than sending an existing account to role setup or reporting a class as missing.
