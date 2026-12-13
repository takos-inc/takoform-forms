---
title: Edge Meters 1.0.0
description: Neutral canonical Meter ExactUrls measuring Edge Forms 1.0.0 resource usage for Takoform v1 Settlement Profile.
hostApi: takoform.com/v1
---

# Edge Meters 1.0.0

## 1. Scope, Status & License {#conformance}

This specification defines the canonical Meter `ExactUrl` catalog for measuring physical and logical compute, storage, network, and messaging usage of Edge Forms `1.0.0` under [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement) and [Takoform v1 Authoring Contracts §4](https://takoform.com/spec/v1/authoring#4-authoring-meters).

- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider availability.
- **Neutrality:** This specification defines only *what* is measured and *how* as non-negative integers. Currency, unit price, billing precision, tax, free tiers, and payment rails are defined solely by each Host's `Offering`.
- **Normative Language:** `MUST`, `MUST NOT`, and `MAY` are normative (RFC 2119).

## 2. Aggregation Window & Boundary Splitting {#aggregation}

Every Meter `ExactUrl` in this catalog MUST follow these aggregation and boundary-splitting rules:

1. **Non-negative integer quantity:** Each `UsageRecord.quantity` MUST be a base-10 non-negative integer string matching `^(0|[1-9][0-9]{0,17})$` (no leading zeros, negatives, or decimals; max 18 digits) per [Takoform v1 Settlement Profile §6](https://takoform.com/spec/v1/settlement#6-usage-ledger).
2. **Fixed 60-second UTC-aligned windows:** Standard aggregation windows `[periodStart, periodEnd)` are fixed **60-second** (`60s`) half-open intervals aligned to UTC minute boundaries (`:00Z`, e.g., `2026-12-04T00:00:00Z` to `2026-12-04T00:01:00Z`). Windows for the same `(Resource UID, Meter URL)` MUST NOT overlap, and splitting a window MUST NOT change total `quantity`. Monetary rounding applies per active window per [Takoform v1 Settlement Profile §2](https://takoform.com/spec/v1/settlement#2-money-tax-and-rounding).
3. **Splitting at `/billing` switch and `stoppedAt` boundaries:** When a `POST {root}/resources/{uid}/billing` Allowance/Offering switch, `Allowance.stoppedAt`, or `DELETE` cutoff falls inside a 60-second window, the Host MUST split that window into contiguous non-overlapping sub-windows (e.g., `[periodStart, boundary)` and `[boundary, periodEnd)`):
   - **Event-count meters** (requests, operations, rows, steps, CPU ms, egress bytes): attribute the exact non-negative integer count of events occurring or completing within each sub-window.
   - **Time-integrated meters** (`*-byte-seconds`, `*-mib-seconds`, `*-duration-ms`): either attribute directly measured sub-window integrals (`ceil(measured size * sub-window seconds)` or exact sampled integral), or allocate a single continuous measurement `Q > 0` proportionally by duration using floor division and distribute the remainder `+1` unit at a time to active sub-windows (earliest or largest share with non-zero active duration) so the sum equals `Q` and no active sub-window rounds down to `0`.
4. **Deduplication & post-stop cutoff:** Retries or reconciliation for the same `(Resource UID, Meter URL, periodStart, periodEnd)` MUST NOT double-count `quantity`. Intervals strictly after `Allowance.stoppedAt` or the earliest accepted `DELETE` of the Resource MUST NOT be attributed to that Allowance.

## 3. Canonical Edge Meter `ExactUrl` Catalog (1.0.0) {#meters}

All identifiers are exact-match `ExactUrl` strings with **no trailing slash**. Hosts only need to implement the Meters referenced in their Offering `components[].meter` (`kind: "metered"`).

### 3.1 Worker Execution & Ingress (`ModuleWorker` / `WorkerDeployment` / `WorkerEndpoint` / `WorkerCustomDomain` / `WorkerCronTrigger`)

| Canonical Meter `ExactUrl` | Unit | Measurement Definition |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/worker-requests/1.0.0` | `request` | Total accepted and executed HTTP `fetch` (including static assets), `scheduled`, `queue` batch, and `serviceBindings` invocations on the target `ModuleWorker`. |
| `https://edge.forms.takoform.com/meters/worker-cpu-ms/1.0.0` | `cpu-ms` | Actual CPU time consumed by the target `ModuleWorker` execution context, rounded up to whole milliseconds (excludes wall-clock wait and I/O blocking time). |
| `https://edge.forms.takoform.com/meters/egress-bytes/1.0.0` | `byte` | Total response or outbound payload bytes transmitted from the target Resource to external public networks. |

### 3.2 Persistent Storage (`EdgeKVNamespace` / `ObjectBucket` / `SQLiteDatabase`)

| Canonical Meter `ExactUrl` | Unit | Measurement Definition |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/kv-reads/1.0.0` | `read` | Total `get` calls against an `EdgeKVNamespace` Binding (including misses). |
| `https://edge.forms.takoform.com/meters/kv-writes/1.0.0` | `write` | Total `put` calls against an `EdgeKVNamespace` Binding. |
| `https://edge.forms.takoform.com/meters/kv-deletes/1.0.0` | `delete` | Total `delete` calls against an `EdgeKVNamespace` Binding. |
| `https://edge.forms.takoform.com/meters/kv-lists/1.0.0` | `list` | Total `list` calls against an `EdgeKVNamespace` Binding. |
| `https://edge.forms.takoform.com/meters/kv-storage-byte-seconds/1.0.0` | `byte-second` | Time integral of stored key and value bytes in an `EdgeKVNamespace` over the window (`ceil(average stored bytes * window seconds)`). |
| `https://edge.forms.takoform.com/meters/bucket-class-a-ops/1.0.0` | `operation` | Total mutating or listing `ObjectBucket` operations (`put`, `createMultipartUpload`, `uploadPart`, `completeMultipartUpload`, `abortMultipartUpload`, `list`, `delete`). |
| `https://edge.forms.takoform.com/meters/bucket-class-b-ops/1.0.0` | `operation` | Total read and metadata `ObjectBucket` operations (`get`, `head`). |
| `https://edge.forms.takoform.com/meters/bucket-storage-byte-seconds/1.0.0` | `byte-second` | Time integral of committed object bytes stored in an `ObjectBucket` over the window (`ceil(average stored bytes * window seconds)`). |
| `https://edge.forms.takoform.com/meters/sqlite-rows-read/1.0.0` | `row` | Total SQLite rows scanned or read across `query`, `execute`, `transaction`, and migration application on a `SQLiteDatabase`. |
| `https://edge.forms.takoform.com/meters/sqlite-rows-written/1.0.0` | `row` | Total SQLite rows inserted, updated, or deleted across `execute`, `transaction`, and migration application on a `SQLiteDatabase`. |
| `https://edge.forms.takoform.com/meters/sqlite-storage-byte-seconds/1.0.0` | `byte-second` | Time integral of persistent SQLite page bytes in a `SQLiteDatabase` over the window (`ceil(average stored bytes * window seconds)`). |

### 3.3 Events, Actors, Workflows & Containers (`AtLeastOnceQueue` / `QueueConsumer` / `ActorNamespace` / `DurableWorkflow` / `Container` / `ContainerService`)

| Canonical Meter `ExactUrl` | Unit | Measurement Definition |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/queue-operations/1.0.0` | `operation` | Total `AtLeastOnceQueue` / `QueueConsumer` operations: each message enqueued via `send` or `sendBatch`, each delivery attempt, each explicit `acknowledge` or `retry`, and each dead-letter transfer. |
| `https://edge.forms.takoform.com/meters/actor-requests/1.0.0` | `request` | Total HTTP `fetch`, WebSocket connection and frame delivery, and `alarm` invocations on an `ActorNamespace`. |
| `https://edge.forms.takoform.com/meters/actor-duration-ms/1.0.0` | `ms` | Wall-clock milliseconds during which Actor instances in an `ActorNamespace` actively process events or connections. |
| `https://edge.forms.takoform.com/meters/actor-storage-byte-seconds/1.0.0` | `byte-second` | Time integral of persistent storage bytes in an `ActorNamespace` over the window (`ceil(average stored bytes * window seconds)`). |
| `https://edge.forms.takoform.com/meters/workflow-steps/1.0.0` | `step` | Total instance launches and durably checkpointed step executions (`step.do`, `step.sleep`, `step.waitForEvent`) on a `DurableWorkflow`. |
| `https://edge.forms.takoform.com/meters/container-vcpu-ms/1.0.0` | `vcpu-ms` | Allocated or consumed vCPU milliseconds for running `Container` instances (`1000` equals `1 vCPU-second`). |
| `https://edge.forms.takoform.com/meters/container-memory-mib-seconds/1.0.0` | `mib-second` | Product of allocated memory MiB and active seconds for running `Container` instances (`ceil(allocated MiB * active seconds)`; `1024` equals `1 GiB-second`). |
| `https://edge.forms.takoform.com/meters/container-egress-bytes/1.0.0` | `byte` | Total bytes transmitted to external networks by a `Container` (such as under `outboundInternet: true`). |
| `https://edge.forms.takoform.com/meters/container-image-storage-byte-seconds/1.0.0` | `byte-second` | Time integral of retained selected OCI image bytes (config plus layers) for a `Container` over the window (`ceil(retained bytes * window seconds)`). |

## 4. Versioning & Non-Warranty {#compatibility}

Each Meter `ExactUrl` is version-fixed; changing a measurement unit or standard aggregation semantics MUST publish a new version (e.g., `2.0.0`). Every Meter declared in a Host Offering MUST be measured and reported strictly according to this specification's unit, window, and boundary-splitting rules. Publication does not imply Host or Provider availability.
