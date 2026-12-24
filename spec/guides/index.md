---
title: Edge Forms 2.0.0 & Edge Meters 2.0.0 Guide
description: Task-oriented guide to all 11 Edge Forms 2.0.0, 9 Edge Meters 2.0.0, and deprecated Edge Forms 1.0.0 archives for Takoform v1 (takoform.com/v1).
---

# Edge Forms 2.0.0 & Edge Meters 2.0.0 Guide

Edge Forms define portable resource contracts for JavaScript edge applications: compute, persistent storage, event delivery, stateful coordination, and containers. Each resource kind has an immutable HTTPS URL that fixes its inputs, runtime interfaces, update rules, deletion guards, and recovery model.

Published by Takos Inc. ([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)). Shared HTTP transport is defined by [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) (`takoform.com/v1`), optional billing and metering by [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement), and contract conventions by [Authoring Contracts](https://takoform.com/spec/v1/authoring).

## 11 Edge Forms 2.0.0 by Task (Current) {#edge-forms-v2}

Every Edge Form `2.0.0` targets `takoform.com/v1`, inherits [Edge Forms 2.0.0 Common Contract](/v2/common-v2/), and is identified by its exact URL including the trailing slash (`https://edge.forms.takoform.com/forms/<Kind>/2.0.0/`).

### Workers and Ingress {#worker-forms-v2}

- Single Worker and static site resource: [Worker 2.0.0](/forms/Worker/2.0.0/) owns code and/or static assets, `compatibilityDate`, `compatibilityFlags`, `vars`, `privateInputs` secrets, typed bindings (`sqlite`, `kv`, `buckets`, `queues`, `actors`, `actorClients`, `services`), atomic blue/green updates, and a Host-assigned HTTPS endpoint.
- Custom hostname and TLS: [CustomDomain 2.0.0](/forms/CustomDomain/2.0.0/) attaches a user-controlled HTTPS hostname and certificate lifecycle to a live `Worker` or public `Container`.

### Persistent Storage {#storage-forms-v2}

- Embedded SQLite: [SQLiteDatabase 2.0.0](/forms/SQLiteDatabase/2.0.0/) exposes a portable `D1Database` subset with SQLite 3.45+, FTS5, JSON1, foreign keys, and atomic `batch()` transactions; [SQLiteMigration 2.0.0](/forms/SQLiteMigration/2.0.0/) owns the ordered forward-only migration ledger and control-plane execution.
- Key-value store: [KVNamespace 2.0.0](/forms/KVNamespace/2.0.0/) exposes `@cloudflare/workers-types` `KVNamespace` with eventual consistency, TTL expiration, and JSON metadata.
- Object storage: [ObjectBucket 2.0.0](/forms/ObjectBucket/2.0.0/) exposes a strongly consistent portable `R2Bucket` subset with `httpMetadata`, `customMetadata`, `onlyIf` conditional writes/reads, range reads, and bulk delete.

### Events, State, Scheduling, and Containers {#event-and-compute-forms-v2}

- Async messaging: [Queue 2.0.0](/forms/Queue/2.0.0/) exposes `@cloudflare/workers-types` `Queue` producer methods (`send`, `sendBatch`); [QueueConsumer 2.0.0](/forms/QueueConsumer/2.0.0/) delivers `MessageBatch` batches with per-message `ack()`/`retry()` and dead-letter routing.
- Scheduled execution: [CronTrigger 2.0.0](/forms/CronTrigger/2.0.0/) invokes a Worker's `scheduled(controller, env, ctx)` handler on a 5-field UTC cron schedule.
- Stateful actors: [ActorNamespace 2.0.0](/forms/ActorNamespace/2.0.0/) exposes `DurableObjectNamespace` and SQLite/KV-backed `DurableObjectState` with `transaction()`, `transactionSync()`, alarms, and WebSocket Hibernation.
- OCI containers: [Container 2.0.0](/forms/Container/2.0.0/) runs a digest-pinned Linux OCI HTTP workload with private `Fetcher` or public HTTPS exposure, strict metadata and egress isolation, health-gated rollouts, and bounded `SIGTERM` drain.

## 9 Edge Meters 2.0.0 (Current Settlement Profile) {#edge-meters-v2}

The [Edge Meters 2.0.0 catalog](/meters/2.0.0/) defines nine neutral usage meters for the [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement). Each meter `ExactUrl` has no trailing slash (`https://edge.forms.takoform.com/meters/<slug>/2.0.0`), reports non-negative integers over UTC-aligned 1-hour intervals, and defines measurement only.

| Meter | Unit | Scope |
| --- | --- | --- |
| [edge-requests 2.0.0](/meters/edge-requests/2.0.0) | `request` | `Worker`, `QueueConsumer` (per delivered message), `CronTrigger`, and `ActorNamespace` turns |
| [compute-cpu-ms 2.0.0](/meters/compute-cpu-ms/2.0.0) | `cpu-ms` | Active CPU milliseconds for `Worker`, `ActorNamespace`, and `Container` |
| [container-milli-vcpu-seconds 2.0.0](/meters/container-milli-vcpu-seconds/2.0.0) | `milli-vcpu-second` | Allocated `Container` milli-vCPU-seconds (`1000` = `1` vCPU-second) |
| [container-memory-mib-seconds 2.0.0](/meters/container-memory-mib-seconds/2.0.0) | `mib-second` | Allocated `Container` memory duration (`activeMillis * realizedMemoryMb / 1000`) |
| [actor-active-mib-seconds 2.0.0](/meters/actor-active-mib-seconds/2.0.0) | `mib-second` | Active non-hibernated `ActorNamespace` wall-clock memory duration |
| [storage-byte-seconds 2.0.0](/meters/storage-byte-seconds/2.0.0) | `byte-second` | Time-integrated persisted bytes across `SQLiteDatabase`, `KVNamespace`, `ObjectBucket`, `ActorNamespace`, and `Container` images/rootfs |
| [storage-reads 2.0.0](/meters/storage-reads/2.0.0) | `read` | Read units across `SQLiteDatabase`/`SQLiteMigration` (rows read), `KVNamespace` (4 KiB units), `ObjectBucket` (`head`/`get`), `QueueConsumer` (64 KiB delivered messages), and `ActorNamespace` |
| [storage-writes 2.0.0](/meters/storage-writes/2.0.0) | `write` | Mutating and list units across `SQLiteDatabase` (rows written), `SQLiteMigration` (newly applied statements), `KVNamespace` (4 KiB `put`/`list`, `delete`), `ObjectBucket` (`put`/`delete`/`list`), `Queue`/`QueueConsumer` (64 KiB units), and `ActorNamespace` |
| [egress-bytes 2.0.0](/meters/egress-bytes/2.0.0) | `byte` | Outbound payload bytes leaving the Host boundary for `Worker`, `ObjectBucket`, and `Container` |

## Deprecated: 19 Edge Forms 1.0.0 & 23 Edge Meters 1.0.0 {#edge-forms}

Edge Forms `1.0.0` and Edge Meters `1.0.0` are deprecated for new deployments and superseded by `2.0.0`. Their frozen canonical English specifications remain unchanged at their original URLs for existing deployments. See [Migration & Historical Specs](/v2/migration/) for the `1.0.0` to `2.0.0` mapping.

### Deprecated Edge Forms 1.0.0 (19) {#worker-forms}

- Workers and Ingress: [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/), [WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/), [StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/), [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/), [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/), [WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/), [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/).
- Persistent Storage: [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/), [ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/), [SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/), [SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/), [SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/).
- Events, State, Scheduling, and Containers: [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/), [QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/), [WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/), [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/), [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/), [Container 1.0.0](/forms/Container/1.0.0/), [ContainerService 1.0.0](/forms/ContainerService/1.0.0/).

### Deprecated Edge Meters 1.0.0 (23) {#edge-meters}

Frozen catalog: [Edge Meters 1.0.0](/meters/1.0.0/).

| Meter | Unit | Scope |
| --- | --- | --- |
| [worker-requests 1.0.0](/meters/worker-requests/1.0.0) | `request` | `ModuleWorker` invocations |
| [worker-cpu-ms 1.0.0](/meters/worker-cpu-ms/1.0.0) | `cpu-ms` | Active CPU time consumed by `ModuleWorker` |
| [egress-bytes 1.0.0](/meters/egress-bytes/1.0.0) | `byte` | Outbound response and egress payload bytes |
| [kv-reads 1.0.0](/meters/kv-reads/1.0.0) | `read` | `EdgeKVNamespace` `get` calls |
| [kv-writes 1.0.0](/meters/kv-writes/1.0.0) | `write` | `EdgeKVNamespace` `put` calls |
| [kv-deletes 1.0.0](/meters/kv-deletes/1.0.0) | `delete` | `EdgeKVNamespace` `delete` calls |
| [kv-lists 1.0.0](/meters/kv-lists/1.0.0) | `list` | `EdgeKVNamespace` `list` calls |
| [kv-storage-byte-seconds 1.0.0](/meters/kv-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated stored KV bytes |
| [bucket-class-a-ops 1.0.0](/meters/bucket-class-a-ops/1.0.0) | `operation` | `ObjectBucket` mutating and list ops |
| [bucket-class-b-ops 1.0.0](/meters/bucket-class-b-ops/1.0.0) | `operation` | `ObjectBucket` read and metadata ops |
| [bucket-storage-byte-seconds 1.0.0](/meters/bucket-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated committed `ObjectBucket` bytes |
| [sqlite-rows-read 1.0.0](/meters/sqlite-rows-read/1.0.0) | `row` | Rows scanned/read in `SQLiteDatabase` |
| [sqlite-rows-written 1.0.0](/meters/sqlite-rows-written/1.0.0) | `row` | Rows modified in `SQLiteDatabase` |
| [sqlite-storage-byte-seconds 1.0.0](/meters/sqlite-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated persistent `SQLiteDatabase` bytes |
| [queue-operations 1.0.0](/meters/queue-operations/1.0.0) | `operation` | `AtLeastOnceQueue` / `QueueConsumer` operations |
| [actor-requests 1.0.0](/meters/actor-requests/1.0.0) | `request` | `ActorNamespace` HTTP, WebSocket, and alarm turns |
| [actor-duration-ms 1.0.0](/meters/actor-duration-ms/1.0.0) | `ms` | Active wall-clock duration of Actor instances |
| [actor-storage-byte-seconds 1.0.0](/meters/actor-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated `ActorNamespace` persistent storage bytes |
| [workflow-steps 1.0.0](/meters/workflow-steps/1.0.0) | `step` | `DurableWorkflow` starts and checkpointed steps |
| [container-vcpu-ms 1.0.0](/meters/container-vcpu-ms/1.0.0) | `vcpu-ms` | Allocated `Container` vCPU milliseconds |
| [container-memory-mib-seconds 1.0.0](/meters/container-memory-mib-seconds/1.0.0) | `mib-second` | Time-integrated allocated `Container` memory |
| [container-egress-bytes 1.0.0](/meters/container-egress-bytes/1.0.0) | `byte` | Outbound bytes from `Container` |
| [container-image-storage-byte-seconds 1.0.0](/meters/container-image-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated retained `Container` OCI image bytes |

## Where to Go Next {#getting-started}

1. Read [Edge Forms 2.0.0 Common Contract](/v2/common-v2/) for shared validation, artifact integrity, Exit Grace export, and Interfaces.
2. Read [Use with OpenTofu / Terraform](/v2/providers/) for `takos-inc/takoform` and `takos-inc/edge` usage.
3. Read [Use a Takoform v1 Host](/v2/use-host/) for `GET /.well-known/takoform` discovery, `GET {baseUrl}/forms`, CRUD, and Settlement.
4. Read [Migration & Historical Specs](/v2/migration/) when upgrading from deprecated `1.0.0`, historical `0.x`, or Host API v1 packages.

## Specification Status {#spec-status}

Edge Forms `2.0.0`, Edge Meters `2.0.0`, Edge Forms `1.0.0`, and Edge Meters `1.0.0` normative specifications are authored in plain English and frozen by exact URL and SHA-256 digest in `spec/forms.freeze.json`. Historical `0.x` specifications remain frozen in Japanese at their original URLs. Freezing or publishing a specification does not establish support, pricing, or availability on any Host or Provider. Each Form and Meter versions independently.
