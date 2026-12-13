---
title: Use with OpenTofu / Terraform
description: Published takos-inc/edge and takos-inc/takoform OpenTofu and Terraform providers, HCL examples, TAKOFORM_* env vars, and Edge Forms 1.0.0 mapping.
---

# Use with OpenTofu / Terraform

OpenTofu and Terraform providers translate HCL configuration into
[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/) HTTP requests
and track Resource UIDs in state. Form specs define resource behavior, not HCL
names — any party can publish independent providers against the same exact Form
URLs.

## Published Providers (`v1.0.1`) {#published-providers}

**Takos Inc.** publishes two Terraform Plugin Protocol v6 providers on both the
**Terraform Registry** and the **OpenTofu Registry**, built on the shared Go SDK
[`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go) (`v1.0.1`):

| Provider | Latest | Scope | Registries & Source |
| --- | --- | --- | --- |
| **`takos-inc/edge`** | `v1.0.1` | Typed HCL resources (`edge_*`) for Edge Forms `1.0.0` (`v1.0.1` covers the initial 18 Forms; `edge_container_service` targets `ContainerService 1.0.0`) | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/edge/latest) · [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/edge/latest) · [GitHub](https://github.com/takos-inc/terraform-provider-edge) |
| **`takos-inc/takoform`** | `v1.0.1` | Generic Form-agnostic provider: `takoform_resource` for any exact Form URL + read-only `takoform_host`, `takoform_offering`, and `takoform_resource` data sources | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/takoform/latest) · [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/takoform/latest) · [GitHub](https://github.com/takos-inc/terraform-provider-takoform) |

### Requirements {#requirements}

- **OpenTofu `>= 1.11.0`** or **Terraform `>= 1.11.0`** (required for Write-Only `private_inputs_wo`)
- A **Takoform v1** Host serving `GET /.well-known/takoform` (`"api": "takoform.com/v1"`) and supporting your target Form URLs in `GET {baseUrl}/forms`

Neither provider carries privileged Host access; both work against any
conforming Takoform v1 Host.

## Shared Environment Variables (`TAKOFORM_*`) {#environment}

All SDK-based providers share the same environment variables so one Host needs
no duplicated `provider` blocks:

| Attribute | Environment Variable | Purpose |
| --- | --- | --- |
| `endpoint` | `TAKOFORM_ENDPOINT` | Exact Takoform v1 Host origin (e.g. `https://host.example`). Required via attribute or env. |
| `host_api_root` | `TAKOFORM_HOST_API_ROOT` | Optional exact API base URL (no trailing slash), verified against Discovery `baseUrl`. |
| `token` | `TAKOFORM_TOKEN` | Static Bearer token (mutually exclusive with `token_file`). |
| `token_file` | `TAKOFORM_TOKEN_FILE` | Path to a `0600` regular file re-read on every request (POSIX only). |
| `settlement_allowance_id` | `TAKOFORM_ALLOWANCE_ID` | Default Settlement Allowance ID for metered/included Offerings (never sent for `free` Offerings). |
| `allow_insecure_loopback` | `TAKOFORM_ALLOW_INSECURE_LOOPBACK` | Opt-in plain `http://` for loopback endpoints only (`127.0.0.1`, `[::1]`, `localhost`). |

Use standard `provider` `alias` blocks to target multiple Takoform Hosts in one
configuration.

## HCL Example (`takos-inc/edge` + `takos-inc/takoform`) {#hcl-example}

```hcl
terraform {
  required_version = ">= 1.11.0"

  required_providers {
    edge = {
      source  = "takos-inc/edge"
      version = ">= 1.0.1, < 2.0"
    }
    takoform = {
      source  = "takos-inc/takoform"
      version = ">= 1.0.1, < 2.0"
    }
  }
}

// Both providers read TAKOFORM_ENDPOINT, TAKOFORM_TOKEN (or TAKOFORM_TOKEN_FILE),
// and optional TAKOFORM_ALLOWANCE_ID from the environment.
provider "edge" {}
provider "takoform" {}

variable "api_secret" {
  type      = string
  sensitive = true
  ephemeral = true
}

data "takoform_host" "this" {}

data "takoform_offering" "worker" {
  form = "https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/"
}

resource "edge_kv_namespace" "cache" {
  name = "api-cache"
}

resource "edge_module_worker" "api" {
  name = "api"
}

resource "edge_worker_bundle" "v1" {
  name = "api-bundle-v1"

  spec = {
    artifact = {
      url    = "https://artifacts.example.com/api-v1/worker-manifest.json"
      sha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  }
}

resource "edge_worker_version" "v1" {
  name = "api-v1"

  spec = {
    worker                  = { resource_uid = edge_module_worker.api.id }
    bundle                  = { resource_uid = edge_worker_bundle.v1.id }
    handlers                = ["fetch"]
    vars_json               = jsonencode({ LOG_LEVEL = "info" })
    required_sensitive_vars = ["API_SECRET"]
    kv_bindings = [
      {
        name     = "CACHE"
        resource = { resource_uid = edge_kv_namespace.cache.id }
      }
    ]
  }

  // Write-Only secrets: sent to the Host on apply, never stored in tfstate.
  private_inputs_wo = {
    API_SECRET = var.api_secret
  }
  private_inputs_wo_version = "1"

  lifecycle {
    create_before_destroy = true
  }
}

resource "edge_worker_deployment" "live" {
  name = "api-live"

  spec = {
    worker = { resource_uid = edge_module_worker.api.id }
    versions = [
      {
        worker_version = { resource_uid = edge_worker_version.v1.id }
        weight         = 10000
      }
    ]
  }
}

resource "edge_worker_endpoint" "api" {
  name = "api-endpoint"

  spec = {
    worker = { resource_uid = edge_module_worker.api.id }
  }

  depends_on = [edge_worker_deployment.live]
}

output "api_url" {
  value = edge_worker_endpoint.api.url
}
```

Export credentials and run OpenTofu or Terraform (set `TAKOFORM_ALLOWANCE_ID` on
Hosts that meter Offerings against a Settlement Allowance):

```sh
export TAKOFORM_ENDPOINT="https://host.example"
export TAKOFORM_TOKEN="<bearer-token>"
export TAKOFORM_ALLOWANCE_ID="<allowance-id>"
export TF_VAR_api_secret="<secret-value>"

tofu init
tofu plan
tofu apply
```

### Generic Takoform v1 Resource (`takoform_resource`) {#generic-resource}

Use `takos-inc/takoform` alongside `takos-inc/edge` for any third-party or new
Form URL:

```hcl
resource "takoform_resource" "custom" {
  form = "https://vendor.example/forms/ManagedPostgres/1.0.0/"
  name = "analytics-db"

  spec_json = jsonencode({
    plan = "small"
  })
}
```

## Edge Forms `1.0.0` Mapped by `takos-inc/edge` {#edge-resources}

Verify Host support for each Form URL in `GET {baseUrl}/forms` before apply
(including `privateInputs: true` when using secrets).

| Resource | Exact Form URL (`1.0.0`) | Mutability & Role |
| --- | --- | --- |
| `edge_module_worker` | [`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`](/forms/ModuleWorker/1.0.0/) | Identity only (empty `spec`) |
| `edge_worker_bundle` | [`https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/`](/forms/WorkerBundle/1.0.0/) | Immutable code artifact |
| `edge_static_asset_bundle` | [`https://edge.forms.takoform.com/forms/StaticAssetBundle/1.0.0/`](/forms/StaticAssetBundle/1.0.0/) | Immutable static asset artifact |
| `edge_worker_version` | [`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`](/forms/WorkerVersion/1.0.0/) | Immutable snapshot + Write-Only `private_inputs_wo` (rotations force replace) |
| `edge_worker_deployment` | [`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`](/forms/WorkerDeployment/1.0.0/) | `spec.versions` mutable in place; `spec.worker` forces replace |
| `edge_worker_endpoint` | [`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/`](/forms/WorkerEndpoint/1.0.0/) | Immutable Host-assigned HTTPS endpoint (`hostname`, `url` outputs) |
| `edge_worker_custom_domain` | [`https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/`](/forms/WorkerCustomDomain/1.0.0/) | Immutable custom DNS HTTPS origin (`hostname`, `url` outputs) |
| `edge_worker_cron_trigger` | [`https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/`](/forms/WorkerCronTrigger/1.0.0/) | `spec.cron` mutable in place; `spec.worker` forces replace |
| `edge_kv_namespace` | [`https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/`](/forms/EdgeKVNamespace/1.0.0/) | Identity only, eventually consistent KV (empty `spec`) |
| `edge_object_bucket` | [`https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`](/forms/ObjectBucket/1.0.0/) | Identity only, strongly consistent objects & unknown-length streams (empty `spec`) |
| `edge_sqlite_database` | [`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`](/forms/SQLiteDatabase/1.0.0/) | Identity only, embedded SQLite (empty `spec`) |
| `edge_sqlite_migration_set` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`](/forms/SQLiteMigrationSet/1.0.0/) | Immutable ordered SQL migration set |
| `edge_sqlite_migration_application` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`](/forms/SQLiteMigrationApplication/1.0.0/) | Immutable migration application |
| `edge_at_least_once_queue` | [`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`](/forms/AtLeastOnceQueue/1.0.0/) | Mutable in place, async queue |
| `edge_queue_consumer` | [`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`](/forms/QueueConsumer/1.0.0/) | Delivery settings & DLQ mutable in place; `worker` / `queue` force replace |
| `edge_actor_namespace` | [`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`](/forms/ActorNamespace/1.0.0/) | Immutable Actor ID space and class |
| `edge_durable_workflow` | [`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`](/forms/DurableWorkflow/1.0.0/) | Immutable Durable Workflow class |
| `edge_container` | [`https://edge.forms.takoform.com/forms/Container/1.0.0/`](/forms/Container/1.0.0/) | Worker-bound private HTTP container; `spec` + Write-Only `private_inputs_wo` mutable in place |
| `edge_container_service` | [`https://edge.forms.takoform.com/forms/ContainerService/1.0.0/`](/forms/ContainerService/1.0.0/) | Standalone scale-to-zero HTTP container service; `spec` + Write-Only `private_inputs_wo` mutable in place |

