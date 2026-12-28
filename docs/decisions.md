# Decisions

2026-11-17 — Build production candidates in stable push CI and promote the tested digests without rebuilding — removes duplicate release builds and full regression while binding publication to the exact successful stable commit; PR tokens remain read-only.

2026-11-17 — Select CI by conservative path groups and enforce selected jobs in `CI passed` — documentation and marketing changes avoid unrelated application work; shared, infrastructure and unknown changes retain full coverage.

2026-11-17 — Keep complete PR/stable regression, timezone coverage and AI build tests — eliminate duplicate work without weakening behavioral or compiled-module checks.

2026-11-17 — Commit calendar writes together and serialize device exports — database transactions prevent partial saves; post-commit notifications avoid publishing rolled-back changes. A renewable per-workout Redis lease coordinates API and worker exports without holding a database transaction during network calls.

2026-11-17 — Define public user fields explicitly and keep workout persistence mapping in the API — adding a private database field must not silently expand the frontend contract.

2026-11-17 — Run compiled AI agent tests inside the API image build and copy build inputs by dependency — removes a separate API compilation while keeping the 18 fake-provider/module checks on the output used by the runtime image; unrelated source edits no longer invalidate Prisma/shared layers.

2026-11-17 — Cold-load each statistics route once, then test all responsive widths by resizing — preserves 45 assertions per device and cuts the controlled two-device test from 53.5 to 18.7 seconds wall time; at least one initial load remains covered per route.

2026-11-17 — Restrict timezone reduction to inert web assets — all application logic, mixed, shared/database and unknown changes retain UTC/New York/Tokyo; styles/images/fonts alone have no date-bucketing behavior.

2026-11-17 — Keep CI heavy jobs parallel and server polling unchanged until further measurement — a universal static-check barrier adds 60–78 seconds to green runs, and polling was not the bottleneck; optimize the measured E2E work before adding shards, component provenance or a separate migrator.

2026-11-17 — Prioritize changed E2E specs and run the inverse selection afterward — preserves the complete regression while avoiding duplicate execution of expensive changed tests; discovery verified all 216 test identities are covered exactly once (22 prioritized, 194 remaining).

2026-11-17 — Complete the workflow with parallel component images and two balanced E2E stacks — version-2 provenance permits unchanged API/web/migrator reuse while a final identity comparison prevents missing or duplicated regression tests. This supersedes the earlier decision to postpone shards and component releases; complete pipeline gains must be measured from CI receipts.

2026-11-17 — Put the migration CLI in a dedicated image and run approved migrations before application cutover — keeps the runtime smaller, backs up before changing the database and preserves version-1 application rollback. Migrator tags share the existing public API package without replacing runtime tags.

2026-11-17 — Gate heavy PR work on lint/types while keeping stable candidates parallel — avoids spending image-build time on an immediately invalid PR without adding that barrier to stable delivery.

2026-11-17 — Require a bound isolated restore before opt-in artifact retention — protect current/previous releases, legacy pins and container-referenced images; verify backup/source hashes and actual migration history before deleting only allowlisted project artifacts.

2026-11-17 — Fail CI on flaky retries and correlate HTTP 500 responses with opaque error IDs — retained historical evidence does not establish the signup failure's cause; future diagnostics must link the fixture to safe server metadata without logging request identities or credentials.

2026-11-19 — Provide separate concise pt-PT coach and athlete guides in Markdown and PDF, using arrow flows and tables with a maximum of four pages and no separate cover — supports onboarding with limited technical familiarity; computer access uses the browser, while installation instructions apply only to the phone web app.

2026-11-21 — Defer iGPSPORT, Bryton and Magene until direct vendor access is confirmed — match Garmin and Wahoo with mobile authorization and automatic workout delivery through the vendor connection.

2026-11-21 — Offer preset, custom UTC and complete available activity history across connected providers — athletes can recover activities from their vendor account within its API limits, with repeat imports and duplicate protection.

2026-11-21 — Disable built-in AI and external AI agent access in the application — coaches and athletes do not use those features, and the existing data is retained.

2026-11-23 — Reserve Wahoo API capacity for account association and share upstream cooldowns through Redis — historical imports can otherwise consume the app-wide quota used by both workout sync and OAuth profile lookups.

2026-11-23 — Let OpenAthlete localize the web app without browser page translation — translators can replace React-owned text nodes and crash navigation, including in an installed PWA.

2026-11-24 — Default the OpenAthlete web app to Brazilian Portuguese and dark mode — start new browser and PWA sessions with the requested defaults while honoring saved display choices.
2026-12-01 — Export target ranges that start at 0 from the lowest supported value — a first zone of 0–185 W means no lower limit; rejecting 0 blocked the whole Wahoo workout and dropped the Suunto target; COROS power ranges below its 10 W minimum become a text note.

2026-12-01 — Stop the Wahoo schedule lookup at workouts older than seven days — the API sorts newest first and cannot filter by token; reading the full history before each first export used up the request quota, so nothing was sent. A lost schedule older than that is no longer recovered.

