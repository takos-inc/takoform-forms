---
title: DurableWorkflow 1.0.0
description: Durable step workflow class identity, deterministic history replay, event queues, and owner fencing.
formUrl: https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/
hostApi: takoform.com/v1
---

# DurableWorkflow 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http). Data-plane instance and step operations (`create`, `get`, `status`, `sendEvent`, `terminate`, `step.do`, `step.sleep`, `step.waitForEvent`) do not take management `Idempotency-Key` or Operation IDs.

## 1. Scope & Conformance {#conformance}

`DurableWorkflow` defines the logical identity, instance ID space, durable step history, and pending event queue for one Workflow class exported by one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). Code comes from weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) resources selected by the Worker's active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) (or matching successor). Individual workflow instances are owned runtime data, not separate Takoform Resources.

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, performance, or availability.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/"` (`update: true`, `privateInputs: false`, `interfaces: []`), a Host MUST implement all CRUD, instance lifecycle, durable step, deterministic replay, owner fencing, stop-before-publish retirement, exit-grace, and delete-purge requirements below.
- **Normative Language:** `MUST`, `MUST NOT`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & Defaults {#input}

`spec` is a closed JSON object with **no Form defaults**. Reject unknown keys, `null`, arrays, primitives, or invalid values before side effects with `400 invalid-request` (HTTP/JSON envelope) or `422 invalid-spec`. Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth (Core §1.3). Normalized `spec` equality (including no-op `PUT`) compares `worker.resourceUid` and `className` strictly.

| Field | Type & Constraints | Mutability |
| --- | --- | --- |
| `worker` | Required `{"resourceUid": string}` referencing a [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or a future `1.x` Form URL whose own specification explicitly declares backward-compatible additive succession to `1.0.0/`, provided the Host explicitly implements **both** canonical Form URLs; exact Form URL pinned at acceptance) in the same Host & Principal namespace. | Immutable. |
| `className` | Required `string` matching `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` and valid as a named ES module export. MUST reject `"default"`, `"__proto__"`, `"eval"`, `"arguments"`, and all ECMAScript reserved words (keywords, future/strict reserved words, `null`, `true`, `false`). | Immutable. |

Example (non-normative):

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "className": "ReportWorkflow"
}
```

### Pre-Acceptance Validation

Before causing side effects on `CREATE` (and on recovery `PUT` for an excluded unestablished `error` Resource below), the Host MUST validate (returning any applicable non-leaking `4xx` Problem per Core §10.2 when multiple violations coexist):

1. **Worker reference & authz:** `worker.resourceUid` MUST exist in the same Host & Principal namespace, be live and confirmed (`confirmed !== null`, `phase !== "deleting"`), match its exact Form URL, and authorize read/reference/attach permissions (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, or `409 dependency-conflict`). Never re-resolve by name or "latest".
2. **`(worker, className)` uniqueness:** At most **1** undeleted `DurableWorkflow` per `(worker.resourceUid, className)` across all live phases (`pending`, `idle`, `error`, `deleting`, including accepted `CREATE` Operations) — **except** an unestablished `error` Resource whose initial `CREATE` and all recovery `PUT`s terminally failed with `effect: "none"`, `confirmed === null`, no non-terminal Operation, and proven zero instance-space/history/custody creation. Reject duplicates with `409 dependency-conflict`.
3. **Active & pending Deployment ABI pre-check:** Inspect every weighted version in BOTH the currently active Deployment AND any previously accepted pending Deployment create/update against §7.2 Workflow class ABI:
   - Confirmed missing export or ABI mismatch -> `409 dependency-conflict` (MUST NOT mutate the Deployment).
   - Unverified version or concurrent Deployment mutation -> `409 resource-busy` (never treat unverified as ABI mismatch).
   - Neither active nor pending Deployment exists -> MUST permit creating the Workflow before Deployment, keeping `observed.ready: false` until a valid Deployment is active.
4. **Accepted Operations:** Never replace an already-accepted Operation's result with a retroactive HTTP pre-rejection.

## 3. Private Inputs {#private-inputs}

This Form has no `privateInputs`. The Host MUST advertise `FormSupport.privateInputs: false` regardless of `Discovery.privateInputs`.

Clients MUST omit `privateInputs`. If present, reject non-object `privateInputs` or non-string member values with `400 invalid-request`, and any string map (including `{}`) with `422 invalid-spec` before side effects (Core §8, §10.2).

## 4. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object with **exactly** these 2 fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `ready` | `boolean` | `true` iff an active Deployment exists, all weighted versions satisfy `className` Workflow class ABI, and the Host can accept new instances. |
| `instanceCounts` | Closed object | Exact 7 non-negative safe integer keys: `queued`, `running`, `sleeping`, `waiting`, `complete`, `errored`, `terminated`. |

Example (non-normative):

```json
{
  "ready": true,
  "instanceCounts": {
    "queued": 1,
    "running": 2,
    "sleeping": 4,
    "waiting": 3,
    "complete": 120,
    "errored": 2,
    "terminated": 1
  }
}
```

- Values are point-in-time observations at `observedAt`. On transient failure or timeout, MUST NOT fabricate `ready: false` or `0`; retain last confirmed `observed`/`observedAt`.
- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`; preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable` if unreachable; return HTTP `200` (not `404`) with `ready: false` and all 7 counts `0` if Workflow or active Deployment is authoritatively absent.
- After a completed `DELETE`, final confirmed `observed` MUST have `ready: false` and all 7 counts `0`.

### Output {#output}

`output` is always `{}`. `ready: true` indicates only ability to accept new instances, not application success or reachability.

## 5. Lifecycle, Recovery & Errors {#lifecycle}

- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Passes §2 validation, then allocates a new Resource UID and empty instance ID space.
- **READ (`GET {root}/resources/{uid}`):** Read-only; MUST NOT start execution or repair; never convert transient backend absence into `404`.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement. Reject any change to immutable `worker` or `className` with `422 invalid-spec`. Code promotion happens via `WorkerDeployment`; `PUT` MUST NOT mutate or migrate execution histories.
  - **Safe no-op `PUT` (`204 No Content`) & non-disruptive reconciliation:** If `phase: "idle"`, `confirmed !== null`, `spec` matches `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without a new `generation` or `Operation` (replayed as `204` on idempotent retry). Use `force: true` for reconciliation/drift check (and recovery `PUT` from `phase: "error"` or `confirmed: null`). Reconciliation `PUT` MUST NOT fence or interrupt running instances, scheduled wakes (`sleep`/retry/timeout), or `sendEvent` delivery; only explicit `DELETE` seals intake and fences owners.
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):**
  1. Reject with `409 dependency-conflict` before side effects while any undeleted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) (weighted or not) references this UID in `workflowBindings`.
  2. Once unbound, explicit `DELETE` retires all instances (`queued`, `running`, `sleeping`, `waiting`, etc.) without requiring prior `terminate()` calls.
  3. Seal new `create`, `sendEvent`, and wake intake; fence all execution owners; cancel future continuations; prove safe stop and retirement of every child execution context (physical runtime exit OR forced-fenced lease boundary with monotonic owner fencing token synchronously enforced across step history, event queue, Bindings, and side-effect capabilities + bounded lease expiry or authoritative revocation); then completely purge all instance IDs, step histories, and unmatched events for this UID (or complete if authoritatively absent).
  4. MUST NOT mark DELETE `succeeded` until stop/retirement, owner fencing, and purge are proven (fenced owners MUST NOT commit anything; mere Promise rejection or an unenforced DB flag is NOT proof).
  5. Recreating with the same Resource name produces a new UID and empty history; a new `Idempotency-Key` `DELETE` on a deleted Resource returns `404 not-found`.

