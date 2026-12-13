---
title: SQLiteMigrationSet 1.0.0
description: Immutable, content-addressed custody of an ordered set of SQL migration files for SQLiteDatabase.
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/
hostApi: takoform.com/v1
---

# SQLiteMigrationSet 1.0.0

An immutable, content-addressed custody record for an ordered set of SQL migration files. The Host fetches, SHA-256 verifies, and durably stores the manifest and raw file bytes only — it never parses, validates, or executes SQL, owns a database, or rolls back migrations. Execution is owned by [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/). Resource framing, auth, idempotency, errors, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Immutable (`artifact.url` and `artifact.sha256` fixed at creation) |
| Status & License | Stable `1.0.0` — MIT (`LICENSE`) |

## 1. Overview & Conformance {#conformance}

`SQLiteMigrationSet` owns byte-level custody of an ordered SQL migration set. Because it does not inspect SQL syntax, PRAGMA rules, or target database state, future `SQLiteMigrationApplication/1.x` versions MAY reference `SQLiteMigrationSet/1.0.0` unchanged whenever custody rules remain compatible.

- **Exact Form identity:** Hosts and clients MUST match the canonical Form URL verbatim (including the trailing slash) without normalization, redirects, or aliasing.
- **Conformance gate:** A Host MAY advertise this Form in `GET {root}/forms` only if it implements `create`, `read` (including `?refresh=true`), `update`, `delete`, and all manifest/fetch/custody requirements below. Advertisement does not grant origin access or reserve capacity; Hosts MAY reject individual fetches under network/origin/resource policy before side effects, and Settlement Offerings MUST NOT promise limits exceeding actual Host limits.
- **Manifest scope:** The manifest is a migration payload catalog, not a Form specification distribution; Hosts need not fetch this URL at runtime and require no package or signature layer.
- **Closed shapes & versioning:** `spec`, `artifact`, manifest, manifest file entries, `observed`, and `output` are closed — unknown fields MUST be rejected, never ignored or forwarded. `files` array order is semantically significant and MUST be strictly preserved. This version is independent of `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.2.0/`, `0.3.0/`, and `0.4.0/` (no aliasing, redirects, auto-migration, or silent reinterpretation). Changing structure, limits, path rules, or custody semantics requires a new Form URL.

## 2. Spec (`spec`) {#input}

`spec` is a closed object containing `artifact` only. All fields are required, have no defaults, and are immutable after creation.

| Field | Type & Constraints | Mutability |
| --- | --- | --- |
| `artifact` | Closed object `{ url, sha256 }` (required). | Immutable |
| `artifact.url` | Absolute `https:` URL, `<= 8,192` ASCII chars; MUST NOT contain `userinfo`, `query`, or `fragment`. | Immutable |
| `artifact.sha256` | 64 lowercase hex chars (no prefix); SHA-256 of exact manifest HTTP response body bytes (after HTTP transfer framing removal, before character decoding). | Immutable |

```json
{
  "artifact": {
    "url": "https://artifacts.example.invalid/migrations/manifest.json",
    "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  }
}
```

- Invalid types/values, unknown fields, or modifying `artifact.url` / `artifact.sha256` MUST be rejected before side effects with `422 invalid-spec` (malformed HTTP/JSON or Core envelope errors return `400 invalid-request`).
- Normalized `spec` equivalence for safe no-op `PUT` requires exact equality of both `artifact.url` and `artifact.sha256` (JSON key order ignored). To change either value, create a new `SQLiteMigrationSet` Resource.
- Publishers MUST NOT place secrets anywhere in URLs. Hosts MUST reject `userinfo`/`query`/`fragment`, never forward caller credentials, never emit URLs to standard logs, and MAY apply additional origin/network/path admission policies (e.g., rejecting explicit ports, IP literals, reserved domains, or non-canonical URLs) before side effects.

### Manifest & File Contract

The manifest MUST be a UTF-8 JSON object containing `files` only. Hosts MUST reject leading UTF-8 BOM (`0xEF 0xBB 0xBF`), duplicate JSON keys, and unknown fields.

