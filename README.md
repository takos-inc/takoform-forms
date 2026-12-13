# Takoform Edge Forms

Portable resource contracts and usage meters for JavaScript edge applications
on **[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)**:
Workers, static assets, KV, object storage, SQLite, queues, cron schedules,
stateful actors, durable workflows, and containers.

Published by **Takos Inc.** at **[edge.forms.takoform.com](https://edge.forms.takoform.com/)**.
Every Form (`.../forms/<Kind>/1.0.0/`) and Meter (`.../meters/<slug>/1.0.0`) is
an independent, version-fixed English specification governed by the same neutral
Takoform rules as any third-party publisher.

## Specifications

| Guide / Catalog | Scope |
| --- | --- |
| [Edge Forms 1.0.0 & Edge Meters 1.0.0 Guide](spec/guides/index.md) | Task-oriented map to all **19 Edge Forms `1.0.0`** and **23 Edge Meters `1.0.0`** |
| [Use with OpenTofu / Terraform](spec/guides/providers.md) | Published `takos-inc/edge` and `takos-inc/takoform` providers, HCL examples, and `TAKOFORM_*` env vars |
| [Use a Takoform v1 Host](spec/guides/use-host.md) | Direct HTTP workflow: `GET /.well-known/takoform`, `/forms`, CRUD, idempotency, and Settlement |
| [Migration & Historical Specs](spec/guides/migration.md) | Boundaries with archived `0.x` (legacy Host API v2) specs and signed Host API v1 packages |

### 19 Edge Forms `1.0.0`

- **Workers & Ingress (7):** [`ModuleWorker`](spec/forms/ModuleWorker/1.0.0/index.md), [`WorkerBundle`](spec/forms/WorkerBundle/1.0.0/index.md), [`StaticAssetBundle`](spec/forms/StaticAssetBundle/1.0.0/index.md), [`WorkerVersion`](spec/forms/WorkerVersion/1.0.0/index.md), [`WorkerDeployment`](spec/forms/WorkerDeployment/1.0.0/index.md), [`WorkerEndpoint`](spec/forms/WorkerEndpoint/1.0.0/index.md), [`WorkerCustomDomain`](spec/forms/WorkerCustomDomain/1.0.0/index.md)
- **Storage & SQLite (5):** [`EdgeKVNamespace`](spec/forms/EdgeKVNamespace/1.0.0/index.md), [`ObjectBucket`](spec/forms/ObjectBucket/1.0.0/index.md), [`SQLiteDatabase`](spec/forms/SQLiteDatabase/1.0.0/index.md), [`SQLiteMigrationSet`](spec/forms/SQLiteMigrationSet/1.0.0/index.md), [`SQLiteMigrationApplication`](spec/forms/SQLiteMigrationApplication/1.0.0/index.md)
- **Events, State & Containers (7):** [`AtLeastOnceQueue`](spec/forms/AtLeastOnceQueue/1.0.0/index.md), [`QueueConsumer`](spec/forms/QueueConsumer/1.0.0/index.md), [`WorkerCronTrigger`](spec/forms/WorkerCronTrigger/1.0.0/index.md), [`ActorNamespace`](spec/forms/ActorNamespace/1.0.0/index.md), [`DurableWorkflow`](spec/forms/DurableWorkflow/1.0.0/index.md), [`Container`](spec/forms/Container/1.0.0/index.md), [`ContainerService`](spec/forms/ContainerService/1.0.0/index.md)
- **Usage Meters (23):** [`Edge Meters 1.0.0`](spec/meters/1.0.0/index.md)

## Quick Start (Local Verification)

Requirements: Bun, Go, Node.js (24.10+ with `node:sqlite` `setAuthorizer`), and Git with full history.

```console
bun install --frozen-lockfile
go mod download
bun run check
```

`bun run check` runs formatting, boundary/integrity checks, package verification,
freeze manifest verification (`spec/forms.freeze.json`), VitePress site build
checks, static analysis, and unit tests without modifying files or publishing.

## Historical Material

This repository also retains archived `0.x` Form specs (legacy `forms.takoform.com/v2`)
and signed Host API v1 packages (`forms/trust/sets/e7f8a39311dd011b8467e97e7f300cabb9a6b06c/`).
See [forms/README.md](forms/README.md) and [docs/README.md](docs/README.md) for
maintainer procedures, publishing rules, and archive inventory.
