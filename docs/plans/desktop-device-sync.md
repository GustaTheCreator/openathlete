# Plan: desktop device sync (USB first, Bluetooth later)

Status: planned 2026-12-06. Nothing built. Mobile (Android, iOS) comes after the desktop app and is out of scope here.

## Goal

A desktop app that connects a bike computer to the computer, uploads its rides to the athlete's OpenAthlete instance and puts planned workouts on the device. Brands: Bryton, Magene, iGPSPORT. Garmin and Wahoo are out of scope: their cloud sync already works. Open source (AGPL), in this repo. A self-hosted athlete points the app at their own instance; nothing goes to OpenAthlete services unless they choose that instance.

## Shape

- **Dumb client, smart server.** The API builds the workout `.fit` and applies the existing export rules (cycling only, one set of rules for check and export). The client only moves files between the API and the device.
- **Rides:** the client reads the device's FIT files and posts them to `POST /activity-import/fit` (sha256 external id and start/duration dedupe already exist).
- **Protocols are pure TypeScript** in `libs/device-protocols` (framing, CRC, state machines, tested against recorded captures). The transport (Tauri USB or BLE, Capacitor BLE later) is injected, so mobile reuses the drivers.
- **Desktop runtime:** Tauri 2 (Rust `nusb` for USB, `btleplug` for BLE), React UI. WebUSB and Web Bluetooth rejected: no mass storage or MTP, no Safari.
- **Auth:** OAuth with PKCE against the instance, reusing the MCP OAuth server (`mcp/auth/*`) with a new scope `devices:sync`. Tokens go to the OS credential store. This relaxes the memory-only rule in `apps/web/AGENTS.md` for the native clients only.

## Reverse engineering rules

- Only on the maintainers' own devices and accounts.
- Clean-room: observe and document the protocol; never copy vendor firmware, vendor code or keys. Gadgetbridge code (AGPL) may be referenced with attribution.
- Document each brand in `docs/protocols/<brand>.md`: USB mode (mass storage or MTP), folders for rides and for workouts, BLE services and pairing, how a workout is sent, how a ride is read, file formats, effort.
- Each brand has a go/no-go gate per transport: viable, partial or not viable. Only a viable one gets a driver.
- BLE capture: the Android HCI snoop log of the official app. An air sniffer is useless once the link is bonded (encrypted).

## Steps

Steps 1 and 2 decide the rest; steps 3 to 5 can run in parallel with them.

1. **USB probes, one device at a time:** iGPSPORT, Bryton, Magene. Plug the device in, run `Get-PnpDevice -PresentOnly`, note mass storage or MTP, list folders, find where rides are stored and where a workout `.fit` could go, and add a USBPcap capture if the device is not a disk. Writing a test file to the device needs the owner's confirmation first. Check: one `docs/protocols/<brand>.md` each with a gate verdict.
2. **Bluetooth probes** (only for a brand whose USB gate fails or is partial): GATT dump with nRF Connect, then the Android HCI snoop of the official app. Check: same note, BLE section.
3. **Shared schemas** in `libs/shared`: `DeviceProfile`, `DeviceSyncItem`, `DeviceSyncAck`. Check: `pnpm shared build`.
4. **Database:** `DeviceLink` model and migration, plus `AccountDeletionService` handling and fixture. Check: `scripts/verify.sh --integration`.
5. **FIT workout encoder** in `apps/api` from `normalizedWorkoutSchema` (`workout` and `workout_step` messages). Check: decode round trip through `fit-parser.strategy.ts` and golden files validated with the FIT SDK.
6. **Endpoints** `GET /device-sync/workouts` and `POST /device-sync/ack`, going through `workout-export-check.service.ts`, with `RATE_LIMITS` and multi-timezone tests; OAuth scope `devices:sync`. Check: `scripts/verify.sh`.
7. **`apps/desktop`** (Tauri): instance URL, login, device detection, sync, log; first driver is the first brand with a viable USB gate. Check: unit test against a fake device folder, then manual run with the real device.
8. **One driver per remaining viable brand and transport**, ordered by the verdicts from steps 1 and 2. Bluetooth drivers need the Android HCI snoop capture, so they wait for a phone.

## Untested inputs each step must cover

Same ride uploaded twice, device unplugged mid-copy, workout the device refuses, device clock in another timezone, instance unreachable (self-host).

## Open

- Android phone for HCI snoop (needed only for Bluetooth drivers).
- Whether `@garmin/fitsdk` exposes an `Encoder` (check with context7 before step 5).
