---
title: Edge Forms 1.0.0 & Edge Meters 1.0.0 Guide
description: Task-oriented guide to all 19 Edge Forms 1.0.0 and 23 Edge Meters 1.0.0 for Takoform v1 (takoform.com/v1).
---

# Edge Forms 1.0.0 & Edge Meters 1.0.0 Guide

Edge Forms define portable resource contracts for JavaScript edge applications:
compute, persistent storage, event delivery, stateful coordination, and
containers. Each resource kind has an immutable HTTPS URL that fixes its
inputs, runtime interfaces, update rules, deletion guards, and recovery model.

Published by **Takos Inc.** ([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)).
Shared HTTP transport is defined by [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)
(`takoform.com/v1`), optional billing and metering by [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement),
and contract conventions by [Authoring Contracts](https://takoform.com/spec/v1/authoring).

## 19 Edge Forms 1.0.0 by Task {#edge-forms}

Every current Edge Form `1.0.0` targets `takoform.com/v1` and is identified by
its exact URL including the trailing slash (`https://edge.forms.takoform.com/forms/<Kind>/1.0.0/`).

### Workers & Ingress {#worker-forms}

- **Application identity:** [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/) defines a Worker's persistent identity and handler ABI.
- **Code & static files:** [WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/) and [StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/) validate and retain immutable manifests and file bytes.
- **Immutable runtime snapshot:** [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) seals bundle, handlers, public vars, `privateInputs` secrets, typed bindings (KV, ObjectBucket, SQLite, Queue, Actor, Workflow, Service, Container), and static asset routing rules.
- **Traffic allocation:** [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) atomically assigns traffic weights (summing to 10000 basis points) across `WorkerVersion 1.0.0` snapshots.
- **Public HTTPS exposure:** [WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/) attaches a Host-assigned HTTPS origin; [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/) attaches a user-controlled DNS hostname.

### Persistent Storage {#storage-forms}

- **Key-value store:** [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/) is an eventually consistent opaque byte key-value namespace.
- **Object storage:** [ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/) provides strong read-after-write consistency and supports unknown-length `ReadableStream<Uint8Array>` uploads (`put` / `uploadPart`) and multipart transfers.
- **Embedded SQLite:** [SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/) provides serializable SQLite transactions; [SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/) retains immutable ordered SQL files; [SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/) applies unapplied migrations (supporting `PRAGMA defer_foreign_keys` and read-only schema introspection).

### Events, State, Scheduling & Containers {#event-and-compute-forms}

- **Async messaging:** [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/) buffers unordered at-least-once messages; [QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/) delivers batches to a Worker's `queue` handler.
- **Scheduled execution:** [WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/) invokes a Worker's `scheduled` handler on a 5-field UTC cron schedule.
- **Stateful actors:** [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/) defines a single-writer actor ID space with private SQLite storage, alarms, and Host-managed WebSockets (including Hibernation).
- **Durable workflows:** [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/) runs checkpointed, replayable multi-step workflows with durable timers and event waits.
- **Private Worker containers:** [Container 1.0.0](/forms/Container/1.0.0/) runs a digest-pinned `linux/amd64` OCI image as a private HTTP service bound to a Worker via `containerBindings`.
- **Standalone HTTP container services:** [ContainerService 1.0.0](/forms/ContainerService/1.0.0/) runs a digest-pinned OCI image as an independent, scale-to-zero HTTP service with configurable ingress, egress, concurrency, CPU/memory, and write-only secrets.

### Queue vs. Actor vs. Workflow {#queue-actor-workflow}

- **Queue:** Buffer independent jobs for at-least-once background consumers.
- **Actor:** Serialize calls and store private SQLite state per logical ID (such as a room or session).
- **Workflow:** Checkpoint and replay a long-running multi-step execution across sleeps and external events.

## 23 Edge Meters 1.0.0 (Settlement Profile) {#edge-meters}

The [Edge Meters 1.0.0 catalog](/meters/1.0.0/) defines 23 neutral usage meters
for the [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement).

Each meter `ExactUrl` has **no trailing slash** (`https://edge.forms.takoform.com/meters/<slug>/1.0.0`),
reports non-negative integers over UTC-aligned 60-second intervals (partitioned
at `/billing` switches and `stoppedAt`), and defines measurement semantics only
(currency, unit prices, tax, and free tiers belong to each Host's `Offering`).

### Worker & Ingress (3) {#meters-worker}

| Meter | Unit | Scope |
| --- | --- | --- |
| [worker-requests 1.0.0](/meters/worker-requests/1.0.0) | `request` | `ModuleWorker` `fetch`, `scheduled`, `queue`, and `serviceBindings` invocations |
| [worker-cpu-ms 1.0.0](/meters/worker-cpu-ms/1.0.0) | `cpu-ms` | Active CPU time consumed by `ModuleWorker` (excluding I/O wait) |
| [egress-bytes 1.0.0](/meters/egress-bytes/1.0.0) | `byte` | Outbound response and egress payload bytes to public networks |

### Persistent Storage (11) {#meters-storage}

| Meter | Unit | Scope |
| --- | --- | --- |
| [kv-reads 1.0.0](/meters/kv-reads/1.0.0) | `read` | `EdgeKVNamespace` `get` calls (including misses) |
| [kv-writes 1.0.0](/meters/kv-writes/1.0.0) | `write` | `EdgeKVNamespace` `put` calls |
| [kv-deletes 1.0.0](/meters/kv-deletes/1.0.0) | `delete` | `EdgeKVNamespace` `delete` calls |
| [kv-lists 1.0.0](/meters/kv-lists/1.0.0) | `list` | `EdgeKVNamespace` `list` calls |
| [kv-storage-byte-seconds 1.0.0](/meters/kv-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated stored KV key + value bytes |
| [bucket-class-a-ops 1.0.0](/meters/bucket-class-a-ops/1.0.0) | `operation` | `ObjectBucket` mutating and list ops (`put`, multipart, `list`, `delete`) |
| [bucket-class-b-ops 1.0.0](/meters/bucket-class-b-ops/1.0.0) | `operation` | `ObjectBucket` read and metadata ops (`get`, `head`) |
| [bucket-storage-byte-seconds 1.0.0](/meters/bucket-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated committed `ObjectBucket` object bytes |
| [sqlite-rows-read 1.0.0](/meters/sqlite-rows-read/1.0.0) | `row` | Rows scanned/read in `SQLiteDatabase` |
| [sqlite-rows-written 1.0.0](/meters/sqlite-rows-written/1.0.0) | `row` | Rows inserted/updated/deleted in `SQLiteDatabase` |
| [sqlite-storage-byte-seconds 1.0.0](/meters/sqlite-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated persistent `SQLiteDatabase` page bytes |

### Events, Actors, Workflows & Containers (9) {#meters-events}

| Meter | Unit | Scope |
| --- | --- | --- |
| [queue-operations 1.0.0](/meters/queue-operations/1.0.0) | `operation` | `AtLeastOnceQueue` / `QueueConsumer` sends, deliveries, ack/retry, and DLQ moves |
| [actor-requests 1.0.0](/meters/actor-requests/1.0.0) | `request` | `ActorNamespace` HTTP `fetch`, WebSocket events/frames, and `alarm` triggers |
| [actor-duration-ms 1.0.0](/meters/actor-duration-ms/1.0.0) | `ms` | Active wall-clock processing duration of Actor instances |
| [actor-storage-byte-seconds 1.0.0](/meters/actor-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated `ActorNamespace` persistent storage bytes |
| [workflow-steps 1.0.0](/meters/workflow-steps/1.0.0) | `step` | `DurableWorkflow` instance starts and checkpointed steps |
| [container-vcpu-ms 1.0.0](/meters/container-vcpu-ms/1.0.0) | `vcpu-ms` | Allocated/consumed `Container` vCPU time (`1000` = `1 vCPU-second`) |
| [container-memory-mib-seconds 1.0.0](/meters/container-memory-mib-seconds/1.0.0) | `mib-second` | Time-integrated allocated `Container` memory (`1024` = `1 GiB-second`) |
| [container-egress-bytes 1.0.0](/meters/container-egress-bytes/1.0.0) | `byte` | Outbound bytes from `Container` to external networks |
| [container-image-storage-byte-seconds 1.0.0](/meters/container-image-storage-byte-seconds/1.0.0) | `byte-second` | Time-integrated retained `Container` OCI image bytes |

## Where to Go Next {#getting-started}

1. **OpenTofu / Terraform:** Read [Use with OpenTofu / Terraform](/v2/providers/) for `takos-inc/edge` (`v1.1.0`) and `takos-inc/takoform` (`v1.0.1`).
2. **Direct HTTP:** Read [Use a Takoform v1 Host](/v2/use-host/) for `GET /.well-known/takoform` discovery, `GET {baseUrl}/forms`, CRUD, and Settlement.
3. **Normative specs:** Inspect the individual Form and Meter pages (canonical English, anchored by SHA-256 in `spec/forms.freeze.json`), then verify exact URL support on your target Host.
4. **Legacy assets:** Read [Migration & Historical Specs](/v2/migration/) if upgrading from `0.x` (legacy Host API v2) or Host API v1 packages.

## Specification Status {#spec-status}

Each `1.0.0` Form and Meter specification is authored in English and frozen by
exact URL and SHA-256 digest. Each Form and Meter versions independently; there
is no synchronized aggregate Edge release version.
