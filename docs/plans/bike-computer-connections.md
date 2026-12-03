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

## Gates outside the code

- Intervals.icu must approve the OAuth app; then `INTERVALS_ICU_CLIENT_ID` and
  `INTERVALS_ICU_CLIENT_SECRET` go into the server environment. The connector
  stays hidden until then.
- Before enabling the connector, the server privacy page needs an Intervals.icu
  paragraph (data categories, purpose, retention). The connect dialog has no
  privacy link on this deployment: it builds `<VITE_WEBSITE_URL>/privacy-policy`,
  but the team page is at `/privacidade`, so a code change is needed. The athlete
  guide already links the team page.
- Migration review: the release adds one enum value. Rolling the application back
  is safe while the connector is hidden, because no row can use the value.
- No step has been tested with a real Magene, iGPSPORT or Bryton device.
- Intervals.icu publishes new API terms effective 2026-12-31: they require a
  data-use explanation before consent and a reachable privacy notice.

## Not covered

- Showing a failed or skipped workout export to the athlete in the app.
- Webhooks; rides are checked hourly.
