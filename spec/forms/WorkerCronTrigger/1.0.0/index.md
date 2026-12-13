---
title: WorkerCronTrigger 1.0.0
description: Attachment binding a strict 5-field UTC cron schedule to a ModuleWorker scheduled handler.
formUrl: https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/
hostApi: takoform.com/v1
---

# WorkerCronTrigger 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http). Scheduled invocation ABI follows [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime).

## 1. Scope & Conformance {#conformance}

`WorkerCronTrigger` attaches one strict 5-field UTC cron schedule to the `scheduled` handler of one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). It contains no executable code or cloud-specific scheduler fields.

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, uptime, capacity, SLA, or exactly-once execution.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/"` (`update: true`, `privateInputs: false`, `interfaces: []`), a Host MUST satisfy the strict UTC cron grammar, `(worker, cron)` uniqueness, pre-acceptance `scheduled` handler checks, atomic update cutover, reliable delete drain, and ownership/recovery rules below.
- **Normative Language:** `MUST`, `MUST NOT`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & Defaults {#input}

`spec` is a closed JSON object with **no Form defaults**. Reject unknown keys, `null`, arrays, primitives, or malformed references before side effects with `400 invalid-request` (HTTP/JSON envelope) or `422 invalid-spec`. Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth (Core §1.3). Normalized `spec` equality (including no-op `PUT`) compares `worker.resourceUid` and `cron` strictly. Settlement Offering selection is external to `spec`.

| Field | Type & Constraints | Mutability |
| --- | --- | --- |
| `worker` | Required `{"resourceUid": "<uid>"}` (`Identifier`) referencing a [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or a future `1.x` Form URL whose own specification explicitly declares backward-compatible additive succession to `1.0.0/`, provided the Host explicitly implements **both** canonical Form URLs; exact Form URL pinned at acceptance) in the same Host & Principal namespace. | Immutable (delete and recreate to change). |
| `cron` | Required ASCII string (`1..64` chars): 5 fields separated by single ASCII space (`0x20`) per §2.1. | Mutable; applies only to future UTC ticks evaluated after update commits. |

Example (non-normative):

```json
{
  "worker": {
    "resourceUid": "worker-uid"
  },
  "cron": "*/5 * * * *"
}
```

### 2.1 Strict 5-Field UTC Cron Grammar {#cron-grammar}

Reject any violation before side effects with `422 invalid-spec`:

1. **Structure:** ASCII only, `1..64` chars. No leading/trailing/consecutive spaces, tabs, or newlines. Exactly **1** ASCII space (`0x20`) between each of the 5 fields: `<minute> <hour> <day-of-month> <month> <day-of-week>`. Always UTC (no timezone field).
2. **Field ranges & step widths:**

| Field | Range (`min..max`) | Allowed `step` (`1..width`) | Notes |
| --- | --- | --- | --- |
| `minute` | `0..59` | `1..60` | |
| `hour` | `0..23` | `1..24` | |
| `day-of-month` | `1..31` | `1..31` | |
| `month` | `1..12` | `1..12` | No month names. |
| `day-of-week` | `0..6` | `1..7` | `0` = Sunday, `6` = Saturday. **`7` is forbidden.** No day names. |

3. **Forbidden extensions:** Month/day names (`JAN`–`DEC`, `SUN`–`SAT`), macros (`@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`, `@annually`, `@reboot`), non-standard tokens (`L`, `W`, `#`, `?`), and 6+ fields (seconds/year).
4. **Items within a field:** Comma-separated list of `>= 1` items (no empty, leading, trailing, or consecutive commas). Each item MUST match one of 5 forms:
   - `*` (all values `min..max`)
   - `<int>` (single integer in `min..max`)
   - `<low>-<high>` (`min <= low <= high <= max`; inverted ranges forbidden)
   - `*/<step>` (`min` stepping by `step` up to `max`)
   - `<low>-<high>/<step>` (`low` stepping by `step` up to `high`, `min <= low <= high <= max`)
   Bare `<int>/<step>` (e.g., `5/10`) is forbidden. `step` MUST be an integer in `1..width`.
5. **No leading zeros:** Every integer (`<int>`, `<low>`, `<high>`, `<step>`) MUST be `"0"` (when `0` is in range) or `[1-9][0-9]*`. Reject `00`, `01`, `05`, etc.
6. **No duplicate or overlapping values:** Within any field's comma list, the expanded integer sets of all items MUST be pairwise disjoint. Reject `1,1`, `1-5,3`, `*,1`, `*/2,4`, etc.
7. **DOM/DOW matching (Vixie rule):**
   - If **both** `day-of-month` and `day-of-week` are restricted (neither is single `*`), a UTC date matches if `day-of-month` **OR** `day-of-week` matches.
   - If **either or both** is single `*`, a UTC date matches if both match (**AND**).
8. **Calendar & UTC invariance:** Non-existent calendar dates (e.g., Feb 31, Apr 31) are syntactically valid and simply never fire (MUST NOT roll over to the next month). UTC has no DST transitions; identical `cron` strings MUST yield identical UTC match sequences on every conformant Host.

### 2.2 Execution Model & Delivery Guarantees {#execution}

- **1-minute granularity:** Under normal operation, a Host MUST evaluate every UTC minute boundary without intentionally skipping, throttling, or coalescing regular ticks.
- **Unrecorded ticks on outage/overlap:** Only when the Host is unavailable (outage/restart) at the scheduled minute or overlap prevents recording the match MAY the Host skip that unrecorded tick without backfilling or queuing missed ticks.
- **At-least-once delivery for recorded matches:** Once a match is durably recorded, the Host MUST invoke `scheduled` at least once. Redeliveries MAY invoke the handler multiple times for the same match, so handlers MUST be idempotent.
- **Match identity & event shape:** `(cron, scheduledTime)` identifies a match. Per [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime), `scheduled(event, env, ctx)` receives `event.scheduledTime` (UTC Unix epoch ms of the matched minute boundary, finite non-negative multiple of `60000`) and `event.cron` (the matched 5-field string).
- **Handler failures:** Sync throws or rejected Promises are recorded to Host diagnostics (never converted to HTTP responses) and MUST NOT trigger automatic retry within the same matched minute. `ctx.waitUntil()` failures are diagnostic only and do not undo completed side effects.

## 3. Private Inputs {#private-inputs}

This Form has no `privateInputs`. The Host MUST advertise `FormSupport.privateInputs: false` regardless of `Discovery.privateInputs`.

Clients MUST omit `privateInputs`. If present, reject non-object `privateInputs` or non-string member values with `400 invalid-request`, and any string map (including `{}`) with `422 invalid-spec` before side effects (Core §8, §10.2).

## 4. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object containing only confirmed/computed fields (omit unconfirmed fields; MUST NOT fabricate `scheduleReady: false` on transient failure):

| Field | Type | Meaning |
| --- | --- | --- |
| `cron` | `string` | Confirmed active 5-field cron expression. |
| `timezone` | `"UTC"` | Always literal `"UTC"`. |
| `scheduleReady` | `boolean` | Whether active registration is confirmed (`false` only when confirmed unready or absent). |
| `nextMatchAt` | Optional `string` | Next UTC match as RFC 3339 `YYYY-MM-DDTHH:MM:00Z` (uppercase `T`/`Z`, seconds `00`, no fractional seconds or numeric offset). |

`nextMatchAt` **MUST be omitted** when:

1. `scheduleReady` is `false` or unconfirmed.
2. The expression matches no real calendar date (e.g., `0 0 31 2 *`).
3. No match falls within the Host's bounded lookahead window, which MUST be **at least 4 years** (to cover Feb 29 leap days).

Example (non-normative):

```json
{
  "cron": "*/5 * * * *",
  "timezone": "UTC",
  "scheduleReady": true,
  "nextMatchAt": "2026-10-05T12:05:00Z"
}
```

- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`; preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable` if unreachable; return HTTP `200` (not `404`) with `scheduleReady: false` (`nextMatchAt` omitted) if authoritatively absent.

### Output {#output}

`output` is always `{}`. Neither `phase: "idle"`, `scheduleReady: true`, nor `nextMatchAt` guarantees handler success or application availability. Execution requires an active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) (`active: true`, `ready: true`) on the target Worker and does not require a `PUT` on `ModuleWorker`.

