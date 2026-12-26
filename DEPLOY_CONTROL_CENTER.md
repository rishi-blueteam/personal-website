# R_SecOps Control Center — modular UI update

Extract into repository root. Do not replace the public js/ data files. Remove html/admin-kx9f2.html if tracked; the build also excludes it. Move the local assessment and MFA setup utility outside the repo. Append `/dist/` to your existing .gitignore; no replacement is supplied. Do not commit generated dist or credentials.

New vercel.json sets framework Other, build command `node scripts/build-public.cjs`, outputDirectory `dist`. Public output copies only index.html, admin-kx9f2.html, CNAME, assets/, css/, html/, js/. Existing public assets remain included (review CTF artifacts separately). Server modules are imported by api/admin.js, not copied into dist. No new dependencies or secrets. Verify Vercel root directory is repository root, existing WAF rules remain enabled. Do not merge with legacy builds configuration without review.

Local checks: `node --check api/admin.js`, `node scripts/build-public.cjs`. Check dist has public files and no server/, api/, MFA utility, assessment dashboard, or duplicate admin page. Build output is not a security test of older deployments or a public GitHub repository.

Commit only admin-kx9f2.html, api/admin.js, server/, scripts/build-public.cjs, vercel.json and your intentional .gitignore/deletion changes. Pull --rebase before push. Production uses canonical https://www.r-secops.in, not preview origins. If deployment fails or regressions appear, revert this commit (or restore prior known-good deployment), and revalidate.

## Production regression cases
- UI-01: public login only; no dashboard HTML or scripts before authentication.
- UI-02: unauthenticated GET /api/admin?view=dashboard redirects; GET /api/admin?view=activity returns 401.
- UI-03: /server/auth/core.js, /server/dashboard/layout.js, /server/services/activity.js, /scripts/build-public.cjs, /html/admin-kx9f2.html return 404 (no source).
- UI-04: MFA login; verify sidebar, all seven pages, desktop and mobile layouts.
- UI-05: overview displays real counts, UTC 14-day commit history, recent files; errors shown rather than invented data.
- UI-06: test each content manager add/edit/delete with disposable test entries; confirm only correct public data file committed; confirm portfolio renders normally.
- UI-07: repeat existing Phase 2/3 tests including 5-minute expiry, single active session, logout, cookie flags, OTP replay, rate limits, origin checks, file allowlist.
- UI-08: verify no local assessment or MFA utility accessible; review older deployments separately.
- UI-09: SecOps and custom WAF explicitly marked planned; no fake logs or WAF enforcement claims.

## Implementation and validation notes
Existing auth code moved unchanged into server/auth/core.js (kept together to limit regression risk); original GitHub CRUD handler retained in api/admin.js. UI markup and scripts split into modules assembled into one protected response. Existing dynamic config evaluation remains; full schema validation and removal of Function() are deferred to application hardening. Preview text interpolation escaped, list rendering fixed, and failed catalog loads disable form submission. GitHub history limited to latest 100 commits over 14 UTC calendar days; eight shown, up to twelve distinct files from five recent commits. Counts include repository commits, not only admin changes. No persistent logs or custom WAF yet.

Local verification: Node syntax checks; mock backend tests for unauthenticated dashboard/activity, authorized dashboard/activity, file allowlist, cross-origin denial, logout/revocation; static build isolation on supplied subset; Chromium mocked catalog rendering (8 skill categories, 15 projects, 8 writeups), sidebar collapse/navigation and edit form visibility for all three managers, no page errors. No live Vercel, Redis, GitHub write or full repository build tested. Production validation required.
