---
title: Container 1.0.0
description: Digest-pinned linux/amd64 OCI private HTTP service with write-only secrets, strict egress fencing, and Worker Container Binding.
formUrl: https://edge.forms.takoform.com/forms/Container/1.0.0/
hostApi: takoform.com/v1
---

# Container 1.0.0

Resource framing, auth, idempotency, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

## 1. Scope & Conformance {#conformance}

`Container` manages one logical **private** HTTP service backed by a digest-pinned `linux/amd64` OCI image. Its Resource UID is the logical service identity (not a process, container runtime, or backend object ID). This version-fixed specification directly defines data-plane interface `container.http` (§4) and Worker Binding `module-worker.container` (§5) (`FormSupport.interfaces: []`).

- **Canonical Form URL:** `https://edge.forms.takoform.com/forms/Container/1.0.0/` (exact match including trailing slash; MUST NOT normalize, redirect, or alias).
- **Status & License:** Version-fixed Stable `1.0.0`, MIT License (`LICENSE`). Publication does not imply Host or Provider support, capacity, SLA, or availability.
- **`FormSupport`:** To advertise `form: "https://edge.forms.takoform.com/forms/Container/1.0.0/"` (`update: true`, `privateInputs: true` or `false`, `interfaces: []`), a Host MUST satisfy ALL of the following regardless of runtime backend:
  1. Verify real `linux/amd64` OCI image digests, configs, and layers (never treat bare host processes as OCI images).
  2. Enforce strict tenant isolation, owned process/network management, and FULL enforcement of **both** `outboundInternet: false` and `outboundInternet: true` (§9).
  3. Implement health probes, atomic cutover, `30,000 ms` drain, physical process and socket retirement, bidirectional streaming with backpressure/cancellation/early-response upload cancellation, zero automatic retries, and full Takoform v1 CRUD/recovery/Exit Grace.
  4. Expose platform image catalog or slot limits (including staging, active/draining, and recovery headroom) via Offering/admission and reject excess before side effects. Pre-mirroring registries MUST still verify and retain original manifest/layer digests; image mapping updates alone MUST NOT count as live cutover. Never leak scheduling policies, internal namespaces, or Host credentials.
- **Qualification:** Conformance MUST be demonstrated against a real backend across CRUD, failed-PUT serving preservation, atomic cutover, 30 s drain & physical process/socket retirement, lost-ACK & Host restart reconciliation, forward repair, referenced-DELETE rejection, authz & mid-flight revocation, streaming/backpressure/cancellation/early-response upload cancellation, pre/post-head error boundaries, framing, zero retry, secrets delivery/rotation/loss/redaction, index selection & retention, selected-image byte limits, and all-protocol egress enforcement for both `false` and `true`.
- **Normative Language:** `MUST`, `MUST NOT`, and `MAY` are normative (RFC 2119); examples and notes are non-normative.

## 2. Input & OCI Image Verification {#input}

`spec` is a closed JSON object. Reject unknown keys, `null`, implicit type coercion, and ill-formed Unicode before side effects with `400 invalid-request` or `422 invalid-spec`. Clients MUST NOT send duplicate JSON keys; the Host MUST parse the UTF-8 JSON body once after auth (Core §1.3). Unless stated as UTF-8 bytes, string lengths are counted in Unicode scalar values.

| Field | Required / Default | Constraints & Meaning |
| --- | --- | --- |
| `image` | Required | Digest-pinned OCI reference (`<= 512` chars): explicit registry + repository + optional `:tag` + `@sha256:<64 lower hex>`. Reject scheme, userinfo, query, fragment, and tag-only refs. |
| `httpPort` | Required | Integer `1..65535`: in-container HTTP listener port (not a public port). |
| `healthPath` | Required | Absolute readiness GET path (`1..2048` chars): `/` or non-empty segments. |
| `workloadRevision` | Required | User-declared revision matching `^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$` (does not replace UID/generation). |
| `environment` | Optional (`{}`) | Non-secret string map, max `64` keys matching `^[A-Za-z_][A-Za-z0-9_]{0,63}$`, values `<= 4,096` scalars, no NUL (`U+0000`). Reject `CLOUDFLARE_` and `TAKOFORM_` prefixes on all backends. |
| `requiredSensitiveVars` | Optional (`[]`) | Unordered set of up to `64` unique secret names matching `^[A-Z][A-Z0-9_]{0,63}$`; disjoint from `environment` and `CLOUDFLARE_`/`TAKOFORM_` prefixes. Values passed via `privateInputs` (§3). |
| `outboundInternet` | Optional (`false`) | `boolean`. Only explicit `true` permits workload-initiated public internet egress per §9. |

