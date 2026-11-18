# Foundation server contracts

Status: Source implemented; database behavior awaits integration verification.

Forms use Next.js Server Actions with its origin/CSRF protection. Every authenticated action obtains a verified user from Supabase Auth, then reads the stored profile role; RLS remains a second boundary.

| Action | Inputs | Result |
| --- | --- | --- |
| register/login | Validated email/password; registration also name/role | Verification guidance or safe redirect |
| setupProfile | Name, selected Student/Teacher role | One immutable server-stored profile |
| requestReset/resetPassword | Email / new password | Generic request acknowledgement / login redirect |
| createClass | Class name | Class ID and one-time plaintext code |
| rotateCode | Owned class UUID | Replacement one-time code |
| joinClass | 22-character code | Joined class redirect or generic unavailable message |
| editClass/removeStudent | Owned class UUID; name/student UUID | Class redirect or safe error |

Class names are trimmed, 1–120 characters. Passwords are 12–128 characters. Email, roles and UUIDs are validated. Role setup metadata is a convenience default only and never authorizes access.

`GET /auth/callback` exchanges a PKCE code and redirects to a validated local path. No external, backslash, control-character or encoded redirect is accepted.

Teacher class projections contain ID/name/creation time. Rosters return only student ID/display name to the owning teacher. Students see joined classes and their own membership only. No action returns digests or credentials.

No extension/attempt/event/grade/Forms API exists yet.