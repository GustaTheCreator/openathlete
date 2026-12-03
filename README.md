# OpenAthlete — Tourmalet fork

Self-hosted training platform for endurance athletes and coaches. Plan sessions, review activities, track fitness and work with athletes from a responsive web app.

This fork is based on [OpenAthlete v1.6.0](https://github.com/openathleteorg/openathlete/tree/v1.6.0). Its stable branch is **`tourmalet`**; `main` preserves divergent upstream development. Fork versions are recorded in [VERSION](VERSION) and published as annotated `tourmalet-vMAJOR.MINOR.PATCH` releases.

[Releases](https://github.com/GustaTheCreator/openathlete/releases) · [Develop locally](#develop-locally) · [Self-hosting and upgrades](#self-hosting-and-upgrades) · [Documentation](.github/docs/README.md) · [Security](.github/SECURITY.md)

![OpenAthlete training platform](doc/imgs/readme-hero.webp)

## What this fork includes

- Training calendars, structured workout builders, activity analysis, fitness metrics and coach–athlete workflows.
- Cycling by default in training forms, with cycling, running, strength training, walking, swimming and mobility available. Existing events and imported activities in other sports remain supported.
- Device connectors for activity import and, where the provider allows it, planned workout export, including Garmin, Wahoo, COROS and Intervals.icu (the route for Magene and iGPSPORT). Each appears only once its credentials are configured. See the [Wahoo requirements](.github/docs/SELFHOSTING-SOURCE.md#wahoo-workout-requirements).
- Session hardening, database-backed sports roles, controlled invitations and account-deletion protections.
- Optional AI features and provider integrations, configured with the operator's or user's credentials.
- Versioned server releases with tested image digests, corresponding source archives, a dedicated migrator and verified recovery safeguards.

Provider integrations require their own configuration and any applicable provider approval. A successful cloud export does not confirm arrival on a physical device. Tourmalet server releases and upstream hosted accounts/mobile distributions are separate.

![Training calendar on desktop and phone](doc/imgs/readme-plan.webp)

## Develop locally

### Prerequisites

- **Node.js 22.23.4**, pinned in [.nvmrc](.nvmrc).
- **pnpm 9.15.9**, pinned in [package.json](package.json).
- **Git**.
- **Docker with the Compose plugin** and a running Linux container engine. The development stack supplies PostgreSQL with pgvector and Redis.

Run the shell commands below in Bash. On Windows, use Git Bash or WSL with Docker Desktop configured for Linux containers.

### 1. Get the fork and configure it

These commands assume a fresh clone. Keep existing private environment files when updating an existing checkout.

```sh
git clone --branch tourmalet https://github.com/GustaTheCreator/openathlete.git
cd openathlete

cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
cp libs/database/.env.example libs/database/.env
```

Review the copied files before starting:

- The API example includes the required `ENV=development` and `NODE_ENV=development` settings. Its database and Redis URLs match the development Compose stack.
- The database package's `DATABASE_URL` must point to the same database as the API.
- The web example points `VITE_API_BASE_URL` at the local API.
- Example secrets are for disposable local development. Set private `JWT_SECRET_KEY` and `HASH_PEPPER` values before using real data or exposing an instance. Keep `HASH_PEPPER` unchanged once accounts exist.

Use the complete [API](apps/api/.env.example), [web](apps/web/.env.example) and [database](libs/database/.env.example) examples as the configuration reference. Keep credentials and athlete data outside Git.

### 2. Install and prepare the database

Run from the repository root:

```sh
pnpm install --frozen-lockfile
docker compose -f docker-compose.dev.yml up -d --wait
pnpm database run db:generate
pnpm shared build
pnpm database run db:deploy
```

### 3. Start development

```sh
pnpm dev
```

| Service           | Local address         |
| ----------------- | --------------------- |
| API               | http://localhost:3000 |
| Web application   | http://localhost:5173 |
| Marketing website | http://localhost:3003 |

New accounts start as **ATHLETE**. Follow the [roles and invitations guide](.github/docs/ROLE-POLICY.md) to set up the initial administrator and coaching permissions; signup cannot grant them.

## Self-hosting and upgrades

For an existing Tourmalet deployment, follow [Deployment and releases](.github/docs/DEPLOYMENT.md). Production installs a reviewed, versioned release pinned to image digests. Pushing a branch or pulling source does not install it on the server.

For a new installation or a build from corresponding source, follow [Build this fork](.github/docs/SELFHOSTING-SOURCE.md). That guide covers private configuration, the privacy page, initial administration and the source-build Compose overlay.

The release path is:

1. Change code and `VERSION` on a `codex/*` branch; open a PR targeting `tourmalet`.
2. Pass the selected checks, merge and pass stable push CI on the exact commit.
3. Create the matching annotated release tag. The release promotes the tested API, web and migrator digests and runs a short smoke test.
4. The server updater verifies the manifest and migration approval, makes a backup, runs required migrations and activates the application with health checks.

The API runtime does not include the Prisma migration CLI. Source-build overlays run the matching migrator before the API. Before upgrading an existing updater to manifest v2, install its complete module bundle and preserve the previous wrapper and private configuration, as described in the deployment guide.

Production configuration sets both `ENV=production` and `NODE_ENV=production`. Use the canonical guide for backups, migration approval, artifact retention and rollback; database restoration is an explicit operator action.

## Verification

The standard fast suite installs prerequisites, generates Prisma/shared/translations, then runs locale parity, lint, type checks and unit tests:

```sh
bash scripts/verify.sh
```

| Command                                | Additional coverage                           |
| -------------------------------------- | --------------------------------------------- |
| `bash scripts/verify.sh --integration` | PostgreSQL integration tests; requires Docker |
| `bash scripts/verify.sh --build`       | Production builds and compiled AI agent tests |
| `bash scripts/verify.sh --e2e`         | Production Docker images and browser flows    |
| `bash scripts/verify.sh --all`         | All suites                                    |

Each option also runs the fast suite. For focused commands during edits and details of path-based CI, see [CI and local feedback](.github/docs/CI.md). Docker-backed checks use disposable local services; point them at a local Linux engine. `apps/docs` is standalone and has [its own commands](apps/docs/package.json).

## Repository map

| Path                   | Purpose                                              |
| ---------------------- | ---------------------------------------------------- |
| `apps/api`             | NestJS API, BullMQ jobs and AI agents                |
| `apps/web`             | React/Vite application and Capacitor mobile projects |
| `apps/website`         | Next.js marketing website                            |
| `apps/docs`            | Standalone documentation application                 |
| `libs/shared`          | Zod schemas, contracts and shared utilities          |
| `libs/database`        | Prisma schema, generated client and migrations       |
| `e2e`                  | Playwright tests against production images           |
| `deploy` and `scripts` | Update, recovery, release and verification tooling   |

## Guides and contributing

- [Fork documentation index](.github/docs/README.md)
- Portuguese team guides: [athletes](docs/guias/guia-atleta.md), [coaches](docs/guias/guia-treinador.md) and [device connections](docs/guias/guia-dispositivos.md)
- [Deployment and releases](.github/docs/DEPLOYMENT.md)
- [Build this fork](.github/docs/SELFHOSTING-SOURCE.md)
- [Corresponding source and release archives](.github/docs/SOURCE-RELEASE.md)
- [Roles and invitations](.github/docs/ROLE-POLICY.md)
- [Security and known limitations](.github/SECURITY.md)
- [Contributing](.github/CONTRIBUTING.md)
- [Agent instructions](AGENTS.md) and reusable workflows in `.agents/skills/`

Fork contributions target `tourmalet` from `codex/*` branches. Native mobile publishing is separate from this server release process.

## Upstream and license

OpenAthlete and the screenshots above come from the [upstream project and its contributors](https://github.com/openathleteorg/openathlete). See the [upstream documentation](https://docs.openathlete.org) for its hosted service and general product guides.

This fork is distributed under [AGPL-3.0](LICENSE). Versioned releases include corresponding source; the installed application's source link identifies its release.
