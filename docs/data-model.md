# Foundation data and access

Status: Migration source exists; live PostgreSQL/RLS verification is pending Docker.

| Table | Purpose | Read | Write |
| --- | --- | --- | --- |
| public.profiles | Immutable role and display name | Verified owner | Verified one-time setup function |
| public.classes | Class identity, name and owner | Owning teacher or enrolled student | Teacher-authorized functions |
| public.class_memberships | Unique class/student enrollment | Owning teacher or that student | Join/remove functions |
| private.class_invite_codes | Unique HMAC-SHA256 digest | No API access | Owned create/rotation |
| private.invite_secret | Database-generated HMAC key | No API access | Initial migration only |
| private.enrollment_rate | Per-account enrollment attempt window | No API access | Join function |

All tables have RLS. Public tables expose SELECT only; mutations use narrow security-definer functions with an empty search path and explicit authorization. No privileges derive from editable auth metadata.

Setup checks the verified auth record. Concurrent setup inserts one role; changing it fails. Teacher selection grants ownership only over newly created classes.

Class row locks serialize rotation, enrollment and removal. Join rechecks the digest after acquiring the lock. Membership has a composite primary key; repeated joins are harmless. More than 10 join requests per account per minute returns the same unavailable result as an invalid code. Invalid requests commit the rate counter.

Codes contain 16 cryptographically random bytes (128 bits), encoded as 22 URL-safe characters. PostgreSQL generates the code and stores only its keyed digest, using the private database key. Clients submit plaintext codes to join; digests are never accepted as credentials. Plaintext appears once in the owning teacher's action response; it is never put in URLs, logs, shared contracts or persistent browser storage.

Profile deletion cascades private rate records; class deletion cascades memberships/codes. Profiles owning classes cannot be deleted through a dangling foreign key. User/class deletion UX and full retention are Stage 5 work.

Stage 2 must add the active-attempt removal guard before attempts exist. No exam tables or score records exist in this foundation migration.