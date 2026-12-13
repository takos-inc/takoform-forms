---
title: WorkerBundle 1.0.0
description: Verified, immutable file bundle referenced by a WorkerVersion.
formUrl: https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/
hostApi: takoform.com/v1
---

# WorkerBundle 1.0.0

Represents a verified, immutable file bundle referenced by a [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/). The Host fetches, digest-checks, and durably stores the manifest and files without creating, exposing, or executing any Worker. Module specifier resolution and runtime `mediaType` semantics are owned by [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#modules).

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Immutable `spec` (replace Resource to change `artifact`) |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL in `GET {root}/forms` only when implementing full CRUD (including `?refresh=true`, `force: true` local storage verification, and `phase: "error"` recovery `PUT`), artifact fetch/validation rules, and deletion guards.
- **Policy & Offerings:** Hosts MAY reject fetches by network, origin, or resource policy before side effects; published Offerings MUST NOT exceed real Host limits.
- **Closed schemas & isolation:** Reject unknown fields in `spec`, `artifact`, manifest, manifest files, `observed`, and `output`. Independent of `WorkerBundle/0.2.0/` (no auto-migration). Normative keywords follow RFC 2119.

## 2. Spec & Manifest (`spec`) {#input}

Closed object with required immutable `artifact` (no defaults). Reject unknown keys, `null`, arrays, or primitives before side effects with `400 invalid-request` or `422 invalid-spec`.

| Field | Required | Type & Constraints |
| --- | --- | --- |
| `artifact.url` | Yes | Absolute `https:` manifest URL, ASCII `<= 8192` chars; no userinfo, query, or fragment. |
| `artifact.sha256` | Yes | 64 lowercase hex chars (no prefix); SHA-256 of exact manifest response body bytes. |

```json
{
  "artifact": {
    "url": "https://artifacts.example.invalid/build/manifest.json",
    "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  }
}
```

- Normalized `spec` comparison matches `artifact.url` and `artifact.sha256` exactly, ignoring key order.
- Never embed secrets in URLs. Hosts MUST reject userinfo/query/fragment, never forward caller credentials, never log URLs in normal logs, and MAY reject explicit ports, IP literals, reserved domains, or non-normalized URLs.

### Manifest Schema & Limits

UTF-8 JSON object with **no leading UTF-8 BOM** (`0xEF 0xBB 0xBF`), no unknown fields, and no duplicate keys:

```json
{
  "entrypoint": "src/index.mjs",
  "files": [
    {
      "path": "src/index.mjs",
      "url": "https://artifacts.example.invalid/build/index.mjs",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/javascript+module"
    }
  ]
}
```

| Constraint | Requirement |
| --- | --- |
| Manifest size | `<= 1,048,576` bytes (1 MiB) |
| `entrypoint` | Required; MUST match one `files[].path` whose `mediaType` is `application/javascript+module`. |
| `files` | Ordered array of `1..512` closed objects (`path`, `url`, `sha256`, `mediaType`, all required). |
| Size caps | Per-file `0..16,777,216` bytes (16 MiB); total `0..134,217,728` bytes (128 MiB). |
| `files[].path` | Non-empty relative POSIX path, UTF-8 `<= 1024` bytes. No leading/trailing `/`, `\`, `?`, `#`, control chars (`U+0000..U+001F`, `U+007F`), empty segments, `.`, or `..`. Exact case-sensitive Unicode scalar match (no normalization); no duplicates. |
| `files[].url` | Absolute `https:` URL, ASCII `<= 8192` chars; no userinfo, query, or fragment. |
| `files[].sha256` | 64 lowercase hex chars (no prefix); exact response body SHA-256. |
| `files[].mediaType` | Closed set ([ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#modules)): `application/javascript+module`, `text/plain`, `application/octet-stream`, `application/wasm`. Ignore upstream `Content-Type`; no default. |
| UTF-8 / BOM | Manifest JSON AND all `application/javascript+module` / `text/plain` files MUST be valid UTF-8 without leading UTF-8 BOM (`0xEF 0xBB 0xBF`). |

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Unsupported (`FormSupport.privateInputs: false`). Omit `privateInputs` on `CREATE`/`PUT`. Malformed `privateInputs` (non-object or non-string member values) returns `400 invalid-request`; any otherwise valid string map (including `{}`) returns `422 invalid-spec`. Never embed credentials, tokens, or signed URLs in `spec`, manifests, or file URLs.

## 4. Observed State & Output {#observed}

`observed` is `{}` until full validation and durable storage complete (never expose partial lists or fetch URLs), then a closed 5-field object:

| Field | Type | Description |
| --- | --- | --- |
| `manifestSha256` | `string` | 64 lowercase hex chars matching verified manifest. |
| `fileCount` | `integer` | `1..512`, matching `files.length`. |
| `totalBytes` | `integer` | `0..134217728`, sum of `files[].byteSize`. |
| `entrypoint` | `string` | Exact match to manifest `entrypoint`. |
| `files` | `array` | In manifest order; each closed `{ path, sha256, mediaType, byteSize (0..16777216) }`, verbatim `path` and `mediaType`. |

```json
{
  "manifestSha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "fileCount": 1,
  "totalBytes": 128,
  "entrypoint": "src/index.mjs",
  "files": [
    {
      "path": "src/index.mjs",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/javascript+module",
      "byteSize": 128
    }
  ]
}
```

- On `GET ?refresh=true`, verify durable Host storage only (never re-fetch external URLs); if authoritatively absent, return `200` with `observed: {}` (not `404`).

### Output {#output}

`output` is always `{}`.

## 5. Lifecycle, Fetch Security & Error Codes {#lifecycle}

- **CREATE:** Requires `Idempotency-Key`. Fetches, validates, and digest-checks manifest + files; persists into immutable content-addressed storage keyed by digest before succeeding (never reassign different bytes to a digest).
- **READ:** `GET` returns control record, `spec`, and last `observed` without fetching. `GET ?refresh=true` checks durable Host storage only (no external fetch, no mutation/Operation/phase change; `503` without overwriting if storage unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Changing `artifact.url` or `artifact.sha256` fails before side effects with `422 invalid-spec` (replace via create new -> switch refs -> delete old). Returns `204 No Content` when verified (`phase: "idle"`, `confirmed !== null`), matching normalized `spec`, `privateInputs` omitted, and `force !== true`. `force: true` on a verified Resource re-checks local content-addressed storage **without re-fetching external URLs**. Same-`spec` `PUT` on `phase: "error"` or `confirmed: null` retries fetch/validation on the same UID.
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Reject before side effects with `409 dependency-conflict` while ANY undeleted Resource (including unselected/pending `WorkerVersion`) references this UID. Releases only this Resource's storage ownership (succeeds if already absent); never deletes shared blobs owned by others, upstreams, `WorkerVersion`s, or `WorkerDeployment`s.

### Fetch & Retention Security

- **Allowed sources:** (1) caller-authorized existing verified Host storage, (2) public HTTPS, or (3) operator-preconfigured private origin/network allowlist with Host-held credentials.
- **SSRF & TLS:** Pin/verify resolved connection IP against allowed range; enforce HTTPS hostname and TLS cert validation; reject disallowed private, loopback, link-local, shared/CGNAT, multicast, reserved, metadata-service, and internal backend IPs (including IPv4-mapped IPv6). Never forward caller credentials or cross-origin Host credentials.
- **Redirects:** For public HTTPS, MAY follow (RECOMMENDED) `301`, `302`, `303`, `307`, `308` ONLY if every hop enforces: `<= 5` hops; `https:` with no userinfo; per-hop DNS, policy, TLS, and IP checks; zero credential forwarding (reject cross-origin redirects from authenticated private allowlist origins); no transient CDN query leakage to `spec`, `observed`, or normal logs; final HTTP `200` body matching `sha256`. Non-compliant redirects or non-`200` final responses fail with `artifact_unavailable`.
- **Encoding & limits:** Request `Accept-Encoding: identity`; reject non-`identity` `Content-Encoding` (`artifact_invalid`). Hash raw body bytes after transfer framing removal and before text decoding. Enforce finite timeouts and abort before exceeding 1 MiB / 16 MiB / 128 MiB caps. Never substitute bytes.
- **Durability & isolation:** Retain bytes while this Resource or dependents exist across restarts and upstream loss. Never authorize reuse solely by digest—verify Resource ownership/authorization first; never GC blobs referenced by other owners.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Uncertain outcomes stay `status: "pending"`, `reconciling: true`, `effect: "unknown"` (never reassign digest; never infer `effect: "none"` from timeout alone; fence before `failed` + `effect: "unknown"`). `Resource.lastError` persists in `phase: "error"`.
- Post-acceptance terminal `error.code` values (plus Core `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Undeleted referencing Resource confirmed on reconciliation or deletion. |
| `artifact_unavailable` | Network error, timeout, non-200 final HTTP status, disallowed redirect, policy rejection, or unreachable origin. |
| `artifact_invalid` | Digest mismatch, invalid JSON, duplicate keys, UTF-8 BOM, invalid UTF-8, unknown fields, invalid/duplicate `path`, `entrypoint` mismatch, unsupported `mediaType`, or non-`identity` `Content-Encoding`. |
| `artifact_too_large` | Exceeds 1 MiB manifest, 16 MiB file, 128 MiB total, or published Host cap. |
| `backend_unavailable` | Host storage or infrastructure failure. |

### Ownership, Exit Grace & Runtime Boundary {#ownership}

- Owns only this Resource and its artifact retention (or ownership ref in shared CAS); UID references never grant upstream or cross-Resource access.
- **Exit grace:** Holds no independent persistent user data. Pausing MAY halt new usage/execution, MUST NOT delete linked stateful Resources or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`; normal service MUST resume automatically once billing reactivates.

### Interface & Binding {#interface}

No runtime Interface or Binding. Hosts MUST NOT evaluate or execute Worker code during bundle validation. `observed.files` preserves manifest order without defining module resolution order.