```json
{
  "files": [
    {
      "path": "migrations/0001-create.sql",
      "url": "https://artifacts.example.invalid/migrations/0001-create.sql",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/sql"
    }
  ]
}
```

| Constraint | Requirement |
| --- | --- |
| Manifest size | `<= 1,048,576` bytes (1 MiB). |
| `files` array | Required ordered array of `1..512` closed objects `{ path, url, sha256, mediaType }` (all required, no defaults). Array order is migration execution order. |
| File sizes | Each file `0..16,777,216` bytes (16 MiB); total across all files `0..134,217,728` bytes (128 MiB). Empty 0-byte files (`byteSize: 0`) are valid in custody; execution semantics belong to [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/). |
| `mediaType` | Exact string `"application/sql"`. MUST NOT use or fall back to origin HTTP `Content-Type`. |
| Text encoding | Strict UTF-8 with NO leading UTF-8 BOM (`0xEF 0xBB 0xBF`). |
| `path` | Non-empty relative POSIX path, `<= 1,024` UTF-8 bytes. MUST NOT contain leading/trailing `/`, backslash (`U+005C`), `?`, `#`, control chars (`U+0000..U+001F`, `U+007F`), empty segments, `.` segments, or `..` segments. Case-sensitive exact Unicode scalar comparison (no Unicode normalization); duplicate `path` MUST be rejected. |
| File `url` & `sha256` | Absolute `https:` URL, `<= 8,192` ASCII chars, no `userinfo`/`query`/`fragment`. `sha256` is 64 lowercase hex chars matching exact HTTP response body bytes. |

## 3. Private Inputs (`privateInputs`) {#private-inputs}

This Form defines no `privateInputs`. Hosts MUST advertise `FormSupport.privateInputs: false` even when `Discovery.privateInputs` is `true`.

- Clients MUST omit `privateInputs`. If present, Hosts MUST reject before side effects: `400 invalid-request` if non-object or containing non-string values, or `422 invalid-spec` for any well-formed object (including `{}`).
- Publishers MUST NOT embed credentials, access tokens, or signed URLs in `spec`, manifest, or URLs. Because Hosts cannot always detect secrets inside opaque paths, Hosts MAY enforce origin admission policies.

## 4. Observed State & Output {#output}

Before full verification and durable persistence complete, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. Once created (or recovered via `update`), `confirmed` records `{ generation, spec }`.

### Observed State (`observed`) {#observed}

Once every file is verified and durably stored, `observed` MUST be a closed object with exactly these 4 fields:

| Field | Type / Constraint | Description |
| --- | --- | --- |
| `manifestSha256` | 64 lowercase hex chars | Verified SHA-256 of manifest bytes. |
| `fileCount` | Integer `1..512` | Stored file count (equals `files.length`). |
| `totalBytes` | Integer `0..134217728` | Sum of `files[].byteSize`. |
| `files` | Ordered array (`1..512`) | Verified entries in manifest order. Each item is a closed 4-field object: `{ path, sha256, mediaType: "application/sql", byteSize: 0..16777216 }`. MUST NOT include fetch `url`. |

```json
{
  "manifestSha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "fileCount": 2,
  "totalBytes": 128,
  "files": [
    {
      "path": "migrations/0001-create.sql",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/sql",
      "byteSize": 128
    },
    {
      "path": "migrations/0002-noop.sql",
      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "mediaType": "application/sql",
      "byteSize": 0
    }
  ]
}
```

- Hosts MUST NOT report partial fetch progress as verified `observed`; preserve the last confirmed `observed` and `observedAt` on transient errors.
- `GET {root}/resources/{uid}?refresh=true` verifies Host durable custody ONLY (never re-fetching external URLs). If custody storage is unreachable, return `503 temporarily-unavailable` without returning stale data or overwriting `observed`, `output`, or `observedAt`.
- `output` is always `{}`. Success certifies verified byte custody only — not database application, SQL validity, or app availability.