Example (non-normative):

```json
{
  "image": "registry.example.invalid/app/service@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "httpPort": 8080,
  "healthPath": "/health",
  "workloadRevision": "revision-1",
  "environment": { "APP_MODE": "production" },
  "outboundInternet": false,
  "requiredSensitiveVars": ["API_TOKEN"]
}
```

Never place secrets in `environment` (stored and read back in public `spec`; no automatic secret scrubbing).

### 2.1 Strict `image` & `healthPath` Syntax

- **Registry:** Lowercase DNS hostname with `>= 2` dot-separated labels (`1..63` chars `[a-z0-9]` start/end, internal `-` allowed) OR literal `localhost`, with optional `:port` (`1..65535`, no leading zeros). Reject other single-label hostnames.
- **Repository & optional tag:** `/` separated non-empty segments matching `^[a-z0-9]+(?:[._-][a-z0-9]+)*$`. Optional tag MUST match `^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$` immediately before `@sha256:`.
- **`healthPath`:** `/` or `/` followed by non-empty raw segments of `[A-Za-z0-9._~!$&'()*+,;=:@-]` or `%HH`. Reject `?`, `#`, `\`, control chars (`U+0000..U+001F`, `U+007F`), and empty segments. Percent-escapes MUST decode as valid UTF-8, and single-decoded segments MUST NOT contain `/`, `\`, control chars, `.`, or `..`. Non-ASCII MUST be UTF-8 percent-encoded.

### 2.2 OCI / Docker Manifest & Index Selection

The document addressed by `spec.image` MUST have one of 4 closed `mediaType` values (reject all others):

- **Single image manifest:** `application/vnd.oci.image.manifest.v1+json`, `application/vnd.docker.distribution.manifest.v2+json`
- **Image index / manifest list:** `application/vnd.oci.image.index.v1+json`, `application/vnd.docker.distribution.manifest.list.v2+json`

- **Index selection:** Select descriptors in `manifests` where `platform.os === "linux"` AND `platform.architecture === "amd64"` (MUST NOT filter by `platform.variant`). MUST match **exactly 1** descriptor (reject `0` or `>= 2`; multi-variant callers pin a single manifest digest directly). Selected descriptor MUST have one of the 2 single-manifest `mediaType`s (reject nested indexes). Ignore other platforms and `unknown/unknown` attestations.
- **Final platform check:** Single manifest config MUST specify `os: "linux"` and `architecture: "amd64"`.
- **Digests & 4 MiB limit:** ALL descriptors in an index (including unselected) and executable manifest config/layers MUST use canonical lowercase `sha256:` + 64 lowercase hex (no normalization; reject any other algorithm). Max index or manifest document size: **`4,194,304` bytes (4 MiB)** each. Downloaded bytes MUST match digest and blob byte length MUST match descriptor `size`.
- **Source vs. executable digest:** `spec.image` digest is the **source digest**; the resolved single manifest digest is the **executable digest** (equal when pinned directly). Persist `executableDigest` per generation before external side effects; never re-select during replay, restart, drain, or recovery. Retain source index, executable manifest, config, and layers until generation physical retirement.
- **Selected image bytes:** Sum of executable manifest config + layers descriptor `size` (excluding index/manifest docs, other platforms, attestations). Reject before transferring layers if over Host's published limit.
- **SSRF-safe fetch (Authoring §2.6):** Fetch public OCI registries over `https` without userinfo. Host owns registry credentials (never in `spec`/`privateInputs`). Validate resolved destination IPs on initial connect AND every redirect to block loopback, link-local, private, shared, multicast, and runtime-internal addresses; never forward Principal/Operator credentials. Image verification errors surface post-acceptance as Operation failures (§7).

### 2.3 Normalized `spec` Equality vs. Idempotency Comparison

- **Normalized `spec` equality** (for safe no-op `PUT`): expands defaults (`environment: {}`, `requiredSensitiveVars: []`, `outboundInternet: false`), ignores JSON key order and `requiredSensitiveVars` array order, excludes secret values (explicit `privateInputs` disqualifies no-op `204`), compares raw Unicode scalars (no Unicode normalization), and includes `workloadRevision`.
- **Idempotency comparison (Core §7):** Separate from normalized `spec` equality; reusing an `Idempotency-Key` with reordered `requiredSensitiveVars` or toggled default omission MUST fail with `409 idempotency-conflict`.

## 3. Private Inputs {#private-inputs}

Secret values are delivered via Core [`privateInputs`](https://takoform.com/spec/v1/http#8-private-inputs) for names declared in `requiredSensitiveVars`. Each value MUST be `1..16,384` Unicode scalars of valid UTF-8 with no NUL (`U+0000`); total UTF-8 bytes across all values in one request MUST NOT exceed **`65,536` bytes**.

### 3.1 Validation & Capability Matrix

Validate before side effects (Core §8, §10.2):

- **Syntax / type (`400 invalid-request`):** Non-object `privateInputs` (`null`, array, primitive) or non-string member values.
- **Capability (`422 invalid-spec`):** Present `privateInputs` (including `{}`) OR non-empty `requiredSensitiveVars` requires BOTH `Discovery.privateInputs: true` AND `FormSupport.privateInputs: true`. Empty `requiredSensitiveVars: []` with omitted `privateInputs` MUST succeed even when `privateInputs: false`.
- **Value & set checks (`422 invalid-spec`):** Empty strings, NUL, `> 16,384` scalars, total `> 65,536` UTF-8 bytes, or key mismatches:
  - When `privateInputs` is **present** on `CREATE` or `PUT`, its key set MUST match the request's **new** `spec.requiredSensitiveVars` exactly (`{}` clears all secrets when `requiredSensitiveVars: []`). No partial-map merges; explicit `privateInputs` on `PUT` replaces the entire secret map, commits ONLY when the Operation reaches `succeeded` (failed `PUT`/`DELETE` never corrupts committed secrets), is never eligible for no-op `204`, and MUST NOT leak whether values matched prior values.
  - When `privateInputs` is **omitted** on `PUT`, every name in the new `spec.requiredSensitiveVars` MUST exist in the baseline secret map (`confirmed.generation` committed map when `confirmed !== null`, else latest accepted staged map); adding a new name while omitting `privateInputs` returns `422 invalid-spec`.

| Request | `requiredSensitiveVars` | `privateInputs` | Outcome |
| --- | --- | --- | --- |
| CREATE / PUT | Any | Non-object or non-string value | `400 invalid-request` |
| CREATE / PUT | Any | Empty, NUL, or over size limit | `422 invalid-spec` |
| CREATE | `[]` | Omitted | Succeeds with no secrets (even if `privateInputs: false`). |
| CREATE | `[]` | `{}` | Succeeds iff both `privateInputs` flags are `true`; else `422 invalid-spec`. |
| CREATE | `[]` | Non-empty string map | `422 invalid-spec`. |
| CREATE | Non-empty | Exact matching valid map | Stages values; commits on `succeeded` (requires both `privateInputs: true`). |
| CREATE | Non-empty | Omitted or mismatched keys | `422 invalid-spec`. |
| PUT | Matches baseline names | Omitted | Carries forward all baseline values (`privateInputs: true` required if non-empty). |
| PUT | Strict subset of baseline | Omitted | Carries forward kept names only (`privateInputs: true` required if non-empty). |
| PUT | Adds `>= 1` new name | Omitted | `422 invalid-spec`. |
| PUT | Any | Exact matching valid map | Full replacement (rotation; `{}` clears; requires both `privateInputs: true`). |
| PUT | Any | Mismatched keys | `422 invalid-spec`. |

### 3.2 Injection, Generation Retention & Loss

- Inject secrets strictly as process environment variables for that generation. Never expose secret values or comparison material in health probes, Binding requests, Resource/Operation/`observed`/`output`, diagnostics, or logs. Never pass caller [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) secrets or `vars`.
- Secrets belong to generations: rotate/remove only after new generation passes health check and atomic route switch; commit on `succeeded`. Retain each generation's secrets until its physical retirement (for cold starts/restarts), and retain committed/staged maps until superseded by succeeded `PUT` or completed `DELETE`. Once a secret value is no longer required by either a live/unretired generation or the current committed/staged map (and on completed `DELETE`), the Host MUST destroy it.
- Lost-ACK idempotency comparison distinguishes omission vs. `{}` using keyed `HMAC-SHA-256` (key stored outside the idempotency table). Expired ephemeral `privateInputs` fail the Operation with Core `private_inputs_expired`.
- **Secret loss:** MUST NOT launch a process with missing or empty secret values. Running executions MAY continue until retirement; failed cold starts report `observed.ready: false` and `backend_unavailable`. Pre-cutover loss fails the Operation with `private_inputs_expired` (ephemeral) or `secret_unavailable` (retained). Post-cutover loss MUST NOT fail an already-switched Operation (still verify drain and physical retirement; surfaces at next cold start). Repair via explicit `PUT` submitting full `privateInputs`.

## 4. Interface: `container.http` {#interface}

`container.http` delivers private HTTP requests to one healthy serving generation selected atomically at call start (serialized with cutover; callers never choose instances or internal URLs).

- Filesystem, memory, and process identity are **ephemeral** (no process affinity or state persistence across scale-to-zero or recreation; persistent data belongs in external stateful Resources).
- Execution uses image `ENTRYPOINT` / `CMD` (no `exec`, shell, explicit start/stop, port override, or runtime storage API). Cold starts after scale-to-zero launch the retained config and pass health check before serving (`backend_unavailable` if unable; never fall back to another image).

## 5. Worker Binding: `module-worker.container` {#worker-binding}

Declared in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `containerBindings` (`[{"name": string, "resource": {"resourceUid": string}}]`, default `[]`, max `64`; `name` matches `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$`, unique across `env`). Only WorkerVersion specs explicitly targeting `https://edge.forms.takoform.com/forms/Container/1.0.0/` may bind this Form.

