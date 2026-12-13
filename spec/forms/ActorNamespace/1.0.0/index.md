---
title: ActorNamespace 1.0.0
description: Single-writer Actor ID space with per-ID private SQLite storage, alarms, and Host-managed WebSockets with Hibernation.
formUrl: https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/
hostApi: takoform.com/v1
---

# ActorNamespace 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http). Data-plane operations (`stub.fetch`, private SQL, alarms, WebSockets) do not take management `Idempotency-Key` or Operation IDs.

## 1. Scope & Conformance {#conformance}

`ActorNamespace` defines one logical Actor ID space, single-writer serialized execution per Actor ID, per-ID private SQLite storage, alarms, and Host-managed WebSockets (including Hibernation) for one Actor class exported by one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). Individual Actor IDs, stores, alarms, and sockets are owned runtime data, not separate Takoform Resources.

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, performance, or availability.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/"` (`update: true`, `privateInputs: false`, `interfaces: []`), a Host MUST implement all CRUD, delete-protection, Actor class ABI, single-writer serialization, private SQL, alarm, isolation, exit-grace, and Host-managed WebSocket/Hibernation rules below.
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
  "className": "CounterActor"
}
```

### Pre-Acceptance Validation

Before causing side effects on `CREATE` (and on recovery `PUT` for an excluded unestablished `error` Resource below), the Host MUST validate (returning any applicable non-leaking `4xx` Problem per Core §10.2 when multiple violations coexist):

1. **Worker reference & authz:** `worker.resourceUid` MUST exist in the same Host & Principal namespace, be live and confirmed (`confirmed !== null`, `phase !== "deleting"`), match its exact Form URL, and authorize read/reference/attach permissions (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, or `409 dependency-conflict`). Never re-resolve by name or "latest".
2. **`(worker, className)` uniqueness:** At most **1** undeleted `ActorNamespace` per `(worker.resourceUid, className)` across all live phases (`pending`, `idle`, `error`, `deleting`, including accepted `CREATE` Operations) — **except** an unestablished `error` Resource whose initial `CREATE` and all recovery `PUT`s terminally failed with `effect: "none"`, `confirmed === null`, no non-terminal Operation, and proven zero ID-space/data/custody creation. Reject duplicates with `409 dependency-conflict`.
3. **Active & pending Deployment ABI pre-check:** Code comes from weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) resources selected by the Worker's active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) (or matching successor). Inspect every weighted version in BOTH the currently active Deployment AND any previously accepted pending Deployment create/update against §7.1 Actor class ABI:
   - Confirmed missing export or ABI mismatch -> `409 dependency-conflict` (MUST NOT mutate the Deployment).
   - Unverified version or concurrent Deployment mutation -> `409 resource-busy` (never treat unverified as ABI mismatch).
   - Neither active nor pending Deployment exists -> MUST permit creating the Namespace before Deployment, keeping `observed.ready: false` until a valid Deployment is active.
4. **Accepted Operations:** Never replace an already-accepted Operation's result with a retroactive HTTP pre-rejection.

## 3. Private Inputs {#private-inputs}

This Form has no `privateInputs`. The Host MUST advertise `FormSupport.privateInputs: false` regardless of `Discovery.privateInputs`.

Clients MUST omit `privateInputs`. If present, reject non-object `privateInputs` or non-string member values with `400 invalid-request`, and any string map (including `{}`) with `422 invalid-spec` before side effects (Core §8, §10.2).

## 4. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object with **exactly** these 4 fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `ready` | `boolean` | `true` iff an active Deployment exists, all weighted versions satisfy `className` Actor class ABI, and the Host can serve single-writer execution, private SQL, alarms, and Host-managed WebSockets; MUST be `false` when no active Deployment exists. |
| `activeActorCount` | Non-negative safe integer | Actor IDs with a live execution context at `observedAt`. |
| `pendingAlarmCount` | Non-negative safe integer | Actor IDs with a scheduled next alarm at `observedAt`. |
| `openSocketCount` | Non-negative safe integer | Live or closing Host-managed WebSockets in this Namespace UID at `observedAt`. |

Example (non-normative):

```json
{
  "ready": true,
  "activeActorCount": 3,
  "pendingAlarmCount": 2,
  "openSocketCount": 5
}
```

- Values are point-in-time observations at `observedAt`. On transient failure or timeout, MUST NOT fabricate `ready: false` or `0`; retain last confirmed `observed`/`observedAt`.
- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`; preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable` if unreachable; return HTTP `200` (not `404`) with `{"ready": false, "activeActorCount": 0, "pendingAlarmCount": 0, "openSocketCount": 0}` if Namespace or active Deployment is authoritatively absent.

### Output {#output}

`output` is always `{}`. Never expose internal runtime IDs, secrets, or undeclared endpoints in `observed` or `output`.

## 5. Lifecycle, Recovery & Errors {#lifecycle}

- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Passes §2 validation, then allocates a new Resource UID, initial epoch, and empty Actor ID space (never adopts another Namespace's data).
- **READ (`GET {root}/resources/{uid}`):** Read-only; MUST NOT instantiate Actors or start delivery/repair; never convert transient backend absence into `404`.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement. Reject any change to immutable `worker` or `className` with `422 invalid-spec` (changing either requires a new UID; never silently migrate Actor data).
  - **Safe no-op `PUT` (`204 No Content`) & non-disruptive reconciliation:** If `phase: "idle"`, `confirmed !== null`, `spec` matches `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without a new `generation` or `Operation` (replayed as `204` on idempotent retry). Use `force: true` for reconciliation/drift check (and recovery `PUT` from `phase: "error"` or `confirmed: null`). Reconciliation `PUT` MUST NOT interrupt in-flight Actor turns, persisted SQL/alarms, or open Host-managed WebSockets.
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):**
  1. Reject with `409 dependency-conflict` before side effects if any live Actor Binding (§6) exists.
  2. Seal namespace: block all new delivery (`fetch`, `alarm`, WebSocket upgrade, socket callbacks), advance epoch, cancel in-flight execution contexts, HTTP streams, and WebSocket upgrade reservations, and best-effort close open Host-managed WebSockets with close code **`1001`**.
  3. Completely purge all private SQL stores, alarms, socket attachments, and ID space **scoped strictly to this Namespace UID** (or complete if authoritatively absent).
  4. MUST NOT mark DELETE `succeeded` until safe retirement of every child execution/stream/reservation AND authoritative absence of all owned data are proven. Safe retirement requires either **(a)** physical runtime/process termination, or **(b)** a **forced-fenced lease boundary** where a monotonically incremented epoch/fencing token is durably advanced and synchronously enforced across all storage, alarm, socket, Binding, and side-effect capabilities AND the bounded execution lease/platform limit has elapsed (or authoritative eviction/revocation is confirmed). Mere Promise rejection or an unenforced DB flag is NOT proof of retirement.
  5. Recreating with the same Resource name produces a new UID, new epoch, and empty ID space; a new `Idempotency-Key` `DELETE` on a deleted Resource returns `404 not-found`.

