---
title: QueueConsumer 1.0.0
description: Inbound consumer Attachment binding one AtLeastOnceQueue to one ModuleWorker queue handler.
formUrl: https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/
hostApi: takoform.com/v1
---

# QueueConsumer 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http). Batch delivery and settlement ABI follow [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime); queue and message semantics follow [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/).

## 1. Scope & Conformance {#conformance}

`QueueConsumer` attaches one [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) to one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) `queue` handler. It is an inbound delivery attachment, not an `env` Worker Binding.

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, availability, or performance.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/"` (`update: true`, `privateInputs: false`, `interfaces: []`), a Host MUST implement all CRUD, single-consumer exclusivity, DLQ cycle rejection, batch delivery/settlement, generation-boundary, and safe delete-stop requirements below.
- **Normative Language:** `MUST`, `MUST NOT`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & Defaults {#input}

`spec` is a closed JSON object with **no Form defaults**. Integers MUST NOT be implicitly coerced from floats, strings, or booleans. Normalized `spec` equality (including no-op `PUT`) compares every field strictly, including presence/absence of `deadLetterQueue`. Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth (Core §1.3).

| Field | Type & Constraints | Mutability |
| --- | --- | --- |
| `queue` | Required `{"resourceUid": string}` referencing an [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) in the same Host & Principal namespace. | Immutable. |
| `worker` | Required `{"resourceUid": string}` referencing a [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) in the same Host & Principal namespace. | Immutable. |
| `maxBatchSize` | Required integer `1..100`. Max messages per invocation. | Mutable. |
| `maxBatchTimeoutSeconds` | Required integer `0..60`. Max wait time to fill a batch (`0` = no wait). | Mutable. |
| `maxConcurrency` | Required integer `1..250`. Max concurrent batch executions. | Mutable. |
| `maxRetries` | Required integer `0..100`. Retries after initial delivery (max total deliveries = `1 + maxRetries`). | Mutable. |
| `retryDelaySeconds` | Required integer `0..43200`. Default delay before retrying failed or explicitly retried messages. | Mutable. |
| `deadLetterQueue` | Optional `{"resourceUid": string}` referencing an [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) in the same Host & Principal namespace. Omit to discard exhausted messages. | Mutable; omit key on `PUT` to clear. |

Example (non-normative):

```json
{
  "queue": { "resourceUid": "queue-uid" },
  "worker": { "resourceUid": "worker-uid" },
  "maxBatchSize": 10,
  "maxBatchTimeoutSeconds": 5,
  "maxConcurrency": 4,
  "maxRetries": 3,
  "retryDelaySeconds": 30
}
```

### Pre-Acceptance Validation

Before causing side effects on `CREATE` or `PUT`, the Host MUST validate all of the following (when multiple independent violations exist, any applicable non-leaking `4xx` Problem MAY be returned per Core §10.2):

1. **Schema & types:** Unknown keys, invalid types, or out-of-range values -> `400 invalid-request` (HTTP/JSON envelope) or `422 invalid-spec`. In particular, `deadLetterQueue: null` MUST be rejected with `422 invalid-spec` (omit the key to remove a DLQ).
2. **No self-DLQ:** `deadLetterQueue.resourceUid === queue.resourceUid` MUST be rejected with `422 invalid-spec`.
3. **Reference validity & authz:** `queue`, `worker`, and optional `deadLetterQueue` MUST exist in the same Host & Principal namespace, be live and confirmed (`confirmed !== null`, `phase !== "deleting"`), match their exact canonical `1.0.0/` Form URL (or a future `1.x` Form URL whose own specification explicitly declares backward-compatible additive succession to `1.0.0/`, provided the Host explicitly implements **both** canonical Form URLs; exact Form URL is pinned at acceptance without silent upgrade), and authorize caller read/reference/attach permissions. Reject missing/deleted/unreadable with `422 reference-not-found`, insufficient attach/modify permission with `403 forbidden`, Form URL mismatch with `422 invalid-spec`, and `confirmed: null` or `deleting` with `409 dependency-conflict`. Never re-resolve by name or "latest".
4. **Single consumer per queue / multiple queues per Worker:**
   - Each `AtLeastOnceQueue` UID MAY have at most **1** undeleted `QueueConsumer` across all live phases (`pending`, `idle`, `error`, `deleting`, including accepted `CREATE` Operations) — **except** an unestablished `error` Resource whose initial `CREATE` and all subsequent recovery `PUT`s terminally failed with `effect: "none"`, `confirmed === null`, no non-terminal Operation, and proven zero external attachment/custody/delivery. Reject a second consumer with `409 dependency-conflict`. Recovery `PUT` on an excluded unestablished `error` Resource MUST re-validate single-consumer exclusivity, DLQ acyclicity, and active Deployment validity before side effects.
   - One `ModuleWorker` UID MAY consume multiple distinct queues through separate `QueueConsumer` Resources.
5. **No multi-hop DLQ cycles:** Across all undeleted `QueueConsumer` Resources (including pending `CREATE`/`PUT` targets, excluding the unestablished zero-effect `error` exception above), directed edges `queue -> deadLetterQueue` MUST NOT form any cycle of length `>= 2`. Reject cycles with `409 dependency-conflict` (prevents infinite loops since DLQ resets `attempts` to `1`).
6. **Active Deployment & `queue` handler:** Target `worker` MUST have an active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) (or matching successor) whose every weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) declares and exports a `queue` handler. Missing active Deployment or missing handler -> `409 dependency-conflict`. Concurrent Deployment mutation/deletion -> `409 resource-busy` (avoid mutual deadlock).

