# Plan: file imports that do not block the API

Status: built on 2026-12-27 for 1.13.1; see "As built". Two pull requests: A
(imports) and B (one import cycle).

## Problem

A manual FIT, GPX or TCX import is parsed inside the HTTP request, on the main
thread. While a file is parsed, the API answers nobody else.

Medians from synthetic files, Node 24, one developer machine:

| File                                    |    Total | `xmldom` alone |
| --------------------------------------- | -------: | -------------: |
| GPX, 7,200 points (2 h at 1 Hz, 1.3 MB) |   189 ms |          84 ms |
| GPX, 100,000 points (18.1 MB)           | 2,355 ms |       1,608 ms |
| TCX, 7,200 points (2.1 MB)              |   201 ms |         125 ms |

The largest files allowed are 100,000 points and 20 MB. A FIT file of 7,200
records takes about 27 ms to parse and prepare.

## Goals

- No import blocks the event loop for more than 100 ms.
- A 7,200-point GPX file takes 120 ms or less to parse and prepare.
- The HTTP contract, stored data and error codes stay the same.

## Not doing

- **`fast-xml-parser`**: slower than `xmldom` here (143 ms against 84 ms for
  the 7,200-point GPX file).
- **`toUtcDateKey`**: `slice` instead of `split` saves about 0.2 µs a call.
- **BullMQ for manual imports**: the import would become asynchronous and
  change the API contract and the import screen. See the decision below.
- **The other import cycles**: the four-file one is between Nest modules and
  already uses `forwardRef`. The one across 11 module folders would need a
  large refactor with no concrete problem to solve.
- **Provider sync parsing**: only its GPX reader changes (step A3). Where it
  runs does not.

## Decision

Manual imports are parsed in a worker thread. This is an exception to the rule
that slow work runs in BullMQ jobs: the athlete waits for the result, which
includes refusals such as `GPX_NO_TIME`, and the work is bounded by the file
limits and a timeout.

## A. Imports

Branch `codex/faster-file-imports` from `origin/tourmalet`. Steps run in order.
Paths are relative to `apps/api/src/modules/core/`.

### A1. Pin the current behavior

- Files: `helpers/manual-gpx-import.spec.ts`,
  `helpers/manual-tcx-import.spec.ts`,
  `helpers/strategies/gpx-parser.strategy.spec.ts`.
- Add the cases that are missing: several `<trk>` elements, `ns3:` and `gpxtpx:`
  prefixes, a point without `<time>`, truncated XML, a byte order mark with
  accented text, and a file with only `<rte>`.
- Check: `pnpm --filter @openathlete/api test -- helpers` passes with no change
  to the production code. If a case shows a bug, record it as it is and fix it
  in a separate change.

### A2. Share the XML helpers

- Move `localName`, `childElements` and `childAt` from
  `helpers/manual-tcx-import.ts` to a new `helpers/xml-elements.ts`.
- Check: the TCX tests pass unchanged.

### A3. Read GPX without `gpxjs`

- New `helpers/read-gpx.ts`:
  `readGpx(xml: string): { tracks: GpxTrack[]; routes: GpxTrack[] }`. It uses
  `xmldom` and the helpers from A2, and throws on malformed XML.
- Use it in `helpers/manual-gpx-import.ts` and
  `helpers/strategies/gpx-parser.strategy.ts`. Providers use the second one.
- Remove `@we-gold/gpxjs` from `apps/api/package.json` and the lockfile. Remove
  `fast-xml-parser` too if nothing needs it: no source file imports it today.
- Check: the A1 tests pass unchanged, and the old and new code give deeply equal
  results for `e2e/fixtures/synthetic-run.gpx` and the A1 inputs.
- Check: the 7,200-point file takes 120 ms or less. If it does not, revert this
  step and continue with A4, which does not depend on it.

### A4. Parse in a worker thread

- New `helpers/prepare-manual-file.ts`:
  `prepareManualFile(format: FileFormat, buffer: Buffer, sport?: SPORT_TYPE): Promise<PreparedActivity>`.
  It holds the three parse branches now in
  `services/manual-fit-import.service.ts`, with their error mapping.
- New `helpers/manual-file.worker.ts`: receives the arguments, calls
  `prepareManualFile`, and posts `{ ok: true, value }` or `{ ok: false, code }`.
  Exceptions lose their class between threads, so only the code crosses.