### Recovery, Concurrency & Error Codes {#recovery}

- **Concurrency:** While a non-terminal Operation is `pending`, reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` with `409 resource-busy` (except exact idempotent replays). Keep transient `resource-busy` distinct from persistent `dependency-conflict`.
- **Lost responses:** Replay within `Discovery.limits.replayWindowSeconds` (Core §7); afterward inspect via `GET` before acting; never blindly create another UID.
- **Crash recovery:** Persist UID, Operation ID, generation, and backend ownership before side effects and reconcile across restarts. If interrupted mid-DELETE, keep intake sealed and resume stop/purge until proven. Follow Core Operation 3-state, `reconciling`, and `effect` (`none` only with proven zero side effects; `partial` for confirmed partial progress; `unknown` while uncertain; terminal `failed`/`unknown` only after permanently stopping/fencing all attempts, including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients MUST be able to repair or clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`.

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `execution_failed` or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Undeleted `workflowBindings` reference or duplicate Workflow confirmed post-acceptance or at delete start. |
| `class_abi_mismatch` | Any weighted `WorkerVersion` in the active Deployment fails the `className` Workflow class ABI. |
| `retirement_failed` | Could not prove safe stop/retirement or owner fencing of active execution contexts on delete. |
| `cleanup_failed` | Failed to purge instance IDs, step histories, or unmatched events for this Workflow UID. |
| `backend_unavailable` | Backend outage or unreachable runtime prevented creating, reconciling, or releasing the Workflow. |