- Reference validation (Core §3.1, §5.6): same Host & Principal namespace, exact UID & Form URL, caller authz (`422 reference-not-found`, `403 forbidden`, `422 invalid-spec`, `409 dependency-conflict` for `confirmed: null` or `deleting`). Never re-resolve by name or rebind after recreate.
- Capability is scoped to `(WorkerVersion UID, target Container UID)`. Mid-flight authorization revocation MUST reject new calls AND cancel in-flight calls. Never forward caller Worker secrets, `vars`, or credentials.
- Sole exposed method: `env.<NAME>.fetch(request: Request): Promise<Response>`.

```javascript
export default {
  async fetch(request, env) {
    return env.APP.fetch(request);
  }
};
```

- **Request rules:** `http:` or `https:` URL; methods `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`; authority ignored for routing (pathname + query forwarded to `httpPort`); reject userinfo, fragment, `\`, control chars in path/query, `path + query > 8,192` chars; NO WebSocket or HTTP Upgrade (`invalid_request`); no body on `GET`/`HEAD`; unused `Request` only; pre-aborted `AbortSignal` rejected before dispatch.

### 5.1 Streaming, Headers, Framing & Error Boundaries

- **Bidirectional streaming:** Stream both request and response bodies with backpressure (no whole-body buffering). Resolve Promise on final response headers (`200..599`, returning `3xx`/`4xx`/`5xx` as normal `Response`s without following `Location`; `101`/Upgrade/malformed headers fail pre-head).
- **Body size cap:** **`104,857,600` bytes (100 MiB)** each direction. Known oversize fails pre-dispatch/pre-head; unknown oversize aborts the stream without retry.
- **Header limits (checked BEFORE stripping hop-by-hop headers):** Max **64** normalized Fetch `Headers` entries per direction; each entry `name + ": " + value + "\r\n"` (`name + value + 4` bytes) **`<= 16,384` bytes**. ASCII token names; values HTAB or `U+0020..007E` / `U+0080..00FF` (reject CR, LF, NUL). Preserve individual `Set-Cookie` headers via `getSetCookie()`.
- **Hop-by-hop stripping:** Strip `Host`, `Connection`, `Keep-Alive`, `Proxy-Authenticate`, `Proxy-Authorization`, `TE`, `Trailer`, `Transfer-Encoding`, `Upgrade`, and headers listed in `Connection`; Host generates target `Host`; preserve app `Authorization`; reject `Connection` naming `Content-Length` with `invalid_request`.
- **`Content-Length` & framing:** Never forward `Content-Length` as an app header; validate as single canonical non-negative decimal safe integer for transport framing only; reject/abort duplicates, comma-separated values, invalid values, or byte mismatches; never buffer unknown-length bodies; malformed native response framing -> pre-head `backend_unavailable`.
- **Bodyless responses:** `HEAD`, `204`, `205`, `304` have no body (do not check `Content-Length` against payload or project it); all other `200..599` responses expose a stream even at 0 bytes (distinguish known-0 vs. unknown length).
- **Early response & upload streaming:** Caller `AbortSignal` abort or `Response.body` cancel aborts backend I/O and cancels unfinished uploads. Receiving response headers alone MUST NOT stop upload while the backend continues reading. Upon observing response EOF or delivering a bodyless response, discard unsent bytes and cleanly cancel the caller request stream (without masking any prior upload error). **Canceling the caller request stream does NOT prove native upload processing physically ended** — drain/retirement MUST verify native physical termination.
- **Zero automatic retries:** Host MUST NOT transparently retry uncertain application requests for **any** HTTP method (including `GET`). Post-head resets, overflows, or mismatches error the response stream (never replace HTTP status or return empty success).

Rejections and body stream errors use `Error.name === "ContainerError"` with one of 6 closed `code` values (secret-free `message` and `code`, no native diagnostics):

| `code` | Condition |
| --- | --- |
| `invalid_request` | Invalid input shape, method, URL, headers, framing, or Upgrade. Pre-head rejection. |
| `backend_unavailable` | Authz revoked, no healthy route, startup failure, or connection/malformed response head. Pre-head rejection. |
| `request_aborted` | Caller abort, upload byte mismatch, or request stream failure. Pre-head reject / post-head stream error. |
| `request_too_large` | Request body exceeds `100 MiB`. Pre-head reject / post-head stream error. |
| `response_aborted` | Post-head connection reset, response byte mismatch, response stream failure, or drain cancel. |
| `response_too_large` | Response body exceeds `100 MiB`. Known length -> pre-head reject; unknown -> post-head stream error. |

## 6. Observed State & Output {#observed}

Before first confirmed observation, `confirmed` is `null`, `observed` is `{}`, and `observedAt` is `null`. Once observed, `observed` is a closed object with only these fields:

| Field | Presence | Type & Constraints | Meaning |
| --- | --- | --- | --- |
| `ready` | Required | `boolean` | Health `GET` returned `2xx` and delivery route verified at `observedAt`. |
| `servingGeneration` | Required iff serving (paired with `imageDigest`) | Integer `1..9007199254740991` | Currently serving generation. |
| `imageDigest` | Required iff serving (paired with `servingGeneration`) | `sha256:` + 64 lowercase hex | **Executable digest** of currently serving generation. |

Example (non-normative):

```json
{
  "ready": true,
  "servingGeneration": 2,
  "imageDigest": "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
}
```

- Before any serving execution is established, `observed` is `{"ready": false}`. Never duplicate source digest into `observed`. Never report unknown/timeout as fresh `ready: true`. Cold idle (scale-to-zero) MUST record `ready: false` until post-restart health succeeds. Failed `PUT` preserving healthy old serving MAY keep `ready: true` and old `servingGeneration`/`imageDigest` (never advance `confirmed` until `PUT` succeeds).
- **Live refresh (`GET {root}/resources/{uid}?refresh=true`, Core §5.3):** Read-only; no Operation, no `generation`/`confirmed`/`phase` change. Return `409 resource-busy` (with `operationId`) if `pending`/`deleting`; preserve prior `observed`/`observedAt` and return `503 temporarily-unavailable` if unreachable; return HTTP `200` (not `404`) with `{"ready": false}` when serving execution is authoritatively absent.

### Output {#output}

`output` is always `{}`. Never expose native IPs, ports, internal IDs, credentials, secrets, or public URLs.

## 7. Lifecycle, Cutover, Retirement & Error Codes {#lifecycle}

- **CREATE (`POST {root}/resources`, `Idempotency-Key` required):** Fetch, verify, and persist OCI image (source index + selected manifest), config, and secrets; launch execution; send `GET <healthPath>` on `httpPort` requiring **2xx** (no redirects, discard body; open port or running process alone is NOT healthy); select as serving only after 2xx. Hosts MUST publish finite startup and health-probe deadlines.
- **READ (`GET {root}/resources/{uid}`):** Read-only; never convert missing process to `404` or spawn Operations.
- **UPDATE (`PUT {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required; mismatch -> `412 generation-mismatch`):** Full `spec` replacement; all fields mutable (`workloadRevision`-only change creates a new execution).
  - **Safe no-op `PUT` (`204 No Content`):** If `phase: "idle"`, `confirmed !== null`, §2.3-normalized `spec` equals `confirmed.spec`, `privateInputs` is omitted, `force` is not `true`, and no extension changes are requested, return `204 No Content` without a new `generation` or `Operation` (replayed as `204`). `force: true`, explicit `privateInputs`, or error recovery creates a new `generation` and `Operation`.
  - **Atomic cutover & 30 s physical retirement:** Launch and health-check (`2xx`) the new generation before destroying the old; switch routes atomically (failed health preserves old serving and committed secrets). New calls route to the new generation; in-flight calls remain pinned to the old generation. Within **`30,000 ms`** of cutover, complete or cancel old calls and confirm **physical retirement**, including all I/O (native upload processing), owned processes, and **deterministic termination of all inbound and outbound network connections and sockets belonging to the retired instance** (no orphaned kernel/host sockets). Never expose partial routes or fall back to another image.