## 5. Lifecycle {#lifecycle}

- **Multiple triggers & unique `(worker, cron)`:** One `ModuleWorker` MAY attach multiple `WorkerCronTrigger` Resources, but no two undeleted Triggers on the same `ModuleWorker` (across all live phases and pending `CREATE`/`UPDATE` Operations, excluding an unestablished `error` Resource whose initial `CREATE` and all recovery `PUT`s terminally failed with `effect: "none"`, `confirmed === null`, no non-terminal Operation, and proven zero registration/match/custody) MAY share the same `cron` string. Reject duplicates before side effects with `409 dependency-conflict` (preserving `(cron, scheduledTime)` identity). Recovery `PUT` on an excluded unestablished `error` Resource MUST re-validate `(worker, cron)` uniqueness and active Deployment compatibility.
- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Validate before side effects (Core §10.2):
  1. `spec.worker` points to a live, confirmed (`confirmed !== null`, `phase !== "deleting"`) `ModuleWorker 1.0.0` (or a future `1.x` Form URL whose own specification explicitly declares backward-compatible additive succession to `1.0.0/`, provided the Host explicitly implements **both** canonical Form URLs; exact Form URL pinned at acceptance) in the same Host & Principal namespace with read/reference/attach permissions (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, or `409 dependency-conflict`).
  2. `spec.cron` passes §2.1 grammar.
  3. No duplicate `(worker, cron)` exists (`409 dependency-conflict`).
  4. Target Worker has an active `WorkerDeployment 1.0.0` (or matching successor) whose every weighted `WorkerVersion` declares and exports a `scheduled` handler (`409 dependency-conflict` if missing; `409 resource-busy` if Deployment mutation/deletion is in flight; never create an orphan UID that fails asynchronously).
