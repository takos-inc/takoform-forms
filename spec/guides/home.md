---
title: Edge Forms
description: Edge Forms 1.0.0 (19 resource specs), Edge Meters 1.0.0 (23 usage meters), and OpenTofu/Terraform providers for Takoform v1 (takoform.com/v1).
---

# Edge Forms

Version-fixed English resource specifications (**Edge Forms `1.0.0`**, 19 kinds)
and neutral usage meters (**Edge Meters `1.0.0`**, 23 meters) for
[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/). Each Form
defines inputs, runtime interfaces, update rules, deletion guards, and recovery
at an immutable HTTPS URL.

Discover Host capabilities via `GET /.well-known/takoform` and
`GET {baseUrl}/forms`, and inspect pricing or quotas via
`GET {baseUrl}/offerings` when the Host enables the Settlement Profile.

## Choose by Capability (19 Edge Forms 1.0.0) {#forms}

- **Workers & Ingress (7):** [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/) (worker identity), [WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/) (code artifact), [StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/) (static files), [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) (immutable snapshot, including static-only), [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) (traffic split), [WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/) (Host-assigned HTTPS origin), [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/) (custom DNS HTTPS origin).
- **Persistent Storage (5):** [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/) (eventually consistent KV), [ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/) (strongly consistent objects with unknown-length streams), [SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/) (embedded SQLite), [SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/) (ordered SQL files), [SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/) (migration runner).
- **Events, State, Cron & Containers (7):** [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/) (async queue), [QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/) (worker consumer), [WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/) (UTC cron schedule), [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/) (single-writer stateful actors), [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/) (checkpointed durable workflows), [Container 1.0.0](/forms/Container/1.0.0/) (worker-bound private HTTP OCI container), [ContainerService 1.0.0](/forms/ContainerService/1.0.0/) (standalone scale-to-zero HTTP OCI service).
- **Usage Metering (23):** [Edge Meters 1.0.0](/meters/1.0.0/) — canonical meter `ExactUrl` definitions covering Workers, Storage, Queues, Actors, Workflows, and Containers.

[Browse all 19 Edge Forms 1.0.0 and 23 Edge Meters 1.0.0 →](/v2/)

## Get Started {#start}

- **OpenTofu / Terraform:** See [Use with OpenTofu / Terraform](/v2/providers/) for **`takos-inc/edge`** (typed `edge_*` resources) and **`takos-inc/takoform`** (generic `takoform_resource` + read-only data sources), published on Terraform Registry and OpenTofu Registry with shared `TAKOFORM_ENDPOINT`, `TAKOFORM_TOKEN`, and `TAKOFORM_ALLOWANCE_ID` environment variables.
- **Direct HTTP (`curl` / custom client):** See [Use a Takoform v1 Host](/v2/use-host/) for `GET /.well-known/takoform` discovery, `GET {baseUrl}/forms`, CRUD with `Idempotency-Key` and `Expected-Generation`, and Settlement workflows.

## Publisher & Archives {#publisher}

Published by **Takos Inc.** ([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)) under the MIT License and the same neutral rules as any other Takoform publisher.

Historical `0.x` specs (legacy `forms.takoform.com/v2`) and Host API v1 packages remain archived at their original URLs. See [Migration & Historical Specs](/v2/migration/) and the [Host API v1 Package Archive](/v1/).
