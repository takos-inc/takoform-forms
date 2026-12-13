---
title: ModuleWorker 1.0.0
description: Persistent logical identity and JavaScript module execution ABI for a Module Worker.
formUrl: https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/
hostApi: takoform.com/v1
---

# ModuleWorker 1.0.0

Defines a single JavaScript module Worker's persistent logical identity and runtime execution ABI. Code, variables, bindings, and static assets belong to [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/); active version selection and traffic weights belong to [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/). Creating a `ModuleWorker` creates no code, public URL, HTTP route, cron schedule, queue consumer, or Actor/Workflow capability.

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Empty `spec` (`{}`); `PUT` reconciles identity and state |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL in `GET {root}/forms` only when implementing full CRUD (including `?refresh=true`, `force: true` reconciliation, and `phase: "error"` recovery `PUT`), deletion guards, the full runtime ABI ([§6](#runtime)), and [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/#assets) static asset serving rules.
- **Data-plane vs. control-plane:** Runtime calls (`fetch`, `scheduled`, `queue`, service bindings, Actors, Workflows) never take control-plane `Idempotency-Key` headers or Operation IDs.
- **Closed schemas & isolation:** Reject unknown fields in `spec`, `observed`, and `output`. Independent of `ModuleWorker/0.3.0/` (no auto-migration). Normative keywords follow RFC 2119.

## 2. Spec (`spec`) {#input}

`spec` MUST be an empty JSON object `{}` (no fields or defaults).

```json
{}
```

- Reject unknown keys, `null`, arrays, or primitives before side effects with `400 invalid-request` or `422 invalid-spec`.
- `GET` always returns `spec: {}`; no-op `PUT` compares against `{}`. Change code or config via `WorkerVersion` and `WorkerDeployment`.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Unsupported (`FormSupport.privateInputs: false`). Omit `privateInputs` on `CREATE`/`PUT`. Malformed `privateInputs` (non-object or non-string member values) returns `400 invalid-request`; any otherwise valid string map (including `{}`) returns `422 invalid-spec`. Manage runtime secrets on [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/#private-inputs).

## 4. Observed State & Output {#observed}

`observed` is `{}` before first observation, then a closed 2-field object:

| Field | Type | Description |
| --- | --- | --- |
| `activeDeploymentUid` | `string \| null` | Non-empty UID of the active `WorkerDeployment`, or `null` if none. |
| `ready` | `boolean` | `true` when the active Deployment and its weighted Versions satisfy execution/serving conditions and accept new events. MUST be `false` when `activeDeploymentUid` is `null`. |

- `ready: true` does not guarantee HTTP request success, external reachability, or an SLA.
- Traffic and events start as soon as an active `WorkerDeployment` reaches `active: true` and `ready: true`—no extra `PUT` on `ModuleWorker` is required.
- On `GET ?refresh=true`, if the Worker identity is authoritatively absent on the backend, return `200` with reflected `observed` (`{"activeDeploymentUid": null, "ready": false}`, or `{}` if unconfirmed)—not `404`.

```json
{
  "activeDeploymentUid": "deployment-uid",
  "ready": true
}
```

```json
{
  "activeDeploymentUid": null,
  "ready": false
}
```

### Output {#output}

`output` is always `{}`. Never expose internal runtime IDs, secrets, or undeclared public URLs in `observed` or `output`.

## 5. Lifecycle, Ownership & Error Codes {#lifecycle}

- **CREATE:** Requires `Idempotency-Key`. Allocates empty logical Worker identity only.
- **READ:** `GET` returns control record, `spec: {}`, and last `observed` without backend queries. `GET ?refresh=true` reads live state without mutating or changing `generation`/`confirmed`/`phase` (`503 temporarily-unavailable` without overwriting `observed`/`output`/`observedAt` if unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412 generation-mismatch`); accepts `{}` only. Returns `204 No Content` when `phase: "idle"`, `confirmed !== null`, `privateInputs` omitted, and `force !== true`. `force: true` or recovery from `error`/`confirmed: null` reconciles identity and `observed` without altering code or active versions.
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`).
  - **Reference guard:** Reject before side effects with `409 dependency-conflict` while ANY undeleted Resource (including pending create/update Operations) references this UID: [WorkerDeployment](../../WorkerDeployment/1.0.0/), [WorkerVersion](../../WorkerVersion/1.0.0/), [WorkerEndpoint](../../WorkerEndpoint/1.0.0/), [WorkerCustomDomain](../../WorkerCustomDomain/1.0.0/), [WorkerCronTrigger](../../WorkerCronTrigger/1.0.0/), [QueueConsumer](../../QueueConsumer/1.0.0/), [ActorNamespace](../../ActorNamespace/1.0.0/), [DurableWorkflow](../../DurableWorkflow/1.0.0/), or another Worker's `serviceBindings`.
  - **Retirement guard:** MUST NOT succeed until all in-flight invocations, HTTP/service-binding streams, WebSocket upgrades, and `ctx.waitUntil()` contexts are safely retired—proven by (a) physical runtime termination, or (b) a fenced lease boundary (monotonic epoch/fencing token synchronously enforced across all Bindings and external side-effect capabilities, plus bounded lease expiry or authoritative revocation). Bare Promise rejections or unenforced DB flags are NOT proof.
  - Succeeds if backend identity is already absent with no references or unretired contexts. Non-cascading: releases only this identity; never deletes Binding targets, other Workers, bundles, or persistent data.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Persist UID, Operation ID, `generation`, and backend ownership before side effects. On unknown outcome, stay `status: "pending"`, `reconciling: true`, `effect: "unknown"`; never infer `effect: "none"` from timeout alone; terminate `failed` + `effect: "unknown"` only after fencing all attempts. `Resource.lastError` persists in `phase: "error"` for `PUT`/`DELETE` recovery on the same UID.
- Post-acceptance terminal `error.code` values (in addition to Core `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Undeleted referencing Resource confirmed during reconciliation or deletion. |
| `retirement_failed` | Could not confirm safe retirement/isolation of in-flight execution, stream, upgrade, or `ctx.waitUntil()` context. |
| `backend_unavailable` | Backend outage prevented identity allocation, reconciliation, or release. |

### Ownership & Settlement Exit Grace {#ownership}

- References pin exact Host Resource UIDs (`{"resourceUid": "..."}`); never re-resolve by name or auto-rebind after delete/recreate. References grant no control-plane or data-plane authorization.
- **Exit grace:** Holds no independent persistent user data. Pausing during exit grace MAY stop accepting new invocations, MUST NOT delete linked stateful Resources or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`. Resume when billing reactivates.

## 6. Runtime Model, Module Resolution & Service Binding {#runtime}

Code-bearing [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) snapshots load `entrypoint` from [WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/). Its `default` export MUST be a plain object whose callable own properties among `fetch`, `scheduled`, and `queue` match `WorkerVersion.handlers` exactly (never call undeclared/unexported handlers). Static-only Versions load no module and run no handlers or named class exports.

### 6.1 Module Resolution & Media Types {#modules}

Closed set of 4 importable `mediaType` values from `WorkerBundle 1.0.0`:

| `mediaType` | Module Projection |
| --- | --- |
| `application/javascript+module` | Parsed and evaluated as an ES module. |
| `text/plain` | Valid UTF-8 string, default-export-only module. |
| `application/octet-stream` | Exact bytes as `ArrayBuffer`, default-export-only module. |
| `application/wasm` | Compiled `WebAssembly.Module`, default-export-only module (app calls `WebAssembly.instantiate`; Host MUST NOT auto-instantiate). |

- Any other `mediaType` (e.g., JSON modules, source maps) fails with `unsupported_media_type` (no fallback).
- **Specifier resolution:** Exact POSIX path match against bundle manifest only:
  - `./` and `../` resolve from importer directory; leading `/` resolves from bundle root.
  - Forbid `..` escaping root, empty segments, `\`, `?`, `#`, bare specifiers (including `node:`), HTTP(S)/`data:` URLs, and import maps.
  - No percent-decoding, `.js` inference, directory `index` lookup, case folding, Unicode normalization, or external fetches. Misses fail with `module_not_found`.
- Static `import`/`export ... from` and dynamic `import()` share identical rules: static errors block Version readiness; dynamic `import()` rejects with `Error.name` of `module_not_found` or `unsupported_media_type`.
- Circular ES module graphs follow ECMAScript live bindings and evaluation order (MUST NOT reject merely for cycles). Invalid UTF-8, invalid Wasm, or JS syntax/eval errors fail explicitly—never fall back or inject out-of-bundle modules.

### 6.2 Handler ABI, `env` & Global APIs

- `fetch(request: Request, env, ctx): Response | Promise<Response>`
- `scheduled(event: ScheduledEvent, env, ctx): void | Promise<void>`
- `queue(batch: QueueBatch, env, ctx): void | Promise<void>`

```typescript
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface ScheduledEvent {
  readonly scheduledTime: number;
  readonly cron: string;
}

interface QueueBatch {
  readonly batchId: string;
  readonly queue: string;
  readonly messages: readonly {
    readonly id: string;
    readonly timestampMillis: number;
    readonly body: Uint8Array;
    readonly attempts: number;
  }[];
  acknowledge(messageId: string): Promise<void>;
  retry(messageId: string, delaySeconds?: number): Promise<void>;
  acknowledgeAll(): Promise<void>;
  retryAll(delaySeconds?: number): Promise<void>;
}
```

- **`ScheduledEvent`:** `scheduledTime` is a finite non-negative UTC Unix ms integer; `cron` is the matched 5-field cron string.
- **`ctx.waitUntil(promise)`:** Keeps context alive until all registered Promises settle (or Host deadline/retirement cap). Never mutates a committed response; rejections go to diagnostics. Expired `ctx` synchronously throws `Error` (`name === "context_expired"`); non-thenable throws `TypeError`.
- **`fetch`:** Stream `request`/`response` bodies without pre-buffering or stringifying. Non-`Response` returns or uncaught exceptions produce a Host-generated HTTP `500` with no secrets.
- **`scheduled` / `queue`:** Uncaught exceptions record as execution failures (never HTTP responses).
- **`QueueBatch`** ([AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/), [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)):
  - `batchId`: 1–256 chars; `queue`: exact Queue Resource `name` (`[A-Za-z0-9][A-Za-z0-9._-]{0,127}`, 1–128 chars); `messages`: 1–100 ordered items (`id`: 1–256 chars, `timestampMillis`: non-negative UTC Unix ms integer, `body`: copied `Uint8Array` with no implicit JSON/string decoding, `attempts`: integer `>= 1`).
  - Settlement methods live ONLY on `batch` (never on `env` queue producer bindings).
  - `delaySeconds`: `undefined` (uses `QueueConsumer.retryDelaySeconds`) or integer `0..43200`. Invalid `messageId` type, invalid/out-of-range `delaySeconds`, or extra positional args reject with `TypeError` without settling. Valid-arg failures reject with `Error.name` in `unknown_batch`, `unknown_message`, `already_settled`, `backend_unavailable`. Resolution = durable settlement.
  - `acknowledgeAll()` / `retryAll()` affect unsettled messages only and never reverse prior settlements. Normal return/resolve acknowledges remaining unsettled messages; throw/reject retries them. Design handlers to be idempotent for at-least-once duplicates.
- **`env` & globals:** `env` own enumerable keys MUST equal the exact union of `WorkerVersion`'s `vars`, `requiredSensitiveVars`, and Binding names—fresh per invocation, top-level frozen-equivalent, nested `vars` objects/arrays and prototypes isolated across invocations/tenants. Minimum portable globals: `Request`, `Response`, `Headers`, `URL`, `URLSearchParams`, `ReadableStream`, `TextEncoder`, `TextDecoder`, `AbortController`, `AbortSignal`, `crypto`, `fetch`, `console`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`, `queueMicrotask`. Outbound `fetch` obeys Host egress policy (never granted by Form URLs or Bindings).
- **Actor / Workflow classes:** Named exports for [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) and [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/) (separate from `default`); every weighted Version MUST export all referenced `className`s to become Ready.

### 6.3 Worker Service Binding {#service-binding}

Exposed at `env[NAME]` when another Worker's `serviceBindings` references this `ModuleWorker` UID:

```typescript
interface WorkerService {
  fetch(request: Request): Promise<Response>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}
```

- Routes directly to this logical Worker UID's active Deployment and selected Version using the same static-asset + `fetch` rules as public ingress (no public endpoint, DNS, or route needed; URL hostname does not select the target).
- Relative URLs, malformed URLs, or non-`http:`/`https:` schemes (`data:`, `ftp:`, etc.) in `fetch(url, init)` MUST reject with `TypeError` (never guess base origin).
- Hosts MUST bound recursion depth / detect re-entrant cycles (self or multi-Worker), rejecting with `Error.name === "backend_unavailable"` before dispatch.
- Stream `Request`/`Response` bodies without pre-buffering. Target uncaught exceptions resolve as Host-generated HTTP `500` `Response`. Reject with `Error.name === "backend_unavailable"` only when dispatch cannot start (no active Deployment, unready, revoked auth, recursion limit, internal error). Target side effects completed before responding happen-before the response.
- Never leak target `env`, Host credentials, caller identity, or other Bindings. WebSocket upgrade reservations cannot be forwarded or created across service calls.