### Recovery, Concurrency & Error Codes {#recovery}

- **Concurrency:** While a non-terminal Operation is `pending`, reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` with `409 resource-busy` (except exact idempotent replays).
- **Lost responses:** Replay within `Discovery.limits.replayWindowSeconds` (Core §7); afterward inspect via `GET` before acting; never blindly create another Namespace.
- **Crash recovery:** Persist UID, Operation ID, generation, epoch, and backend ownership before side effects and reconcile across restarts. If interrupted mid-DELETE, keep delivery sealed and resume retirement/purge until proven. Follow Core Operation 3-state, `reconciling`, and `effect` (`none` only with proven zero side effects; `partial` for confirmed partial progress; `unknown` while uncertain; terminal `failed`/`unknown` only after permanently stopping/fencing all attempts, including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients MUST be able to repair or clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`.

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `execution_failed` or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Live Actor Binding, duplicate Namespace, or dependency conflict confirmed post-acceptance or at delete start. |
| `class_abi_mismatch` | Any weighted `WorkerVersion` in the active Deployment fails the `className` Actor class ABI. |
| `retirement_failed` | Could not prove safe retirement of in-flight Actor contexts, HTTP streams, or WebSocket upgrade reservations on delete. |
| `cleanup_failed` | Failed to purge this Namespace UID's private SQL stores, alarms, socket attachments, or ID space. |
| `backend_unavailable` | Backend outage or unreachable runtime prevented creating, reconciling, or releasing the Namespace. |

