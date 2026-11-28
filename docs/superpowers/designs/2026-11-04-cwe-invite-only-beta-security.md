# CWE Invite-only Beta Security Design

## Status and scope

This design is for the first closed teacher beta. The production Sites access
policy remains `custom` until every pre-switch acceptance check passes. The
application configuration remains `AUTH_MODE=invite_only`; no public
registration, email delivery, activation-code redemption, or membership sales
route is enabled in this release.

The implementation uses Supabase Auth, Postgres RLS, a private Supabase Storage
bucket, and same-origin Vinext route handlers. The browser never receives the
Supabase service-role key, a refresh token, a privileged signed URL, or a
plaintext invite-code database record.

## Security boundary

After the later, explicitly approved Sites `public` switch, the public surface
is only the landing and invite-redemption screen. It is not public
registration. Every beta-only page and route handler asks the same-origin
session middleware for a currently active tester before continuing.

The existing course application is an SPA whose authored course data, public
images, and public audio are bundled or served from `public/`. An application
gate prevents normal unauthenticated use but cannot make those static files
secret once the outer Sites policy is public. User data, feedback, screenshots,
administrator data, sessions, future membership data, and privileged APIs are
not static assets and remain protected by server checks and RLS.

## Phase A identity model

### Teacher invite redemption

1. An administrator creates a cryptographically random code in a server-only
   request. The database retains an HMAC digest and a non-secret display prefix,
   never the plaintext code.
2. The creation response renders each plaintext code once and offers its CSV
   download once. Later list/export screens show prefix and status only; a lost
   plaintext code is revoked and replaced rather than recovered.
3. A teacher submits an invite code and display name to the same-origin BFF.
   An atomic server-side RPC claims an unexpired, unrevoked code and enforces
   the current `max_testers` count before identity provisioning completes.
4. The BFF creates a dedicated Supabase Auth identity, records its tester
   profile and access period, and exchanges the resulting Supabase credentials
   for `__Host-cwe-access` and `__Host-cwe-refresh` HttpOnly, Secure,
   SameSite=Lax cookies. JavaScript cannot read either cookie.
5. Every authenticated request verifies the current Supabase user and current
   tester access row. Expiry, suspension, revocation, and logout clear the
   cookies and deny access immediately.

The BFF uses an authenticated user's access token when performing ordinary
user-owned operations. It uses the service role only for tightly scoped
provisioning and administrator mutations after its own session, role, CSRF,
and rate-limit checks have succeeded.

### Administrator authentication and MFA

`/admin/login` accepts email and password only through the BFF. It establishes
a provisional first-factor session, then requires an enrolled Supabase TOTP
factor and AAL2 before any `/admin` or admin API operation is authorized.

The first OWNER and MANAGER accounts are created manually in Supabase Auth and
assigned roles through a one-time SQL bootstrap. The bootstrap never contains
passwords, email addresses, or secrets in source. Until SMTP is deliberately
enabled later, password recovery is a manual Supabase Dashboard recovery task;
the application will not present a nonfunctional reset-email flow.

### Session and request protections

- Cookies use the `__Host-` prefix, `Path=/`, `HttpOnly`, `Secure`, and
  `SameSite=Lax`; access cookies are short lived and refresh only on a
  same-origin request.
- State-changing endpoints require both an exact allowed `Origin` and a
  double-submit CSRF token (`X-CWE-CSRF`).
- Rate limits are applied in a server-only database RPC using a keyed hash of
  the caller address, not a raw IP address. Invite redemption, login, MFA
  verification, uploads, and admin writes have independent limits.
- The middleware rereads role and tester status for each protected operation,
  so a revoked administrator or suspended teacher cannot keep using stale UI.
- Errors do not disclose whether an invite, email, user, or code exists.

## Data model and RLS

All tables are in a dedicated `cwe` schema where practical; policies use the
authenticated Supabase JWT subject. Direct browser calls are limited to
read/write paths that RLS explicitly allows. Privileged route handlers remain
the only entry point for administration and invite redemption.

