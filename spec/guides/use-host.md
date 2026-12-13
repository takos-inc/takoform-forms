---
title: Use a Takoform v1 Host
description: "Step-by-step Takoform v1 (takoform.com/v1) HTTP workflow: /.well-known/takoform discovery, /forms catalog, CRUD, idempotency, and Settlement."
---

# Use a Takoform v1 Host

This guide walks through creating, inspecting, updating, and deleting an
`EdgeKVNamespace 1.0.0` resource over the
[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) (`takoform.com/v1`).
All requests below use a fictional Host (`host.example`) for illustration.

- Full Core and Settlement transcripts: [Takoform v1 Worked Examples](https://takoform.com/spec/v1/examples)
- Declarative management with OpenTofu or Terraform: [Use with OpenTofu / Terraform](/v2/providers/)

## 1. Discover the Host and Check Supported Forms {#discovery-and-forms}

Fetch `GET https://host.example/.well-known/takoform` without authentication.
Verify `"api": "takoform.com/v1"`, then read `baseUrl` (for example
`https://host.example/v1`), `authentication.schemes`, `publicForms`, `login`,
`privateInputs`, optional `settlement`, and `limits`. Send all subsequent API
requests under `baseUrl`, never follow `3xx` redirects automatically, and never
send credentials outside `baseUrl`'s origin.

Form URLs are exact identifiers including the trailing slash:

```text
https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/
```

```http
GET /.well-known/takoform HTTP/1.1
Host: host.example

GET /v1/forms?form=https%3A%2F%2Fedge.forms.takoform.com%2Fforms%2FEdgeKVNamespace%2F1.0.0%2F HTTP/1.1
Host: host.example
```

When `Discovery.publicForms` is `true`, `GET {baseUrl}/forms` needs no
authentication. Confirm that `items` contains the exact Form URL along with the
`update` and `privateInputs` capabilities you need.

If `Discovery.login` is `true`, clients can sign in programmatically via
`POST {baseUrl}/login` and `POST {baseUrl}/login/{id}/poll`, and confirm the
active account via `GET {baseUrl}/me`.

When `Discovery.settlement` is present ([Settlement Profile](https://takoform.com/spec/v1/settlement)),
inspect `GET {baseUrl}/offerings?form=...` for active `Offering` IDs, revisions,
and metered components referencing [Edge Meters 1.0.0](/meters/1.0.0/). For paid
Offerings, open or select an active `Allowance` via `POST {baseUrl}/allowances`
and pass it in the `settlement` object at creation time.

## 2. Create a Resource {#create}

```http
POST /v1/resources HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000001

{
  "form": "https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/",
  "name": "page-cache",
  "spec": {}
}
```

In Takoform v1, `name` is unique within the authenticated Principal's namespace
(there is no `space` field). You may attach an optional immutable
`clientReference` (up to 128 Unicode scalar values). [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/)
takes an empty `spec: {}`.

On a Settlement-enabled Host with a paid Offering, include `settlement`:

```json
{
  "form": "https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/",
  "name": "page-cache",
  "spec": {},
  "settlement": {
    "offering": { "id": "kv-standard", "revision": "r1" },
    "allowanceId": "alw_01"
  }
}
```

The Host returns an Operation: `200 OK` if completed synchronously, or
`202 Accepted` with `Retry-After` if pending. Poll `GET {baseUrl}/operations/{id}`
until `status` reaches `"succeeded"` or `"failed"`. While `status` is `"pending"`
with `reconciling: true`, the Host is reconciling an uncertain effect — do not
start a duplicate create.

## 3. Inspect State {#read}

Read recorded state via `GET {baseUrl}/resources/{uid}` or force a live target
read via `GET {baseUrl}/resources/{uid}?refresh=true`. Check `generation`,
`confirmed`, `observedAt`, `phase` (`"pending" | "idle" | "deleting" | "error"`),
`observed`, `output`, and `lastError`. Creating an `EdgeKVNamespace` does not
bind it to any Worker; wire it through a [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/)
`kvBindings` entry.

## 4. Update a Resource {#update}

```http
PUT /v1/resources/res_kv_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000002
Expected-Generation: 1

{ "spec": {} }
```

Updates and deletes require `Expected-Generation` for optimistic concurrency.
Sending an unchanged normalized `spec` on an `"idle"` confirmed resource (without
`privateInputs` or `force: true`) returns `204 No Content` as a safe no-op with
no new generation or charge. Pass `"force": true` to request explicit target
reconciliation.

Mutable Forms ([WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/),
[WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/),
[AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/),
[QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/),
[Container 1.0.0](/forms/Container/1.0.0/),
[ContainerService 1.0.0](/forms/ContainerService/1.0.0/)) replace `spec` in place via `PUT`.
Immutable revisions ([WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/),
[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/),
[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/)) require creating a new
Resource and updating [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/)
to shift traffic.

## 5. Delete a Resource {#delete}

Fetch the latest `generation` and send `DELETE {baseUrl}/resources/{uid}` with a
fresh `Idempotency-Key`, `Expected-Generation`, and no body:

```http
DELETE /v1/resources/res_kv_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000003
Expected-Generation: 1
```

If any live Resource still references this UID, the Host rejects deletion before
side effects with `409 dependency-conflict`. Export needed data before deleting.
Deleting a Resource is always free under the Settlement Profile.

## Lost Responses, Idempotency & Secrets {#idempotency}

If a response is lost in transit, retry with the exact same principal, route,
body, and `Idempotency-Key` within `Discovery.limits.replayWindowSeconds`. Do
not mint a new key or rename the Resource on timeout. After the replay window
expires, reconcile state via `GET {baseUrl}/resources/{uid}` and
`GET {baseUrl}/operations`.

Pass secret values for [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/),
[Container 1.0.0](/forms/Container/1.0.0/), or
[ContainerService 1.0.0](/forms/ContainerService/1.0.0/) exclusively in `privateInputs` per
[Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) — never
in `spec`, URLs, logs, or version control.

## Uploading Code & Data Artifacts {#artifacts}

[WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/),
[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/), and
[SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/) accept an HTTPS
manifest URL and its exact SHA-256 digest. The Host fetches, verifies, and
retains the manifest and referenced files so the Resource remains recoverable
even if the origin URL goes offline later.

## Streaming Unknown-Length Objects {#object-stream}

[ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/) natively supports unknown-length
`ReadableStream<Uint8Array>` bodies on `put` and `uploadPart` (counting bytes to
normal EOF). Omit `contentLength` when the length is unknown; `contentLength: 0`
explicitly asserts an empty body.

Verify Host support for:
- `https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`
- `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`
- `https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`

Bind the bucket in `WorkerVersion 1.0.0` (example UIDs):

```json
{
  "worker": { "resourceUid": "res_worker_01" },
  "bundle": { "resourceUid": "res_bundle_01" },
  "handlers": ["fetch"],
  "bucketBindings": [
    { "name": "OBJECTS", "resource": { "resourceUid": "res_bucket_01" } }
  ]
}
```

Inside the Worker's `fetch` handler:

```js
const { etag, size } = await env.OBJECTS.put(key, request.body, {
  ifNoneMatch: "*",
});
```

## Serving Static Assets Without Worker Code {#static-assets}

Create a [StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/) and a
[ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/), then create a
[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) without a `bundle`:

```json
{
  "worker": { "resourceUid": "res_worker_01" },
  "handlers": [],
  "assets": {
    "bundle": { "resourceUid": "res_assets_01" },
    "runWorkerFirst": false,
    "notFoundHandling": "none"
  }
}
```

Route 10000 basis points to that Version via
[WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) and attach a
[WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/) or
[WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/). Setting
`notFoundHandling: "single_page_application"` requires a root `index.html` in
the asset manifest.

## Adding and Removing Actor or Workflow Classes {#actor-workflow-lifecycle}

- **New Worker:** Create an empty [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/), create [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/) or [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/) first, then deploy a `WorkerVersion 1.0.0` exporting the class and binding it.
- **Live Worker (adding a class):** Roll all weighted versions in `WorkerDeployment 1.0.0` to versions that export the class first, then create the Namespace/Workflow (otherwise creation fails with `409 dependency-conflict`).
- **Live Worker (removing a class):** Deploy an intermediate `WorkerVersion 1.0.0` that keeps the class export but removes the binding, delete all old Versions referencing the Namespace/Workflow, delete the Namespace/Workflow, and finally deploy a Version without the class export.
