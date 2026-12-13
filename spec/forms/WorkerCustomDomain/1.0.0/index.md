---
title: WorkerCustomDomain 1.0.0
description: User-controlled DNS hostname HTTPS attachment routing traffic to a ModuleWorker.
formUrl: https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/
hostApi: takoform.com/v1
---

# WorkerCustomDomain 1.0.0

Attaches one user-controlled DNS hostname over HTTPS to a [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)'s active [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/). Requires domain ownership and DNS control by the caller's tenant.

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Immutable normalized `hostname` and `worker` (`PUT` reconciles/recovers) |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL (no normalization, redirect, or alias) in `GET {root}/forms` only when implementing full CRUD (including `?refresh=true`, `force: true` DNS/TLS/route reconciliation, and `phase: "error"` recovery `PUT`), hostname normalization, DNS control verification, Host-wide exclusive occupancy, opaque cross-tenant conflict rejection, recovery, and ownership boundaries.
- **Reference pinning:** `spec.worker` MUST reference a live, caller-authorized [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or a future `1.x` `ModuleWorker` Form URL whose spec declares backwards-compatible additive succession to `ModuleWorker/1.0.0/` AND which the Host explicitly implements alongside `1.0.0/`) in the same Host and Principal namespace. Seal accepted Form URLs without implicit promotion; never re-resolve by name, internal ID, or DNS records.
- **Closed schemas & isolation:** Reject unknown fields in `spec`, reference objects (`resourceUid` only), `observed`, `requiredDnsRecords[]` items (`type`, `name`, `value` only), and `output`. Independent of `WorkerCustomDomain/0.3.0/` and legacy v1 custom-domain Forms (no auto-migration or legacy `ModuleWorker` acceptance)—**except** Host-wide normalized `hostname` exclusivity ([§5](#exclusivity)) applies bidirectionally across ALL custom-domain Form versions. Normative keywords follow RFC 2119.

## 2. Spec, Normalization & DNS Verification (`spec`) {#input}

Closed 2-key required object (no defaults; both immutable—delete + recreate to change). Reject unknown keys, `null`, arrays, primitives, or malformed references before side effects with `400 invalid-request` or `422 invalid-spec`.

| Field | Required | Type & Constraints | Mutability |
| --- | --- | --- | --- |
| `hostname` | Yes | ASCII dot-separated DNS name meeting rules below. | Immutable (normalized value). |
| `worker` | Yes | Closed `{"resourceUid": "<uid>"}` (non-empty Takoform v1 `Identifier`) -> [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or compatible `1.x`) in same Host and Principal namespace. | Immutable. |

### `hostname` Grammar & Normalization {#hostname-normalization}

Reject violations before side effects with `422 invalid-spec`:

1. **ASCII only:** Reject non-ASCII U-labels; supply IDNs as Punycode A-labels (`xn--...`).
2. **Forbidden tokens:** Reject `*`, IPv4/IPv6 literals, empty labels (leading `.`, consecutive `..`), schemes (`https://`), ports, paths, queries, fragments, and whitespace.
3. **Optional trailing root dot:** Allow at most one trailing `.`, stripped on normalization (multiple trailing dots fail).
4. **Length & labels:** After stripping trailing `.`, **>= 2 dot-separated labels** (no single-label names) and `<= 253` ASCII chars total.
5. **Label syntax:** `1..63` ASCII chars per label, starting/ending `[A-Za-z0-9]`, interior `[A-Za-z0-9-]`.
6. **Case folding:** Lowercase all ASCII uppercase letters (`[a-z]`).

- Store and return the canonical lowercase, no-trailing-dot `hostname` in `spec.hostname`, `output.hostname`, and `output.url` (`https://<hostname>/`).
- **Normalized comparison vs. idempotency:** Immutability and safe no-op `204` compare normalized `hostname` and `worker.resourceUid` (a new-key `PUT` differing only in ASCII case or single trailing `.` is NOT an immutability error). `Idempotency-Key` replay (Core §7) compares raw parsed strings, so changing case or trailing `.` under the SAME `Idempotency-Key` returns `409 idempotency-conflict`.

Example (`API.Example.Net.` normalizes to `api.example.net`):

```json
{
  "hostname": "API.Example.Net.",
  "worker": {
    "resourceUid": "worker-uid"
  }
}
```

### DNS Control Verification & TLS {#dns-tls}

1. **Verify before mutate:** MUST NOT add/modify external routes or issue/bind TLS certs until caller/tenant DNS control of normalized `hostname` is verified. Reuse of an existing valid verification record is allowed ONLY for the same Principal/tenant AND same normalized `hostname`.
2. **Sync or async CREATE:** For an unverified `hostname`, Hosts MAY either:
   - *Reject synchronously:* verify before side effects/UID creation; reject unverified with `403 forbidden` or `409 dependency-conflict`.
   - *Verify asynchronously:* after checking exclusivity, input, and Deployment consistency, accept with `202` (`Retry-After`)—or complete `CREATE` early to `phase: "idle"` (avoiding `operationTimeoutSeconds` expiry while waiting for user DNS) exposing `observed.requiredDnsRecords` for convergence via `GET ?refresh=true` / `PUT force: true`. Keep `dnsControlVerified: false` (or omitted before first observation) until proven, never mutate route/TLS before `dnsControlVerified: true`, and report required user DNS records in `observed.requiredDnsRecords`. Async failures terminate `failed` with `error.code: "dns_verification_failed"` (`effect: "none"` if route/TLS untouched) and set `Resource.lastError`.
3. **Post-creation revocation:** Reflect lost/expired DNS control or TLS via `dnsControlVerified: false` or `tlsReady: false` (plus any `requiredDnsRecords`). Clients re-converge on the same UID via `PUT` (`force: true` in `idle`, recovery `PUT` in `error`); never swap `hostname` or UID.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Unsupported (`FormSupport.privateInputs: false`). Omit `privateInputs` on `CREATE`/`PUT`. Malformed `privateInputs` (non-object or non-string member values) returns `400 invalid-request`; any otherwise valid string map (including `{}`) returns `422 invalid-spec`.

## 4. Observed State & Output {#observed}

### Output {#output}

No UID or `output` on pre-acceptance rejection. After `CREATE` acceptance, closed 2-field `output` immutable for UID lifetime:

| Field | Format & Constraints |
| --- | --- |
| `hostname` | Normalized lowercase ASCII FQDN without trailing `.` (`>= 2` labels, `<= 253` ASCII chars; matches `spec.hostname`). |
| `url` | Exact `https://<hostname>/` (`<= 262` ASCII chars; TLS mandatory). |

```json
{
  "hostname": "api.example.net",
  "url": "https://api.example.net/"
}
```

### Observed State

`observed` is `{}` (`observedAt: null`) before first confirmation, then a closed object with ONLY confirmed fields:

| Field | Type | Description |
| --- | --- | --- |
| `dnsControlVerified` | `boolean` | Tenant/Principal DNS control of normalized `hostname` verified. |
| `tlsReady` | `boolean` | TLS certificate active and HTTPS termination ready. |
| `activeDeploymentRouteReady` | `boolean` | Route from `hostname` to `spec.worker`'s active `WorkerDeployment` ready. |
| `requiredDnsRecords` | Optional `array` (`1..16`) | Unfulfilled DNS records user must configure. **MUST be omitted** (never `[]`) when none are needed or undetermined. |

Each `requiredDnsRecords[]` item MUST be a closed `{ type, name, value }` object, deduplicated, sorted lexicographically by `(type, name, value)` (ascending Unicode scalar order):

- `type`: `"TXT"` or `"CNAME"` (exact uppercase ASCII).
- `name`: lowercase ASCII FQDN without trailing `.` (`>= 2` labels, `<= 253` ASCII chars total, `1..63` chars/label); label chars `[a-z0-9_-]`, starting `[a-z0-9_]` (underscores allowed for verification records), ending `[a-z0-9]` (no leading/trailing `-`, no trailing `_`).
- `value`: `1..1,024` Unicode scalars, no control chars (`U+0000..U+001F`, `U+007F`). For `CNAME`, normalized lowercase ASCII FQDN without trailing `.` following `name` label rules; for `TXT`, exact text value. Never expose Host credentials or other tenants' secrets.

Pending DNS verification:

```json
{
  "dnsControlVerified": false,
  "tlsReady": false,
  "activeDeploymentRouteReady": false,
  "requiredDnsRecords": [
    {
      "type": "CNAME",
      "name": "api.example.net",
      "value": "ingress.host.example.invalid"
    },
    {
      "type": "TXT",
      "name": "_takoform-verify.api.example.net",
      "value": "takoform-verify=example-token"
    }
  ]
}
```

Ready (`requiredDnsRecords` omitted):

```json
{
  "dnsControlVerified": true,
  "tlsReady": true,
  "activeDeploymentRouteReady": true
}
```

- `false` = confirmed unready; omission = unconfirmed/unknown (or no records required). Never fabricate `false` on transient failure/timeout.
- Readiness requires all three booleans `true` (never probe app health endpoints as an Operation success condition).
- On `GET ?refresh=true`, if authoritatively absent on the backend, return `200` with reflected `observed` (e.g., all three `false`, or `{}` if unconfirmed)—not `404`.
- Inbound HTTPS routes per selected `WorkerVersion` rules as soon as active `WorkerDeployment` is `active: true` and `ready: true` (no extra `ModuleWorker` `PUT` required).

## 5. Lifecycle, Exclusivity & Error Codes {#lifecycle}

### Multiplicity, Coexistence & Host-Wide Exclusivity {#exclusivity}

- One `ModuleWorker` MAY attach multiple `WorkerCustomDomain`s with distinct normalized `hostname`s and coexist with one [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/).
- **Host-wide `hostname` exclusivity:** Across ALL Principals/tenants AND ALL custom-domain Form versions (`0.3.0`, v1, `1.0.0`), at most **1** undeleted `WorkerCustomDomain` (`pending`/`idle`/`error`/`deleting` and pending `CREATE`s) may occupy a normalized `hostname`—EXCEPT an unestablished `error` Resource whose initial `CREATE` (and any recovery `PUT`s) all failed with `effect: "none"`, `confirmed === null`, no nonterminal Operation, proven zero route/TLS side effects, and released reservation.
- **Opaque cross-tenant conflict:** Reject conflicting `CREATE` from another Principal before side effects with `409 dependency-conflict` without modifying the existing Attachment, returning ONLY an opaque conflict message (never reveal or hint at the prior owner's Principal, tenant, identity, or Resource UID).

### CRUD Operations & Deployment Coupling {#crud}

- **CREATE:** Requires `Idempotency-Key`. Validate before side effects: (1) `hostname` syntax/normalization, (2) Host-wide exclusivity (opaque `409 dependency-conflict`), (3) target `ModuleWorker` live/authorized/pinned (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, `409 dependency-conflict` if unconfirmed/deleting), (4) active `WorkerDeployment` where ALL weighted Versions answer HTTP (`409 dependency-conflict` if absent/non-HTTP; `409 resource-busy` if Deployment changing), (5) sync DNS verification or async preconditions.
  - **Reservation release:** If initial `CREATE` (or recovery `PUT` on unestablished `confirmed === null` `error` Resource) fails with `effect: "none"`, Host MUST release the `hostname` reservation. On `effect: "partial"` or `"unknown"`, keep the reservation on this UID until explicit `PUT` or `DELETE` completes.
- **READ:** `GET` returns record, normalized `spec`, last `observed`, and `output` without initiating DNS/TLS/route actions. `GET ?refresh=true` reads live state without mutating or changing `generation`/`confirmed`/`phase` (`503` without overwriting if unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Changing normalized `hostname` or `worker.resourceUid` fails with `422 invalid-spec`. Safe no-op `204 No Content` when `idle`, `confirmed !== null`, matching normalized `spec`, `privateInputs` omitted, and `force !== true`. `force: true` or recovery from `error`/`confirmed: null` re-verifies Deployment HTTP capability and converges DNS/TLS/route: keep existing occupancy if held; if recovering a reservation-released unestablished `error` Resource, MUST re-verify Host-wide exclusivity before side effects (opaque `409 dependency-conflict` if taken; release again if recovery fails with `effect: "none"`). Switch hostnames via `DELETE` + `CREATE`.
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Releases `hostname` reservation, external route, and per-hostname TLS config/binding; never deletes/modifies `ModuleWorker`, `WorkerDeployment`, `WorkerVersion`, other Attachments, or the user's DNS zone. Keep occupancy until route and TLS removal are authoritatively confirmed (succeed if already absent), then release. Re-creating requires fresh `CREATE` and DNS verification.
- **Deployment coupling:** While an undeleted `WorkerCustomDomain` exists (excluding unestablished zero-effect `error` Resources), updating active `WorkerDeployment` to non-HTTP Versions OR deleting active `WorkerDeployment` MUST fail before side effects with `409 dependency-conflict`. Re-converging an unestablished `error` Resource via `PUT` MUST re-verify active Deployment and exclusivity before side effects.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Persist UID, Operation ID, `generation`, normalized `hostname` occupancy, DNS/TLS/route state, and ownership before external side effects. Keep uncertain outcomes `pending`, `reconciling: true`, `effect: "unknown"` without creating duplicate reservations/UIDs or prematurely releasing occupancy; never infer `effect: "none"` or release from timeout/restart alone; fence before `failed` + `effect: "unknown"`. Report partial state honestly (`effect: "partial"`); retain `Resource.lastError` in `phase: "error"`.
- Post-acceptance terminal `error.code` values (plus Core `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Target `ModuleWorker`, active Deployment, or `hostname` exclusivity conflict confirmed. |
| `handler_mismatch` | Weighted `WorkerVersion` provides neither `fetch` nor verified `assets`. |
| `dns_verification_failed` | Tenant/Principal DNS control of normalized `hostname` unverified or revoked. |
| `tls_unavailable` | TLS certificate issuance, renewal, or binding failed. |
| `route_unavailable` | HTTP route configuration to active Deployment failed. |
| `retirement_failed` | Removal of external route or TLS binding unconfirmed on deletion. |
| `backend_unavailable` | Backend outage. |
| `cleanup_failed` | Residual route, TLS, or occupancy cleanup failed. |

### Ownership, Exit Grace & Runtime Boundary {#ownership}

- Owns only this Attachment, `hostname` occupancy, managed route, and per-hostname TLS config/binding (never require deleting the user's DNS zone). Any undeleted `WorkerCustomDomain` blocks deleting `spec.worker` (`409 dependency-conflict`), and blocks deleting active `WorkerDeployment` (subject to the unestablished zero-effect `error` exception). References prove neither DNS ownership nor control-plane authorization.
- **Exit grace:** Holds no independent persistent user data. Pausing MAY halt external HTTP delivery, MUST NOT delete linked stateful Resources or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`; normal service MUST resume automatically once billing reactivates.

### Interface & Binding {#interface}

No JavaScript Interface or Binding. Inbound HTTPS requests enter the selected [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)'s static asset and `fetch` pipeline.