| Table | Purpose | Browser access |
| --- | --- | --- |
| `profiles` | One row per Auth user; display name and account kind | Self read/update limited profile fields |
| `tester_access` | Invite link, status, first/last seen, expiry | Self read only; server writes |
| `admin_roles` | `OWNER` or `MANAGER` assignment | No direct writes; role lookup through server |
| `system_settings` | `auth_mode`, `max_testers`, security settings | No direct browser access |
| `invite_codes` | Code digest, prefix, lifecycle, issuer, redemption | No direct browser access |
| `feedback` | Teacher feedback fields and lifecycle status | Teacher owns read/create; authorized admins read/update |
| `feedback_attachments` | Private-object metadata, MIME, size, owner | Owner and authorized admins through BFF only |
| `feedback_notes` | Internal administrator notes | Authorized admins only |
| `admin_audit_log` | Append-only privileged-action record | Server inserts; OWNER-only review endpoint |
| `rate_limit_windows` | Hashed fixed-window counters | Server-only RPC |
| `membership_products` | Future 7/30/90/365 day catalog | No public mutation; not enabled |
| `membership_activation_codes` | Future digest-only one-time codes | No public access; not enabled |
| `membership_entitlements` | Future account expiration history | Self read when feature is enabled |
| `email_login_challenges` | Future hashed OTP records | Server-only; not enabled |
| `tester_identity_links` | Future beta-to-email account migration | Server-only; not enabled |

The membership durations are rows or a single server-side configuration module
(`7`, `30`, `90`, `365` days), never duplicated across UI components. Future
redemption is a transaction/RPC that locks the code, marks it used once, and
extends from `greatest(current_expiry, now())`.

### RLS policy matrix

| Resource | Tester | MANAGER | OWNER | Service handler |
| --- | --- | --- | --- | --- |
| Own profile/access | Read; constrained display-name update | Read as needed | Read as needed | Create/update |
| Other tester rows | Denied | Read and allowed lifecycle actions via API | Same | Enforce cap and lifecycle |
| Invite codes | Denied | Lifecycle via API only | Same; system controls | Digest lookup and atomic claim |
| Own feedback | Create/read own only | Read/update status, notes | Same | Validate and write |
| Other feedback/screenshots | Denied | Authorized BFF read only | Same | Stream private objects |
| Administrator roles | Denied | Read own role only | Manage through API | Bootstrap / mutation |
| Settings/audit | Denied | No settings writes; no audit mutation | Server API only | Append audit and owner reads |

Storage uses one non-public `cwe-beta-feedback` bucket. Upload paths are
server-generated as `feedback/<owner-user-id>/<uuid>.<safe-extension>`. The
BFF accepts only PNG, JPEG, and WebP screenshots within the configured limit,
checks bytes and MIME, and streams reads only after ownership or current admin
authorization. It does not expose permanent public URLs.

## Administrator permission matrix

| Action | OWNER | MANAGER |
| --- | --- | --- |
| Manage testers, access periods, suspension, revocation | Yes | Yes |
| Create/revoke/export invite batches within remaining capacity | Yes | Yes |
| View/update feedback and internal notes | Yes | Yes |
| Read feedback screenshots | Yes | Yes |
| Create, revoke, or change MANAGER | Yes | No |
| Create or change OWNER | No self-service; one-time protected bootstrap only | No |
| Change `AUTH_MODE`, tester cap, or security settings | Yes | No |
| Read/alter service credentials, RLS, or migrations | Outside app; Supabase/Sites owner only | No |
| Future activation-code authority | Yes | Denied by default |
| Read audit log | Yes | Denied by default |

Every privileged mutation records operator user ID, role snapshot, action,
target ID, result, timestamp, and request correlation ID. Audit rows are
append-only; no administrator UI permits deletion or editing.

## API surface

All routes are same-origin and fail closed when `AUTH_MODE` is absent or not
`invite_only` in production.

- `POST /api/auth/invite/redeem`
- `GET /api/auth/session`, `POST /api/auth/logout`
- `POST /api/feedback`, `GET /api/feedback`, `GET /api/feedback/:id/attachment/:attachmentId`
- `POST /api/admin/login`, `POST /api/admin/mfa/enroll`,
  `POST /api/admin/mfa/challenge`, `POST /api/admin/mfa/verify`,
  `POST /api/admin/logout`
- `GET /api/admin/overview`, `GET|POST /api/admin/testers`,
  `POST /api/admin/testers/:id/{extend,suspend,resume,revoke}`
- `GET|POST /api/admin/invites`, `POST /api/admin/invites/:id/revoke`
- `GET|PATCH /api/admin/feedback`, `POST /api/admin/feedback/:id/notes`,
  `GET /api/admin/feedback/export`

Routes classify the session as teacher, manager, or owner in one shared server
middleware. They validate payloads with typed schemas, apply CSRF/rate limits
before mutation, and append audit records after every attempted privileged
operation. Responses never contain a service key, plaintext stored code,
another teacher's data, or a permanent storage URL.