## 3. Private Inputs {#private-inputs}

This Form has no `privateInputs`. The Host MUST advertise `FormSupport.privateInputs: false` regardless of `Discovery.privateInputs`.

Clients MUST omit `privateInputs`. If present, reject non-object `privateInputs` or non-string member values with `400 invalid-request`, and any string map (including `{}`) with `422 invalid-spec` before side effects (Core §8, §10.2).

## 4. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object containing only confirmed booleans (omit unconfirmed fields; MUST NOT fabricate `false` on transient failure or timeout; use `false` only on authoritative absence/detachment):

| Field | Type | Meaning |
| --- | --- | --- |
| `queueExists` | Optional `boolean` | `true` if `queue` confirmed present; `false` on authoritative absence. |
| `workerExists` | Optional `boolean` | `true` if `worker` confirmed present; `false` on authoritative absence. |
| `consumerAttached` | Optional `boolean` | `true` if attachment confirmed active; `false` on authoritative detachment. |

Example (non-normative):

```json
{
  "queueExists": true,
  "workerExists": true,
  "consumerAttached": true
}
```

- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`; preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable` if unreachable; return HTTP `200` (not `404`) with `consumerAttached: false` (plus any authoritatively confirmed `queueExists`/`workerExists`) if authoritatively detached.

### Output {#output}

`output` is always `{}`. This Form defines no separate readiness state; CRUD success does not guarantee handler success or an empty queue.

## 5. Lifecycle, Recovery & Errors {#lifecycle}

- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Passes all §2 checks, then creates and activates the attachment.
- **READ (`GET {root}/resources/{uid}`):** Read-only; MUST NOT trigger message delivery or configuration repair.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement. Reject changes to immutable `queue` or `worker` with `422 invalid-spec`. Omitting `deadLetterQueue` clears the DLQ. Validate all §2 rules before applying mutable fields.
  - **Safe no-op `PUT` (`204 No Content`):** If `phase: "idle"`, `confirmed !== null`, `spec` matches `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without a new `generation` or `Operation` (replayed as `204` on idempotent retry). Use `force: true` for explicit reconciliation/drift repair; recovery `PUT` from `phase: "error"` or `confirmed: null` creates a new `generation` and `Operation`.
  - **In-flight batch generation boundary:** Batches already claimed under an earlier configuration generation MUST finish settlement, retry, and DLQ evaluation under their claim-time snapshot (or the Host drains/retires old custody before activating the new generation). MUST NOT mix old and new rules on a single in-flight batch.
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):** Detaches only this consumer. MUST NOT delete `queue`, `worker`, or `deadLetterQueue`, and MUST NOT move unsettled messages to another queue. Complete if authoritatively detached; new `DELETE` on deleted Resource -> `404 not-found`.
  - **Unsettled message protection & stop boundary:** MUST NOT silently ACK unsettled messages on detachment. Close new batch claims, then prove for every in-flight handler either **(a)** execution finished and settled, or **(b)** on crash/eviction/lost completion, the batch's bounded execution lease expired AND its fencing token plus all Binding/settlement capabilities were synchronously revoked so the old execution can commit zero observable side effects or settlements. Return all unsettled messages to redelivery (or DLQ/discard if `attempts === 1 + maxRetries` per §7.3) BEFORE marking DELETE `succeeded`. Maintain `pending`/`partial` or `pending`/`reconciling: true`/`unknown` until proven.

### Recovery, Concurrency & Error Codes {#recovery}

- **Concurrency:** While a non-terminal Operation is `pending`, reject new `PUT`, `DELETE`, and `GET ?refresh=true` with `409 resource-busy` (except exact idempotent replays).
- **Lost responses:** Replay within `Discovery.limits.replayWindowSeconds` (Core §7); afterward reconcile via `GET` before acting; never blindly create another consumer.
- **Control- & data-plane persistence:** Persist UID, Operation ID, generation, and backend ownership before side effects and reconcile across restarts. Operation transitions follow Core 3-state (`pending`/`succeeded`/`failed`), `reconciling`, and `effect` (`none` only when zero side effects proven; `partial` for confirmed partial state; `unknown` while uncertain; terminal `failed`/`unknown` only after permanently stopping/fencing all attempts, including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients repair/clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`.
- **Durable settlement:** Unsettled messages MUST remain deliverable until durable ACK; restore settlement state across Host restarts and never assume ACK from crash or timeout.

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `execution_failed` or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Single-consumer exclusivity violation, missing/deleting target, or missing active Deployment confirmed post-acceptance. |
| `handler_mismatch` | Any weighted `WorkerVersion` in target Worker's active Deployment lacks a `queue` handler. |
| `dlq_cycle` | Dead-letter reference graph forms a cycle. |
| `retirement_failed` | Could not confirm safe stop boundary or custody retirement for in-flight batches on delete or generation switch. |
| `backend_unavailable` | Queue or runtime backend outage prevented creating, updating, reconciling, or detaching. |
| `cleanup_failed` | Failed to finish detaching consumer state on delete or failure cleanup. |

## 6. Ownership, References & Exit Grace {#ownership}

This Resource owns only the `QueueConsumer` attachment. `queue`, `worker`, and `deadLetterQueue` are pinned by UID and exact Form URL in the same Host and Principal namespace (never rebound after rename or delete/recreate; references do not grant access).

### Deletion & Mutation Guards

While this `QueueConsumer` is undeleted (all live phases including accepted `CREATE`), the Host MUST reject the following before side effects with **`409 dependency-conflict`** (item 4 excludes the unestablished zero-effect `error` exception in §2):

1. `DELETE` of referenced `queue`.
2. `DELETE` of referenced `deadLetterQueue` (when configured).
3. `DELETE` of referenced `worker`.
4. `DELETE` of target `worker`'s active `WorkerDeployment`, or updating its weights to include any `WorkerVersion` lacking a `queue` handler (serialize concurrent Deployment mutations with `409 resource-busy` without mutual deadlock).

Deleting this `QueueConsumer` detaches only the consumer and MUST NOT cascade-delete any queue, Worker, or messages.

### Data Access & Exit Grace

This Form owns no user data (messages belong to [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/)). During Settlement Exit Grace pause, the Host MAY pause new batch claims and deliveries without silently ACKing/discarding messages or deleting references, and MUST keep `GET` (`?refresh=true`), billing switch, and free explicit `DELETE` available without requiring `PUT` (Authoring Contracts §2.7). Re-enabling billing resumes delivery.

## 7. Delivery Model, Batch Settlement & DLQ {#interface}

### 7.1 Batch Delivery {#runtime}

The Host invokes the `queue(batch, env, ctx)` handler of a `WorkerVersion` selected by the target Worker's active Deployment ([ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime)):

