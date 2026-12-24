---
title: Edge Forms 2.0.0 Common Contract
description: Shared Takoform v1 validation, private inputs, external artifact integrity, Exit Grace export protocol, error codes, and Interfaces for Edge Forms 2.0.0.
---

# Edge Forms 2.0.0 Common Contract

ExactUrl: `https://edge.forms.takoform.com/v2/common-v2/`. Status: Stable (2.0.0), 2026-12-22. License: MIT. Base Namespace: `https://edge.forms.takoform.com`.

Every Edge `2.0.0` Form, Interface, and Meter inherits this document and conforms to [Takoform v1 Authoring Contracts](https://takoform.com/spec/v1/authoring) and [Takoform v1 Core HTTP Protocol](https://takoform.com/spec/v1/http). Individual Form specifications omit rules stated here.

## 1. Identity, Notation, and Validation (`authoring.md`, Sections 1 and 2.2) {#identity}

Forms use `https://edge.forms.takoform.com/forms/<Name>/2.0.0/`. Interfaces use `https://edge.forms.takoform.com/interfaces/<name>/2.0.0`. Meters use `https://edge.forms.takoform.com/meters/<name>/2.0.0`.

This specification uses the JSON types from [Takoform v1 Overview, Section 2.3](https://takoform.com/spec/v1/#23-notation) (`Integer`, `Timestamp`, `Identifier`, `ExactUrl`) plus four shorthands:

```ts
type Sha256Hex = string;                               // ^[0-9a-f]{64}$
type ResourceRef = { resourceUid: Identifier };
type ArtifactManifestRef = { url: ExactUrl; sha256: Sha256Hex };
type ManifestFile = { path: string; url: ExactUrl; sha256: Sha256Hex };
```

- Unknown `spec` members and unexpected `null` values MUST be rejected synchronously at admission with `invalid-spec` (`422`). Optional fields with declared defaults materialize into normalized `Resource.spec`.
- Modifying any member marked `(immutable)` MUST fail synchronously with `invalid-spec` (`422`).
- Two normalized `spec` objects are equal for no-op `PUT` detection under RFC 8259 JSON equality (IEEE-754 numeric equality, object key order ignored, array order preserved unless a Form specifies sorting).

## 2. Private Inputs (`authoring.md`, Section 2.3; `http.md`, Sections 5.4 and 8) {#private-inputs}

- Unless a Form explicitly permits `privateInputs`, a Host MUST reject any request carrying `privateInputs` (including `{}`) synchronously with `invalid-spec` (`422`).
- Non-string member values inside `privateInputs` MUST fail synchronously with `invalid-request` (`400`).
- Dynamic secret names MUST match `^[A-Z][A-Z0-9_]{0,63}$` and MUST NOT start with `TAKOFORM_` or `CLOUDFLARE_`. Secret values MUST be UTF-8 strings from `0` to `32768` bytes.
- On `PUT {root}/resources/{uid}`, omitting top-level `privateInputs` preserves all existing confirmed secrets (or the latest accepted unconfirmed secrets while `confirmed` is `null`). Providing `privateInputs` (including `{}`) stages a full replacement of all stored secrets; omitting any secret required by the updated `spec` or supplying an undeclared secret MUST fail synchronously with `invalid-spec` (`422`), and staged secrets commit only when the Operation succeeds.
- A Host MUST NOT place `privateInputs` values in `spec`, `observed`, `output`, errors, or logs.

## 3. External Artifact and Image Integrity (`authoring.md`, Section 2.6) {#artifact-integrity}

When a Form fetches Client-supplied `ArtifactManifestRef` URLs or digest-pinned OCI image references (`<registry>/<repo>@sha256:<hex64>`), the Host MUST enforce four rules:

1. Fetch only `https://` URLs with no userinfo and no ambient Host or Operator credentials. Resolve DNS before connecting, block `0.0.0.0/8`, `::/128`, loopback, link-local (`169.254.0.0/16`, `fe80::/10`), RFC 1918, CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), IPv4-mapped IPv6 (`::ffff:0:0/96`), multicast, reserved broadcast ranges (`240.0.0.0/4`), and internal execution-target addresses, and pin the TCP connection to the validated resolved IP address so DNS rebinding cannot bypass the check.
2. For `ArtifactManifestRef` manifest and file URLs, fetch with `redirect: "manual"` (rejecting any `3xx` redirect with `artifact_fetch_failed`) and `Accept-Encoding: identity` (rejecting any non-`identity` `Content-Encoding`). Verify the manifest SHA-256 against exact wire bytes before parsing JSON, and verify every referenced file's SHA-256 against exact wire bytes before activating the deployment. For OCI registry image pulls, every redirect target MUST pass the same DNS-pinned SSRF validation before connection, the Host MUST NOT forward `Authorization` or `registryAuthSecret` credentials across cross-origin redirects, and manifest, config, and layer digests MUST match before starting any container.
3. Enforce artifact bounds: manifest JSON at most `1 MiB`, at most `2048` files per manifest, single file at most `16 MiB`, and aggregate manifest payload at most `128 MiB`. Relative file paths MUST be clean POSIX paths with no `..`, leading `/`, `\`, `?`, `#`, or duplicate entries.
4. Never place pre-signed query-token URLs or download credentials in `spec` (`ExactUrl` forbids `?`). Private OCI registry pulls carry credentials only via `Container.spec.registryAuthSecret` in `privateInputs`. Private `Worker` or `SQLiteMigration` bundles use Host-advertised `{root}/ext/...` staging routes rather than embedding credentials in manifest URLs.

## 4. Observable State, Outputs, and Capabilities (`authoring.md`, Section 2.4) {#observed}

- Every Form's `observed` object MUST include `exists: boolean`. Out-of-band deletion MUST return HTTP `200` with `observed: { exists: false }` on `GET {root}/resources/{uid}?refresh=true`, never HTTP `404`.
- Every Form's `observed` object MAY include `capabilities?: Record<string, boolean | Integer | string | string[]>` advertising optional execution-target features. Clients feature-detect through `observed.capabilities` or runtime `typeof`.
- `output` carries only non-secret values needed to consume the Resource.

## 5. References, Deletion, and Reconciliation (`authoring.md`, Sections 2.5 and 2.6; `http.md`, Sections 3.1 and 5.6) {#references}

- Every `ResourceRef` in a request body MUST resolve to a live Resource readable and referenceable by the Principal; otherwise admission MUST fail synchronously with `reference-not-found` (`422`).
- If the referencing Form or Interface declares mutating access on a readable target and the Principal lacks permission for that mutation, admission MUST fail synchronously with `forbidden` (`403`).
- If the target does not satisfy the required Interface or allowed Form set, or if adding the reference creates a cycle, admission MUST fail synchronously with `invalid-spec` (`422`).
- If the target has `confirmed === null`, is in `phase: "deleting"`, or violates Form readiness or exclusivity rules (such as single-owner `Worker.spec.bindings.actors` or single-consumer `QueueConsumer`), admission MUST fail synchronously with `dependency-conflict` (`409`), or `resource-busy` (`409`) if Form-locked.
- Deleting a Resource that another live Resource (or pending create/update) still references MUST fail synchronously with `dependency-conflict` (`409`).
- Deleting a Resource MUST destroy only the managed entity owned by that Form and MUST NOT delete referenced Resources.
- When an action ends in an uncertain state (`reconciling: true`, `effect: "unknown"`), the Host MUST reconcile idempotently using the Form's reconciliation identity before marking the Operation terminal.

## 6. Synchronous Admission Rejections and Asynchronous Error Codes (`authoring.md`, Section 2.5; `http.md`, Section 10) {#errors}

Synchronous admission rejections create no Operation and MUST return an RFC 9457 `application/problem+json` response using Core problem types (`https://takoform.com/v1/problems/<name>`):

| HTTP Status and Core Problem Type | Synchronous Admission Condition |
| --- | --- |
| `400 invalid-request` | Malformed envelope, non-string `privateInputs` value, or invalid/conflicting query parameters |
| `403 forbidden` | Principal lacks required permission (including mutating target reference or quota/policy prohibition) |
| `409 name-conflict` | Live Resource `name` or unique external identifier (such as `CustomDomain.spec.hostname`) already claimed |
| `409 dependency-conflict` | Target unconfirmed, deleting, fails Form exclusivity (single-owner actor, single queue consumer), or delete blocked by live references |
| `422 invalid-spec` | Invalid `spec` field, immutable field change, duplicate binding/secret name, missing/undeclared `privateInputs` key, malformed `registryAuthSecret`, unsupported capability/flag/shape/egress/schedule, or incompatible reference Interface |
| `422 reference-not-found` | Referenced `resourceUid` is absent, deleted, or unreadable |

Asynchronous execution failures occur after acceptance and record `Operation.error.code` and `Operation.effect`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `artifact_fetch_failed` | `none` | External manifest, file, or OCI image unreachable, redirected (for artifacts), or blocked by SSRF policy |
| `artifact_integrity_failed` | `none` | SHA-256 mismatch, disallowed encoding, malformed manifest JSON, or size/count limit exceeded |
| `name_conflict` | `none` | Unique external identifier claimed concurrently in execution target after admission |
| `quota_exceeded` | `none` | Principal or Host capacity limit reached during provisioning |
| `target_unavailable` | `unknown` | Execution target unreachable or timed out; safe to reconcile |
| `health_check_failed` | `none` | New deployment or container failed readiness probe; prior revision kept |

## 7. Data Access and Exit Grace (`authoring.md`, Section 2.7) {#exit-grace}

Stateful Forms (`SQLiteDatabase`, `KVNamespace`, `ObjectBucket`, `ActorNamespace`) MUST support read-only data export via `GET {root}/ext/edge-v2/export/{uid}` without requiring `PUT {root}/resources/{uid}`, so export succeeds during write-restricted exit grace periods. Export routes MUST enforce the same Principal authentication and read authorization as `GET {root}/resources/{uid}` (`401`, `403`, `404` per `http.md`, Section 3.1), MUST return `Cache-Control: no-store` (`http.md`, Section 1.4), and MUST NOT expose credentials in `output`. Combining `?key=` with `?cursor=` or `?limit=` on `ObjectBucket`, or combining `?actorId=` with `?cursor=` or `?limit=` on `ActorNamespace`, MUST fail synchronously with `invalid-request` (`400`).

| Form | Route and Query Parameters | `200 OK` Response Format |
| --- | --- | --- |
| `SQLiteDatabase` | `GET {root}/ext/edge-v2/export/{uid}` | `Content-Type: application/vnd.sqlite3` streaming a consistent SQLite 3 database snapshot |
| `KVNamespace` | `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` | `Content-Type: application/x-ndjson` lines `{"key":string,"valueBase64":string,"metadata":unknown\|null,"expiration":number\|null}` with optional `X-Next-Cursor` header when more pages remain |
| `ObjectBucket` | `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` | `Content-Type: application/json` body `{"objects":[{"key":string,"size":number,"etag":string,"uploaded":string,"httpMetadata":object\|null,"customMetadata":object\|null}],"nextCursor":string\|null}` |
| `ObjectBucket` (object bytes) | `GET {root}/ext/edge-v2/export/{uid}?key=<url-encoded-key>` | Raw object byte stream with `ETag` and stored HTTP metadata headers (`404` if absent) |
| `ActorNamespace` (index) | `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` | `Content-Type: application/json` body `{"actors":[{"actorId":string}],"nextCursor":string\|null}` listing persisted hex actor IDs |
| `ActorNamespace` (actor state) | `GET {root}/ext/edge-v2/export/{uid}?actorId=<hexId>` | `Content-Type: application/vnd.sqlite3` streaming the actor SQLite snapshot (which MUST contain both SQL tables and `ctx.storage` KV entries for SQLite-backed actors), or `application/x-ndjson` of KV entries for KV-only actors |

When a Host pauses compute during suspension or exit grace, active HTTP traffic, cron ticks, queue delivery, and container instances MAY stop, while stored state and export routes MUST remain readable. Restoring normal standing MUST resume compute without recreating stateful Resources.

## 8. Shared Interfaces (`authoring.md`, Section 3) {#interfaces}

| Interface ExactUrl (`/interfaces/...`) | Access | Required `output` / `observed` and Operational Contract |
| --- | --- | --- |
| `http-origin/2.0.0` | Read-only | `output.url` (`ExactUrl`), `observed.exists`, `observed.ready: boolean`. Serves HTTPS traffic for attached `CustomDomain` (`Container` satisfies this contract only when `confirmed.spec.exposure === "public"`). |
| `sqlite-database/2.0.0` | Mutating | `observed.exists`, `observed.sqliteVersion: string`. Exposes portable `D1Database` runtime binding and accepts `SQLiteMigration`. |
| `kv-namespace/2.0.0` | Mutating | `observed.exists`. Exposes `KVNamespace` runtime binding. |
| `object-bucket/2.0.0` | Mutating | `observed.exists`. Exposes portable `R2Bucket` runtime binding. |
| `message-queue/2.0.0` | Mutating | `observed.exists`, `output.queueName: string`. Accepts `Queue` sends and `QueueConsumer` attachment. |
| `actor-namespace/2.0.0` | Mutating | `observed.exists`, `observed.className: string`. Exposes `DurableObjectNamespace` runtime binding. |
| `http-service/2.0.0` | Read-only | `observed.exists`, `observed.ready: boolean`. Exposes `Fetcher` runtime binding for Worker invocations (`Worker` or `Container`). |