## Static-resource audit and protection plan

| Current resource class | Public after eventual Sites switch | Immediate treatment | Longer-term protection option |
| --- | --- | --- | --- |
| App JavaScript and authored lesson/game data in `app/page.tsx` and game modules | Yes | Do not put personal or secret data in it; show invitation gate before normal UI | Extract premium/course data to authorized server APIs |
| `public/assets/**` illustrations and game art | Yes | Preserve paths; no user data in assets | Move selected premium originals to private Storage and proxy authorized reads |
| `public/audio/**` recorded pinyin and game audio | Yes | Preserve playback behavior; no user data in paths | Store protected recordings in private Storage with short-lived BFF streaming |
| Public Supabase URL and publishable key | Yes, expected | RLS must make them harmless | No change needed when policies are correct |
| Supabase database, feedback, screenshots, admin roles, session cookies, service role | No | Protected by BFF, RLS, private bucket, runtime secrets | No public exposure planned |

Moving all current course materials behind authentication is intentionally not
part of this beta: it requires extracting large client-authored data structures
and changing the media delivery model. It should be scoped separately after
the invite beta proves the product and China/Korea network path.

## Manual configuration required from the OWNER

No secret should be pasted into chat or committed to source.

1. Confirm access to the existing Supabase project shown in the site source.
   Grant the person applying migrations project-owner or database-admin access.
2. In Supabase Auth, enable email/password for the two administrators only;
   keep public sign-up disabled. Do not enable magic-link or OTP delivery yet.
3. Create the two administrator Auth users in the Supabase Dashboard with
   independently chosen passwords. Record their Auth user UUIDs locally.
4. Apply the reviewed migration using Supabase SQL Editor or the authenticated
   Supabase CLI, then run the supplied one-time bootstrap SQL with the two UUIDs
   to assign OWNER and MANAGER. The SQL cannot contain credentials.
5. Create the non-public `cwe-beta-feedback` Storage bucket. Apply its policy
   migration; do not configure a public bucket policy.
6. Configure runtime variables in the Sites dashboard/tool, not source:
   `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   (secret), `CWE_INVITE_PEPPER` (secret),
   `CWE_RATE_LIMIT_PEPPER` (secret), `AUTH_MODE=invite_only`,
   `MAX_TESTERS=20`, and the exact `CWE_APP_ORIGIN`.
7. After deployment, each administrator visits `/admin/login`, signs in, and
   enrolls a personal TOTP authenticator. The management UI stays inaccessible
   until AAL2 is verified.
8. Before the later public switch, nominate one teacher in mainland China and
   one in Korea to run the recorded ordinary-network test script without VPN.

## Preconditions, deployment switch, and rollback

No Sites access-mode change occurs while any security test is failing. Code can
be built and exercised under the current `custom` policy by the owner, but
teacher external end-to-end testing waits for the controlled switch.

### Public-switch gate

1. Verify invite redemption, expiry, revocation, concurrency, session restore,
   logout, tester cap, feedback ownership, private attachment reads, admin role
   denials, MFA AAL2 requirement, CSRF, and rate limits.
2. Run Postgres RLS tests using the anonymous role, one tester JWT, a second
   tester JWT, MANAGER JWT, and OWNER JWT.
3. Run production build and regression checks for lessons, audio, UNO, games,
   whiteboard, and existing ChatGPT-only audio manager.
4. Capture a rollback reference: current Sites access-policy revision, current
   deployed version, migration list, runtime variable revision, and database
   backup/export according to Supabase operations policy.
5. Change only Sites outer access from `custom` to `public`; do not alter
   `AUTH_MODE`. Immediately test unauthenticated landing, blocked protected API,
   invite login, feedback isolation, and admin MFA.

### Rollback

If public switching exposes unintended user data or denies legitimate beta
users, restore Sites access to the recorded `custom` policy immediately, then
revoke active beta sessions server-side and deploy a code rollback only if the
issue is code-related. Database migrations are append-only; fixes use forward
migrations, not destructive rollback SQL. The audited incident record remains
intact.

## Deferred work

Email OTP, public registration, beta-account migration, membership activation
codes, payment/sales UI, and SMTP are deliberately excluded from Phase A. The
schema supports them but no route or UI enables them. Mainland and Korean
ordinary-network validation is a human acceptance test and must be reported as
pending until real teachers complete it.