## 5. Lifecycle, Updates & Deletion {#lifecycle}

`PUT` and `DELETE` require `Idempotency-Key` and `Expected-Generation` (missing/malformed -> `400 invalid-request`; mismatch -> `412 generation-mismatch`).

| Operation | Behavior |
| --- | --- |
| `create` | Validates `spec`, URL syntax, and Host admission policy; fetches, verifies, and digest-checks manifest and all files; durably stores exact bytes in immutable content-addressed Host custody before succeeding. MUST NOT parse, validate, or execute SQL. Keyed by digest; MUST NOT bind different bytes to the same identifier across restarts or unknown outcomes. Atomically commits `confirmed`, `observed`, `output`, `observedAt`, `phase: "idle"`, `lastError: null` on success; on failure leaves `confirmed: null`, sets `phase: "error"` and `Resource.lastError`. |
| `read` / `?refresh=true` | Read-only. `?refresh=true` verifies Host durable custody without re-fetching origin URLs, validating SQL against a database, creating an Operation, or mutating `generation`, `confirmed`, `phase`, Settlement holds, or usage. Rejects with `409 resource-busy` (with `operationId`) while `phase` is `"pending"` or `"deleting"`, `400 invalid-request` on invalid `refresh`, and `503 temporarily-unavailable` if custody is unreachable. |
| `update` | Immutable: `spec.artifact.url` and `spec.artifact.sha256` MUST match creation values exactly (changes -> `422 invalid-spec` before side effects; replace by creating a new `SQLiteMigrationSet`, applying a new [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/), then deleting the unreferenced old UID). **Safe no-op:** when `phase: "idle"`, `confirmed !== null`, matching `spec`, `privateInputs` omitted, `force !== true`, and preconditions pass, returns `204 No Content` (replayed as `204`). With `force: true` on a confirmed idle Resource, creates a new `generation` and Operation that re-verifies integrity and durability in Host content-addressed custody **without re-fetching external URLs** (never creating new identifiers or substituting bytes). Recovery `PUT` from `confirmed: null` or `phase: "error"` (same `spec`, latest `Expected-Generation`) is not a no-op and re-runs fetch, verification, and persistence on the same UID. |
| `delete` | Accepts no request body. Rejects with `409 dependency-conflict` before side effects while any live [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) references it. Once unreferenced, releases only custody exclusively owned by this Resource (succeeds on authoritative absence and releases `name`). MUST NOT delete origin files, shared blobs referenced by other owners, databases, schemas, or migration ledgers, and MUST NOT run down/compensating SQL. |

### Fetch Security & Durable Custody

An input URL never grants fetch authorization on its own. Hosts MUST resolve bytes only from: (1) verified durable Host custody the caller is authorized to access, (2) public HTTPS, or (3) an operator-configured exact private origin/network allowlist with Host-held credentials. No artifact transfer endpoint or credential API is defined.

When performing external fetches, Hosts MUST enforce all of the following:

- Pin or verify the connected IP against the selected admission policy; maintain HTTPS hostname and TLS certificate validation.
- Reject disallowed private, loopback, link-local, multicast, reserved, and metadata-service IP addresses (including IPv4-mapped IPv6).
- Reject `userinfo`, `query`, and `fragment` on `spec.artifact.url` and `files[].url`; never transmit caller credentials; never forward Host-held credentials to another origin.
- **Redirects (public HTTPS, e.g., GitHub Releases/CDNs):** Hosts MAY follow (and SHOULD follow for public HTTPS) HTTP `301`, `302`, `303`, `307`, `308` ONLY if enforcing all conditions on every hop: (a) max 5 hops, (b) every target uses `https:` with no `userinfo` (no downgrade to `http:`), (c) re-run DNS resolution, admission policy, TLS validation, and blocked IP checks per hop, (d) never forward caller or Host-held credentials across redirects (reject cross-origin redirects from private allowlist origins using Host-held credentials), (e) never expose transient CDN redirect query strings in `spec`, `observed`, or standard logs, and verify the final HTTP `200` response body against the exact `sha256`. Non-conforming redirects fail with `artifact_unavailable`.
- Send `Accept-Encoding: identity` equivalent and reject any `Content-Encoding` other than `identity`.
- Require final HTTP `200`; compute SHA-256 on exact response bytes after HTTP transfer framing removal and before character decoding.
- Enforce finite fetch timeouts and abort before exceeding limits (manifest 1 MiB, file 16 MiB, total 128 MiB). Never substitute alternate content on failure.
- **Durable custody:** Retain verified manifest and files while this Resource or any live referencing Application exists, surviving restarts, lost responses, and origin disappearance. Verify ownership and authorization before reusing a digest-matched blob, and never garbage-collect shared blobs referenced by other owners.