## 6. Ownership, References & Exit Grace {#ownership}

This Resource owns its Workflow UID, instance ID space, step histories, unmatched event queues, and continuations. `worker` is pinned by UID and exact Form URL in the same Host and Principal namespace (references do not grant access).

- **`workflowBindings` guard (`409 dependency-conflict`):** While any undeleted `WorkerVersion` (weighted or not) references this UID in `workflowBindings`, reject `DELETE` of this `DurableWorkflow` before side effects.
- **Target `ModuleWorker` guard (`409 dependency-conflict`):** While this `DurableWorkflow` is undeleted (all live phases including accepted `CREATE`), reject `DELETE` of the referenced `ModuleWorker` before side effects.
- **Decoupled from old `WorkerVersion`:** `sleeping`, `waiting`, and terminal instances belong to this `DurableWorkflow` UID and MUST NOT block deleting old `WorkerVersion`s once no live execution context runs on them.
- **No cascade delete:** Deleting this Resource MUST NOT delete Workers, Versions, Deployments, other Resources, or external data.

### Data Access & Exit Grace

Because this Form owns persistent instance IDs, step histories, outputs/errors, and pending event queues, authorized Principals MUST be able to inspect (`GET ?refresh=true`) and export instance state, step histories, outputs, and unconsumed events — via Caller Binding `get()`/`status()` (when unpaused) or a Host-advertised `{root}/ext/...` export endpoint — without `PUT` or secrets in `output` (Authoring Contracts §2.7).

During Settlement Exit Grace pause, the Host MAY pause new `create()` calls (`workflow_not_ready` or `backend_unavailable`) and scheduled step/wake progression, MUST NOT alter or prematurely purge retained histories, checkpoints, or unconsumed events, and MUST keep `GET`, advertised export paths, billing switch, and free explicit `DELETE` available until grace expires. Re-enabling billing resumes paused continuations/wakes and `create()`.

## 7. Caller Binding, Class ABI, Replay & Steps {#interface}

### 7.1 Caller Binding & Instance Operations {#binding}

Referencing this UID in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `workflowBindings[].resource` exposes `env[NAME]`:

```typescript
type WorkflowStatus =
  | "queued"
  | "running"
  | "sleeping"
  | "waiting"
  | "complete"
  | "errored"
  | "terminated";

type WorkflowFailure =
  | "run_threw"
  | "step_failed"
  | "step_limit_exceeded"
  | "lifetime_exceeded"
  | "step_definition_mismatch";

interface WorkflowBinding {
  create(input?: {
    id?: string;
    params?: DataDocument;
  }): Promise<WorkflowInstance>;
  get(id: string): Promise<WorkflowInstance>;
}

interface WorkflowInstance {
  readonly id: string;
  status(): Promise<{
    status: WorkflowStatus;
    output?: DataDocument;
    error?: { reason: WorkflowFailure; message?: string };
  }>;
  sendEvent(input: {
    type: string;
    payload?: DataDocument;
  }): Promise<void>;
  terminate(): Promise<void>;
}
```

- **`create(input?)`:** Optional `input` (`undefined` equals `{}`, generating a unique ID with no `params`). Explicit `id` MUST be `1..256` valid Unicode scalar values (no unpaired surrogates). Existing retained ID -> `instance_exists` (prevents lost-ACK retry duplication).
- **`ready: false` & DELETE sealing:** While `ready: false` or DELETE intake is sealed, `create()` MUST reject with `workflow_not_ready` without side effects. While undeleted and before DELETE sealing, existing retained instances still allow `get()`, `status()`, `terminate()`, and (for non-terminal instances within queue caps) `sendEvent()`. Once DELETE intake is sealed, `sendEvent()` MUST reject with `instance_terminal` or `backend_unavailable`.
- **`get(id)`:** Unknown or retention-purged ID -> `unknown_instance`.
- **`status()`:** Resolves even for `errored` or `terminated` instances. Exact 7 status values; `output` present only when `status === "complete"` and return value is not `undefined`; `error` present only when `status === "errored"` with one of the 5 `WorkflowFailure` reasons.
- **`sendEvent(input)`:** Durably accepts `type` (`1..256` valid Unicode scalars) and optional `payload` (`DataDocument`) in per-instance acceptance order before resolving (does not guarantee consumption). Terminal instance -> `instance_terminal`; unknown ID -> `unknown_instance`. Unless delivered directly to an active matching wait, unconsumed events per instance are capped at **`1,024` events** AND **`1,048,576` bytes** of RFC 8785 canonical UTF-8 across `{ type, payload? }` entries (exceeding either rejects with `event_queue_full` without accepting). Terminal transition purges unmatched events. Because `sendEvent` has no dedup key, lost-ACK retries MAY deliver duplicates (at-least-once); embed app-level IDs in `payload`/`type` if deduplication is needed.
- **`terminate()`:** Fences execution owner, cancels future continuations, proves safe stop/retirement (physical exit or forced-fenced lease boundary), then publishes `terminated` and resolves. MUST NOT resolve before stop/retirement is proven. Idempotent on already-terminal instances.

