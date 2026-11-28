# CWE invite-only beta acceptance and public-switch gate

## Current boundary

- Sites stays in its current `custom` access mode.
- `AUTH_MODE` must remain `invite_only`.
- This branch contains migrations and server routes only; it does **not** apply a production migration, change Sites access, or deploy a version.
- Public signup, email OTP sending, member activation-code redemption, and membership sales remain disabled.

## Required Supabase setup before any preview deployment

1. Confirm project-owner access in the existing CWE Supabase project. Do not put credentials in source control or chat.
2. In Supabase Auth, create two separate email/password users for the OWNER and MANAGER. Disable public email/password sign-up; only those two manually created users may exist initially.
3. Apply, in order, the five SQL files under `supabase/migrations/`, then run `supabase/bootstrap/cwe-admin-bootstrap.sql` after replacing its two UUID and display-name placeholders locally.
4. Confirm bucket `cwe-beta-feedback` is private. Do not add a public bucket policy or a direct browser Storage policy.
5. Configure runtime secrets in Sites (not browser build variables): `AUTH_MODE=invite_only`, `CWE_APP_ORIGIN`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CWE_INVITE_PEPPER`, and `CWE_RATE_LIMIT_PEPPER`.
6. Visit `/admin/login` with each administrator independently. Enroll a distinct TOTP factor, complete an AAL2 verification, and confirm both can reach `/admin`.
7. Generate no more than the remaining 20 tester invitations. Record plaintext invitation codes only at creation; the database stores an HMAC digest and display prefix.

## Security checks before inviting teachers

- [ ] Anonymous `GET /api/auth/session` only returns `authenticated: false` and a CSRF cookie.
- [ ] Invite redemption rejects a reused, expired, revoked, malformed, or capacity-exceeding code with the same generic outcome.
- [ ] A browser restart restores only an active, nonexpired teacher session using HttpOnly cookies.
- [ ] A suspended, revoked, or expired teacher receives 403 from `/api/feedback` and cannot access the course gate.
- [ ] A first-factor-only administrator receives 403 from all `/api/admin/*` management APIs.
- [ ] MANAGER receives 403 for OWNER-only future settings APIs; both admins are separately logged in and audit entries contain their respective user IDs.
- [ ] A teacher cannot call an admin endpoint, read another teacher's feedback, or retrieve an attachment by guessing IDs.
- [ ] Feedback attachments are readable only through the authorized streaming route and return `Cache-Control: private, no-store`.
- [ ] Cross-origin or mismatched-CSRF write requests fail before mutation; rate-limit RPC is operational.
- [ ] No service-role key appears in browser bundles, response bodies, logs, or client environment variables.

## Static asset risk if Sites later becomes public

The current static bundle includes course source and all files under `public/`, including:

- lesson/game JavaScript, authored pinyin/Chinese course content, illustrations, board/game images, and fonts bundled by the client;
- static icons and teaching images in `public/icons`, `public/examples`, and `public/know`;
- direct `/audio/*` recordings referenced by `app/manual-audio-manifest.ts` and the audio manifest.

The application gate protects rendered UI and protected APIs, but it cannot make these static assets confidential once Sites itself is `public`. Before a public switch, move any premium/teacher-only media and downloadable curriculum to private Storage or authenticated same-origin delivery, retain only intentionally public previews in the static bundle, and retest all audio/game loaders.

## Public-switch rehearsal and rollback

1. Keep the current production version and Sites access policy unchanged while deploying only to an approved nonproduction preview.
2. Verify the full checklist above on that preview, including actual administrator TOTP, one invite redemption, logout, access revocation, feedback upload, and attachment isolation.
3. Have teachers in mainland China and South Korea test normal-network access without VPN. Public Sites access is not evidence of regional reachability.
4. Before any Sites policy change, preserve the active production version ID and document the exact change owner/time.
5. Change Sites to `public` only after explicit owner approval. Immediately test anonymous pages, protected APIs, cookies, and private Storage.
6. On a serious regression, restore the saved prior Sites version and policy, then revoke affected invitations or sessions if needed.