### Ownership, References & Exit Grace {#ownership}

- **Ownership & references:** Owns this Resource and its dedicated custody (plus its ownership ref in shared content-addressed storage); owns neither `SQLiteMigrationApplication` nor [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/). [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) pins this Resource by UID within the same Host and Principal namespace as a read-only reference (conferring no access to origin URLs or other Resources' custody; ref errors per [Core §5.6](https://takoform.com/spec/v1/http#56-references): `422 reference-not-found`, `403 forbidden`, `409 dependency-conflict`).
- **Deletion guard:** Any live referencing `SQLiteMigrationApplication` (regardless of succeeded, failed, or pending status, per Core §5.6 live reference set) blocks `DELETE` before side effects with `409 dependency-conflict`.
- **Exit grace:** Holds no independent user data beyond verified custody. During Settlement Profile exit grace, `GET` (including `?refresh=true`), billing switch, and free `DELETE` MUST remain available without requiring `PUT` or leaking secrets in `output`.

### Recovery, Concurrency & Operation Errors {#recovery}

- **Idempotency & pending lock:** Replays within `Discovery.limits.replayWindowSeconds` return the original Operation (or `204` for no-op `PUT`); after expiry, reconcile via `GET {root}/resources/{uid}` and `GET {root}/operations` rather than creating a new UID. While an Operation is `status: "pending"` (regardless of `reconciling`), new `PUT`, `DELETE`, and `GET ?refresh=true` MUST fail with `409 resource-busy` (with `operationId`), excluding valid idempotent replays.
- **Reconciliation & failure:** Indeterminate outcomes remain `status: "pending"`, `reconciling: true`, `effect: "unknown"` (never binding different bytes to the same identifier). Report `effect: "none"` only on confirmed zero side effects, and `effect: "partial"` when partial custody persistence/release remains. Terminal failure sets `phase: "error"` and retains `Resource.lastError` past Operation retention until `phase: "idle"` clears it to `null`; converge via `PUT`/`DELETE` with latest `Expected-Generation`.
- **Closed management `error.code` set:**

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Live referencing Resource (`SQLiteMigrationApplication`, etc.) confirmed after acceptance or at delete start. |
| `artifact_unavailable` | Network failure, timeout, non-`200` final status, disallowed redirect (hop limit, HTTP downgrade, auth forwarding, policy violation), policy rejection, or unreachable origin. |
| `artifact_invalid` | Digest mismatch, invalid JSON, duplicate keys, UTF-8 BOM or invalid UTF-8 in manifest or file, unknown fields, invalid/duplicate `path`, `mediaType !== "application/sql"`, empty `files`, or non-`identity` `Content-Encoding`. |
| `artifact_too_large` | Manifest `> 1 MiB`, single file `> 16 MiB`, total `> 128 MiB`, or `files.length > 512` (or Host published limit). |
| `backend_unavailable` | Host durable custody or internal infrastructure failure during persistence or re-verification. |
| `cleanup_failed` | Unable to finish releasing this Resource's exclusive custody during delete or cleanup. |

## 6. Runtime Binding {#binding}

None. This Form defines no Worker JavaScript binding or runtime interface (`FormSupport.interfaces: []`). Artifact fetching is a Host implementation responsibility, not a portable capability granted by this Resource. Apply stored SQL files exclusively through [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) management operations.