#### `DataDocument` Value Model

Applies to `params`, step return values, event `payload`, and `run` `output`:

- Root MUST be a plain or null-prototype object with at most **`1,024` own properties** and at most **`1,048,576` bytes** in RFC 8785 canonical UTF-8.
- Allowed nested values: `null`, `boolean`, finite `number` (`-0` MUST normalize to `0` per RFC 8785), valid Unicode strings (no unpaired surrogates), plain/null-prototype objects, and dense plain `Array`s without extra non-index properties.
- Reject accessors (getter/setter), `Symbol`, `function`, `BigInt`, `NaN`/`±Infinity`, non-plain objects (`Date`, `RegExp`, `Map`, `Set`, `Uint8Array`, etc.), cycles, extra array properties, and nested `undefined`. Acyclic shared references are allowed.
- Host MUST inspect property descriptors directly and MUST NOT invoke getters or `toJSON`. Only top-level `undefined` means absent.

#### Caller Binding Error Boundaries

All failures reject the Promise (`Error.message` is not fixed). Host-constructed named `Error` objects carry exact snake_case `name` as an own, non-writable (`writable: false`), non-enumerable (`enumerable: false`) property.

- **`TypeError` rejections:** Invalid `input` type or unknown keys on `create`/`sendEvent`; extra positional args; invalid `id` or `type` (non-string, outside `1..256` scalars, or unpaired surrogates); unpaired surrogates in any string or object key inside `params` or `payload`.
- **Closed named `Error` set:**

| `Error.name` | Condition |
| --- | --- |
| `workflow_not_ready` | `create()` called while `ready: false` or DELETE intake is sealed. |
| `instance_exists` | `create({ id })` targets an already retained instance ID. |
| `unknown_instance` | Target ID is unknown or purged after terminal retention. |
| `invalid_params` | `params` or `payload` violates `DataDocument` structure/value constraints or `1,024` own-property cap (unpaired surrogates throw `TypeError`). |
| `document_too_large` | `params` or `payload` exceeds `1,048,576` bytes in RFC 8785 canonical UTF-8. |
| `instance_terminal` | `sendEvent()` targets a terminal or DELETE-retired instance. |
| `event_queue_full` | `sendEvent()` would exceed `1,024` unconsumed events or `1,048,576` canonical UTF-8 bytes. |
| `backend_unavailable` | Host/backend outage, timeout, or DELETE cutoff prevented completion. |

### 7.2 Class ABI, Deterministic Replay & Steps {#runtime}

Every weighted version's main ES module MUST export a constructible named export `className` with a callable prototype method `run` (no accessors or per-instance replacements; side-effect-free ABI check):

```typescript
interface WorkflowRetryPolicy {
  maxAttempts?: number;
  initialDelaySeconds?: number;
  backoff?: "constant" | "exponential";
  maxDelaySeconds?: number;
}

interface WorkflowStep {
  do(
    name: string,
    effect: () => DataDocument | undefined | Promise<DataDocument | undefined>,
    retryPolicy?: WorkflowRetryPolicy,
  ): Promise<DataDocument | undefined>;
  sleep(name: string, seconds: number): Promise<void>;
  waitForEvent(
    name: string,
    options: { type: string; timeoutSeconds: number },
  ): Promise<DataDocument | undefined>;
}

interface WorkflowInstanceRun {
  run(
    event: { readonly instanceId: string; readonly params?: DataDocument },
    step: WorkflowStep,
  ): DataDocument | undefined | Promise<DataDocument | undefined>;
}
```

