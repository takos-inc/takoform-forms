---
title: Use a Takoform v1 Host
description: "Step-by-step Takoform v1 (takoform.com/v1) HTTP workflow for Edge Forms 2.0.0: /.well-known/takoform discovery, /forms catalog, CRUD, idempotency, Exit Grace export, and Settlement."
---

# Use a Takoform v1 Host

This guide walks through creating, inspecting, updating, exporting, and deleting Edge Forms `2.0.0` resources over the [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) (`takoform.com/v1`). All requests below use a fictional Host (`host.example`) for illustration. For deprecated Edge Forms `1.0.0` resources, see [Migration & Historical Specs](/v2/migration/).

- Full Core and Settlement transcripts: [Takoform v1 Worked Examples](https://takoform.com/spec/v1/examples)
- Declarative management with OpenTofu or Terraform: [Use with OpenTofu / Terraform](/v2/providers/)
- Shared validation, artifact integrity, and export rules: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/)
- Repository: [`takos-inc/takoform-forms`](https://github.com/takos-inc/takoform-forms)

## 1. Discover the Host and Check Supported Forms {#discovery-and-forms}

Fetch `GET https://host.example/.well-known/takoform` without authentication. Verify `"api": "takoform.com/v1"`, then read `baseUrl` (for example `https://host.example/v1`), `authentication.schemes`, `publicForms`, `login`, `privateInputs`, optional `settlement`, and `limits`. Send all subsequent API requests under `baseUrl`, never follow `3xx` redirects automatically, and never send credentials outside `baseUrl`'s origin.

Form URLs are exact identifiers including the trailing slash:

```text
https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/
```

```http
GET /.well-known/takoform HTTP/1.1
Host: host.example

GET /v1/forms?form=https%3A%2F%2Fedge.forms.takoform.com%2Fforms%2FKVNamespace%2F2.0.0%2F HTTP/1.1
Host: host.example
```

When `Discovery.publicForms` is `true`, `GET {baseUrl}/forms` needs no authentication. Confirm that `items` contains the exact Form URL along with the `update` and `privateInputs` capabilities you need.

If `Discovery.login` is `true`, clients can sign in programmatically via `POST {baseUrl}/login` and `POST {baseUrl}/login/{id}/poll`, and confirm the active account via `GET {baseUrl}/me`.

When `Discovery.settlement` is present ([Settlement Profile](https://takoform.com/spec/v1/settlement)), inspect `GET {baseUrl}/offerings?form=...` for active `Offering` IDs, revisions, and metered components referencing [Edge Meters 2.0.0](/meters/2.0.0/). For paid Offerings, open or select an active `Allowance` via `POST {baseUrl}/allowances` and pass it in the `settlement` object at creation time.

## 2. Create a Resource {#create}

```http
POST /v1/resources HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000001

{
  "form": "https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/",
  "name": "page-cache",
  "spec": {}
}
```

In Takoform v1, `name` is unique within the authenticated Principal's namespace (there is no `space` field). You may attach an optional immutable `clientReference` (up to 128 Unicode scalar values). [KVNamespace 2.0.0](/forms/KVNamespace/2.0.0/) takes an empty `spec: {}`.

On a Settlement-enabled Host with a paid Offering, include `settlement`:

```json
{
  "form": "https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/",
  "name": "page-cache",
  "spec": {},
  "settlement": {
    "offering": { "id": "kv-standard", "revision": "r1" },
    "allowanceId": "alw_01"
  }
}
```

The Host returns an Operation: `200 OK` if completed synchronously, or `202 Accepted` with `Retry-After` if pending. Poll `GET {baseUrl}/operations/{id}` until `status` reaches `"succeeded"` or `"failed"`. While `status` is `"pending"` with `reconciling: true`, the Host is reconciling an uncertain effect; do not start a duplicate create.

## 3. Inspect State {#read}

Read recorded state via `GET {baseUrl}/resources/{uid}` or force a live target read via `GET {baseUrl}/resources/{uid}?refresh=true`. Check `generation`, `confirmed`, `observedAt`, `phase` (`"pending" | "idle" | "deleting" | "error"`), `observed`, `output`, and `lastError`. Creating a `KVNamespace` does not bind it to any Worker; wire it through a [Worker 2.0.0](/forms/Worker/2.0.0/) `bindings.kv` entry.

## 4. Update a Resource {#update}

Mutable Forms ([Worker 2.0.0](/forms/Worker/2.0.0/), [CustomDomain 2.0.0](/forms/CustomDomain/2.0.0/), [SQLiteMigration 2.0.0](/forms/SQLiteMigration/2.0.0/), [Queue 2.0.0](/forms/Queue/2.0.0/), [QueueConsumer 2.0.0](/forms/QueueConsumer/2.0.0/), [CronTrigger 2.0.0](/forms/CronTrigger/2.0.0/), [Container 2.0.0](/forms/Container/2.0.0/)) update `spec` in place via `PUT` with `Expected-Generation`:

```http
PUT /v1/resources/res_worker_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000002
Expected-Generation: 1

{
  "spec": {
    "compatibilityDate": "2026-04-01",
    "compatibilityFlags": ["nodejs_compat"],
    "code": {
      "manifest": {
        "url": "https://artifacts.example.com/api-v2/worker-manifest.json",
        "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
      }
    },
    "bindings": {
      "kv": { "CACHE": { "resourceUid": "res_kv_01" } }
    }
  }
}
```

Sending an unchanged normalized `spec` on an `"idle"` confirmed Resource (without `privateInputs` or `force: true`) returns `204 No Content` as a safe no-op with no new generation or charge. Pass `"force": true` to request explicit target reconciliation.

## 5. Export Data and Delete a Resource {#delete}

Before deleting a stateful Resource (`SQLiteDatabase`, `KVNamespace`, `ObjectBucket`, or `ActorNamespace`), export its data over the read-only Exit Grace route (no `PUT` required):

```http
GET /v1/ext/edge-v2/export/res_kv_01?limit=1000 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
```

Fetch the latest `generation` and send `DELETE {baseUrl}/resources/{uid}` with a fresh `Idempotency-Key`, `Expected-Generation`, and no body:

```http
DELETE /v1/resources/res_kv_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000003
Expected-Generation: 1
```

If any live Resource still references this UID, the Host rejects deletion before side effects with `409 dependency-conflict`. Deleting a Resource is always free under the Settlement Profile.

## Lost Responses, Idempotency & Secrets {#idempotency}

If a response is lost in transit, retry with the exact same principal, route, body, and `Idempotency-Key` within `Discovery.limits.replayWindowSeconds`. Do not mint a new key or rename the Resource on timeout. After the replay window expires, reconcile state via `GET {baseUrl}/resources/{uid}` and `GET {baseUrl}/operations`.

Pass secret values for [Worker 2.0.0](/forms/Worker/2.0.0/) or [Container 2.0.0](/forms/Container/2.0.0/) exclusively in `privateInputs` per [Core Protocol, Section 8](https://takoform.com/spec/v1/http#8-private-inputs). Never place secrets in `spec`, URLs, logs, or version control. On `PUT`, omitting `privateInputs` preserves existing secrets while supplying `privateInputs` stages a full replacement.

## Deploying Workers, Static Sites, and Object Storage {#worker-and-storage}

[Worker 2.0.0](/forms/Worker/2.0.0/) handles JS workers, static sites, or hybrid apps in one Resource. To serve a static site without a JS entrypoint, omit `code` and provide `assets`:

```json
{
  "compatibilityDate": "2026-04-01",
  "assets": {
    "manifest": {
      "url": "https://artifacts.example.com/site-v1/assets-manifest.json",
      "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    },
    "htmlHandling": "auto-trailing-slash",
    "notFoundHandling": "single-page-application"
  }
}
```

To use strongly consistent conditional object writes from a Worker bound to [ObjectBucket 2.0.0](/forms/ObjectBucket/2.0.0/) under `bindings.buckets.OBJECTS`, call the standard `R2Bucket`-compatible API directly:

```js
const stored = await env.OBJECTS.put(key, body, {
  onlyIf: { etagDoesNotMatch: "*" },
  httpMetadata: { contentType: "application/octet-stream" },
});
```

## Attaching and Replacing Actor Classes {#actor-lifecycle}

1. Create [ActorNamespace 2.0.0](/forms/ActorNamespace/2.0.0/) with its immutable `className`.
2. Deploy or update the owning [Worker 2.0.0](/forms/Worker/2.0.0/) exporting that class and binding it under `bindings.actors`.
3. Other Workers can call the namespace via `bindings.actorClients`. To replace the owning Worker without losing actor state, update `bindings.actors` off the old Worker before binding the new owner; delete the `ActorNamespace` only after removing all `actors` and `actorClients` references.
