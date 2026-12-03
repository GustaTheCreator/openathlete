# Build this fork

This fork is based on OpenAthlete v1.6.0. Use the exact tag linked by the installed footer to obtain its corresponding source. New releases use annotated `tourmalet-vMAJOR.MINOR.PATCH` tags; the earlier `tourmalet-2026.11.16.1` tag is retained. The upstream AGPL-3.0 license remains in [LICENSE](../../LICENSE). Run the commands below from the repository root. For normal server updates, follow [DEPLOYMENT.md](DEPLOYMENT.md).

Use Node 22.23.4 and pnpm 9.15.9, or the supplied Dockerfiles with pinned base images. Generate your own credentials in private environment files; example values are not deployment credentials. Keep databases, backups, tunnel credentials and personal project notes outside Git and Docker build contexts.

For a local build:

```sh
pnpm install --frozen-lockfile
pnpm database run db:generate
pnpm shared build
pnpm api build
pnpm web build
```

For a container build, first configure your private `.env` using the upstream self-hosting instructions. Set `APP_URL` to the exact browser address, use HTTPS for public access, and set `SIGNUP_MODE=invite`. Create the first account privately before exposing a fresh installation. Arbitrary/local AI endpoints are disabled by default; leave `AI_ALLOW_CUSTOM_ENDPOINTS=false` on a public instance.

Supply your own privacy page at `public-privacy/index.html`, identifying your actual operator and data practices. It is mounted read-only at `/privacidade/`; the team's deployment-specific policy and configuration are not part of this repository.

```sh
docker compose -f docker-compose.yml -f selfhost/docker-compose.source.yml build migrator api web
docker compose -f docker-compose.yml -f selfhost/docker-compose.source.yml up -d
```

The source-build overlay runs the dedicated migrator before the API, which keeps its generated Prisma client but skips startup migrations. Build all three images together so a local migrator cannot lag behind the application.

The React footer reads the source URL from the page's meta tag. The web container's startup hook sets that tag from optional `SOURCE_CODE_URL`, allowing an unchanged web image to link to the full installed release. Set it to the exact corresponding source tag when deploying a tagged build; the source overlay defaults to this fork's stable branch. The hook changes only `index.html`, never cached JavaScript assets. Native and hosted builds retain their build-time `VITE_SOURCE_CODE_URL` fallback.

Set `PRIVACY_POLICY_URL` on the web service to link your own privacy policy where the app asks for consent or shares data (an HTTPS URL, or a path such as `/privacy/` on the same host). The startup hook writes it into `index.html`. Without it, those links point to `VITE_WEBSITE_URL`/privacy-policy when the build has a website, and are hidden otherwise.

New accounts start as ATHLETE. Before issuing invitations on a fresh instance,
follow [the initial administrator procedure](ROLE-POLICY.md#first-super-administrator)
to preview and grant the intended operator ATHLETE + COACH + SUPER_ADMIN by exact
ID and email. Signup and onboarding cannot grant those privileges. Existing
coach-only accounts have a separate preview-first repair; no migration promotes
or repairs accounts automatically.

See [SECURITY.md](../SECURITY.md) for session changes, the remaining tooling advisory and reporting instructions. Before upgrades, back up the database and private configuration and test migrations against an isolated copy. The session migration is additive, but legacy session JWTs are rejected and users must sign in again.

Native mobile publishing is separate from these server containers. Its unresolved CocoaPods/ActiveSupport advisory is documented in [SECURITY.md](../SECURITY.md); no native app binaries are published by this server release.

## Intervals.icu connector

Used for bike computers without a direct connection, such as Magene and iGPSPORT;
the athlete steps and device limits are in the
[device guide](../../docs/guias/guia-dispositivos.md) (Portuguese).

[Apply for an Intervals.icu OAuth application](https://intervals.icu/oauth/apply)
for your instance with the `ACTIVITY:READ` and `CALENDAR:WRITE` scopes, PKCE
(S256) and `<APP_URL>/auth/callback/intervals_icu` as the redirect URI. The
authorization flow does not work until Intervals.icu approves the application.
Then set `INTERVALS_ICU_CLIENT_ID` and `INTERVALS_ICU_CLIENT_SECRET` in the
private environment. The connector stays hidden while either of them or
`APP_URL` is missing. On split deployments set the same client settings on the
API and import worker and run the worker with `ENABLE_ACTIVITY_IMPORT=true`.
Check the [Intervals.icu API terms](https://www.intervals.icu/api-terms/), which
require a privacy notice and a contact channel for your instance.

Each athlete authorizes their own account in **Settings → Connectors**, with one
consent screen for both permissions. Recent rides are imported right after
connecting, then checked hourly. Only cycling activities from the last seven
days with original FIT files from linked apps, uploads or Dropbox are imported.
Activities from Strava and direct device connections such as Garmin and Wahoo
are excluded. Use a single import path for a recording.

### Planned cycling workouts

Export is on when the athlete grants `CALENDAR:WRITE`. If they declined it,
turning on **Export workouts** under **Sync options** asks again. OpenAthlete
publishes supported time-based cycling workouts from today through six days
ahead, as `Ride` events, and updates the same calendar event when a workout
changes or moves. Each workout can use watts, a percentage of cycling FTP, or a
percentage of maximum heart rate as its main intensity type. Percentage targets
use the athlete's Intervals.icu cycling settings. Workouts that use distance,
manual-lap durations or unsupported target types are skipped. Use one export
path per device to avoid scheduling a workout twice. Removing an exported
workout clears its Intervals.icu entry while export is enabled and calendar
write access is active. Workouts already copied to a vendor app or device may
need to be removed there separately.

## Wahoo workout requirements

The Wahoo API currently requires a nonempty plan description and an explicit
power, heart-rate, cadence or speed target in every non-repeat interval. Coach
instructions become the description, with the workout title as a fallback.
Targetless intervals are rejected locally rather than assigning invented
intensity. Zone and percentage targets need the athlete's corresponding zones
and reference metrics. Cycling workouts are scheduled from today through six
days ahead. A successful cloud export does not prove arrival on a physical
device or import of the completed activity; test those separately.