- **READ (`GET {root}/resources/{uid}`):** Read-only; MUST NOT fire ticks, run handlers, or mutate schedules; never convert transient scheduler absence into `404`.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement. Reject `worker.resourceUid` changes with `422 invalid-spec`. Re-validate §2.1 grammar, `(worker, cron)` uniqueness (`409 dependency-conflict`), and active Deployment `scheduled` handler support.
  - **Safe no-op `PUT` (`204 No Content`):** If `phase: "idle"`, `confirmed !== null`, `spec` matches `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without a new `generation` or `Operation` (replayed as `204` on idempotent retry). Use `force: true` for explicit reconciliation/drift repair; recovery `PUT` from `phase: "error"` or `confirmed: null` creates a new `generation` and `Operation`.
  - **Atomic cutover boundary:** Matches recorded before update commit complete under the old `cron` (`event.cron` = old expression). Every UTC tick evaluated after commit MUST use **only the new `cron`** (never both simultaneously for the same newly evaluated minute).
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):** Detaches only this trigger (never deletes/mutates `ModuleWorker`, `WorkerDeployment`, `WorkerVersion`, or other Attachments). Complete if authoritatively absent; new `DELETE` on deleted Resource -> `404 not-found`.
  - **Reliable stop & drain boundary:** Immediately stop recording new matches, cancel or drain recorded undelivered matches, and prove that no new `scheduled` invocation can start and every in-flight invocation has safely retired — either via physical runtime termination OR a forced-fenced lease boundary (monotonic epoch/fencing token synchronously enforced across all Bindings and side-effect capabilities + bounded lease expiry or authoritative revocation) — BEFORE marking DELETE `succeeded`. Persist boundary and retirement state across restarts (never double-register or lose committed execution records). Does not undo already-completed past side effects.
- **Deployment coupling:** While any undeleted `WorkerCronTrigger` exists (excluding the unestablished zero-effect `error` exception), updating the target Worker's active `WorkerDeployment` to include any weighted `WorkerVersion` lacking `scheduled`, or deleting that active `WorkerDeployment`, MUST be rejected before side effects with `409 dependency-conflict`.

## 6. Recovery, Concurrency & Error Codes {#recovery}

- **Concurrency:** While a non-terminal Operation is `pending`, reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` with `409 resource-busy` (except exact idempotent replays).
- **Lost responses:** Replay within `Discovery.limits.replayWindowSeconds` (Core §7); afterward reconcile via `GET` before acting; never blindly create another trigger.
- **Persistence & crash recovery:** Persist UID, Operation ID, generation, schedule registration, stable match identities, and launch records before external side effects. Across crashes/restarts, maintain at-least-once delivery for recorded undelivered matches (unless explicitly cancelled/retired by `DELETE`); never treat an unknown handler outcome as zero-effect.
- **Operation states & `effect`:** Follow Core 3-state (`pending`/`succeeded`/`failed`), `reconciling`, and `effect` (`none` only when zero side effects proven; `partial` for confirmed partial progress; `unknown` while uncertain; terminal `failed`/`unknown` only after permanently stopping/fencing all attempts, including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients MUST be able to repair or clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`.

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `execution_failed` or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Post-acceptance conflict on target `ModuleWorker`, active `WorkerDeployment`, or duplicate `(worker, cron)`. |
| `handler_mismatch` | Any weighted `WorkerVersion` in the active `WorkerDeployment` lacks a `scheduled` handler. |
| `retirement_failed` | Could not confirm new-match cutoff, undelivered drain, or safe retirement of in-flight `scheduled` calls on delete. |
| `backend_unavailable` | Scheduler or runtime backend outage prevented registration, cutover, reconciliation, or detachment. |
| `cleanup_failed` | Failed to remove remaining schedule registration or management state on delete or failure cleanup. |

## 7. Ownership, References & Exit Grace {#ownership}

This Resource owns only the cron schedule attachment and its match-tracking state. `spec.worker` is a closed `{"resourceUid": "<uid>"}` reference pinned by UID and exact Form URL in the same Host and Principal namespace (no name/`apiVersion`/`kind` re-resolution; references do not grant access).

Deleting this Trigger detaches only this schedule and MUST NOT cascade-delete Workers, Deployments, Versions, other Attachments, or past side effects. Conversely, while undeleted, `DELETE` of the referenced `ModuleWorker` MUST fail with `409 dependency-conflict`, and `DELETE` of the active `WorkerDeployment` MUST fail with `409 dependency-conflict` (except for the unestablished zero-effect `error` exception in §5).

### Data Access & Exit Grace

This Form owns no user data (only schedule config and match-tracking state). During Settlement Exit Grace pause, the Host MAY pause recording new matches and delivering `scheduled` invocations without deleting `ModuleWorker` or `WorkerDeployment`, and MUST keep `GET` (`?refresh=true`), billing switch, and free explicit `DELETE` available without requiring `PUT` (Authoring Contracts §2.7). Re-enabling billing resumes future UTC minute evaluation without backfilling ticks missed during pause.

## 8. Interface & Closed Schemas {#interface}

This Form defines no custom JavaScript Interface or Binding. Event shape, handler return value, and `ctx.waitUntil()` follow [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime). `spec`, `worker` reference (`resourceUid` only), `observed`, and `output` are closed schemas; unknown fields MUST be rejected.

## 9. Compatibility & Non-Warranty {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/` is independent from `https://edge.forms.takoform.com/forms/WorkerCronTrigger/0.3.0/` (no auto-migration, reinterpretation, or acceptance of legacy `ModuleWorker` references). Changes to inputs, cron grammar, `observed`, or semantics require a new Form URL. Publication guarantees neither Host/Provider support nor uptime, capacity, SLA, exactly-once execution, or handler success.