- Each batch contains `1..maxBatchSize` (max `100`) ordered messages.
- Each message has: opaque `id` (`1..256` chars), non-negative integer `timestampMillis` (UTC Unix ms), raw `body: Uint8Array` (`0..127,000` bytes, copied without implicit string/JSON conversion), and integer `attempts` starting at `1`.
- The batch carries `batchId` (`1..256` chars) and `queue` (the Queue Resource's exact `name`, `1..128` chars).
- Delivery is **at-least-once** and **unordered**; external handler side effects MUST be idempotent.

### 7.2 Settlement Methods & Error Boundaries

Settlement methods are bound to the delivered `batch` object (no `batchId` parameter; never exposed on the producer `env` Binding).

| Method | Arguments | Resolves | Rejected `Error.name` |
| --- | --- | --- | --- |
| `batch.acknowledge(messageId)` | `messageId: string` (`1..256` chars) | `Promise<undefined>` | `unknown_batch`, `unknown_message`, `already_settled`, `backend_unavailable` |
| `batch.retry(messageId, delaySeconds?)` | `messageId`; optional int `0..43200` (default `retryDelaySeconds`) | `Promise<undefined>` | `unknown_batch`, `unknown_message`, `already_settled`, `backend_unavailable` |
| `batch.acknowledgeAll()` | None | `Promise<undefined>` | `unknown_batch`, `backend_unavailable` |
| `batch.retryAll(delaySeconds?)` | Optional int `0..43200` (default `retryDelaySeconds`) | `Promise<undefined>` | `unknown_batch`, `backend_unavailable` |

- **`TypeError` rejections:** Non-string `messageId`, `delaySeconds` defined and not a finite integer in `0..43,200`, or extra positional arguments (no settlement executed).
- **Named `Error` semantics:** `unknown_batch` (unknown batch or expired lease), `unknown_message` (`messageId` not in batch), `already_settled` (per-message settlement is irreversible), `backend_unavailable` (unable to durably commit settlement).
- **Idempotent `*All()`:** `acknowledgeAll()` and `retryAll()` act ONLY on remaining unsettled messages without flipping already-settled outcomes. When 0 unsettled messages remain and the batch lease is still valid, they MUST resolve to `undefined` (never reject with `already_settled`).
- **Handler completion & lease expiry:**
  - Clean return/resolve: Host acknowledges all remaining unsettled messages.
  - Sync throw or rejected Promise: Host preserves explicit settlements and retries all remaining unsettled messages after `retryDelaySeconds`.
  - Crash/eviction without completion: once the bounded execution lease expires AND the batch fencing token plus all Binding/settlement capabilities are revoked, the Host MAY retry remaining unsettled messages (or apply §7.3 at the retry limit).

### 7.3 Retry Exhaustion & Dead-Letter Queue Forwarding

Max deliveries per message is `1 + maxRetries`. When attempt `attempts === 1 + maxRetries` is retried (via explicit `retry`/`retryAll`, handler failure, or lease expiry):

- If `deadLetterQueue` is omitted: discard the message.
- If `deadLetterQueue` is configured: forward the message's raw `body` bytes to `deadLetterQueue` as a new message with a new `messageId`, new `timestampMillis`, and `attempts = 1` (no portable correlation metadata is defined).
- **No silent double-loss on crash:** If a Host crash or stop interrupts DLQ forwarding for an exhausted message, the Host MUST NOT silently lose the message from both the source queue and `deadLetterQueue`. On recovery, duplicate DLQ enqueue or source-queue redelivery MAY occur per at-least-once semantics, but silent loss from both is strictly forbidden.

## 8. Compatibility & Non-Warranty {#compatibility}

`spec`, reference objects, `observed`, `output`, and JS interface options/arguments are closed schemas; unknown fields or arguments MUST be rejected. Semantic changes require a new Form URL.

`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/` is completely independent from `https://edge.forms.takoform.com/forms/QueueConsumer/0.3.0/` (no aliasing, redirects, reinterpretation, or auto-migration). Publication guarantees neither Host/Provider support nor capacity, latency, availability, pricing, or application uptime.
