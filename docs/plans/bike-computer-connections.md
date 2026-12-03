# Plan: Magene, iGPSPORT and Bryton, best effort through Intervals.icu

Status: released in 1.10.0 on 2026-12-03; connector hidden until the gates below clear. Supersedes the 2026-11-21 deferral until a vendor grants
direct access.

## Goal

An athlete with no knowledge of any of these services can connect a supported
bike computer by following what the app shows. Limits are stated, not hidden.

## What each device gets

| Device | Rides into OpenAthlete | Planned workouts to the device |
| --- | --- | --- |
| Magene | OnelapFit to Intervals.icu to OpenAthlete | Reach Intervals.icu; imported by hand in OnelapFit |
| iGPSPORT | iGPSPORT Ride to Intervals.icu to OpenAthlete | Unreliable in public reports; not promised |
| Bryton | Strava or FIT file upload | No supported route |

## Steps

1. Restore the withdrawn prototype on `codex/intervals-device-connections`,
   without the Windows companion. Done.

   All steps are done.
2. One consent screen for rides and calendar; import rides right after
   connecting; hourly check; send every cycling workout as `Ride`; honor
   HTTP 429 and `Retry-After`. Verify: API unit tests.
3. Dialog before consent: pick the device, steps, limits, data notice. Five
   languages. Verify: web tests, locale parity, `e2e/tests/web/intervals-icu-connector.spec.ts`.
4. Athlete guide `docs/guias/guia-dispositivos.md` (pt-PT), self-hosting notes,
   decision line.
5. `scripts/verify.sh`, `--integration`, `--build`.
6. `VERSION` 1.10.0, PR to `tourmalet`, CI, release, server deploy with
   approval of migration `20261121120000_add_intervals_icu_provider`.

## Todo before enabling the connector

The connector stays hidden until the Intervals.icu credentials are set.

- [x] Intervals.icu section on the team privacy page (server only, 2026-12-03).
- [x] Privacy link in the connect dialog: `PRIVACY_POLICY_URL` (1.10.1).
- [ ] Intervals.icu approves the OAuth app.
- [ ] The association, as data controller, reviews the new privacy wording.
- [ ] Tell athletes, and legal representatives of minors, about the new provider
  before enabling it, as the privacy notice requires for relevant changes.
- [ ] Add `INTERVALS_ICU_CLIENT_ID` and `INTERVALS_ICU_CLIENT_SECRET` to the
  server environment for the `api` service, while holding the updater lock.
- [ ] Test the live OAuth flow, import and calendar export.
- [ ] Test with real Magene and iGPSPORT devices; check Bryton through Strava or
  file upload.

## Migration note

The 1.10.0 migration adds one enum value. Rolling the application back is safe
while the connector is hidden, because no row can use the value.

## Not covered

- Showing a failed or skipped workout export to the athlete in the app.
- Webhooks; rides are checked hourly.
