---
title: Edge Meters 2.0.0
description: Nine neutral Takoform v1 Settlement Profile usage meters covering compute, actor memory, container compute, storage, reads/writes, and egress for Edge Forms 2.0.0.
hostApi: takoform.com/v1
---

# Edge Meters 2.0.0

Status: Stable (2.0.0), 2026-12-23. License: MIT.

This specification defines the nine normative Meters for Edge Forms `2.0.0` in accordance with [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement) and [Takoform v1 Authoring Contracts, Section 4](https://takoform.com/spec/v1/authoring#4-authoring-meters). These nine Meters replace the 23 micro-meters in [Edge Meters 1.0.0](/meters/1.0.0/). Splitting read and write operations and billing container and actor memory duration directly prevents cross-subsidies between asymmetric workloads while staying compact. A Meter defines only what a Host measures, never a currency, unit price, tax, or payment method.

## 1. Common Aggregation and Split Rules {#aggregation}

All nine Meters report non-negative decimal integer quantities (`0..999999999999999999`, matching `^(0|[1-9][0-9]{0,17})$` in `UsageRecord.quantity`) over fixed, non-overlapping UTC aggregation intervals `[periodStart, periodEnd)`:

1. Standard alignment: 1-hour UTC buckets aligned to `:00:00.000Z` (for example, `2026-12-22T14:00:00Z` to `2026-12-22T15:00:00Z`). Hosts MAY publish 15-minute or 1-minute sub-buckets only when aligned to exact UTC clock boundaries that partition 1-hour buckets without remainder.
2. Billing switch or stop boundaries: when a Settlement Profile price switch or stop cut partitions `[periodStart, periodEnd)` into `k >= 1` disjoint active sub-intervals of positive durations `partMs[0..k-1]` (excluding stopped or unbound `"free"` spans), event-count Meters (`edge-requests`, `storage-reads`, `storage-writes`, `egress-bytes`) MUST assign each event to the sub-interval containing its execution timestamp (`start <= ts < end`). Duration and storage-integral Meters (`compute-cpu-ms`, `container-milli-vcpu-seconds`, `container-memory-mib-seconds`, `actor-active-mib-seconds`, `storage-byte-seconds`) MUST split either by exact sub-interval readings or by exact Hamilton largest-remainder integer allocation over `totalMs = sum(partMs[0..k-1])`: compute `base[i] = floor(Q * partMs[i] / totalMs)` and `rem[i] = (Q * partMs[i]) mod totalMs` in exact integer arithmetic, let `R = Q - sum(base[i])`, and add `1` to the `R` active sub-intervals with the largest `rem[i]` (breaking ties by longest `partMs[i]`, then earliest chronological sub-interval). This allocation always yields non-negative integers summing strictly to `Q`, never produces negative remainders when `0 < Q < k`, and preserves non-zero active totals.
3. Deduplication and stop cutoff: retransmission or reconciliation of identical `(Resource UID, Meter URL, periodStart, periodEnd)` intervals MUST NOT double-count quantities, and intervals after `Allowance.stoppedAt` or accepted `DELETE` cutoff MUST NOT be attributed to that Allowance.

## 2. Normative Edge Meter `ExactUrl` Catalog (2.0.0) {#meters}

Every identifier below is an exact string without a trailing slash. A Host implements only the Meters referenced by `Offering.components[].meter` (`kind: "metered"`).

### 2.1 Compute, Container, and Actor Duration Meters

| Canonical Meter `ExactUrl` | Unit | Measurement Definition |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/edge-requests/2.0.0` | `request` (integer `>= 0`) | Applies to `Worker`, `QueueConsumer`, `CronTrigger`, and `ActorNamespace`. Each authorized HTTP request served by `Worker` (dynamic `fetch()`, static asset `200`/`304`, or `404-page` serving `404.html`), each `CronTrigger` firing, each individual message delivery attempt inside a `QueueConsumer` batch (a batch of `N` messages adds `N`), and each `ActorNamespace` HTTP, WebSocket-message, or alarm turn adds `1`. Bare `404` static misses (no `404.html` served), rejected unauthenticated requests, and Host-internal health probes MUST count `0`. |
| `https://edge.forms.takoform.com/meters/compute-cpu-ms/2.0.0` | `cpu-ms` (integer `>= 0`) | Applies to `Worker`, `ActorNamespace`, and `Container`. Counts active CPU milliseconds (`ceil(measuredCpuMicros / 1000)` per execution or sampling window) consumed by JS Worker turns, Actor turns, or Container cgroup CPU usage (`cpu.stat` `usage_usec`). Wall-clock wait time spent idle or awaiting network I/O MUST NOT be added. |
| `https://edge.forms.takoform.com/meters/container-milli-vcpu-seconds/2.0.0` | `milli-vcpu-second` (integer `>= 0`, `1000` = `1` vCPU-second) | Applies to `Container`. Allocated milli-vCPU-seconds computed as `ceil(sum_over_instances(activeMillis * round(realizedCpu * 1000)) / 1000)` from container process start until process exit (including graceful drain), using realized `observed.cpu`. Scaled-to-zero instances (`runningInstances === 0`) MUST count `0`. |
| `https://edge.forms.takoform.com/meters/container-memory-mib-seconds/2.0.0` | `mib-second` (integer `>= 0`) | Applies to `Container`. Allocated memory duration computed as `ceil(sum_over_instances(activeMillis * realizedMemoryMb) / 1000)` from container process start until process exit (including graceful drain), using realized `observed.memoryMb`. Scaled-to-zero instances (`runningInstances === 0`) MUST count `0`. |
| `https://edge.forms.takoform.com/meters/actor-active-mib-seconds/2.0.0` | `mib-second` (integer `>= 0`) | Applies to `ActorNamespace`. Active wall-clock memory duration computed as `ceil(sum_over_spans(activeMillis * realizedMemoryMb) / 1000)` over non-hibernated Actor active spans. Hibernated or evicted Actors MUST count `0`. |

### 2.2 Storage, Read/Write, and Egress Meters

| Canonical Meter `ExactUrl` | Unit | Measurement Definition |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/storage-byte-seconds/2.0.0` | `byte-second` (integer `>= 0`) | Applies to `SQLiteDatabase`, `KVNamespace`, `ObjectBucket`, `ActorNamespace`, and `Container` (retained OCI images and stopped root filesystems). Computes `ceil(averageStoredBytes * intervalSeconds)` over the fixed UTC bucket where `intervalSeconds = (periodEnd - periodStart) / 1000`, measuring persisted user bytes owned by the Resource (SQLite file bytes excluding post-checkpoint WAL slack, KV key+value+metadata UTF-8 bytes, ObjectBucket object+metadata bytes, ActorNamespace KV+SQLite bytes, or Container retained image/rootfs bytes). Deleted Resources count `0` after deletion succeeds. |
| `https://edge.forms.takoform.com/meters/storage-reads/2.0.0` | `read` (integer `>= 0`) | Applies to `SQLiteDatabase`, `SQLiteMigration`, `KVNamespace`, `ObjectBucket`, `QueueConsumer`, and `ActorNamespace`. Counts read operations scaled to the underlying storage unit: `SQLiteDatabase` and `SQLiteMigration` report `max(1, rowsRead)` per read statement (or `rowsRead` when accompanied by writes), `KVNamespace` reports `max(1, ceil(valueBytes / 4096))` per `get` or `getWithMetadata` call, `ObjectBucket` reports `1` per `head` or `get` call, `QueueConsumer` reports `max(1, ceil(messageBytes / 65536))` per delivered message attempt, and `ActorNamespace` reports read rows or `1` per `get` call. Read-only Exit Grace exports MAY be zero-rated by the Offering. |
| `https://edge.forms.takoform.com/meters/storage-writes/2.0.0` | `write` (integer `>= 0`) | Applies to `SQLiteDatabase`, `SQLiteMigration`, `KVNamespace`, `ObjectBucket`, `Queue`, `QueueConsumer`, and `ActorNamespace`. Counts mutating and list operations scaled to the underlying storage unit: `SQLiteDatabase` reports `rowsWritten` (minimum `1` per mutating or DDL statement), `SQLiteMigration` reports `max(1, statementsExecuted)` per newly applied migration (idempotent re-runs with zero newly applied migrations report `0`), `KVNamespace` reports `max(1, ceil((keyBytes + valueBytes + metadataBytes) / 4096))` per `put`, `1` per `delete`, and `max(1, ceil(returnedBytes / 4096))` per `list`, `ObjectBucket` reports `1` per `put`, `delete`, or `list`, `Queue` and `QueueConsumer` report `max(1, ceil(messageBytes / 65536))` per enqueued, retried, or dead-lettered message, and `ActorNamespace` reports written rows or `1` per `put`, `delete`, `deleteAll`, `list`, or `setAlarm` call. |
| `https://edge.forms.takoform.com/meters/egress-bytes/2.0.0` | `byte` (integer `>= 0`) | Applies to `Worker`, `ObjectBucket`, and `Container`. Sums transmitted HTTP response payload bytes leaving the Host boundary toward public internet clients plus Container-initiated outbound internet bytes (`egress: "internet"` or `"allowlist"`). Internal traffic between a `Worker` and bound Resources (`SQLiteDatabase`, `KVNamespace`, `ObjectBucket`, `Queue`, `ActorNamespace`, private `Container`, or sibling `Worker`) inside the same Host MUST count `0`. |

## 3. Mapping from Edge Meters 1.0.0 {#mapping}

| Edge Meters `2.0.0` | Replaces Edge Meters 1.0.0 (Deprecated) |
| --- | --- |
| `edge-requests` | `worker-requests`, `actor-requests`, `queue-operations` (delivery attempts) |
| `compute-cpu-ms` | `worker-cpu-ms`, `container-vcpu-ms` (active cgroup CPU) |
| `container-milli-vcpu-seconds` | `container-vcpu-ms` (allocated runtime) |
| `container-memory-mib-seconds` | `container-memory-mib-seconds` |
| `actor-active-mib-seconds` | `actor-duration-ms` |
| `storage-byte-seconds` | `sqlite-storage-byte-seconds`, `kv-storage-byte-seconds`, `bucket-storage-byte-seconds`, `actor-storage-byte-seconds`, `container-image-storage-byte-seconds` |
| `storage-reads` | `kv-reads`, `bucket-class-b-ops`, `sqlite-rows-read` |
| `storage-writes` | `kv-writes`, `kv-deletes`, `kv-lists`, `bucket-class-a-ops`, `sqlite-rows-written`, `queue-operations` (enqueues, retries, DLQ) |
| `egress-bytes` | `egress-bytes`, `container-egress-bytes` |

## 4. Version Pinning and Non-Guarantees {#compatibility}

Each Meter `ExactUrl` is version-fixed. Changing measurement units or aggregation semantics requires publishing a new major version rather than mutating `2.0.0`. Publication of this catalog does not imply Host support, availability, or pricing.
