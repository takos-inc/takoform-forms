# Takoform Forms

Resource contracts for JavaScript edge applications: Workers, storage,
queues, durable workflows and actors. Each Form defines a resource's inputs,
runtime interfaces, ownership, updates, deletion and recovery.

The publisher is **Takos Inc.**
([`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)).
These Forms and Meters use the same neutral Takoform rules as those from any
other publisher. The reference site is
[edge.forms.takoform.com](https://edge.forms.takoform.com/); the shared
protocol is [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/).

## Choose a Form or Meter

Start with the [Edge Forms 1.0.0 & Edge Meters 1.0.0 guide](spec/guides/index.md).
It connects common tasks to the 18 Edge Forms `1.0.0` and 23 Edge Meters `1.0.0`:
delivering a Worker, connecting storage, processing queued work, running a
durable workflow, calling an actor or container, and accounting for usage under
the Settlement Profile.

- [Use a Host](spec/guides/use-host.md): discover via `GET /.well-known/takoform`,
  check `GET {baseUrl}/forms` and Offerings, then create, observe, update and
  delete resources.
- [Terraform and OpenTofu](spec/guides/providers.md): use the published
  `takos-inc/edge` (`v1.0.0`) and `takos-inc/takoform` (`v1.0.0`) providers from
  Terraform Registry or OpenTofu Registry.
- [Migration and historical specs](spec/guides/migration.md): boundaries between
  current Takoform v1 (`1.0.0`), retained historical `0.x` (legacy Host API v2),
  and retained Host API v1 packages.
- [Form inventory](forms/README.md): historical `0.x` specification anchors and
  retained v1 package history.

The authored specifications are Japanese normative documents under
`spec/forms/<Kind>/<version>/index.md` and `spec/meters/<version>/index.md`.
Each Form has its own version-fixed HTTPS URL (`.../forms/<Kind>/<version>/`)
and each Meter has a version-fixed `ExactUrl` (`.../meters/<slug>/<version>`,
without a trailing slash); there is no aggregate Edge release or separately
numbered Specification stream. English site navigation can present the Japanese
original with a language notice; it is not a translated specification.

## What this repository contains

| Material | Status and use |
| --- | --- |
| Edge Forms `1.0.0` & Edge Meters `1.0.0` (`takoform.com/v1`) | 18 version-fixed Form specifications and the Edge Meters `1.0.0` catalog (23 canonical Meter `ExactUrl` definitions), anchored in [`spec/forms.freeze.json`](spec/forms.freeze.json). Freezing makes exact bytes eligible for URL publication; it does not establish Provider compatibility or Host support. |
| Historical `0.x` Form specifications (legacy `forms.takoform.com/v2`) | 30 retained version-fixed Markdown documents across 18 resource kinds, also anchored unchanged in [`spec/forms.freeze.json`](spec/forms.freeze.json) (49 total frozen documents). |
| Selected v1 source | 17 Forms, 8 Interfaces and 7 Bindings. The Actor/Workflow successors are unsigned and unpublished. |
| Installed v1 publisher evidence | The signed set [`e7f8a39311dd011b8467e97e7f300cabb9a6b06c`](forms/trust/sets/e7f8a39311dd011b8467e97e7f300cabb9a6b06c/) pins its earlier 17-package roster. The signed site build uses that roster, not the newer source selection. |
| Additional v1 candidates | Container v1 source packages and Vector/runtime experiments remain outside the selected v1 publisher roster. See the [documentation map](docs/README.md#candidate-and-design-notes). |

The [inventory](forms/README.md#v1-package-history) explains the retained release
roots and evidence-only material. Local verification checks bytes and identities.
Anonymous readback is a separate observation of public content. Neither proves
that a Host has installed, admitted or activated a Form, or that a resource is
available to use.

## Forms, Interfaces and Bindings

| Term | Meaning |
| --- | --- |
| Form | The contract for one resource kind, including its identity and lifecycle. |
| Interface | The operations and semantics exposed by a resource or runtime. |
| Binding | A named capability made available to application code through an Interface. |
| Form Package (v1) | One Form Definition, its package index and data-only fixtures, verified as one byte set. |

In v1, a four-field FormRef identifies the Definition, while a package digest
identifies its full byte closure. For example, this is the selected
[SQLiteDatabase package's](forms/candidates/edge.forms.takoform.com/sqlite-database/package-index.json)
FormRef:

```json
{
  "apiVersion": "edge.forms.takoform.com",
  "kind": "SQLiteDatabase",
  "definitionVersion": "0.1.0",
  "schemaDigest": "sha256:c72eeb66ef96c4679b5c724fa1219d71c89bb7eeb9e543d73d868ec41bddddfe"
}
```

Takoform v1 (`takoform.com/v1`) and historical `0.x` specifications use the
exact Form URL instead. The
[migration guide](spec/guides/migration.md) explains why these are distinct
identities.

## Work locally

Use the tool versions in [`package.json`](package.json), [`go.mod`](go.mod) and
the [quality workflow](.github/workflows/quality.yml): Bun 1.3.14, Go 1.25.8 and
Node.js 26.1.0. Node.js must provide `node:sqlite` with `setAuthorizer`
(24.10 or newer); Git 2.45 or newer must also be on `PATH`. Keep complete Git history;
the integrity and freeze checks need the pinned historical objects locally.

```console
bun install --frozen-lockfile
go mod download
bun run check
```

The complete gate checks formatting, owner boundaries, package generation,
history, trust evidence, frozen Form sources, rendered site candidates,
static analysis, compilation, portable tests and build. It uses disposable
site directories and performs no publication. Focused checks and browser
verification are described in [site maintenance](docs/site.md#build-and-verify).

To inspect one v1 candidate using the pinned Core v1.1.0 verifier:

```console
go run ./cmd/form-package verify forms/candidates/edge.forms.takoform.com/module-worker
```

The repository defines contracts and publishes their reference material.
Hosts implement them; Providers map them to client configuration and state.
For maintainers, the [documentation map](docs/README.md) links the source
boundaries, [package publication procedure](docs/publishing.md) and
[site maintenance procedure](docs/site.md).
