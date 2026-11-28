# CWE Invite-only Beta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a secure invite-only teacher beta, dual-administrator console, and private feedback workflow without enabling public registration or changing the Sites outer access policy.

**Architecture:** A same-origin Vinext BFF owns Supabase Auth token cookies, authorization, CSRF, and rate limits. Supabase Postgres/RLS owns durable user and beta records; a non-public Storage bucket owns feedback screenshots. Existing course/game data and the existing ChatGPT-protected audio manager remain unchanged.

**Tech Stack:** Vinext/Next route handlers on Cloudflare Workers, TypeScript, Supabase Auth/Postgres/Storage/RLS, Web Crypto, existing Sites runtime-secret configuration.

**Spec:** `docs/superpowers/designs/2026-11-04-cwe-invite-only-beta-security.md`

## Global Constraints

- Keep production `AUTH_MODE=invite_only`; do not enable public registration, OTP delivery, activation-code redemption, or membership sales.
- Do not change Sites `custom` access to `public` until the explicit public-switch gate has passed.
- Never commit or expose Supabase service-role, code-pepper, CSRF, rate-limit, session, SMTP, or administrator credentials.
- Do not use browser local storage as an authentication or authorization source.
- Do not change existing lessons, public audio, UNO, other games, or the ChatGPT-based audio-management route in this phase.
- Enforce the tester cap server-side with initial `MAX_TESTERS=20`.

## Review Focus

- Concurrent redemption of the same invite must create at most one tester identity and one active access row.
- Revoked administrator, expired teacher, suspended teacher, and stale cookie must all fail a new protected request.
- A teacher must never read another teacher's feedback row or screenshot by guessing identifiers.
- `MANAGER` must receive 403 for every OWNER-only endpoint even if the UI control is manually invoked.
- A malformed cross-origin or replayed write request must fail before any mutation or audit side effect.

---

### Task 1: Establish the server security primitives and migration contract

**Files:**
- Create: `app/lib/cwe-auth-server.ts`
- Create: `app/lib/cwe-security-server.ts`
- Create: `app/lib/cwe-validation.ts`
- Create: `supabase/migrations/<timestamp>_cwe_invite_beta.sql`
- Create: `supabase/migrations/<timestamp>_cwe_invite_beta_rls.sql`
- Create: `supabase/bootstrap/cwe-admin-bootstrap.sql`
- Create: `tests/cwe-auth-contract.test.mjs`

**Interfaces:**
- Produces `requireSession(request)`, `requireTester(request)`, `requireAdmin(request, minimumRole)`, `requireCsrf(request)`, and `consumeRateLimit(scope, request)`.
- Produces typed `InviteStatus`, `TesterStatus`, `AdminRole`, `FeedbackStatus`, and validation schemas.
- Produces append-only RPCs for invite claim/finalize/release, tester lifecycle, rate-limit consumption, and audit writes.

- [ ] **Step 1: Write failing server-contract tests**

Cover fail-closed missing `AUTH_MODE`, missing cookie, CSRF mismatch, an expired tester, a MANAGER requesting OWNER, and a second concurrent claim of the same digest.

- [ ] **Step 2: Run the contract test to verify it fails**

Run: `node --test tests/cwe-auth-contract.test.mjs`

Expected: FAIL because the security modules and migration contracts do not exist.

- [ ] **Step 3: Add schema, enums, indexes, RPCs, RLS, and private bucket policies**

Use HMAC code digests, transaction row locks, a server-enforced active-tester count, append-only audit rows, and no direct client policy for invite/admin writes.

- [ ] **Step 4: Implement server middleware and validation helpers**

Use Web Crypto for cookie-safe request helpers and constant-time digest comparison. Never use service credentials in browser modules.

- [ ] **Step 5: Run the contract test and SQL migration lint/review**

Run: `node --test tests/cwe-auth-contract.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/lib/cwe-auth-server.ts app/lib/cwe-security-server.ts app/lib/cwe-validation.ts supabase/migrations supabase/bootstrap tests/cwe-auth-contract.test.mjs
git commit -m "feat: add invite beta security foundation"
```

### Task 2: Implement invite redemption, cookie sessions, and teacher gate

**Files:**
- Create: `app/api/auth/invite/redeem/route.ts`
- Create: `app/api/auth/session/route.ts`
- Create: `app/api/auth/logout/route.ts`
- Create: `app/BetaInviteGate.tsx`
- Modify: `app/page.tsx`
- Create: `tests/invite-redemption.test.mjs`