- New `services/manual-file-parser.service.ts`:
  `parse(format, buffer, sport?): Promise<PreparedActivity>`. It turns `code`
  back into a `BadRequestException`.
  - One worker, started on the first import, reused, and stopped in
    `onModuleDestroy`. Imports wait their turn.
  - A parse over 30 s, or one that runs out of memory, ends the worker and
    answers the existing `FIT_LIMIT`, `GPX_LIMIT` or `TCX_LIMIT`. The next
    import starts a new worker. The timeout starts with the parse, not in the
    queue.
  - The file buffer is copied to the worker, not transferred: `save` still
    hashes it.
- `services/manual-fit-import.service.ts` calls the new service. Register it in
  `core.module.ts`.
- Unit tests run `prepareManualFile` directly, because Jest has no compiled
  worker file. Test the service with a stub worker: error codes, timeout,
  restart after a crash, and two imports at once.
- Check, against the compiled `dist`:
  - dates and streams equal those from the direct call;
  - the event loop delay stays under 100 ms during a 100,000-point GPX import
    (`perf_hooks.monitorEventLoopDelay`);
  - first and second import times are noted in the pull request, since the first
    includes the worker start.
- Check: `pnpm dev` (SWC build) and the Docker image both find the worker file.

### A5. Close

- Run `scripts/verify.sh --integration --build`, then `--e2e`, which imports the
  synthetic files against the production image.
- Update this file's status and add an "As built" section.

## B. `event.service` and `workout.service`

Branch `codex/workout-service-cycle` from `origin/tourmalet`. It can run in
parallel with A, but both may touch `core.module.ts`.

### B1. Cover the two endpoints

- Add integration tests for reordering steps and duplicating a workout through
  `EventController`, next to `services/event-workout-steps.int-spec.ts`. Include
  an event the user may not edit.
- Check: they pass with the current code.

### B2. Cut the cycle

- `controllers/event.controller.ts` calls
  `WorkoutService.reorderWorkoutSteps` and `WorkoutService.duplicateWorkout`
  directly.
- Remove both pass-through methods and the `WorkoutService` injection from
  `services/event.service.ts`.
- `services/workout.service.ts` injects `EventService` in its constructor
  instead of reading it through `ModuleRef`.
- Check: the B1 tests pass unchanged, the API starts, and
  `scripts/verify.sh --integration --build` passes.

## Risks

- **GPX files from real devices** can hold shapes the synthetic files lack. A1
  and the comparison in A3 reduce this. Try a few real exports before release,
  and do not commit them.
- **Memory**: the worker has its own heap. Measure it with the largest file
  before setting `resourceLimits`, since self-hosted servers can be small.
- **One worker** means a slow file delays the imports behind it, by 30 s at
  most for each. Add workers only if that happens in practice.

## As built

- **A2 was skipped.** The old library matched GPX elements by qualified name,
  and `helpers/read-gpx.ts` does the same to keep its results. TCX matches by
  local name, so there was nothing to share.
- **GPX errors**: anything unexpected while reading a GPX file now answers
  `GPX_INVALID`. Before, some malformed files gave a 500.
- **Memory**: the largest files need between 384 and 512 MB of heap, so
  `maxOldGenerationSizeMb` is 512. The heap is used only while such a file is
  parsed.
- **Both builds** (`nest build` and the SWC one behind `pnpm dev`) emit
  `manual-file.worker.js`, and gave the same results through the worker as
  directly for the three synthetic files.
- **No real device export was tried**: none was at hand. Old and new readers
  gave equal results for the synthetic file and the odd shapes listed in A1.

Measured on a machine about 1.5 times slower that day than for the table above
(`xmldom` alone took 129-135 ms against 84 ms):

| Case                                   |      Before |      After |
| -------------------------------------- | ----------: | ---------: |
| GPX, 7,200 points, direct call         |  199-222 ms | 161-172 ms |
| GPX, 7,200 points, first import        |           - |   1,151 ms |
| GPX, 7,200 points, later import        |           - |     220 ms |
| GPX, 23.7 MB: longest event loop delay | whole parse |      21 ms |
| TCX, 17.5 MB: longest event loop delay | whole parse |      18 ms |

The 120 ms goal was therefore not observed directly. Scaled by the `xmldom`
time, the direct call is about 105 ms.
