---
title: ContainerService 1.0.0
description: Portable standalone serverless HTTP container service with scale-to-zero, public or private ingress, digest-pinned OCI images, and managed-platform-compatible egress and retirement.
formUrl: https://edge.forms.takoform.com/forms/ContainerService/1.0.0/
hostApi: takoform.com/v1
---

# ContainerService 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

## 1. Scope & Conformance {#conformance}

`ContainerService` deploys and operates one standalone, stateless HTTP container service from a digest-pinned `linux/amd64` OCI image. It is **independent of `ModuleWorker`**: a public `ContainerService` requires zero customer Worker resources.

- **Portable across runtimes:** The contract is designed to run behind managed serverless container platforms (e.g., Google Cloud Run Gen2, Fly Machines, AWS ECS Fargate, Azure Container Apps) as well as self-hosted OCI runtimes (e.g., Docker, Podman, Kubernetes/Knative, Kata/KVM) without provider-specific fields in `spec`, `observed`, or `output`.
- **Distinct from `Container 1.0.0`:** This Form has its own resource identity and leaves frozen [Container 1.0.0](../../Container/1.0.0/) untouched. Custom hostnames (`ContainerServiceDomain/1.0.0`), optional Worker private bindings (on a future compatible `WorkerVersion`), finite jobs, and stateful interactive sessions are separate Forms.
- **Capacity via Offering:** Machine capacity (vCPU, memory MiB, max platform slots, egress allowances) is declared by each Host's Offering through Settlement rather than inside `spec`, preserving identical application specs across providers with different CPU/memory units.
- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/ContainerService/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, SLA, or availability.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/ContainerService/1.0.0/"` (`update: true`, `privateInputs: true` or `false`, `interfaces: []`), a Host MUST implement all normative requirements below; any capability missing from an underlying runtime MUST be supplied by the Host adapter or the Host MUST decline to advertise support.
- **Normative Language:** `MUST`, `MUST NOT`, `SHOULD`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & Defaults {#input}

`spec` is a closed JSON object with the 8 fields below. Reject unknown keys, invalid types, `null`, implicit coercion, and ill-formed Unicode before side effects with `400 invalid-request` (HTTP/JSON envelope) or `422 invalid-spec`. Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth (Core §1.3). Unless stated as UTF-8 bytes, lengths count Unicode scalar values.

| Field | Required | Default | Type, Range & Semantics |
| --- | --- | --- | --- |
| `image` | Yes | — | HTTPS-accessible OCI registry reference pinned with immutable `@sha256:<64 lower hex>` (`<= 512` chars). Uses the image's `ENTRYPOINT`/`CMD`. |
| `port` | Yes | — | Integer `1..65535`. Runtime injects `PORT` matching this value; the app MUST listen on `0.0.0.0`. |
| `healthPath` | Yes | — | Absolute HTTP readiness `GET` path (`1..2048` chars). |
| `environment` | No | `{}` | Non-secret string map, max `64` keys (`^[A-Za-z_][A-Za-z0-9_]{0,63}$`), values `<= 4,096` scalars, no NUL (`U+0000`). MUST reject reserved runtime names (`PORT`, `TAKOFORM_*`, `CLOUDFLARE_*`). |
| `requiredSensitiveVars` | No | `[]` | Unordered set of up to `64` unique secret names (`^[A-Z][A-Z0-9_]{0,63}$`), disjoint from `environment` and reserved names (`PORT`, `TAKOFORM_*`, `CLOUDFLARE_*`). Values passed via `privateInputs` (§3). |
| `ingress` | No | `"private"` | `"public"` (stable Host-managed HTTPS URL in `output.url`) or `"private"` (authenticated service-UID access only; `output: {}`). |
| `outboundInternet` | No | `false` | `boolean`. Controls workload-initiated public Internet egress per §8. |
| `scale` | No | See below | Closed scaling & timeout object (`minInstances`, `maxInstances`, `concurrency`, `requestTimeoutSeconds`). |

`scale` fields (all optional; defaults materialized before normalized equality):

| Field | Default | Range & Semantics |
| --- | --- | --- |
| `scale.minInstances` | `0` | Integer `0..100`. `0` enables scale-to-zero. |
| `scale.maxInstances` | `2` | Integer `1..1000`; MUST satisfy `maxInstances >= minInstances`. |
| `scale.concurrency` | `8` | Integer `1..1000`. Max concurrent requests per instance. |
| `scale.requestTimeoutSeconds` | `300` | Integer `1..3600`. Max per-request duration (including WebSocket/SSE connections). |

Example (non-normative):

```json
{
  "image": "ghcr.io/example/backend@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "port": 8080,
  "healthPath": "/healthz",
  "environment": {
    "NODE_ENV": "production",
    "LOG_LEVEL": "info"
  },
  "requiredSensitiveVars": [
    "DATABASE_URL",
    "SESSION_SECRET"
  ],
  "ingress": "public",
  "outboundInternet": true,
  "scale": {
    "minInstances": 0,
    "maxInstances": 2,
    "concurrency": 8,
    "requestTimeoutSeconds": 300
  }
}
```

- **Offering admission limits:** Host Offerings MAY impose narrower, explicitly published bounds (e.g., capping `maxInstances` or restricting `outboundInternet: true` to paid tiers), rejecting requests above Offering bounds before side effects.
- **OCI image & `healthPath` validation:** Strict registry/repository/optional-tag syntax, `healthPath` syntax, 4 closed OCI/Docker manifest/index `mediaType`s, unique `linux/amd64` index selection, `4 MiB` manifest/index limit, canonical lowercase `sha256:` verification of digests and blob sizes, `sourceDigest` vs. `executableDigest` persistence, and SSRF-safe HTTPS fetch follow [Container 1.0.0 §2.1–2.2](../../Container/1.0.0/#input).
- **Rollout control:** There is no `workloadRevision` field. Rollouts are controlled via immutable `image` digests plus Takoform v1 Core `generation`, `Expected-Generation`, and `force: true`.
- **Normalized equality vs. Idempotency:** Materialize all defaults (`environment`, `requiredSensitiveVars`, `ingress`, `outboundInternet`, and all 4 `scale` fields), ignore JSON key order, and treat `requiredSensitiveVars` as an unordered set when checking normalized `spec` equality (no-op `PUT`). Core `Idempotency-Key` replay comparison remains strict on the raw request structure (`409 idempotency-conflict`). Never put secrets in `environment`.

## 3. Private Inputs {#private-inputs}

Secret values are delivered through the write-only Takoform v1 Core [`privateInputs`](https://takoform.com/spec/v1/http#8-private-inputs) envelope for names listed in `requiredSensitiveVars`:

```json
{
  "privateInputs": {
    "DATABASE_URL": "<write-only-value>",
    "SESSION_SECRET": "<write-only-value>"
  }
}
```

- **Size & syntax:** Each value MUST be `1..16,384` Unicode scalars of valid UTF-8 with no NUL (`U+0000`); total UTF-8 bytes across all values in one request MUST NOT exceed `65,536` bytes. Non-object `privateInputs` or non-string member values -> `400 invalid-request`.
- **Capability & key-set matching:** Present `privateInputs` (including `{}`) OR non-empty `requiredSensitiveVars` requires BOTH `Discovery.privateInputs: true` AND `FormSupport.privateInputs: true` (else `422 invalid-spec`). Empty `requiredSensitiveVars: []` with omitted `privateInputs` MUST succeed even when `privateInputs: false`. When `privateInputs` is present on `CREATE` or `PUT`, its keys MUST match the request's **new** `spec.requiredSensitiveVars` exactly (`422 invalid-spec` otherwise); when omitted on `PUT`, the new `spec.requiredSensitiveVars` MUST be an exact match or strict subset of the baseline committed/staged secret map. Follow the no-partial-merge and keyed `HMAC-SHA-256` idempotency rules of [Container 1.0.0 §3](../../Container/1.0.0/#private-inputs).
- **Explicit `privateInputs` always creates a generation:** Sending `privateInputs` on `PUT` stages a full secret replacement (`{}` clears all), is ineligible for no-op `204 No Content`, commits only when the Operation reaches `succeeded`, and MUST NOT leak whether values matched prior values.
- **Scoped runtime identity & secrecy:** Inject secrets only into that generation's container environment; never expose secrets in `observed`, `output`, health probes, logs, or diagnostics. Runtime identities MUST have least-privilege access scoped exclusively to that service's own designated secrets (zero access to other tenants' secrets or Host deployment credentials). If required secrets become unavailable, affected starts MUST fail closed (`private_inputs_expired` / `secret_unavailable` / `503`).

## 4. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object with only these fields:

| Field | Presence | Type & Meaning |
| --- | --- | --- |
| `exists` | Required | `boolean`. Whether the managed execution target exists. |
| `ready` | Required | `boolean`. `true` when a confirmed deployment can admit requests, **including a qualified scale-to-zero cold-start path**. |
| `servingGeneration` | When serving | Integer `>= 1`. Generation selected by the authoritative route. |
| `sourceDigest` | When serving | `sha256:` + 64 lowercase hex digest from `spec.image`. |
| `executableDigest` | When serving | `sha256:` + 64 lowercase hex digest of the resolved `linux/amd64` single manifest. |
| `ingress` | When serving | `"public"` or `"private"`. Observed ingress mode. |
| `outboundInternet` | When serving | `boolean`. Observed outbound Internet mode. |
| `scale` | When serving | Closed object `{ minInstances, maxInstances, concurrency, requestTimeoutSeconds }`. |
| `drainingGenerations` | Required | Array of generation integers still draining existing calls or awaiting cleanup (`[]` when none). |
| `drift` | Required | Array of normalized field paths whose observed config differs from confirmed config (`[]` when none). |

Example — healthy serving service (non-normative):

```json
{
  "exists": true,
  "ready": true,
  "servingGeneration": 7,
  "sourceDigest": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "executableDigest": "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "ingress": "public",
  "outboundInternet": true,
  "scale": {
    "minInstances": 0,
    "maxInstances": 2,
    "concurrency": 8,
    "requestTimeoutSeconds": 300
  },
  "drainingGenerations": [],
  "drift": []
}
```

Example — authoritatively missing service (non-normative):

```json
{
  "exists": false,
  "ready": false,
  "drainingGenerations": [],
  "drift": []
}
```

- **Scale-to-zero readiness:** A scaled-to-zero service (`minInstances: 0`) MAY remain `ready: true`; `ready` describes the logical service's ability to admit requests (including cold start), not warm instance count. The Host MUST NOT fabricate a live instance count from stale monitoring data.
- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. **A refresh MUST NOT wake a scaled-to-zero container or generate billable compute activity.** Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`. On refresh failure, preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable`. On authoritative absence, return HTTP `200` (not `404`) with `{"exists": false, "ready": false, "drainingGenerations": [], "drift": []}`.

### Output {#output}

- **Public service (`ingress: "public"`):** Returns a stable Host-provided HTTPS endpoint URL that remains stable across deployments, rollouts, and backend driver migrations:

```json
{
  "url": "https://cs-k7p4m2.apps.takos.jp"
}
```

- **Private service (`ingress: "private"`):** Returns `{}` (the Resource UID supplies the private reference identity).
- **Redaction boundary:** `output` and `observed` MUST NOT expose provider project IDs, backend revision names, native/origin backend URLs, machine IP addresses, service-account identities, or authorization credentials.

## 5. Portable Runtime & HTTP Contract {#runtime}

| Capability | Normative Guarantee |
| --- | --- |
| Public HTTPS | Stable Host-managed HTTPS URL in `output.url` when `ingress: "public"` (zero customer Workers required). |
| Private HTTP | Authenticated invocation through an authorized service capability scoped to source `WorkerVersion` UID, target `ContainerService` UID, and current grant (e.g., future compatible `WorkerVersion` `containerServiceBindings` exposing `env.<NAME>.fetch(request)`). |
| HTTP/1.1 & HTTP/2 | HTTP/1.1 application listener required; HTTP/2 client ingress required. End-to-end HTTP/2 or gRPC requires a separate qualified protocol capability. |
| WebSockets | Supported via HTTP/1.1 `Upgrade`, bounded by `scale.requestTimeoutSeconds` (max `3,600` s); clients MUST reconnect and recover state across drains or restarts. |
| Server-Sent Events (SSE) | Streaming response delivery with no whole-response buffering, bounded by `scale.requestTimeoutSeconds`; clients MUST reconnect and resume state across drains or restarts. |
| Request & response bodies | Portable request body baseline of **`32 MiB`** (`33,554,432` bytes; larger uploads use direct object storage or a separately qualified streaming profile). Response streaming is required. |
| Retries & execution | Host MUST NOT deliberately replay uncertain application delivery. No exactly-once execution guarantee. |
| Cancellation | Propagated to the workload where supported, without claiming kernel-level physical termination. |
| Affinity & filesystem | No session affinity guarantee. Writable filesystem is ephemeral; persistent data belongs in external stateful Resources. |

## 6. Lifecycle, Atomic Cutover & Retirement {#lifecycle}

### CREATE & PUT Rollout Sequence

For `CREATE` (`POST {root}/resources`, `Idempotency-Key` required) and `PUT` (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`), the Host MUST execute the following ordered boundary:

1. Validate `spec`, `privateInputs`, and Offering eligibility before side effects.
2. Reserve platform and commercial capacity (including rollout headroom).
3. Persist Resource UID, Operation ID, generation, ownership, and monotonic fencing epoch.
4. Resolve and verify immutable OCI `sourceDigest` -> `executableDigest` (`linux/amd64`).
5. Stage generation-specific secrets.
6. Deploy an isolated candidate generation without disturbing the currently serving generation.
7. Wait for backend readiness.
8. Perform an authenticated Host `GET <healthPath>` probe on `port` requiring an application **`2xx`** response (no redirect following; `3xx` MUST NOT count as healthy).
9. **Atomic route cutover:** Atomically select the new generation at a single authoritative Host routing authority using compare-and-swap against the previous generation and fencing epoch. Each admitted request pins to one generation. Eventually consistent edge caches alone do NOT satisfy atomic selection.
10. Commit confirmed `spec` and secret references (`confirmed.generation`, `confirmed.spec`).
11. Drain existing requests on obsolete generation(s) (portable default drain window: **30 seconds**; WebSocket and SSE clients reconnect per §5).
12. Reconcile and remove obsolete execution targets and unreferenced generation secrets.

- **Safe no-op `PUT` (`204 No Content`):** If `phase: "idle"`, `confirmed !== null`, normalized `spec` matches `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without creating a new `generation` or `Operation` (replayed as `204`). `force: true`, explicit `privateInputs`, or recovery from `phase: "error"` / `confirmed: null` creates a new `generation` and `Operation`.
- **READ (`GET {root}/resources/{uid}`):** Read-only; never wakes a scaled-to-zero container, starts Operations, or converts backend outage to `404`.

### Retirement Guarantee

After a successful selection change, the Host MUST prevent new application requests from being admitted to the retired generation. Existing requests MAY complete until the published drain deadline. At that deadline, the Host MUST close the application transports under its control and request retirement of the obsolete execution target.

The Host MUST retain execution ownership and reconcile incomplete cleanup (reporting outstanding generations in `observed.drainingGenerations`). A provider acknowledgement of retirement MUST NOT be represented as proof of kernel-level socket destruction.

### DELETE

`DELETE {root}/resources/{uid}` (`Idempotency-Key` & `Expected-Generation` required) MUST reject with **`409 dependency-conflict`** before side effects if live references exist (e.g., custom domain attachment or future `WorkerVersion` binding). Otherwise the Host MUST fence new deployments/invocations, close authoritative ingress routing, close gateway-controlled transports, request removal of all owned backend execution targets, and clean up owned secrets and image references (never deleting shared images referenced by other Resources). Success requires authoritative removal and cleanup of owned references — a timeout alone does NOT establish removal. A new `Idempotency-Key` `DELETE` on a deleted Resource returns `404 not-found`.

### Failure Semantics & Error Codes

| Failure | Required Behavior |
| --- | --- |
| Invalid image | Reject or fail Operation without replacing current serving generation. |
| Failed candidate startup or health check | Preserve previous serving generation, routing, and confirmed secrets. |
| Lost deployment acknowledgement | Reconcile persisted target identity; never blindly create duplicates. |
| Uncertain cutover | Keep Operation `pending` and `reconciling: true` until resolved or fenced. |
| Cleanup failure after confirmed cutover | Keep new generation selected and track remaining targets in `drainingGenerations` / reconciliation. |
| `DELETE` with live references | Reject before side effects with `409 dependency-conflict`. |
| Secret unavailable | Fail closed for affected starts (`private_inputs_expired` / `secret_unavailable`). |

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `private_inputs_expired`, `execution_failed`, or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Live referencing Resource confirmed post-acceptance or at delete start. |
| `image_unavailable` | Registry fetch failed for image document or blob under Host auth. |
| `image_invalid` | Digest/size/`4 MiB` mismatch, disallowed `mediaType`, index selection failure, non-canonical digest, or non-`linux/amd64` config. |
| `image_too_large` | Selected image bytes exceed Host's published limit. |
| `secret_unavailable` | Retained/carried-forward secret unavailable before cutover. |
| `startup_failed` | Candidate generation failed to start. |
| `health_failed` | Authenticated `GET <healthPath>` did not return `2xx` within deadline. |
| `cutover_failed` | Authoritative route selection failed before committing new generation. |
| `cleanup_failed` | Authoritative removal of obsolete execution target or owned references could not complete on delete. |
| `backend_unavailable` | Runtime provider outage or unreachable control API prevented rollout or reconciliation. |

## 7. Recovery & Concurrency {#recovery}

- **Concurrency:** Reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` while `pending` with `409 resource-busy` (except exact idempotent replays).
- **Lost responses:** Replay within `Discovery.limits.replayWindowSeconds` (Core §7); afterward reconcile via `GET` before acting.
- **Crash recovery:** Reconcile persisted target identities and fencing epochs across Host restarts. Follow Core Operation 3-state, `reconciling`, and `effect` (`none` only when proven zero side effects; `partial` for confirmed partial progress; `unknown` while uncertain; terminal `failed`/`unknown` only after permanently stopping/fencing all attempts, including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients MUST be able to forward-repair or clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`.

## 8. Egress Contract {#egress}

### `outboundInternet: false` (Default)

The Host MUST deny workload-initiated Internet connectivity and access to other tenants' private networks and infrastructure management networks. The Host MUST prevent workload-controlled DNS queries from reaching external resolvers. Platform-local metadata, service identity, health checks, and infrastructure-managed name resolution MAY remain available under the Host's documented isolation policy.

An Offering MUST NOT advertise support for `outboundInternet: false` until its DNS and network isolation have been qualified on the real backend.

### `outboundInternet: true`

The Host MAY permit workload-initiated connections to public Internet destinations. The Host MUST isolate tenant-private networks, infrastructure control networks, and privileged platform identities. Providers MAY expose workload-scoped identity and platform metadata; such identity MUST confer no authority over unrelated tenants or Host administration.

### Published Policies

For both modes, the Host MUST publish operational limits (including egress transfer/bandwidth controls, request limits, and logging quotas) and the residual platform services available to workloads. Note that disabling `outboundInternet` does not eliminate HTTP response egress from legitimate incoming requests.

## 9. Ownership, References & Exit Grace {#ownership}

This Resource owns its management record, authoritative ingress route, managed execution targets, generation secret custody, and this service's image references. `spec` references no other Takoform Resource.

Live referencing Resources (such as a custom domain attachment or future `WorkerVersion` `containerServiceBindings`) block `DELETE` with `409 dependency-conflict`. Deleting a `ContainerService` cleans up only owned entities and MUST NOT cascade-delete shared images referenced elsewhere or external stateful Resources.

### Data Access & Exit Grace

Writable filesystems and process memory are ephemeral; this Form owns no persistent user data. During Settlement Exit Grace pause, the Host MAY fence new deployments/invocations, close ingress routing, terminate gateway-controlled streams, and disable backend execution targets while preserving desired/confirmed configuration, secrets, `GET` (`?refresh=true`), billing switch, and free explicit `DELETE` without requiring `PUT` (Authoring Contracts §2.7). Re-enabling billing lifts the pause and resumes serving.

## 10. Compatibility & Non-Warranty {#compatibility}

`https://edge.forms.takoform.com/forms/ContainerService/1.0.0/` is a new, independent resource identity; it does NOT alter, alias, or migrate [Container 1.0.0](../../Container/1.0.0/) or `WorkerVersion/1.0.0` `containerBindings`. `spec`, `observed`, `output`, and error vocabularies are closed schemas; semantic extensions require a new Form URL. Publication guarantees neither Host/Provider support nor capacity, SLA, persistence, or reachability.
