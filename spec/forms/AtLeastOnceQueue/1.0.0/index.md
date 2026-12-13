---
title: AtLeastOnceQueue 1.0.0
description: Unordered at-least-once persistent message queue Edge Form contract and producer Binding.
formUrl: https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/
hostApi: takoform.com/v1
---

# AtLeastOnceQueue 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http). Consumer event delivery and batch settlement follow [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime) and [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/).

## 1. Scope & Conformance {#conformance}

`AtLeastOnceQueue` owns one persistent Host-managed message queue, its stored messages, default delivery delay, retention window, and Worker producer Binding. Delivery is **at-least-once** and **unordered**: messages MAY be delivered multiple times or out of order, so consumers MUST be idempotent.

Each accepted message carries:

- `messageId`: opaque queue-unique string (`1..256` chars), immutable across redeliveries.
- `timestampMillis`: UTC Unix epoch milliseconds when accepted, immutable across redeliveries.
- `attempts`: integer `>= 1` (`1` on initial delivery, incremented by `1` per redelivery).

A queue MAY have at most **1** attached [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/); the Host MUST reject a second consumer registration.

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, availability, pricing, or uptime.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/"` (`update: true`, `privateInputs: false`, `interfaces: []`), a Host MUST implement all CRUD, single-consumer, delete-protection, recovery, exit-grace, and producer Binding requirements below.
- **Normative Language:** `MUST`, `MUST NOT`, `SHOULD`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & Defaults {#input}

`spec` is a closed JSON object. Integers MUST NOT be implicitly coerced from floats, strings, or booleans. Reject unknown keys, `null`, and arrays before side effects with `422 invalid-spec` (HTTP/JSON syntax errors with `400 invalid-request`). Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth and use that single parsed object for validation, authz, execution, and idempotency comparison (Core §1.3).

| Field | Type & Constraints | Default | Mutability |
| --- | --- | --- | --- |
| `deliveryDelaySeconds` | Optional integer `0..43200`. Overridden by per-call `delaySeconds`. | `0` | Mutable; affects newly accepted messages only (never reschedules already accepted messages). |
| `messageRetentionSeconds` | Required integer `60..1209600`. Max message retention duration. | None | Mutable; re-evaluates all unsettled/undiscarded messages (waiting, in-flight, retrying) from acceptance time. Expired messages are not restored. |

Example (non-normative):

```json
{
  "deliveryDelaySeconds": 0,
  "messageRetentionSeconds": 86400
}
```

- **Full replacement & normalization:** `PUT` replaces the entire `spec`. Omitting `deliveryDelaySeconds` resets it to `0`. Normalized `spec` equality (including no-op `PUT` checks) expands an omitted `deliveryDelaySeconds` to `0`.
- **Retention precedence:** `deliveryDelaySeconds > messageRetentionSeconds` is valid, but retention expiry overrides delay. Any message whose retention expires before becoming visible (including via per-call `delaySeconds > messageRetentionSeconds`) is discarded undelivered.
- **Settlement:** Offering selection is governed by Takoform v1 Settlement Profile and is not part of `spec`.

## 3. Private Inputs {#private-inputs}

This Form has no `privateInputs`. The Host MUST advertise `FormSupport.privateInputs: false` regardless of `Discovery.privateInputs`.

Clients MUST omit `privateInputs`. If present, the Host MUST reject before side effects: non-object `privateInputs` or non-string member values with `400 invalid-request`, and any string map (including `{}`) with `422 invalid-spec` (Core §8, §10.2). Queue message bodies are ordinary data, not secret storage.

## 4. Observed State & Output {#observed}

Before the first confirmed observation, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. On transient errors or timeouts, the Host MUST NOT fabricate `messageCount: 0` or `queueExists: false`; retain the last confirmed `observed` and `observedAt`.

Once observed, `observed` is a closed object with only these fields:

| Field | Type & Presence | Meaning |
| --- | --- | --- |
| `queueExists` | Required `boolean` | `true` if confirmed present; `false` only on authoritative absence. |
| `messageCount` | Optional integer `>= 0` | Approximate unsettled count at `observedAt` (not exact inventory or completion proof). MUST be omitted when `queueExists: false`. |

Example (non-normative):

```json
{
  "queueExists": true,
  "messageCount": 12
}
```

- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; MUST NOT create an Operation or alter `generation`, `confirmed`, or `phase`. Return `409 resource-busy` (with `operationId`) if `phase` is `"pending"` or `"deleting"`. On unreachable backend, preserve existing `observed`/`observedAt` and return `503 temporarily-unavailable`. On authoritative absence, return HTTP `200` (not `404`) with `{"queueExists": false}` (`messageCount` omitted).

### Output {#output}

`output` is always `{}`. This Form defines no separate readiness state; CRUD success does not guarantee an attached consumer or active message processing.

## 5. Lifecycle, Recovery & Errors {#lifecycle}

- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Validate authz, name (`409 name-conflict`), `spec` (`422 invalid-spec`), capacity, and Settlement before side effects. MUST NOT adopt an existing queue or blindly create a second queue when an earlier outcome is unknown.
- **READ (`GET {root}/resources/{uid}`):** Observation only; MUST NOT mutate state or trigger delivery/retransmission. Deleted Resources return `404 not-found`.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement.
  - **Safe no-op `PUT` (`204 No Content`):** If `phase: "idle"`, `confirmed !== null`, normalized `spec` equals `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, the Host MUST return `204 No Content` without creating a new `generation` or `Operation` (replayed as `204` on idempotent retry). Use `force: true` for explicit reconciliation/drift repair; recovery `PUT` from `phase: "error"` or `confirmed: null` also creates a new `generation` and `Operation`.
  - **Authoritative absence on `PUT`:** The Host MUST NOT silently recreate an empty queue to hide data loss. Record `observed: {"queueExists": false}` (`messageCount` omitted) and fail the Operation with `status: "failed"`, `reconciling: false`, `effect: "none"`, `error.code: "backend_unavailable"`.
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):** Deletes only this queue and its stored messages. Reject with `409 dependency-conflict` before side effects if any undeleted Resource references it (§6). Resume known partial deletions from persisted progress; complete if authoritatively absent. A new `Idempotency-Key` `DELETE` on an already deleted Resource returns `404 not-found`.

### Recovery, Concurrency & Error Codes {#recovery}

- **Concurrency:** While a non-terminal (`status: "pending"`) Operation exists, reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` with `409 resource-busy` (except exact idempotent replays).
- **Lost responses:** Replay with identical credentials, path, body, `Expected-Generation`, and `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7). Outside that window, inspect via `GET` before acting; never blindly recreate.
- **Crash recovery & persistence:** Persist Operation ID and target identity before side effects and reconcile across restarts. Across Host restarts, preserve accepted queue messages and delivery obligations; never assume unsettled messages were discarded or unaccepted (only expire past `messageRetentionSeconds`).
- **Operation states & `effect`:** Keep `status: "pending"`, `reconciling: true`, `effect: "unknown"` while outcome is uncertain, and `status: "pending"`, `reconciling: false`, `effect: "partial"` during confirmed partial progress. Use `effect: "none"` ONLY when zero backend side effects are proven (never from timeout/restart alone). Finish with `status: "failed"`, `reconciling: false`, `effect: "unknown"` ONLY after permanently stopping and fencing all attempts (including at `Discovery.limits.operationTimeoutSeconds`).
- **Error recovery:** On terminal failure, `Resource.phase` becomes `"error"` and `Resource.lastError` persists beyond Operation retention (cleared to `null` upon `"idle"`). Clients MUST be able to repair or clean up on the same UID via `PUT` or `DELETE` with the latest `Expected-Generation`.
- **Producer boundary:** Core `Idempotency-Key` applies only to CRUD Operations and does not make `send`/`sendBatch` exactly-once.

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `execution_failed` or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Undeleted referencing Resource confirmed during post-acceptance reconciliation or deletion start. |
| `backend_unavailable` | Queue backend outage, timeout, storage limit, or authoritative queue absence on `update`. |
| `cleanup_failed` | Failed to finish deleting the queue or its stored messages during delete or failure cleanup. |

## 6. Ownership, References & Exit Grace {#ownership}

This Resource owns the queue and its stored messages. Referencing Resources ([QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/), [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `queueProducerBindings`, etc.) pin `{"resourceUid": "..."}` in the same Host and Principal namespace with exact Form URL match (never re-resolve by name; missing/unreadable -> `422 reference-not-found`, lacking permission -> `403 forbidden`; references do not confer runtime access). The Host MUST authorize the execution principal both when creating referencing Resources and on every producer Binding invocation (`send` / `sendBatch`).

While any of the following undeleted Resources reference this UID, the Host MUST reject `DELETE` before side effects with **`409 dependency-conflict`** and MUST NOT cascade-delete:

- Any undeleted `QueueConsumer` referencing this queue as `queue` or `deadLetterQueue`.
- Any undeleted `WorkerVersion` referencing this queue in `queueProducerBindings` (including unweighted, inactive, or unused versions).
- Any other undeleted Resource referencing this UID.

### Data Access & Exit Grace

Because this Form owns persistent queue messages, authorized Principals MUST be able to inspect unsettled counts (`GET ?refresh=true`) and drain or export messages — via an attached `QueueConsumer` (when unpaused) or a Host-advertised `{root}/ext/...` export endpoint — without `PUT` or exposing secrets in `output` (Authoring Contracts §2.7).

During Settlement Exit Grace pause, the Host MAY pause new producer `send`/`sendBatch` calls (`backend_unavailable`), but MUST NOT delete or silently ACK retained messages, and MUST keep `GET`, advertised export paths, billing switch, and free explicit `DELETE` available until grace expires. Re-enabling billing lifts the pause and resumes normal enqueue and delivery.

## 7. Worker Producer Binding {#interface}

### Producer Binding {#binding}

Declaring this queue in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `queueProducerBindings` (default `[]`, max `64` entries) binds a producer object at `env[name]`. Each entry is `{"name": string, "resource": {"resourceUid": string}}` where `name` matches `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` and is unique across all bindings, `vars`, and secrets on that `WorkerVersion`.

Example (non-normative):

```json
{
  "queueProducerBindings": [
    {
      "name": "TASKS",
      "resource": { "resourceUid": "queue-uid" }
    }
  ]
}
```

This Binding exposes ONLY `send` and `sendBatch` (no receive, peek, or settlement).

```ts
type QueueMessageBody = ArrayBuffer | ArrayBufferView | string;

type QueueSendOptions = {
  delaySeconds?: number;
};

type QueueBatchMessage = {
  body: QueueMessageBody;
  delaySeconds?: number;
};

interface QueueProducer {
  send(body: QueueMessageBody, options?: QueueSendOptions): Promise<string>;
  sendBatch(messages: QueueBatchMessage[]): Promise<string[]>;
}
```

- **`send(body, options?)`:** Accepts and persists one message, resolving to a Host-issued `messageId` (`1..256` chars).
  - `body`: `ArrayBuffer`, `ArrayBufferView` (`byteOffset..byteOffset + byteLength`), or valid UTF-8 `string` stored as UTF-8 bytes (no implicit JSON serialization). Size MUST be **`0..127,000` bytes** (empty 0-byte bodies allowed).
  - `options`: optional closed object `{ delaySeconds?: number }`; `delaySeconds` is integer `0..43,200` (defaults to the queue's current `deliveryDelaySeconds`).
- **`sendBatch(messages)`:** Atomically accepts and persists **`1..100`** ordered messages (all-or-none; any validation or limit failure rejects the entire batch with zero messages accepted), resolving to the matching array of `1..100` `messageId` strings.
  - Each item obeys the `0..127,000`-byte body limit and optional `delaySeconds` (`0..43,200`).
  - Total body bytes across all messages in one `sendBatch` call MUST NOT exceed **`256,000` bytes** (reject with `batch_too_large`).
- Resolution means durably accepted by the Host, NOT consumed or processed.

### Data-Plane Error Boundaries

All JS failures reject the returned Promise (`Error.message` is not fixed). This error boundary is separate from Takoform v1 CRUD HTTP responses.

- **`TypeError` rejections:** `messages` is not an array, is empty `[]`, or contains a non-plain-object item; `options` is defined and not a plain object; unknown keys in `options` or batch items; extra positional arguments; `delaySeconds` is defined and not a finite integer in `0..43,200`.
- **Named `Error` rejections (closed `Error.name` set):**

| `Error.name` | Condition |
| --- | --- |
| `invalid_body` | `body` missing, unsupported type, detached `ArrayBuffer` (or view over one), or string containing unpaired surrogates. |
| `message_too_large` | Any single message body exceeds `127,000` bytes. |
| `batch_too_large` | `sendBatch` contains `> 100` messages or total body bytes exceed `256,000` bytes. |
| `backend_unavailable` | Queue backend failure, timeout, unreachable, or storage limit reached. |

## 8. Compatibility & Non-Warranty {#compatibility}

`spec`, `observed`, `QueueSendOptions`, `QueueBatchMessage`, and positional arguments are closed schemas; unknown fields or arguments MUST be rejected (never ignored, persisted, or forwarded). Expanding or changing semantics requires a new Form URL.

`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/` is completely independent from `https://edge.forms.takoform.com/forms/AtLeastOnceQueue/0.2.0/` (no aliasing, redirects, auto-migration, or reinterpretation). Publication guarantees neither Host/Provider support nor capacity, latency, availability, pricing, or application uptime.
