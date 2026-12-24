# Takoform Forms

Portable resource contracts for JavaScript edge applications: Workers, custom domains, SQLite databases and migrations, KV namespaces, object buckets, queues, cron schedules, stateful actors, and OCI containers. Each Form defines a resource's desired configuration, runtime interfaces, ownership, updates, deletion guards, Exit Grace export, and failure recovery.

The publisher is Takos Inc. ([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)). These Forms and Meters follow the same neutral Takoform rules as those from any other publisher. The reference site is [edge.forms.takoform.com](https://edge.forms.takoform.com/); the shared protocol is [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/).

## Choose a Form or Meter

Start with the [Edge Forms 2.0.0 & Edge Meters 2.0.0 guide](spec/guides/index.md) and the [Edge Forms 2.0.0 Common Contract](spec/guides/common-v2.md). Edge Forms `2.0.0` specifies 11 Forms built directly on open `workerd` and `@cloudflare/workers-types` runtime interfaces plus 9 Settlement Profile Meters in [Edge Meters 2.0.0](spec/meters/2.0.0/index.md).

- [Use a Host](spec/guides/use-host.md): discover via `GET /.well-known/takoform`, check `GET {baseUrl}/forms` and Offerings, then create, observe, update, export, and delete resources.
- [Terraform and OpenTofu](spec/guides/providers.md): target Edge Forms `2.0.0` (or deprecated `1.0.0`) with `takos-inc/takoform` and `takos-inc/edge` from Terraform Registry or OpenTofu Registry.
- [Migration and historical specs](spec/guides/migration.md): `1.0.0` to `2.0.0` migration table and retention boundaries for deprecated `1.0.0`, historical `0.x` (legacy Host API v2), and Host API v1 packages.
- [Edge v2 conformance suite](conformance/edge-v2/cases.json): 56 executable black-box conformance oracles (`T-WRK-01` through `T-CNT-06`) and a portable runner (`conformance/edge-v2/runner.mjs`).
- [Form inventory](forms/README.md): historical `0.x` specification anchors and retained v1 package history.

Edge Forms `2.0.0` and Edge Meters `2.0.0` are authored in plain English under `spec/forms/<Kind>/2.0.0/index.md` and `spec/meters/2.0.0/index.md`. Deprecated `1.0.0` and historical `0.x` specifications remain frozen in Japanese at their original paths. Each Form has its own version-fixed HTTPS URL (`.../forms/<Kind>/<version>/`, with trailing slash) and each Meter has a version-fixed `ExactUrl` (`.../meters/<slug>/<version>`, without trailing slash).

## What this repository contains

| Material | Status and use |
| --- | --- |
| Edge Forms `2.0.0` & Edge Meters `2.0.0` (`takoform.com/v1`) | Current stable: 11 English normative Form specifications, the shared `spec/guides/common-v2.md` contract, the Edge Meters `2.0.0` catalog (9 canonical Meter `ExactUrl` definitions), and the 56-oracle conformance suite (`conformance/edge-v2/`). All 13 normative documents are anchored in [`spec/forms.freeze.json`](spec/forms.freeze.json). |
| Edge Forms `1.0.0` & Edge Meters `1.0.0` (`takoform.com/v1`) | Deprecated (frozen): 18 Japanese Form specifications and 23 Meter `ExactUrl` definitions, retained unchanged in [`spec/forms.freeze.json`](spec/forms.freeze.json). |
| Historical `0.x` Form specifications (legacy `forms.takoform.com/v2`) | 30 retained version-fixed Markdown documents across 18 resource kinds, anchored unchanged in [`spec/forms.freeze.json`](spec/forms.freeze.json) (62 total frozen documents). |
| Selected v1 source | 17 Forms, 8 Interfaces, and 7 Bindings. The Actor/Workflow successors are unsigned and unpublished. |
| Installed v1 publisher evidence | The signed set [`e7f8a39311dd011b8467e97e7f300cabb9a6b06c`](forms/trust/sets/e7f8a39311dd011b8467e97e7f300cabb9a6b06c/) pins its earlier 17-package roster. The signed site build uses that roster, not the newer source selection. |
| Additional v1 candidates | Container v1 source packages and Vector/runtime experiments remain outside the selected v1 publisher roster. See the [documentation map](docs/README.md#candidate-and-design-notes). |

The [inventory](forms/README.md#v1-package-history) explains the retained release roots and evidence-only material. Local verification checks bytes and identities. Anonymous readback is a separate observation of public content. Neither proves that a Host has installed, admitted, or activated a Form, or that a resource is available to use.

## Forms, Interfaces and Bindings

| Term | Meaning |
| --- | --- |
| Form | The contract for one resource kind, including its identity, desired state, runtime bindings, and lifecycle. |
| Interface | The operations and semantics exposed by a resource or runtime. |
| Binding | A named capability made available to application code through an Interface. |
| Form Package (v1) | One historical v1 Form Definition, its package index, and data-only fixtures, verified as one byte set. |

In historical Host API v1, a four-field FormRef identifies the Definition, while a package digest identifies its full byte closure. For example, this is the selected [SQLiteDatabase package's](forms/candidates/edge.forms.takoform.com/sqlite-database/package-index.json) FormRef:

```json
{
  "apiVersion": "edge.forms.takoform.com",
  "kind": "SQLiteDatabase",
  "definitionVersion": "0.1.0",
  "schemaDigest": "sha256:c72eeb66ef96c4679b5c724fa1219d71c89bb7eeb9e543d73d868ec41bddddfe"
}
```

Takoform v1 (`takoform.com/v1`) and historical `0.x` specifications use the exact Form URL instead. The [migration guide](spec/guides/migration.md) explains why these are distinct identities.

## Work locally

Use the tool versions in [`package.json`](package.json), [`go.mod`](go.mod), and the [quality workflow](.github/workflows/quality.yml): Bun 1.3.14, Go 1.25.8, and Node.js 26.1.0. Node.js must provide `node:sqlite` with `setAuthorizer` (24.10 or newer); Git 2.45 or newer must also be on `PATH`. Keep complete Git history; the integrity and freeze checks need the pinned historical objects locally.

```console
bun install --frozen-lockfile
go mod download
bun run check
```

The complete gate checks formatting, owner boundaries, package generation, history, trust evidence, frozen Form sources, rendered site candidates, static analysis, compilation, portable tests (including the 56-oracle Edge v2 conformance suite), and build. It uses disposable site directories and performs no publication. Focused checks and browser verification are described in [site maintenance](docs/site.md#build-and-verify).

To list or run the Edge Forms `2.0.0` black-box conformance runner against a live Takoform v1 Host:

```console
node conformance/edge-v2/runner.mjs --list
node conformance/edge-v2/runner.mjs --endpoint https://host.example --token "$TAKOFORM_TOKEN" --json
```

To inspect one v1 candidate using the pinned Core v1.1.0 verifier:

```console
go run ./cmd/form-package verify forms/candidates/edge.forms.takoform.com/module-worker
```

The repository defines contracts and publishes their reference material. Hosts implement them; Providers map them to client configuration and state. For maintainers, the [documentation map](docs/README.md) links the source boundaries, [package publication procedure](docs/publishing.md), and [site maintenance procedure](docs/site.md).
