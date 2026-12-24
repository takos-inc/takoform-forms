---
title: Use with OpenTofu / Terraform
description: Targeting Edge Forms 2.0.0 and deprecated Edge Forms 1.0.0 with takos-inc/takoform and takos-inc/edge OpenTofu/Terraform providers and TAKOFORM_* env vars.
---

# Use with OpenTofu / Terraform

OpenTofu and Terraform providers translate HCL configuration into [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/) HTTP requests and track Resource UIDs in state. Form specs define resource behavior, not HCL names; any party can publish independent providers against the same exact Form URLs.

## Published Providers {#published-providers}

Takos Inc. publishes two Terraform Plugin Protocol v6 providers on both the Terraform Registry and the OpenTofu Registry, built on the shared Go SDK [`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go):

| Provider | Scope | Registries & Source |
| --- | --- | --- |
| `takos-inc/takoform` (`v1.0.1+`) | Generic Form-agnostic provider: `takoform_resource` for any exact Form URL (including all 11 Edge Forms `2.0.0`) plus read-only `takoform_host`, `takoform_offering`, and `takoform_resource` data sources | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/takoform/latest) / [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/takoform/latest) / [GitHub](https://github.com/takos-inc/terraform-provider-takoform) |
| `takos-inc/edge` (`v2.x` for `2.0.0`; `v1.0.1` for deprecated `1.0.0`) | Typed HCL resources (`edge_*`) for Edge Forms | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/edge/latest) / [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/edge/latest) / [GitHub](https://github.com/takos-inc/terraform-provider-edge) |

### Requirements {#requirements}

- OpenTofu `>= 1.11.0` or Terraform `>= 1.11.0` (required for Write-Only `private_inputs_wo`).
- A Takoform v1 Host serving `GET /.well-known/takoform` (`"api": "takoform.com/v1"`) and supporting your target Form URLs in `GET {baseUrl}/forms`.

Neither provider carries privileged Host access; both work against any conforming Takoform v1 Host.

## Shared Environment Variables (`TAKOFORM_*`) {#environment}

All SDK-based providers share the same environment variables so one Host needs no duplicated `provider` blocks:

| Attribute | Environment Variable | Purpose |
| --- | --- | --- |
| `endpoint` | `TAKOFORM_ENDPOINT` | Exact Takoform v1 Host origin (for example `https://host.example`). Required via attribute or env. |
| `host_api_root` | `TAKOFORM_HOST_API_ROOT` | Optional exact API base URL (no trailing slash), verified against Discovery `baseUrl`. |
| `token` | `TAKOFORM_TOKEN` | Static Bearer token (mutually exclusive with `token_file`). |
| `token_file` | `TAKOFORM_TOKEN_FILE` | Path to a `0600` regular file re-read on every request (POSIX only). |
| `settlement_allowance_id` | `TAKOFORM_ALLOWANCE_ID` | Default Settlement Allowance ID for metered/included Offerings (never sent for `free` Offerings). |
| `allow_insecure_loopback` | `TAKOFORM_ALLOW_INSECURE_LOOPBACK` | Opt-in plain `http://` for loopback endpoints only (`127.0.0.1`, `[::1]`, `localhost`). |

Use standard `provider` `alias` blocks to target multiple Takoform Hosts in one configuration.

## Edge Forms 2.0.0 HCL Example {#hcl-example}

Edge Forms `2.0.0` deploys a Worker with bindings, secrets, and atomic blue/green updates using one `Worker 2.0.0` resource (shown below with `takoform_resource`; typed `takos-inc/edge` `v2.x` resources map the exact same 11 URLs):

```hcl
terraform {
  required_version = ">= 1.11.0"

  required_providers {
    takoform = {
      source  = "takos-inc/takoform"
      version = ">= 1.0.1, < 2.0"
    }
  }
}

provider "takoform" {}

variable "api_secret" {
  type      = string
  sensitive = true
  ephemeral = true
}

data "takoform_host" "this" {}

resource "takoform_resource" "cache" {
  form      = "https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/"
  name      = "api-cache"
  spec_json = jsonencode({})
}

resource "takoform_resource" "db" {
  form      = "https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/"
  name      = "api-db"
  spec_json = jsonencode({})
}

resource "takoform_resource" "api" {
  form = "https://edge.forms.takoform.com/forms/Worker/2.0.0/"
  name = "api"

  spec_json = jsonencode({
    compatibilityDate  = "2026-04-01"
    compatibilityFlags = ["nodejs_compat"]
    code = {
      manifest = {
        url    = "https://artifacts.example.com/api-v2/worker-manifest.json"
        sha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
      }
    }
    vars            = { LOG_LEVEL = "info" }
    requiredSecrets = ["API_SECRET"]
    bindings = {
      kv     = { CACHE = { resourceUid = takoform_resource.cache.id } }
      sqlite = { DB = { resourceUid = takoform_resource.db.id } }
    }
  })

  private_inputs_wo = {
    API_SECRET = var.api_secret
  }
  private_inputs_wo_version = "1"
}

output "api_url" {
  value = jsondecode(takoform_resource.api.output_json).url
}
```

Export credentials and run OpenTofu or Terraform (set `TAKOFORM_ALLOWANCE_ID` on Hosts that meter Offerings against a Settlement Allowance):

```sh
export TAKOFORM_ENDPOINT="https://host.example"
export TAKOFORM_TOKEN="<bearer-token>"
export TAKOFORM_ALLOWANCE_ID="<allowance-id>"
export TF_VAR_api_secret="<secret-value>"

tofu init
tofu plan
tofu apply
```

## All 11 Edge Forms 2.0.0 (Current) {#edge-resources-v2}

Verify Host support for each Form URL in `GET {baseUrl}/forms` before apply (including `privateInputs: true` when using secrets).

| Exact Form URL (`2.0.0`) | Mutability & Role |
| --- | --- |
| [`https://edge.forms.takoform.com/forms/Worker/2.0.0/`](/forms/Worker/2.0.0/) | Mutable in place; atomic blue/green code/asset updates, Write-Only `privateInputs`, Host HTTPS URL |
| [`https://edge.forms.takoform.com/forms/CustomDomain/2.0.0/`](/forms/CustomDomain/2.0.0/) | Target and TLS min version mutable in place; `hostname` immutable |
| [`https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/`](/forms/SQLiteDatabase/2.0.0/) | Immutable identity; portable `D1Database` subset |
| [`https://edge.forms.takoform.com/forms/SQLiteMigration/2.0.0/`](/forms/SQLiteMigration/2.0.0/) | Mutable append-only manifest; `database` and `ledgerTable` immutable |
| [`https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/`](/forms/KVNamespace/2.0.0/) | Immutable identity; eventually consistent `KVNamespace` |
| [`https://edge.forms.takoform.com/forms/ObjectBucket/2.0.0/`](/forms/ObjectBucket/2.0.0/) | Immutable identity; strongly consistent portable `R2Bucket` subset |
| [`https://edge.forms.takoform.com/forms/Queue/2.0.0/`](/forms/Queue/2.0.0/) | `messageRetentionSeconds` mutable in place; durable `Queue` producer |
| [`https://edge.forms.takoform.com/forms/QueueConsumer/2.0.0/`](/forms/QueueConsumer/2.0.0/) | Delivery settings and DLQ mutable in place; `queue` and `worker` immutable |
| [`https://edge.forms.takoform.com/forms/CronTrigger/2.0.0/`](/forms/CronTrigger/2.0.0/) | `cron` mutable in place; `worker` immutable |
| [`https://edge.forms.takoform.com/forms/ActorNamespace/2.0.0/`](/forms/ActorNamespace/2.0.0/) | Immutable `className`; `DurableObjectNamespace` with SQLite/KV and WebSocket Hibernation |
| [`https://edge.forms.takoform.com/forms/Container/2.0.0/`](/forms/Container/2.0.0/) | Rolling updates and Write-Only `privateInputs`; `exposure` immutable |

`takos-inc/takoform` adds three read-only data sources:

- `data "takoform_host"`: reads `GET /.well-known/takoform` and `GET {baseUrl}/forms`
- `data "takoform_offering"`: resolves active Settlement Offerings and meter components
- `data "takoform_resource"`: reads an existing Resource by UID (`id`) or `form` + `name`

## Write-Only Secrets & Multi-Provider Composition {#composition}

`private_inputs_wo` uses OpenTofu/Terraform 1.11+ Write-Only attributes: secret values are delivered to the Host during apply, never written to `terraform.tfstate`, and redacted in diagnostics. On `PUT`, omitting `privateInputs` preserves existing secrets while providing `privateInputs` stages a full replacement (`http.md`, Sections 5.4 and 8).

Because Takoform v1 Resource references are plain string UIDs, `takos-inc/edge` and `takos-inc/takoform` compose directly with `cloudflare/cloudflare`, `hashicorp/aws`, `hashicorp/random`, or other Takoform providers in one graph.

## Deprecated: 19 Edge Forms 1.0.0 Mapped by `takos-inc/edge` `v1.1.0` {#edge-resources}

Edge Forms `1.0.0` is deprecated in favor of `2.0.0`. Existing `1.0.0` deployments continue using `takos-inc/edge` `v1.1.0` until migrated (see [Migration & Historical Specs](/v2/migration/)).

| Resource (`1.0.0`, deprecated) | Exact Form URL (`1.0.0`) | `2.0.0` Replacement |
| --- | --- | --- |
| `edge_module_worker` | [`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`](/forms/ModuleWorker/1.0.0/) | `Worker 2.0.0` |
| `edge_worker_bundle` | [`https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/`](/forms/WorkerBundle/1.0.0/) | `Worker 2.0.0` |
| `edge_static_asset_bundle` | [`https://edge.forms.takoform.com/forms/StaticAssetBundle/1.0.0/`](/forms/StaticAssetBundle/1.0.0/) | `Worker 2.0.0` |
| `edge_worker_version` | [`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`](/forms/WorkerVersion/1.0.0/) | `Worker 2.0.0` |
| `edge_worker_deployment` | [`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`](/forms/WorkerDeployment/1.0.0/) | `Worker 2.0.0` |
| `edge_worker_endpoint` | [`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/`](/forms/WorkerEndpoint/1.0.0/) | `Worker 2.0.0` |
| `edge_worker_custom_domain` | [`https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/`](/forms/WorkerCustomDomain/1.0.0/) | `CustomDomain 2.0.0` |
| `edge_worker_cron_trigger` | [`https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/`](/forms/WorkerCronTrigger/1.0.0/) | `CronTrigger 2.0.0` |
| `edge_kv_namespace` | [`https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/`](/forms/EdgeKVNamespace/1.0.0/) | `KVNamespace 2.0.0` |
| `edge_object_bucket` | [`https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`](/forms/ObjectBucket/1.0.0/) | `ObjectBucket 2.0.0` |
| `edge_sqlite_database` | [`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`](/forms/SQLiteDatabase/1.0.0/) | `SQLiteDatabase 2.0.0` |
| `edge_sqlite_migration_set` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`](/forms/SQLiteMigrationSet/1.0.0/) | `SQLiteMigration 2.0.0` |
| `edge_sqlite_migration_application` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`](/forms/SQLiteMigrationApplication/1.0.0/) | `SQLiteMigration 2.0.0` |
| `edge_at_least_once_queue` | [`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`](/forms/AtLeastOnceQueue/1.0.0/) | `Queue 2.0.0` |
| `edge_queue_consumer` | [`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`](/forms/QueueConsumer/1.0.0/) | `QueueConsumer 2.0.0` |
| `edge_actor_namespace` | [`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`](/forms/ActorNamespace/1.0.0/) | `ActorNamespace 2.0.0` |
| `edge_durable_workflow` | [`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`](/forms/DurableWorkflow/1.0.0/) | Removed (compose `ActorNamespace`, `Queue`, `CronTrigger`) |
| `edge_container` | [`https://edge.forms.takoform.com/forms/Container/1.0.0/`](/forms/Container/1.0.0/) | `Container 2.0.0` |
| `edge_container_service` | [`https://edge.forms.takoform.com/forms/ContainerService/1.0.0/`](/forms/ContainerService/1.0.0/) | `Container 2.0.0` |

## Implementing Your Own Provider {#implementing-providers}

Implement [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) (optionally via [`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go)) against the exact Form URLs you target. Runtime schema generation from Form URLs is not required; the provider owns `Idempotency-Key`, Operation polling, `Expected-Generation`, Write-Only `privateInputs`, and state reconciliation.