2026-12-01 — List untagged images in updater retention and log a safe cause for failed downloads — Docker 29 hides digest-only images without `--all`, so old releases were never removed; the generic error hid why scheduled updates failed. Never use `docker image prune` on the server: it can remove rollback images.

2026-12-01 — Let GitHub delete PR head branches automatically after merge — keeps merged `codex/*` branches from accumulating; this authorizes remote head-branch deletion without the manual unique-work check, while local branches and worktrees still need it.

2026-12-01 — Keep the full test suite both on PRs and after merge — skipping post-merge checks would save about 5–6 minutes per release but leave the exact production images without full E2E coverage.

2026-12-01 — Use Wahoo's approved Production app as a public PKCE client with only `user_read workouts_read workouts_write plans_read plans_write`; change `WAHOO_CLIENT_ID` only while holding the updater lock — Production has higher quotas, the integration uses no client secret, and an `.env` change during a deployment triggers a rollback.

2026-12-01 — Check disposable PostgreSQL readiness over TCP in the restore check and migration rehearsal — the image's temporary initialization server only listens on the socket, so socket checks could pass just before it shut down, failing the restore and skipping cleanup. Keep `pgvector/pgvector:pg17` on the server for this check.

2026-12-03 — Ship Intervals.icu as the best-effort route for Magene and iGPSPORT (one consent for rides and calendar, hourly import, every cycling workout sent as `Ride`); Bryton stays on Strava or FIT upload. Supersedes the 2026-11-21 deferral until a vendor grants direct access — vendors have not answered, and athletes need a working path now. The connector stays hidden until Intervals.icu approves the OAuth application.

2026-12-03 — Let an installation set its privacy link with the runtime `PRIVACY_POLICY_URL` on the web service, injected into `index.html` like the source link — released web images are shared and cannot carry a deployment’s website URL.

2026-12-03 — Force patched `tar` 8 under `@capacitor/cli` (which asks for 7) and keep `activesupport` on 7.2 — no Capacitor release takes tar 8 yet, and `cocoapods-core` requires activesupport below 8.

2026-12-03 — Force `websocket-driver` 0.8 under `faye-websocket` (which declares an older range) in Tourmalet 1.10.3 — only 0.8 releases carry the security fixes; it arrives through the Firebase Realtime Database package, which the app does not import.

2026-12-03 — Send only cycling sessions (the shared `isCyclingSport` list; each provider may accept fewer) to devices, for every provider and every installation of this fork; other sports stay in OpenAthlete, and a copy already sent is removed when a session changes to another sport — the team wants nothing but bike sessions on athletes' devices. Activity import is unchanged.

2026-12-03 — Check unsaved workouts by running each provider adapter's own payload build (`POST /workout-export/check`), warn without blocking, and return typed codes only — one set of rules for check and export, and no raw provider messages reach the client.

2026-12-03 — Intervals.icu export resolves zone targets: power in watts (% FTP if the workout already uses it), heart rate as % HR max from the athlete's OpenAthlete metric — its workout text has no bpm and takes one power unit per workout.

2026-12-06 — Build device sync as an open-source (AGPL) desktop app first (Tauri; USB, then Bluetooth), mobile later; the API builds the workout FIT and applies the export rules, the client only moves files, and device protocols are clean-room reverse engineering of the maintainers' own Garmin, Wahoo, Magene, Bryton and iGPSPORT devices, one go/no-go gate per brand and transport — keeps one rule set, self-hosting intact and vendor protocol changes isolated to one driver (docs/plans/desktop-device-sync.md).

2026-12-06 — Device sync covers only Bryton, Magene and iGPSPORT; Garmin and Wahoo stay on their existing cloud sync — they already work, and the three others have no direct route today (docs/plans/desktop-device-sync.md).

2026-12-09 — The calendar list (GET /event) omits activity records; only the single-event read returns them — records were 95% of the list payload (429 of 452 KB for 48 activities).

2026-12-10 — Cached queries live 60 min and refresh on mount when older than 5 min; a different account signing in empties the query cache and local storage — returning to a screen renders at once, and an expired session must not leak data to the next account.

2026-12-27 — A FIT or GPX sample without a sensor reading keeps its place in the stream (0 for heart rate, cadence and power; the last value for altitude), and TRIMP uses the average heart rate when more than a tenth of the readings are missing — dropping the whole series hid the heart rate chart after a single dropout, and storing it shortened shifted it in time.

2026-12-27 — Copying plans takes an optional target `athleteId`, checked as a new event is; zone targets become the athlete's equivalent zones and the planned load is computed again, absolute watts, bpm and pace stay; moving and recorded activities never change athlete — a coach pasting onto another athlete wrote to the source athlete's calendar.

2026-12-27 — Manual FIT, GPX and TCX imports are parsed in a worker thread, not in a BullMQ job (`docs/plans/faster-file-imports.md`) — the athlete waits for the result and its refusals, so a job would change the API contract and the import screen; the work is bounded by the file limits, 30 s and 512 MB.

2026-12-27 — API tests run Jest with 4 workers and without type checking in ts-jest (`isolatedModules`, `diagnostics: false`) — each worker loaded the whole TypeScript project, up to 3 GB each; `tsc:check` already type-checks the test files.
