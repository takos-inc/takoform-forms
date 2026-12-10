---
title: Migration & Historical Specs
description: Retention policy for historical Host API v1 packages and 0.x (legacy Host API v2) specs, and explicit migration boundaries to Takoform v1 (1.0.0).
---

# Migration & Historical Specs

Current **Edge Forms `1.0.0`** (18 kinds) and **Edge Meters `1.0.0`** (23 meters)
target **[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)**.
Previously frozen **`0.x` Edge Forms** (legacy `forms.takoform.com/v2`) and
signed **Host API v1 packages** (`/v1/`) remain byte-for-byte unchanged at their
original URLs so existing references and verifications never break.

## Three Generations {#generations}

| Generation | Protocol | Identity & URL | Provider | Status |
| --- | --- | --- | --- | --- |
| **Current: Edge Forms `1.0.0` & Edge Meters `1.0.0`** | **Takoform v1 (`takoform.com/v1`)** | `/forms/<Kind>/1.0.0/` (18), `/meters/<slug>/1.0.0` (23) | **`takos-inc/edge` `v1.0.1`**, **`takos-inc/takoform` `v1.0.1`** | **Current stable** |
| Historical: Edge Forms `0.x` (30 specs) | Legacy Host API v2 (`forms.takoform.com/v2`) | `/forms/<Kind>/0.x.0/` | Legacy `tako0614/takoform` `5.x` | Frozen historical archive |
| Historical: Host API v1 packages | Legacy Host API v1 | 4-field `FormRef` + signed packages ([archive](/v1/)) | Legacy `tako0614/takoform` `4.x` | Signed historical archive |

## What Changes vs. What Stays Immutable {#preserved-vs-changed}

| Artifact | Policy |
| --- | --- |
| Current `1.0.0` Forms & Meters | Conform to `takoform.com/v1` Core Protocol and optional Settlement Profile. |
| Historical `0.x` Forms (30 docs) | Original URLs and raw Markdown SHA-256 digests stay frozen; never overwritten by `1.0.0`. |
| Historical Host API v1 packages, tags & signatures | Original bytes, Git tags, and `/v1/` pages stay intact. |
| OpenTofu / Terraform providers | New deployments use `takos-inc/edge` `v1.0.1` and `takos-inc/takoform` `v1.0.1`. |

Takoform v1 does not require package installation, signature verification, or a
shared Core library to participate. SHA-256 verification of application data
artifacts (`WorkerBundle 1.0.0`, `StaticAssetBundle 1.0.0`,
`SQLiteMigrationSet 1.0.0`) remains mandatory as a runtime integrity guarantee.

## Three Non-Automatic Migration Boundaries {#boundaries}

1. **Form identity (`FormRef` / `0.x` URL → `1.0.0` URL):** A Resource's Form URL is immutable after creation. Legacy v1 UIDs or `0.x` Resources are not implicitly reinterpreted as `1.0.0`.
2. **Protocol (`forms.takoform.com/v2` / legacy v1 → `takoform.com/v1`):** Discovery moved to `GET /.well-known/takoform` (replacing `/.well-known/takoform/v2`), Form support to `GET {baseUrl}/forms` (replacing `/support`), optimistic concurrency to `Expected-Generation` (replacing `Takoform-Expected-Generation`), and resource naming to the Principal namespace (removing `space`), alongside the optional [Settlement Profile](https://takoform.com/spec/v1/settlement).
3. **OpenTofu / Terraform state (`tako0614/takoform` `4.x`/`5.x` → `takos-inc/edge` & `takos-inc/takoform` `1.0.x`):** Legacy provider state does not auto-upgrade. Create a separate workspace and state, recreate or explicitly `import` existing Takoform v1 Resources by UID (see [Use with OpenTofu / Terraform](/v2/providers/)).

## Checklist Before Migrating Live Resources {#checklist}

Before migrating, inventory existing Forms, backing data (KV, ObjectBucket,
SQLite, Actor state, Workflow history), references, and retention requirements.
Follow your Host's migration guide to avoid dual-ownership or accidental data
deletion. This repository publishes neutral specifications and does not certify
migration outcomes on any specific Host.

## Related Links {#references}

- Protocol specification: [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)
- Providers: [Use with OpenTofu / Terraform](/v2/providers/)
- Historical packages: [Host API v1 Package Archive](/v1/)
- Repository: [`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms) (Takos Inc.)