- **Instantiation & deterministic replay:** Per execution context, Host runs `new Export(env)` (`env` isolated per [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime), no Host admin controls) and calls `instance.run({ instanceId, params? }, step)` once. `run` returns `DataDocument | undefined` directly (no `{ output }` wrapper); invalid/oversize return transitions to terminal `errored` (`run_threw`). Code outside steps (including constructor and module eval) MUST be deterministic and side-effect-free; each replay starts clean with no prior in-memory state. Version is pinned at context start from the active Deployment (wakes/retries may select a newer version; history compatibility is the application's responsibility).
- **Common step rules & caps:** `step` is bound to the current instance/context (`name` and event `type` MUST be `1..256` valid Unicode scalars without unpaired surrogates).
  - Overlapping concurrent steps, settling `run` with an unsettled step, or reusing an incomplete step name with a different kind MUST terminate the instance with uncatchable `step_definition_mismatch`.
  - Completed step names replay their recorded outcome (success or failure) without executing side effects (validate `name` first; ignore remaining arguments).
  - Invalid JS arguments on an incomplete step reject with `TypeError`. Re-invoking an incomplete step of the same kind keeps its originally persisted settings.
  - **Hard limits:** Max **`1,024` steps** per instance (`step_limit_exceeded`) and max **`31,536,000` seconds** lifetime from creation (`lifetime_exceeded`) — both uncatchable Host-enforced terminal failures.
- **`step.do(name, effect, retryPolicy?)`:**
  - `effect` is a zero-argument callable returning `DataDocument | undefined` (sync or Promise).
  - Closed `retryPolicy` defaults: `maxAttempts = 1` (int `1..100`), `initialDelaySeconds = 0` (int `0..43,200`), `backoff = "constant"` (`"constant" | "exponential"`), `maxDelaySeconds = 43,200` (int `0..43,200`). Reject unknown keys, invalid types/ranges, or `initialDelaySeconds > maxDelaySeconds` with `TypeError`.
  - Delay after failed attempt `k` (1-based): `constant` -> `min(maxDelaySeconds, initialDelaySeconds)`; `exponential` -> `min(maxDelaySeconds, initialDelaySeconds * 2^(k - 1))`.
  - Commit each attempt result before advancing; every retry (even `0` s delay) executes in a new context (`effect` MUST be idempotent).
  - Returning any non-`DataDocument` / invalid / oversize value (other than `undefined`) from `effect()` MUST NOT be coerced or retried: immediately record and reject as non-retryable `step_failed`. Exhausting `maxAttempts` records and rejects `step_failed`.
- **`step.sleep(name, seconds)`:** Integer `seconds` in `0..31,536,000`; fixes wake deadline on first call. Future sleeps prove safe stop/retirement BEFORE publishing `sleeping` (Promise never resolves in that context) and resolve in a new context on wake. `0` s completes in the current context. Never clamp deadline earlier than instance lifetime.
- **`step.waitForEvent(name, { type, timeoutSeconds })`:** Closed options requiring `type` (`1..256` scalars) and integer `timeoutSeconds` (`1..31,536,000`), else `TypeError`. If a matching unconsumed event exists, atomically consume the oldest and commit with step result, resolving directly to the event's `payload` (or `undefined`, no wrapper); other types remain queued and one event never satisfies multiple waits. Otherwise prove safe stop/retirement BEFORE publishing `waiting`. An event accepted at the exact timeout timestamp wins over timeout. Timeout records and rejects `wait_timeout` in a new context.
- **Step Host Error provenance:** `step_failed` and `wait_timeout` carry own `writable: false`, `enumerable: false` `name` and private provenance bound to that Error object and context (rethrowing the same object preserves provenance; a forged `Error` copying `name` does not). Only an uncaught authentic `step_failed` yields terminal `errored` with `reason: "step_failed"`; uncaught `wait_timeout`, `TypeError`, or ordinary/forged errors yield `reason: "run_threw"`. Catching step errors lets `run` continue to `complete`.
- **Stop-before-publish & owner fencing:** Before publishing `sleeping`, `waiting`, or any terminal state (`complete`, `errored`, `terminated`), the Host MUST prove safe stop/retirement (physical exit or forced-fenced lease boundary) and fence old owner commits.
- **Terminal history retention:** Retain terminal instance IDs and histories for **at least `2,592,000` seconds (30 days)** after terminal transition (`get()` may return `unknown_instance` afterward). A **successful** explicit `DELETE` of the `DurableWorkflow` Resource is the ONLY exception allowing earlier purge.

## 8. Compatibility & Non-Warranty {#compatibility}

`spec`, reference objects, `observed`, `output`, Caller Binding inputs, and step options are closed schemas; unknown fields MUST be rejected. Adding inputs, statuses, step kinds, or failure semantics requires a new Form URL.

`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/` is completely independent from `https://edge.forms.takoform.com/forms/DurableWorkflow/0.3.0/` (separate UIDs, instance ID spaces, step histories, and event queues; no aliasing, redirects, reinterpretation, or auto-migration). Publication guarantees neither Host/Provider support nor capacity, performance, availability, pricing, or application uptime.
