# Plan: catch badly written workouts while planning

Status: proposed, not started. Nothing in this plan has been implemented.

## Problem

A workout can be saved and scheduled, then fail only when it is exported to a
device provider. The exporter rejects what it cannot express, and the coach
finds out late or not at all. The real Wahoo case: a first zone of 0-185 W
blocked the whole workout (fixed in #16, see `docs/decisions.md`, 2026-12-01).

Since 1.11.0 only cycling workouts are sent to devices. A workout of any other
sport is not an error: the validation should say it stays in OpenAthlete.

## What the Wahoo mapper rejects

Source: `apps/api/src/modules/providers-sync/mapping/wahoo-plan.mapper.ts`.

- A step with no positive duration, or a duration that rounds to zero.
- An interval with no explicit power, heart-rate, cadence or speed target.
- A target that cannot be expressed as absolute values, or a range with a low
  value below 0 or a high value below the low value.
- A repeat with no repetitions or no child steps.
- An empty workout.

Other providers have their own rules. The Intervals.icu mapper only accepts
timed steps. Magene only imports workouts of type `Ride` (one user report).

## Options

- **A (recommended): dry-run the real mappers.** The mappers are pure
  functions, so a no-network endpoint runs them for each connected provider
  and returns the result. Small, and the rules are not duplicated. It reports
  only the first error per provider.
- **B: one shared validator in `libs/shared`.** Returns every problem with its
  step number and a translated code, and the mappers use it too. Cleaner but
  bigger. Move to it only if A proves too limited.

## Steps (option A)

1. **Validation endpoint.** Run the mappers without exporting. Return
   `{provider, ok, stepIndex?, code, message}` for each connected provider.
   Files: new endpoint in `apps/api`; request and response schemas in
   `libs/shared`. Verify: tests with a workout that has no target, a 0-185 W
   range, an empty repeat block and a distance step.
2. **Typed errors.** The mappers throw errors with a code and a step number
   instead of plain strings. The endpoint returns the code; the web app
   translates it in en, fr, it, es and pt-BR. Files: the mappers, shared error
   codes, `apps/web/messages`. Verify: the locale parity check.
3. **Warnings while planning.** The builder in
   `apps/web/src/components/workout/` calls the endpoint when a workout is
   saved or scheduled and marks the affected step, naming the device that would
   reject it. Saving stays allowed. Verify: component tests.
4. **One-click fix** for the common case: add a missing target.
5. **Show later failures.** If an export still fails, show the stored
   `errorMessage` on that workout.
6. **Regression test per real error**, starting with the Wahoo cases above.

Steps 1 and 2 share the error shape. Step 3 depends on both.

## Inputs that need a test

- An interval with no target.
- A first zone of 0-185 W.
- A repeat block with no steps.
- A distance-based step sent to Intervals.icu.
- A workout for an athlete with no thresholds, if percent-based targets cannot
  be converted. Not yet confirmed which targets need thresholds.

## Rules that apply

No `any`. Contracts live in `libs/shared` as Zod schemas. UI text goes through
Paraglide in all five languages. Verify with `scripts/verify.sh`.
