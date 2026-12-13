---
title: WorkerEndpoint 1.0.0
description: Host-assigned HTTPS endpoint attachment routing traffic to a ModuleWorker without user DNS.
formUrl: https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/
hostApi: takoform.com/v1
---

# WorkerEndpoint 1.0.0

Attaches one Host-assigned HTTPS origin to a [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)'s active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/). Requires no user domain or DNS configuration.

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Immutable `spec` and immutable assigned `output` (`PUT` reconciles/recovers) |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL (no normalization, redirect, or alias) in `GET {root}/forms` only when implementing full CRUD (including `?refresh=true`, `force: true` reconciliation, and `phase: "error"` recovery `PUT`), single-Endpoint occupancy, immutable `output`, recovery, and ownership boundaries.
- **Reference pinning:** `spec.worker` MUST reference a live, caller-authorized [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or a future `1.x` `ModuleWorker` Form URL whose spec declares backwards-compatible additive succession to `ModuleWorker/1.0.0/` AND which the Host explicitly implements alongside `1.0.0/`) in the same Host and Principal namespace. Seal the exact validated Form URL on acceptance without implicit promotion; never re-resolve by name or internal ID.
- **Closed schemas & isolation:** Reject unknown fields in `spec`, reference objects (`resourceUid` only), `observed`, and `output`. Independent of `WorkerEndpoint/0.3.0/` (no auto-migration or legacy `ModuleWorker` acceptance). Normative keywords follow RFC 2119.

## 2. Spec (`spec`) {#input}

Closed 1-key required object (no defaults). Reject unknown keys, `null`, arrays, primitives, or malformed references before side effects with `400 invalid-request` or `422 invalid-spec`.

| Field | Required | Type & Constraints | Mutability |
| --- | --- | --- | --- |
| `worker` | Yes | Closed `{"resourceUid": "<uid>"}` (non-empty Takoform v1 `Identifier`) -> [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or compatible `1.x`) in same Host and Principal namespace. | Immutable for UID lifetime (delete + recreate to change). |

```json
{
  "worker": {
    "resourceUid": "worker-uid"
  }
}
```

- Same-`spec` comparison compares `worker.resourceUid` strictly.
- Target `ModuleWorker` MUST have an active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) (or compatible `WorkerDeployment` targeting the accepted `spec.worker` Form URL) where ALL weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) snapshots answer HTTP via declared+exported `fetch` OR verified `assets`.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Unsupported (`FormSupport.privateInputs: false`). Omit `privateInputs` on `CREATE`/`PUT`. Malformed `privateInputs` (non-object or non-string member values) returns `400 invalid-request`; any otherwise valid string map (including `{}`) returns `422 invalid-spec`.

## 4. Observed State & Output {#observed}

### Output {#output}

Pre-acceptance rejections MUST NOT allocate an address or create a UID. Once `CREATE` is accepted (`200`/`202`), Host durably binds a closed 2-field `output` (polling `GET` MAY see `{}` before initial durable persistence; once persisted, BOTH fields MUST always be returned and remain **immutable** across `pending`, `idle`, `error`, `deleting`, and `reconciling: true` until `DELETE` completes):

| Field | Format & Constraints |
| --- | --- |
| `hostname` | Host-assigned lowercase ASCII absolute DNS FQDN, **no trailing `.`**, **>= 2 dot-separated labels**, total `<= 253` ASCII chars; each label `1..63` ASCII chars matching `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`. |
| `url` | Exact `https://<hostname>/` (`<= 262` ASCII chars; TLS mandatory, never `http://`). |

```json
{
  "hostname": "assigned.example.net",
  "url": "https://assigned.example.net/"
}
```

- Hostname suffix, DNS provider, placement, and IPs are non-portable. `hostname` and `url` MUST NOT change on Deployment cutovers, Host moves, or backend migrations (if unmaintainable on this UID, delete and recreate a new UID—never silently swap).

### Observed State & Readiness {#readiness}

`observed` is `{}` (`observedAt: null`) before first confirmation, then a closed object with ONLY confirmed boolean fields:

| Field | Type | Description |
| --- | --- | --- |
| `tlsReady` | `boolean` | HTTPS/TLS termination active for `hostname`. |
| `activeDeploymentRouteReady` | `boolean` | Route from `hostname` to `spec.worker`'s active `WorkerDeployment` ready. |

```json
{
  "tlsReady": true,
  "activeDeploymentRouteReady": true
}
```

- `false` = confirmed unready; omission = unconfirmed/unknown (never fabricate `false` on transient outage/timeout—omit or retain last confirmed `observed`/`observedAt`).
- Readiness is `tlsReady: true` AND `activeDeploymentRouteReady: true` (never probe app health endpoints as an Operation success condition).
- On `GET ?refresh=true`, if authoritatively absent on the backend, return `200` with reflected `observed` (e.g., both `false`, or `{}` if unconfirmed)—not `404`.
- Inbound HTTPS routes per selected `WorkerVersion` rules as soon as the active `WorkerDeployment` is `active: true` and `ready: true` (no extra `ModuleWorker` `PUT` required).