- **DELETE (`DELETE {root}/resources/{uid}`, `Idempotency-Key` & `Expected-Generation` required):** Reject with `409 dependency-conflict` before side effects while any undeleted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) (`containerBindings`, including unweighted/pending) references this UID. Otherwise close new delivery, cancel I/O, complete physical retirement within `30,000 ms` (processes + all sockets), remove owned execution, private route, and this Resource's image references (never delete shared images still referenced by other Resources or cascade-delete), and destroy all secrets per §3.2. Authoritative absence MAY complete; new `DELETE` on deleted Resource -> `404 not-found`.
- **Concurrency:** Reject concurrent `PUT`, `DELETE`, and `GET ?refresh=true` while `pending` with `409 resource-busy` (except exact idempotent replays).

Pre-acceptance rejections use Takoform v1 RFC 9457 Problem Details. Post-acceptance terminal Operation failures MUST use only Core `private_inputs_expired`, `execution_failed`, or these Form `error.code` values:

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Undeleted `WorkerVersion` reference confirmed post-acceptance or at delete start. |
| `image_unavailable` | Registry fetch failed for image document or blob under Host auth. |
| `image_invalid` | Digest/size/`4 MiB` mismatch, disallowed `mediaType`, index selection failure (`0`, `>= 2`, nested), non-canonical descriptor digest, or non-`linux/amd64` config. |
| `image_too_large` | Selected image bytes exceed Host's published limit. |
| `secret_unavailable` | Retained/carried-forward secret cannot be restored before cutover (use Core `private_inputs_expired` for expired ephemeral `privateInputs`). |
| `startup_failed` | Execution process failed to start with retained config. |
| `health_failed` | Health `GET` on `httpPort` + `healthPath` did not return `2xx` within deadline. |
| `cleanup_failed` | Could not confirm physical retirement (processes + sockets) or ownership cleanup. |