**Interfaces:**
- Consumes Task 1 session, validation, claim, rate-limit, and cookie helpers.
- Produces `POST /api/auth/invite/redeem`, `GET /api/auth/session`, and `POST /api/auth/logout`.
- Produces an app-level invite gate that only renders normal beta UI for an active tester session.

- [ ] **Step 1: Write failing redemption tests**

Assert one valid code succeeds once, a second redemption fails, revoked/expired codes fail without identity enumeration, a full tester cap fails, and a browser restart restores a valid cookie session.

- [ ] **Step 2: Run the tests to verify failure**

Run: `node --test tests/invite-redemption.test.mjs`

Expected: FAIL because no invite endpoints exist.

- [ ] **Step 3: Implement the redemption transaction and cookies**

Provision the Auth identity only after claim, finalize atomically, clear cookies on failure, and use `__Host-` HttpOnly Secure cookies. Remove the existing localStorage email/password identity as an authority source.

- [ ] **Step 4: Add the invite login, session restoration, logout, and fail-closed UI gate**

Do not alter course content, game state, audio, or browser-local teaching data.

- [ ] **Step 5: Run tests and browser checks**

Run: `node --test tests/invite-redemption.test.mjs`

Expected: PASS; manually verify invite, restart restoration, logout, suspension, expiry, and blocked API behavior.

- [ ] **Step 6: Commit**

```bash
git add app/api/auth app/BetaInviteGate.tsx app/page.tsx tests/invite-redemption.test.mjs
git commit -m "feat: add invite-only teacher sessions"
```

### Task 3: Add dual-administrator login and role-protected APIs

**Files:**
- Create: `app/admin/login/page.tsx`
- Create: `app/admin/page.tsx`
- Create: `app/api/admin/login/route.ts`
- Create: `app/api/admin/mfa/{enroll,challenge,verify}/route.ts`
- Create: `app/api/admin/logout/route.ts`
- Create: `app/api/admin/{overview,testers,invites,feedback}/route.ts`
- Create: `tests/admin-permissions.test.mjs`

**Interfaces:**
- Consumes Task 1 `requireAdmin` and Task 2 cookie/session exchange.
- Produces AAL2-gated admin session behavior and OWNER/MANAGER API contracts.

- [ ] **Step 1: Write failing role and MFA tests**

Assert no first-factor-only admin management access, OWNER and MANAGER independent sessions, MANAGER 403 for role/settings endpoints, teacher 403 for `/admin` APIs, and revoked admin 403 after revocation.

- [ ] **Step 2: Run the tests to verify failure**

Run: `node --test tests/admin-permissions.test.mjs`

Expected: FAIL because admin routes do not exist.

- [ ] **Step 3: Implement BFF password first factor and Supabase TOTP enrollment/challenge/verify**

Permit only MFA enrollment endpoints at AAL1 for a configured role; require AAL2 plus current database role for every other admin mutation.

- [ ] **Step 4: Implement role-protected invite/tester/feedback endpoints with audit logging**

Honor the exact OWNER/MANAGER matrix. Generate plaintext batch codes only in the create response; lists retain status/prefix only.

- [ ] **Step 5: Build the four-section admin UI**

Implement Overview, Teacher Management, Invitations, and Feedback Management. Add System Management only for OWNER. Preserve accessible keyboard and error states.

- [ ] **Step 6: Run tests and manual MFA checks**

Run: `node --test tests/admin-permissions.test.mjs`

Expected: PASS; manually enroll distinct owner/manager TOTP factors and verify independent sessions.

- [ ] **Step 7: Commit**

```bash
git add app/admin app/api/admin tests/admin-permissions.test.mjs
git commit -m "feat: add dual-admin beta console"
```

### Task 4: Add isolated feedback and screenshot workflow

**Files:**
- Create: `app/TeacherFeedback.tsx`
- Create: `app/api/feedback/route.ts`
- Create: `app/api/feedback/[feedbackId]/attachment/[attachmentId]/route.ts`
- Modify: `app/page.tsx`
- Create: `tests/feedback-isolation.test.mjs`

**Interfaces:**
- Consumes Task 1 authorization, file validation, and Storage policy contract.
- Produces teacher-owned feedback create/list UI and authorized private attachment streaming.

- [ ] **Step 1: Write failing feedback isolation tests**

Assert teacher A can create/read their own feedback, teacher B receives 404/403 for guessed feedback and attachment IDs, authorized admins can view, invalid MIME/oversize uploads fail, and direct bucket URLs do not expose objects.

- [ ] **Step 2: Run the tests to verify failure**

Run: `node --test tests/feedback-isolation.test.mjs`

Expected: FAIL because feedback routes and policies do not exist.