## 5. Lifecycle, Exclusivity & Error Codes {#lifecycle}

- **CREATE:** Requires `Idempotency-Key`. Validate before side effects:
  1. Target `ModuleWorker` live, authorized, pinned Form URL (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, `409 dependency-conflict` if unconfirmed/deleting).
  2. **Single-Endpoint occupancy:** At most **1** undeleted `WorkerEndpoint` (`pending`/`idle`/`error`/`deleting` and pending `CREATE`s) per `ModuleWorker`—EXCEPT an unestablished `error` Resource whose initial `CREATE` (and any recovery `PUT`s) all failed with `effect: "none"`, `confirmed === null`, no nonterminal Operation, and proven zero hostname-reservation/route/TLS side effects. A 2nd `CREATE` while occupied fails with `409 dependency-conflict` without modifying the existing Endpoint. Re-converging an unestablished `error` Resource via `PUT` MUST re-verify occupancy and Deployment consistency before side effects.
  3. **Deployment consistency:** Active `WorkerDeployment` exists and ALL weighted Versions answer HTTP (`fetch` or verified `assets`); else `409 dependency-conflict` (or `409 resource-busy` if Deployment has a nonterminal Operation).
  - After acceptance, durably allocate unique `hostname`/`url` and converge TLS + route.
- **READ:** `GET` returns record, `spec`, last `observed`, and `output`. `GET ?refresh=true` reads live TLS/route state without mutating or changing `generation`/`confirmed`/`phase` (`503` without overwriting `observed`/`output`/`observedAt` if unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Changing `worker.resourceUid` fails before side effects with `422 invalid-spec`. Safe no-op `204 No Content` when `idle`, `confirmed !== null`, matching `spec`, `privateInputs` omitted, and `force !== true`. `force: true` or recovery from `error`/`confirmed: null` re-verifies Deployment HTTP capability and converges TLS + route while keeping `hostname` and `url` unchanged.
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Removes Worker-specific route, hostname binding, and hostname reservation; never deletes/modifies `ModuleWorker`, `WorkerDeployment`, `WorkerVersion`, or other Attachments.
  - **Shared wildcard TLS boundary:** Confirm authoritative absence of Worker-specific route and hostname reservation before succeeding (succeed if already absent); retain single-Endpoint occupancy while unconfirmed (`phase: "deleting"`, `status: "pending"`, `reconciling: true`, `effect: "unknown"`). A Host-shared wildcard TLS cert MAY remain after Worker-specific routes/bindings/reservations are removed. Occupancy releases upon `DELETE` completion.
- **Deployment coupling:** While an undeleted `WorkerEndpoint` exists (excluding unestablished zero-effect `error` Resources), updating active `WorkerDeployment` to non-HTTP Versions OR deleting active `WorkerDeployment` MUST fail before side effects with `409 dependency-conflict`.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Persist UID, Operation ID, `generation`, assigned `hostname`/`url`, TLS config, route target, and ownership before external side effects (restored across restarts). Keep uncertain outcomes `pending`, `reconciling: true`, `effect: "unknown"`; never infer `effect: "none"` from timeout/restart or issue a second address/UID; fence before `failed` + `effect: "unknown"`. Report partial state honestly (`effect: "partial"`); retain `Resource.lastError` in `phase: "error"`.
- Post-acceptance terminal `error.code` values (plus Core `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Target `ModuleWorker`, active Deployment, or single-Endpoint occupancy conflict confirmed. |
| `handler_mismatch` | Weighted `WorkerVersion` provides neither `fetch` nor verified `assets`. |
| `tls_unavailable` | HTTPS/TLS termination provisioning failed for `hostname`. |
| `route_unavailable` | Address allocation or HTTP routing to active Deployment failed. |
| `retirement_failed` | Removal of Worker-specific route or hostname binding unconfirmed on deletion. |
| `backend_unavailable` | Backend outage. |
| `cleanup_failed` | Residual route or reservation cleanup failed. |

### Ownership, Exit Grace & Runtime Boundary {#ownership}

- Owns only the assigned HTTPS endpoint, hostname reservation, and route binding. Any undeleted `WorkerEndpoint` blocks deleting `spec.worker` (`409 dependency-conflict`), and blocks deleting active `WorkerDeployment` (subject to the unestablished zero-effect `error` exception). References grant no control-plane or data-plane authorization.
- **Exit grace:** Holds no independent persistent user data. Pausing MAY halt external HTTP delivery, MUST NOT delete linked stateful Resources or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`; normal service MUST resume automatically once billing reactivates.

### Interface & Binding {#interface}

No JavaScript Interface or Binding. Inbound HTTPS requests enter the selected [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)'s static asset and `fetch` pipeline.