## 8. Recovery & Reconciliation {#recovery}

Persist Resource UID, Operation ID, generation, `workloadRevision`, source & executable digests, secret refs, and backend ownership before external side effects. Replay lost responses within `Discovery.limits.replayWindowSeconds` (Core §7). After lost ACK, Host restart, or timeout, reconcile persisted ownership against backend state: keep `status: "pending"`, `reconciling: true`, `effect: "unknown"` while uncertain (`reconciling: false`, `effect: "partial"` for confirmed partial state); never map timeout alone to `effect: "none"`; finish `failed`/`unknown` ONLY after permanently stopping and fencing all attempts (including at `operationTimeoutSeconds`). On `phase: "error"`, `Resource.lastError` persists past Operation retention (cleared on `"idle"`); clients MUST be able to forward-repair or clean up on the same UID via `PUT`/`DELETE` with latest `Expected-Generation`. Timeout is never proof of absence; diagnostics MUST be payload-free without raw native responses; management recovery MUST NOT replay data-plane requests.

## 9. Egress Enforcement Boundaries {#egress}

### 9.1 `outboundInternet: false` (Default)

Workload processes MUST NOT initiate any outbound network connections, including DNS queries to Host resolvers. Only inbound health probes and Binding delivery are permitted.

### 9.2 `outboundInternet: true`