## 6. Ownership, References & Exit Grace {#ownership}

This Resource owns its Namespace UID, Actor ID space, per-ID private SQLite stores, alarms, Host-managed WebSocket IDs/attachments, and epoch. `worker` is pinned by UID and exact Form URL in the same Host and Principal namespace (references do not grant access).

- **Live Actor Binding guard (`409 dependency-conflict`):** While any undeleted `WorkerVersion` targeting this Form URL (including [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) or any other version, weighted or not) references this UID in `actorBindings`, reject `DELETE` of this `ActorNamespace` before side effects.
- **Target `ModuleWorker` guard (`409 dependency-conflict`):** While this `ActorNamespace` is undeleted (all live phases including accepted `CREATE`), reject `DELETE` of the referenced `ModuleWorker` before side effects.
- **Decoupled from old `WorkerVersion`:** Hibernating WebSockets, pending alarms, and private SQL stores belong to this `ActorNamespace` UID and MUST NOT block deleting old `WorkerVersion`s once no live execution context runs on them. While no active Deployment exists, the Host MUST NOT deliver new socket callbacks or alarms.
- **No cascade delete:** Deleting this Resource MUST NOT delete Workers, Versions, Deployments, other Namespaces, or external Resources.

### Data Access & Exit Grace

Because this Form owns per-ID persistent SQLite stores, alarms, and socket attachments, authorized Principals MUST be able to inspect (`GET ?refresh=true`) and export private SQLite data and alarm state — via read-only Actor `fetch` (when unpaused) or a Host-advertised `{root}/ext/...` export endpoint — without `PUT` or secrets in `output` (Authoring Contracts §2.7).

During Settlement Exit Grace pause, the Host MAY pause new `stub.fetch`, alarm delivery, WebSocket upgrades, and callbacks (`backend_unavailable`; MAY close open WebSockets with code `1001` or `1012`), MUST preserve persistent SQLite stores and alarms intact, and MUST keep `GET`, advertised export paths, billing switch, and free explicit `DELETE` available until grace expires. Re-enabling billing lifts the pause without data loss.

## 7. Runtime ABI, Caller Binding, Private SQL, Alarms & WebSockets {#interface}

### 7.1 Actor Class ABI, Single-Writer Execution & Hibernation {#runtime}

Every weighted version's main ES module MUST export a constructible named export `className` instantiated as `new Export(context, env)` per new execution context. Its `prototype` (including inherited methods) MUST define the 5 required methods as callable functions (`start` is optional; accessors or per-instance property replacements do not satisfy ABI; Host ABI checks MUST NOT execute application side effects):

```typescript
interface ActorTurn {
  readonly signal: AbortSignal;
}

interface ActorInstance {
  start?(turn: ActorTurn): void | Promise<void>;
  fetch(request: Request, turn: ActorTurn): Response | Promise<Response>;
  alarm(turn: ActorTurn): void | Promise<void>;
  socketMessage(
    socket: ActorSocket,
    data: string | Uint8Array,
    turn: ActorTurn,
  ): void | Promise<void>;
  socketClose(
    socket: ActorSocket,
    event: { code: number; reason: string; wasClean: boolean },
    turn: ActorTurn,
  ): void | Promise<void>;
  socketError(
    socket: ActorSocket,
    event: { code: "transport_error" },
    turn: ActorTurn,
  ): void | Promise<void>;
}
```