`takos-inc/takoform` adds three read-only data sources:

- `data "takoform_host"` — reads `GET /.well-known/takoform` and `GET {baseUrl}/forms`
- `data "takoform_offering"` — resolves active Settlement Offerings and meter components
- `data "takoform_resource"` — reads an existing Resource by UID (`id`) or `form` + `name`

Import any existing Takoform v1 Resource by its Host-issued UID:
`tofu import edge_kv_namespace.cache <resource-uid>`.

## Write-Only Secrets & Multi-Provider Composition {#composition}

`private_inputs_wo` on `edge_worker_version`, `edge_container`, and
`takoform_resource` uses OpenTofu/Terraform 1.11+ Write-Only attributes: secret
values are delivered to the Host during apply, never written to
`terraform.tfstate`, and redacted in diagnostics. Bump
`private_inputs_wo_version` to rotate secrets (pair `edge_worker_version` with
`lifecycle { create_before_destroy = true }` for zero-downtime replacement).

Because Takoform v1 Resource references are plain string UIDs, `takos-inc/edge`
and `takos-inc/takoform` compose directly with `cloudflare/cloudflare`,
`hashicorp/aws`, `hashicorp/random`, or other Takoform providers in one graph.

## Replacing Legacy `tako0614/takoform` (4.x / 5.x) {#legacy-providers}

Legacy `tako0614/takoform` (`4.x` for Host API v1 and `5.x` for legacy `0.x`
Host API v2 Forms) is superseded by **`takos-inc/edge` (`v1.0.1`)** and
**`takos-inc/takoform` (`v1.0.1`)**.

**State from `tako0614/takoform` does not auto-migrate to `takos-inc/edge` or
`takos-inc/takoform`.** Create a fresh workspace and state, and follow
[Migration & Historical Specs](/v2/migration/) and your Host's migration guide.

## Implementing Your Own Provider {#implementing-providers}

Implement [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)
(optionally via [`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go))
against the exact Form URLs you target. Runtime schema generation from Form URLs
is not required; the provider owns `Idempotency-Key`, Operation polling,
`Expected-Generation`, Write-Only `privateInputs`, and state reconciliation.