- [ ] **Step 3: Implement feedback APIs, private upload, and attachment stream authorization**

Allow only PNG/JPEG/WebP within the configured size. Generate object paths server-side, record metadata transactionally, and set private/no-store response headers for attachment reads.

- [ ] **Step 4: Implement teacher feedback UI and administrator workflow fields**

Collect page, issue, requested change/addition/removal, optional screenshot, and show only the submitting teacher's history. Do not expose other teacher identities.

- [ ] **Step 5: Run tests and browser authorization checks**

Run: `node --test tests/feedback-isolation.test.mjs`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add app/TeacherFeedback.tsx app/api/feedback app/page.tsx tests/feedback-isolation.test.mjs
git commit -m "feat: add private beta feedback workflow"
```

### Task 5: Prepare deferred identity and membership schema without enabling it

**Files:**
- Create: `app/lib/membership-config.ts`
- Create: `supabase/migrations/<timestamp>_cwe_future_identity_membership.sql`
- Create: `tests/future-membership-contract.test.mjs`

**Interfaces:**
- Produces immutable duration configuration `{ trial: 7, monthly: 30, quarterly: 90, annual: 365 }`.
- Produces disabled-only database structures for email OTP, tester migration, activation-code digest, and entitlement histories.

- [ ] **Step 1: Write a failing future-feature contract test**

Assert duration values live in one module, no public membership or OTP route is registered, and activation-code rows require a single-use state transition in the future RPC contract.

- [ ] **Step 2: Run the test to verify failure**

Run: `node --test tests/future-membership-contract.test.mjs`

Expected: FAIL because the configuration and deferred schema do not exist.

- [ ] **Step 3: Add the disabled schema and duration configuration**

Do not add customer UI, SMTP code, OTP sending, public registration, or redemption endpoints.

- [ ] **Step 4: Run the contract test**

Run: `node --test tests/future-membership-contract.test.mjs`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/lib/membership-config.ts supabase/migrations tests/future-membership-contract.test.mjs
git commit -m "chore: prepare deferred membership schema"
```

### Task 6: Run the security gate and controlled public-switch rehearsal

**Files:**
- Create: `docs/cwe-beta-acceptance-checklist.md`
- Create: `scripts/verify-beta-access.mjs`
- Modify: `.env.example`

**Interfaces:**
- Consumes all previous APIs and migration state.
- Produces a reproducible pre-switch evidence checklist and no-op-by-default access verification script.

- [ ] **Step 1: Write the acceptance checklist and failing verifier fixture**

Cover the Review Focus cases, RLS role matrix, CSRF, session restoration, MFA, invite cap, private Storage, regression pages, and the public-static-resource disclosure review.

- [ ] **Step 2: Run the verifier fixture to verify failure**

Run: `node --test tests/beta-access-verifier.test.mjs`

Expected: FAIL before required endpoint fixtures exist.

- [ ] **Step 3: Implement the bounded verifier and complete the owner manual configuration**

The script must never print secrets or modify production access policy. It validates named endpoints with test accounts created for the audit.

- [ ] **Step 4: Run typecheck, lint, build, server tests, browser tests, and RLS/Storage tests**

Run: `pnpm run lint && pnpm run build && node --test tests/*.test.mjs`

Expected: PASS for new tests; record separately any pre-existing project-wide type-check limitation.

- [ ] **Step 5: Rehearse and approve the Sites public switch**

Record the current access-policy revision and deployed version, obtain explicit OWNER approval, switch only the outer Sites mode, and immediately run unauthenticated, teacher, manager, and owner smoke tests. If any authorization result is wrong, restore `custom` immediately.

- [ ] **Step 6: Commit and publish only after the gate passes**

```bash
git add docs/cwe-beta-acceptance-checklist.md scripts/verify-beta-access.mjs .env.example
git commit -m "test: add beta access release gate"
```

## Self-review

- Scope coverage: invite-only identity, two admin roles, tester cap, feedback/screenshots, RLS, private storage, audit, future membership schema, manual configuration, public-switch gate, rollback, and China/Korea acceptance are each assigned to a task or operational gate.
- Deliberate gaps: SMTP, email OTP sending, public registration, public activation-code redemption, payments, and full server-side course-content protection remain deferred by design.
- Type consistency: Tasks consume the shared server authorization interfaces created in Task 1; no task creates a parallel user or role system.
- Review Focus coverage: concurrency is Task 2; revocation and stale sessions are Tasks 2–3; feedback isolation is Task 4; role escalation is Task 3; CSRF/replay is Tasks 1 and 6.
- Proportion: the plan records interfaces and verification steps rather than implementation bodies.