Permits initiating connections to the public Internet (no reachability guarantee). Host MUST deny connections across **all protocols and all ports** to:

- Host or node loopback addresses.
- Private address spaces (RFC 1918, RFC 4193, etc.).
- Link-local addresses and cloud/platform metadata endpoints (including IPv4-mapped IPv6 forms).
- Host or runtime control-plane private paths.
- Other tenants' instances and private networks (publicly exposed services of other tenants count as public Internet).

HTTP(S)-only filtering leaving other protocols/ports open is non-conformant. Only DNS queries to the Host-designated resolver are exempt from the deny list (and ONLY for DNS protocol/port).

### 9.3 In-Namespace Loopback, Effective Destination & Abuse Policy

- Loopback traffic strictly inside the workload's own network namespace is not outbound and MUST remain allowed even under `outboundInternet: false` (excluding any in-namespace forwarder/DNAT reaching Host resolvers or host services).
- For BOTH `false` and `true`, enforce against the **effective destination** on every connection — blocking bypasses via IP literals, IPv4-mapped IPv6, DNS rebinding, redirects, proxies, or route translation.
- Hosts MAY publish abuse policies (e.g., blocking TCP 25, connection/byte caps, terminating abusive connections) in Offering/ops surfaces (never `spec`/Binding), provided general Internet access is not collapsed to HTTP(S)-only and workloads are never required to modify entrypoints or trust a Host CA. Policy denials surface as normal network errors without altering desired state.
- **Both modes mandatory:** A Host unable to enforce BOTH `false` and `true` with full boundaries MUST NOT advertise `Container 1.0.0`.

