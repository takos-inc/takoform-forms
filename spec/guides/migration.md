---
title: Migration & Historical Specs
description: Migration guide from deprecated Edge Forms 1.0.0 to Edge Forms 2.0.0 and retention policy for historical 0.x and Host API v1 archives.
---

# Migration & Historical Specs

Current Edge Forms `2.0.0` (11 kinds) and Edge Meters `2.0.0` (9 meters) target [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/) and align directly with open `workerd` and `@cloudflare/workers-types` runtime interfaces. Deprecated Edge Forms `1.0.0` (18 kinds), Edge Meters `1.0.0` (23 meters), historical `0.x` Edge Forms (legacy `forms.takoform.com/v2`), and signed Host API v1 packages (`/v1/`) remain byte-for-byte unchanged at their original URLs so existing references and verifications never break.

## Four Generations {#generations}

| Generation | Protocol | Identity & URL | Provider | Status |
| --- | --- | --- | --- | --- |
| Edge Forms `2.0.0` & Edge Meters `2.0.0` | Takoform v1 (`takoform.com/v1`) | `/forms/<Kind>/2.0.0/` (11), `/meters/<slug>/2.0.0` (9) | `takos-inc/takoform` `v1.0.1+`, `takos-inc/edge` `v2.x` | Current stable |
| Edge Forms `1.0.0` & Edge Meters `1.0.0` | Takoform v1 (`takoform.com/v1`) | `/forms/<Kind>/1.0.0/` (18), `/meters/<slug>/1.0.0` (23) | `takos-inc/edge` `v1.0.1` | Deprecated (frozen) |
| Historical Edge Forms `0.x` (30 specs) | Legacy Host API v2 (`forms.takoform.com/v2`) | `/forms/<Kind>/0.x.0/` | Legacy `tako0614/takoform` `5.x` | Frozen historical archive |
| Historical Host API v1 packages | Legacy Host API v1 | 4-field `FormRef` + signed packages ([archive](/v1/)) | Legacy `tako0614/takoform` `4.x` | Signed historical archive |

## Edge Forms 1.0.0 to 2.0.0 Resource Migration Table {#v1-to-v2}

| Edge Forms `1.0.0` (Deprecated) | Edge Forms `2.0.0` Replacement | Key Contract Change |
| --- | --- | --- |
| `ModuleWorker`, `WorkerBundle`, `StaticAssetBundle`, `WorkerVersion`, `WorkerDeployment`, `WorkerEndpoint` | [Worker 2.0.0](/forms/Worker/2.0.0/) | Six resources collapsed into one mutable `Worker` with atomic blue/green update, `compatibilityFlags`, `assets.htmlHandling`, and `bindings.services` |
| `WorkerCustomDomain` | [CustomDomain 2.0.0](/forms/CustomDomain/2.0.0/) | Targets any `http-origin/2.0.0` (`Worker` or public `Container`) |
| `SQLiteDatabase` | [SQLiteDatabase 2.0.0](/forms/SQLiteDatabase/2.0.0/) | Replaces bespoke SQL wrapper and authorizer rules with portable `D1Database` subset (`prepare`, `batch`) |
| `SQLiteMigrationSet`, `SQLiteMigrationApplication` | [SQLiteMigration 2.0.0](/forms/SQLiteMigration/2.0.0/) | Two resources collapsed into one mutable forward-only migration ledger supporting `>= 100` atomic statements per file (with higher limits advertised in `observed.capabilities.maxStatementsPerFile`) |
| `EdgeKVNamespace` | [KVNamespace 2.0.0](/forms/KVNamespace/2.0.0/) | Standard `@cloudflare/workers-types` `KVNamespace` including `getWithMetadata` and `cacheStatus` |
| `ObjectBucket` | [ObjectBucket 2.0.0](/forms/ObjectBucket/2.0.0/) | Portable `R2Bucket` subset with `httpMetadata`, `customMetadata`, `onlyIf` (`ObjectConditional` or `Headers`), `range`, `writeHttpMetadata`, and `bytes()` |
| `AtLeastOnceQueue` | [Queue 2.0.0](/forms/Queue/2.0.0/) | Standard `Queue` producer (`send`, `sendBatch`, immutable unique `output.queueName`) |
| `QueueConsumer` | [QueueConsumer 2.0.0](/forms/QueueConsumer/2.0.0/) | Standard `MessageBatch` (`ack`, `retry`, `ackAll`, `retryAll`) instead of async `acknowledge(id)` |
| `WorkerCronTrigger` | [CronTrigger 2.0.0](/forms/CronTrigger/2.0.0/) | Standard `ScheduledController` (`scheduledTime`, `cron`, `noRetry()`) |
| `ActorNamespace` | [ActorNamespace 2.0.0](/forms/ActorNamespace/2.0.0/) | Standard `DurableObjectNamespace`, `transaction()`, `transactionSync()`, `sql.exec`, alarms, `WebSocketPair` Hibernation, and hex-ID Exit Grace export |
| `Container` | [Container 2.0.0](/forms/Container/2.0.0/) | Private or public HTTP exposure, strict metadata isolation, preset rounding, `shutdownGraceSeconds`, and `ephemeralInstance` |
| `DurableWorkflow` | Removed (compose `ActorNamespace`, `Queue`, `CronTrigger`) | Cloud-specific workflow engine removed from core v2 |

## Edge Meters 1.0.0 to 2.0.0 Summary {#meters-v1-to-v2}

The 23 deprecated `1.0.0` micro-meters consolidate into 9 meters in [Edge Meters 2.0.0](/meters/2.0.0/): `edge-requests`, `compute-cpu-ms`, `container-milli-vcpu-seconds`, `container-memory-mib-seconds`, `actor-active-mib-seconds`, `storage-byte-seconds`, `storage-reads`, `storage-writes`, and `egress-bytes`.

## Non-Automatic Migration Boundaries {#boundaries}

1. Immutable Form URLs (`1.0.0` -> `2.0.0` and `0.x` -> `1.0.0`): A Resource's Form URL is immutable after creation. Existing `1.0.0` Resources are not silently reinterpreted as `2.0.0`. Provision new `2.0.0` Resources and migrate persistent data using Exit Grace export (`GET {root}/ext/edge-v2/export/{uid}`) or Host-assisted state migration.
2. Application runtime code (`1.0.0` -> `2.0.0`): Remove custom v1 adapters (`edge.sql` wrappers, binary object-metadata envelopes, async queue-settlement wrappers) and target standard `@cloudflare/workers-types` bindings directly.
3. Legacy protocol (`forms.takoform.com/v2` / Host API v1 -> `takoform.com/v1`): Discovery moved to `GET /.well-known/takoform`, Form support to `GET {baseUrl}/forms`, optimistic concurrency to `Expected-Generation`, and resource naming to the Principal namespace.
4. OpenTofu / Terraform state: Legacy `tako0614/takoform` (`4.x`/`5.x`) and `1.0.0` state do not auto-upgrade to `2.0.0` resources. Use a new state or explicit `import` after migrating backing data.

## Checklist Before Migrating Live Resources {#checklist}

Before migrating, inventory existing Forms, backing data (KV, ObjectBucket, SQLite, Actor state), references, and retention requirements. Export stateful data before retiring deprecated `1.0.0` resources so no data is lost during cutover. This repository publishes neutral specifications and does not certify migration outcomes on any specific Host.

## Related Links {#references}

- Shared v2 contract: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/)
- Protocol specification: [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)
- Providers: [Use with OpenTofu / Terraform](/v2/providers/)
- Historical packages: [Host API v1 Package Archive](/v1/)
- Repository: [`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms) (Takos Inc.)
