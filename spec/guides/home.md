---
title: Edge Forms
description: Edge Forms 2.0.0 (11 portable resource specs), Edge Meters 2.0.0 (9 usage meters), and deprecated Edge Forms 1.0.0 archives for Takoform v1 (takoform.com/v1).
---

# Edge Forms

Version-fixed portable serverless resource specifications (Edge Forms `2.0.0`, 11 kinds) and neutral usage meters (Edge Meters `2.0.0`, 9 meters) for [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/). Edge Forms `2.0.0` targets standard `workerd` and `@cloudflare/workers-types` runtime interfaces (`ExportedHandler`, `Fetcher`, `D1Database`, `KVNamespace`, `R2Bucket`, `Queue`, `MessageBatch`, `DurableObjectNamespace`) and shares one [Common Contract](/v2/common-v2/).

Check Host support via `GET /.well-known/takoform` and `GET {baseUrl}/forms`, and inspect pricing or limits via `GET {baseUrl}/offerings` when the Host enables the Settlement Profile.

## Choose by Capability: Edge Forms 2.0.0 (Current) {#forms-v2}

- Workers and Ingress: [Worker 2.0.0](/forms/Worker/2.0.0/) (code and/or static site with atomic updates and compatibility flags), [CustomDomain 2.0.0](/forms/CustomDomain/2.0.0/) (custom HTTPS hostname and TLS lifecycle).
- Persistent Storage: [SQLiteDatabase 2.0.0](/forms/SQLiteDatabase/2.0.0/) (portable `D1Database` subset), [SQLiteMigration 2.0.0](/forms/SQLiteMigration/2.0.0/) (ordered forward-only SQL migrations), [KVNamespace 2.0.0](/forms/KVNamespace/2.0.0/) (eventually consistent KV), [ObjectBucket 2.0.0](/forms/ObjectBucket/2.0.0/) (portable `R2Bucket` subset with conditional writes and metadata).
- Events, State, Scheduling, and Containers: [Queue 2.0.0](/forms/Queue/2.0.0/) (at-least-once producer), [QueueConsumer 2.0.0](/forms/QueueConsumer/2.0.0/) (`MessageBatch` consumer with DLQ), [CronTrigger 2.0.0](/forms/CronTrigger/2.0.0/) (5-field UTC cron), [ActorNamespace 2.0.0](/forms/ActorNamespace/2.0.0/) (`DurableObjectNamespace` with SQLite/KV transactions, alarms, and WebSocket Hibernation), [Container 2.0.0](/forms/Container/2.0.0/) (digest-pinned Linux OCI HTTP workload).
- Shared Contract and Metering: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/) (validation, private inputs, artifact integrity, Exit Grace export, Interfaces) and [Edge Meters 2.0.0](/meters/2.0.0/) (9 canonical meter `ExactUrl` definitions).

[Browse the full Edge Forms 2.0.0 and Edge Meters 2.0.0 Guide](/v2/)

## Get Started {#start}

- OpenTofu / Terraform: See [Use with OpenTofu / Terraform](/v2/providers/) for targeting Edge Forms `2.0.0` via `takos-inc/takoform` (`takoform_resource`) and `takos-inc/edge`, published on both Terraform Registry and OpenTofu Registry with shared `TAKOFORM_ENDPOINT`, `TAKOFORM_TOKEN`, and `TAKOFORM_ALLOWANCE_ID` environment variables.
- Direct HTTP (`curl` / custom client): See [Use a Takoform v1 Host](/v2/use-host/) for `GET /.well-known/takoform` discovery, `GET {baseUrl}/forms` inspection, CRUD with `Idempotency-Key` and `Expected-Generation`, and Settlement workflows. Full protocol details live in the [Takoform v1 Specification](https://takoform.com/spec/v1/) and [Worked Examples](https://takoform.com/spec/v1/examples).

## Deprecated: Edge Forms 1.0.0 (19 Forms) & Edge Meters 1.0.0 (23 Meters) {#forms}

Edge Forms `1.0.0` and Edge Meters `1.0.0` are deprecated in favor of `2.0.0` and remain frozen byte-for-byte at their original URLs for existing deployments. See [Migration & Historical Specs](/v2/migration/) for the `1.0.0` to `2.0.0` mapping.

- Workers and Ingress (`1.0.0`, deprecated): [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/), [WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/), [StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/), [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/), [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/), [WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/), [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/).
- Persistent Storage (`1.0.0`, deprecated): [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/), [ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/), [SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/), [SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/), [SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/).
- Events, State, Cron, and Containers (`1.0.0`, deprecated): [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/), [QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/), [WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/), [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/), [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/), [Container 1.0.0](/forms/Container/1.0.0/), [ContainerService 1.0.0](/forms/ContainerService/1.0.0/).
- Usage Metering (`1.0.0`, deprecated): [Edge Meters 1.0.0](/meters/1.0.0/) (23 canonical meter `ExactUrl` definitions).

## Publisher & Historical Specs {#publisher}

Published by Takos Inc. ([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)) under the same neutral rules as any other Takoform publisher. Publication does not assert support, availability, or pricing on any specific Host.

Retained historical `0.x` specs (legacy `forms.takoform.com/v2`) and Host API v1 packages remain unchanged at their original URLs. See [Migration & Historical Specs](/v2/migration/) and the [Host API v1 Package Archive](/v1/).