## 10. Ownership, References & Exit Grace {#ownership}

This Resource owns its service record, owned processes and network isolation resources, private route, this Resource's image references, and generation/committed/staged secret custody. `spec` references no other Takoform Resource.

While any undeleted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) (including unweighted/pending) references this UID in `containerBindings`, `DELETE` MUST fail before side effects with `409 dependency-conflict`. After references are removed, `DELETE` cleans up only owned entities (never shared images referenced elsewhere, WorkerVersions, or external data).

### Data Access & Exit Grace

Runtime filesystem, memory, and process identity are ephemeral; this Form owns no persistent user data (stored in external stateful Resources). During Settlement Exit Grace pause, Host MAY pause `container.http` / `module-worker.container` calls (`backend_unavailable`) and stop compute while keeping `GET` (`?refresh=true`), billing switch, and free explicit `DELETE` available without `PUT` or deleting references (Authoring Contracts §2.7). Re-enabling billing resumes serving from retained config and secrets.

## 11. Compatibility & Non-Warranty {#compatibility}

`https://edge.forms.takoform.com/forms/Container/1.0.0/` is independent from `Container/0.1.0/` and `Container/0.2.0/` (no mutation, auto-migration, or reinterpretation). `spec`, `observed`, `output`, and error vocabularies are closed; semantic changes require a new Form URL. Publication guarantees neither Host/Provider support nor capacity, SLA, persistence, or reachability.