- **`constructor` & `start`:** `constructor(context, env)` MUST synchronously store `context`/`env` only (no async side effects). If `start(turn)` exists, the Host MUST `await start(turn)` before delivering the first event to a new context; `start` MUST be idempotent (runs again on every eviction or Hibernation wake).
- **Hibernation cold-wake ABI:** When waking from Hibernation or eviction, the Host MUST construct `new Export(context, env)` on the selected version and `await start(turn)` (if defined) **before** delivering the waking event (`socketMessage`, `socketClose`, `socketError`, `alarm`, or `fetch`). By `start(turn)` and all subsequent callbacks, `context.sockets.get(id)` and `context.sockets.list()` MUST already expose every live Host-managed WebSocket and its persisted attachment. `env` and `context` MUST be isolated per Actor instance; `env` contains only declared [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) bindings/vars/secrets (no Host admin credentials).
- **Single-writer serialization & version selection:** At most **1** live execution context MAY exist per `(namespace UID, Actor ID)` at once. The Host MUST finish, abort, or safely retire (physical exit or forced-fenced lease boundary) the current event before starting the next; different Actor IDs MAY run concurrently. Version is selected per event from the active Deployment and pinned until event completion; private SQL, alarms, and Host-managed sockets survive evictions and version switches (schema compatibility is the application's responsibility; never silently reset/rollback storage).
- **Streaming responses & retirement:** After HTTP response headers are sent, the next event for the same Actor ID MUST wait while an Actor-owned response body producer remains active. On caller abort or timeout, cancel streams and WebSocket upgrade reservations and prove safe retirement before admitting the next event.
- **Execution limits:**
  - `constructor` + `start` wall timeout: **30 seconds**.
  - Active CPU per event: **30 seconds**.
  - Connected HTTP `fetch`: no independent wall timeout (governed by connection state, abort, and active CPU limit).
  - `alarm`, `socketMessage`, `socketClose`, `socketError` wall timeout: **15 minutes (900 seconds)**.
- **Failure classification:** Uncaught post-start exception -> secret-free Host HTTP `500` (`fetch`), close code `1011` (socket), or delivery failure (alarm). Inability to start execution -> `backend_unavailable`. Pre-headers HTTP timeout -> HTTP `504`. Post-headers body abort -> `response_aborted`. Caller abort -> `request_aborted`.

### 7.2 Caller Binding {#binding}

Referencing this UID in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `actorBindings[].resource` exposes `env[NAME]`:

```typescript
interface ActorStub {
  fetch(request: Request): Promise<Response>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

interface ActorNamespaceBinding {
  idFromName(name: string): string;
  newUniqueId(): string;
  get(id: string): ActorStub;
}
```

- `idFromName(name)`, `newUniqueId()`, and `get(id)` are synchronous (`get(id)` performs no network round-trip). Hosts MAY defer epoch/authz/Deployment checks until `stub.fetch` (preserving identical error boundaries).
- `name` MUST be `1..2,048` valid Unicode scalar values (no unpaired surrogates); invalid values synchronously throw `Error.name === "invalid_name"`.
- Actor IDs are non-empty opaque strings (`<= 256` chars). Within one Namespace UID, equal `name` always yields the same ID; `newUniqueId()` cannot be derived from any `name`. Do not parse IDs or treat name derivation as proof of data ownership.
- `stub.fetch` streams request and response bodies; string `url` MUST be an absolute `http:`/`https:` URL (relative or non-HTTP(S) -> `TypeError`, matching [ModuleWorker 1.0.0 §service-binding](../../ModuleWorker/1.0.0/#service-binding)). First `stub.fetch` materializes the Actor (no `create`/`exists`).
- Uncaught Actor exceptions resolve with Host HTTP `500`; inability to start rejects with `backend_unavailable`; caller abort -> `request_aborted`; post-headers body abort -> `response_aborted`.
- MUST NOT propagate original client WebSocket upgrade authority across a service Binding hop to another Worker.

### 7.3 Private SQL & Alarms {#storage-alarm}

```typescript
type EdgeSqlBlobValue = {
  encoding: "base64";
  data: string;
};

type EdgeSqlValue = null | number | string | EdgeSqlBlobValue;

type Row = Record<string, EdgeSqlValue>;

type Statement = {
  sql: string;
  params?: EdgeSqlValue[];
};

interface ActorStorage {
  execute(
    sql: string,
    params?: EdgeSqlValue[],
  ): Promise<{ rows: Row[]; rowsWritten: number }>;
  query(
    sql: string,
    params?: EdgeSqlValue[],
  ): Promise<{ rows: Row[]; rowsWritten: 0 }>;
  transaction(
    statements: Statement[],
  ): Promise<{ results: { rows: Row[]; rowsWritten: number }[] }>;
}

interface ActorAlarm {
  set(atMillis: number): Promise<void>;
  get(): Promise<number | null>;
  clear(): Promise<void>;
}

interface ActorContext {
  readonly id: string;
  readonly storage: ActorStorage;
  readonly alarm: ActorAlarm;
  readonly sockets: ActorSocketRegistry;
}
```

#### Private SQL Rules

`context.storage` is a persistent SQLite store dedicated to `(namespace UID, context.id)`, single-writer via serialized turns. It shares the value model, placeholders, column-uniqueness, `rowsWritten`, and safety rules of [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/), **except that schema DDL (`CREATE`, `ALTER`, `DROP`) is permitted on the Actor's own private store**.

- **`execute(sql, params?)`:** Runs 1 SQL statement, validates all results/limits before commit, returns `{ rows, rowsWritten }`.
- **`query(sql, params?)`:** Runs 1 SQL statement in an always-rolled-back read-only transaction, returns `{ rows, rowsWritten: 0 }`.
- **`transaction(statements)`:** Runs `1..100` single SQL statements in one serializable all-or-none transaction; materializes and validates all results/limits before atomic commit; returns `{ results }`.
- **Single-statement & forbidden effects:** Enforce via real SQLite parser/authorizer (never naive substring scans over literals/comments). Reject multi-statement strings, transaction control (`BEGIN`, `COMMIT`, `END`, `ROLLBACK`, `SAVEPOINT`, `RELEASE`), admin/external statements (`ATTACH`, `DETACH`, `VACUUM`, `REINDEX`, `load_extension`), and Host internal system table access.
- **Permitted schema-evolution exceptions** (matching [SQLiteMigrationApplication 1.0.0 §5](../../SQLiteMigrationApplication/1.0.0/#lifecycle)):
  1. `PRAGMA defer_foreign_keys = ON | OFF | TRUE | FALSE | 1 | 0` (exact assignment form only; MUST NOT alter `foreign_keys`; MUST reset on commit/rollback of that `execute()`/`transaction()` and never carry over).
  2. Read-only `main`-schema introspection: `table_info` / `pragma_table_info`, `foreign_key_list` / `pragma_foreign_key_list`, `index_list` / `pragma_index_list`, `index_info` / `pragma_index_info` (excluding Host internal system tables).
  3. Read-only `SELECT` from `main.sqlite_master` / `main.sqlite_schema` (forbidding `sqlite_temp_*`, attached schemas, writes, `writable_schema`, and Host internal system tables).
  All other `PRAGMA` statements and `pragma_*` functions (including reading/writing `foreign_keys`, reading `defer_foreign_keys`, `table_xinfo`, `table_list`) MUST fail with `invalid_sql`.
- **Placeholders & columns:** Positional placeholders (`?` or `?1`..`?N`) only; reject mixing, named placeholders, count mismatches, and duplicate result column names with `invalid_sql` (and rollback).
- **Limits & values:** `sql` `1..100,000` chars and `<= 100,000` UTF-8 bytes; `params` max `100` values; `EdgeSqlValue`: `null`, finite binary64 `number` with `|n| <= 9,007,199,254,740,991` (`2^53 - 1`, normalizing `-0` to `0` on input and output), valid UTF-8 string `<= 1,000,000` chars and `<= 1,000,000` UTF-8 bytes, or `{"encoding": "base64", "data": string}` (RFC 4648 §4 standard padded, no newlines, `<= 1,000,000` decoded bytes).
- **Numeric out-of-range:** Any result containing `|n| > 9,007,199,254,740,991` (64-bit integer or float) or `NaN`/`±Infinity` MUST reject with `numeric_out_of_range` and roll back the entire transaction (never round or stringify).

#### Alarm Rules

- `set(atMillis)` takes a non-negative safe integer UTC Unix epoch ms and replaces the single next alarm for this Actor ID (past timestamps deliver as soon as possible).
- `get()` returns the next alarm timestamp (`number`) or `null`; `clear()` clears it (idempotent if unset).
- **In-flight vs. next alarm separation:** Track separately; `alarm(turn)` failure MUST NOT erase redelivery of the in-flight alarm, and `set()`/`clear()` during `alarm(turn)` modify only the next alarm.
- Alarms and SQL survive eviction and Hibernation. Actor turns have no `waitUntil` or detached async work (no writes to the same Actor ID after the turn boundary).

### 7.4 Host-Managed WebSockets {#sockets}

```typescript
interface ActorSocketAcceptOptions {
  protocol?: string;
  attachment?: Uint8Array;
}

interface ActorSocket {
  readonly id: string;
  send(data: string | Uint8Array): void;
  close(code?: number, reason?: string): void;
  getAttachment(): Uint8Array | null;
  setAttachment(bytes: Uint8Array | null): void;
}

interface ActorSocketRegistry {
  accept(
    request: Request,
    options?: ActorSocketAcceptOptions,
  ): { response: Response; socket: ActorSocket };
  get(id: string): ActorSocket | null;
  list(): ActorSocket[];
}
```

- **Upgrade reservation & branded 101:** `accept(request, options?)` is allowed ONLY on a direct client HTTP WebSocket upgrade invocation (never via service Binding hop). `options.protocol`, if specified, MUST match a single client-offered subprotocol token (otherwise throw `invalid_upgrade`).
  - Returns `{ response, socket }`, where `response` is a Host-branded, one-shot `status: 101`, `body: null` reservation (non-transferable/non-serializable outside the invocation).
  - Only `new Response(upgrade.body, upgrade)` aliases the reservation; `response.clone()` MUST throw `TypeError`; constructing or returning an unbranded `status: 101` `Response` MUST throw `RangeError`.
  - Conflicting overwrite of reserved handshake headers by an outer handler MUST fail with HTTP `502` before sending `101`. If the outer handler fails to return the reservation, throws, or header write fails, discard the reservation and any provisional socket sends (governed by connection/abort, no separate timer).
- **Listing & lifecycle:** `get(id)` returns a live/closing `ActorSocket` or `null`; `list()` returns live/closing sockets sorted lexicographically by `id`. Provisional pre-upgrade sockets MUST NOT appear in `get()`/`list()`.
- **Callbacks & terminal state:** Serialized per Actor ID; at most 1 terminal callback (`socketClose` OR `socketError`) per socket. Remove immediately from `get()`/`list()` on terminal state; subsequent `send`/`close`/`setAttachment` fail with `socket_closed`; `getAttachment()` stays readable through terminal callback settlement.
- **Socket ID & attachment:** Unique for life (never reused); identical ID and attachment survive eviction, Hibernation, and WorkerVersion changes; reconnects get new IDs. Attachments are copied on read/write with a portable cap of **`2,048` bytes (2 KiB)** (`null` clears; overflow preserves prior value and throws `attachment_too_large`).
- **Limits & close codes:**
  - Concurrent sockets per Actor ID: conformant Hosts MUST support at least **1,000** (MAY publish up to **10,000** via Offering/Host limit).
  - Max frame size (inbound & outbound): **`1,048,576` bytes (1 MiB)**.
  - Max outbound queue per socket: **`1,048,576` bytes (1 MiB)** (Hosts MAY also enforce node/isolate aggregate backpressure with `transport_overloaded`).
  - `send(data)` returns on local broker acceptance (not peer delivery); never sends partial frames; throws `message_too_large` or `transport_overloaded` on overflow.
  - `close(code?, reason?)`: defaults `code = 1000`, `reason = ""`; app-allowed `code` is `1000` or `3000..4999`, `reason <= 123` UTF-8 bytes (else `invalid_close`).
  - Host close codes: inbound frame oversize = `1009`, callback failure/timeout = `1011`, planned restart = `1012`, Namespace deletion = `1001`.
- **Crash boundary:** Broker/process loss may drop terminal callbacks (do not rely on `socketClose` for mandatory durable cleanup). Hosts MUST persist socket IDs, acks, and admission control to prevent duplicate live execution contexts per Actor ID.

### 7.5 Data-Plane Error Codes

Closed `Error.name` set for data-plane failures (separate from Takoform v1 CRUD Problem Details and `Operation.error`):

| `Error.name` | Scope | Condition |
| --- | --- | --- |
| `invalid_name` | Caller Binding | Invalid `name` passed to `idFromName(name)`. |
| `backend_unavailable` | General | Cannot start Actor, missing/unready Deployment, or backend outage. |
| `request_aborted` | Caller Binding / HTTP | Caller aborted request. |
| `response_aborted` | Caller Binding / HTTP | HTTP response body stream aborted after headers. |
| `invalid_sql` | Private SQL | Syntax error, multi-statement, forbidden effect/PRAGMA, invalid placeholders, duplicate column name, or SQL/param limit exceeded. |
| `constraint_violation` | Private SQL | SQLite constraint violation (`UNIQUE`, `FOREIGN KEY`, `CHECK`, `NOT NULL`, etc.). |
| `numeric_out_of_range` | Private SQL | Result contains `abs(n) > 9,007,199,254,740,991` or `NaN`/`±Infinity`. |
| `result_too_large` | Private SQL | Query result exceeds size limit. |
| `storage_full` | Private SQL | Private SQLite store capacity reached. |
| `busy` | Private SQL | Lock/contention rolled back transaction. |
| `invalid_upgrade` | WebSocket | Non-upgrade request, service-Binding-forwarded request, or unoffered subprotocol. |
| `socket_closed` | WebSocket | `send`, `close`, or `setAttachment` on a terminal socket. |
| `attachment_too_large` | WebSocket | Attachment exceeds `2,048` bytes. |
| `message_too_large` | WebSocket | Outbound frame exceeds `1,048,576` bytes (1 MiB). |
| `transport_overloaded` | WebSocket | Outbound queue (`1,048,576` bytes) full or aggregate backpressure exceeded. |
| `invalid_close` | WebSocket | Disallowed close code or `reason` exceeding `123` UTF-8 bytes. |

## 8. Compatibility & Non-Warranty {#compatibility}

`spec`, reference objects, `observed`, `output`, and option objects are closed schemas; unknown fields MUST be rejected. ABI, persistence, or deletion changes require a new Form URL.

`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/` is completely independent from `https://edge.forms.takoform.com/forms/ActorNamespace/0.3.0/` (separate UIDs, Actor ID spaces, SQL, alarms, and WebSockets; no aliasing, redirects, reinterpretation, or auto-migration). Publication guarantees neither Host/Provider support nor capacity, performance, availability, pricing, or application uptime.
