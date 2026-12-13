---
title: ObjectBucket 1.0.0
description: Strongly consistent persistent object storage with streaming byte bodies, conditional writes, and multipart uploads.
formUrl: https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/
hostApi: takoform.com/v1
---

# ObjectBucket 1.0.0

A single-namespace persistent object store holding opaque byte bodies with strong read-after-write consistency: `get`, `head`, and `list` immediately observe any resolved `put` or `delete`. Supports EOF-counted streaming of unknown-length `ReadableStream<Uint8Array>` bodies, ETag conditional operations, range reads, and multipart uploads. Resource framing, auth, idempotency, errors, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Consistency | `strong-read-after-write` (fixed; per-object atomic visibility) |
| Status & License | Stable `1.0.0` — MIT (`LICENSE`) |

## 1. Overview & Conformance {#conformance}

`ObjectBucket` owns one collection of key-addressed objects and its Worker JavaScript Binding ([§6](#binding)). Object reads and writes happen through Worker binding calls, not Takoform management operations or Core HTTP endpoints. Overwriting an existing key replaces it completely; CORS, lifecycle expiration, write locks, version history, and multi-key transactions are excluded. `delimiter` is used solely for hierarchical grouping in `list`.

- **Exact Form identity:** Hosts and clients MUST match the canonical Form URL verbatim (including the trailing slash) without normalization, redirects, or aliasing.
- **Conformance gate:** A Host MAY advertise this Form in `GET {root}/forms` only if it implements all management operations (`create`, `read` including `?refresh=true`, `update`, `delete`), the EOF-counted streaming and post-EOF ownership contract, and the complete [§6 Worker Binding API](#binding). Hosts need not fetch this URL at runtime.
- **Closed shapes & versioning:** `spec`, `observed`, `output`, binding options objects, and `parts` elements are closed — unknown fields or extra arguments MUST be rejected, never ignored or forwarded. This version is independent of `https://edge.forms.takoform.com/forms/ObjectBucket/0.2.0/` and `0.3.0/` (no aliasing, redirects, auto-migration, or silent reinterpretation), and MUST NOT be aliased with the v1 `edge.objects` interface or its digest. `WorkerVersion` MUST select binding behavior strictly by exact accepted Form URL match (never by caller flags, binding name, kind, or defaults). Normative changes require a new Form URL.

## 2. Spec (`spec`) {#input}

`spec` MUST be an empty JSON object `{}`. There are no configuration fields, Form defaults, mutable fields, CORS/expiration/lock settings, or Host-specific parameters.

```json
{}
```

- Any non-object value (`null`, array, primitive) or object with unknown keys MUST be rejected before side effects with `422 invalid-spec` (malformed HTTP/JSON or Core envelope errors return `400 invalid-request`).
- Normalized `spec` for safe no-op `PUT` comparison against `confirmed.spec` is `{}` only.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

This Form defines no `privateInputs`. Hosts MUST advertise `FormSupport.privateInputs: false` even when `Discovery.privateInputs` is `true`.

- Clients MUST omit `privateInputs`. If present, Hosts MUST reject before side effects: `400 invalid-request` if non-object or containing non-string values, or `422 invalid-spec` for any well-formed object (including `{}`).
- Object bodies and `contentType` are not `privateInputs`, but Hosts MUST NOT emit object bodies into Resource state, management Operation JSON, or standard administrative logs.

## 4. Observed State & Output {#output}

Before the first confirmed observation, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. Once created (or recovered via `update`), `confirmed` records `{ generation, spec }`.

### Observed State (`observed`) {#observed}

After confirmed observation, `observed` MUST be a closed object with exactly these 6 fields:

| Field | Type / Fixed Value | Description |
| --- | --- | --- |
| `bucketExists` | `boolean` | `true` if confirmed present; `false` on authoritative absence. |
| `maxKeyBytes` | `979` | Fixed maximum key length in UTF-8 bytes. |
| `maxObjectBytes` | `5368709120` | Fixed maximum object size in bytes (5 GiB). |
| `maxSinglePutBytes` | `314572800` | Fixed maximum single `put` size in bytes (300 MiB). |
| `maxMultipartParts` | `10000` | Fixed maximum part count per multipart upload. |
| `consistency` | `"strong-read-after-write"` | Fixed consistency model. |

```json
{
  "bucketExists": true,
  "maxKeyBytes": 979,
  "maxObjectBytes": 5368709120,
  "maxSinglePutBytes": 314572800,
  "maxMultipartParts": 10000,
  "consistency": "strong-read-after-write"
}
```

- Hosts that alter any of the fixed limits or `consistency` are non-conformant.
- **Authoritative absence vs. transient failure:** Hosts MUST NOT fabricate `bucketExists: false` on transient errors or timeouts; preserve the last confirmed `observed` and `observedAt` (or `{}` / `null` if never observed). On authoritative absence (including after deletion), record `bucketExists: false` with all 6 fields.
- **`?refresh=true`:** Returns HTTP `200` (not `404`) with all 6 fields (`bucketExists: false`) on authoritative absence. If unreachable, returns `503 temporarily-unavailable` without returning stale data or overwriting `observed`, `output`, or `observedAt`.
- **`observedAt`, `output`, & readiness:** `observedAt` marks when all 6 fields were last verified (not individual object freshness). `output` is always `{}`. No readiness state is defined.

## 5. Lifecycle, Updates & Deletion {#lifecycle}

`PUT` and `DELETE` require `Idempotency-Key` and `Expected-Generation` (missing/malformed -> `400 invalid-request`; mismatch -> `412 generation-mismatch`).

| Operation | Behavior |
| --- | --- |
| `create` | Creates one empty bucket. MUST NOT initialize, overwrite, or adopt an unowned existing bucket, nor blindly recreate under a new UID on unknown outcome. Atomically commits `confirmed`, `observed`, `output`, `observedAt`, `phase: "idle"`, `lastError: null` on success; on failure leaves `confirmed: null`, sets `phase: "error"` and `Resource.lastError`. |
| `read` / `?refresh=true` | Read-only; never creates, updates, deletes, or repairs. `?refresh=true` verifies live state without creating an Operation or mutating `generation`, `confirmed`, `phase`, Settlement holds, or usage. Rejects with `409 resource-busy` (with `operationId`) while `phase` is `"pending"` or `"deleting"`, and `400 invalid-request` for `refresh` values other than `"true"`/`"false"`. |
| `update` | Rejects non-`{}` `spec` with `422 invalid-spec`. **Safe no-op:** when `phase: "idle"`, `confirmed !== null`, normalized `spec` equals `confirmed.spec` (`{}`), `privateInputs` omitted, `force !== true`, and preconditions pass, returns `204 No Content` without a new `generation` or Operation (replayed as `204` on same `Idempotency-Key`). Send `force: true` to re-verify an idle confirmed bucket, or send `PUT` with latest `Expected-Generation` to recover from `phase: "error"` or `confirmed: null`. For a confirmed (`confirmed !== null`) bucket, `update` verifies identity and MUST NOT silently recreate an empty bucket on authoritative absence — record `bucketExists: false` (all 6 fields), fail the Operation (`status: "failed"`, `effect: "none"`, `error.code: "backend_unavailable"`), and set `phase: "error"` and `Resource.lastError`. Generic bucket recreation via `PUT` is not guaranteed. |
| `delete` | Accepts no request body. Deletes the bucket and all objects only after both deletion guards below pass. Resumes partial deletions from saved progress; succeeds and releases `name` only when authoritative absence and zero unresolved post-EOF write ownership are confirmed. |

### Ownership, References & Deletion Guards {#ownership}

- **Ownership & references:** Owns the bucket and all stored objects. Referrers (such as [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `bucketBindings`) pin this Resource via `{"resourceUid": "..."}` and exact Form URL match within the same Host and Principal namespace. Hosts MUST verify authorization on both `WorkerVersion` and `ObjectBucket` during referrer creation and binding construction (per [Core §5.6](https://takoform.com/spec/v1/http#56-references): missing/deleted/no-read -> `422 reference-not-found`, insufficient write auth -> `403 forbidden`, `confirmed: null` or `phase: "deleting"` -> `409 dependency-conflict`).
- **Two mandatory `DELETE` guards:**
  1. **Live referrers:** While any live referrer (including unselected, inactive, or pending `WorkerVersion` resources in the Core §5.6 live reference set) references this bucket, `DELETE` MUST fail before side effects with `409 dependency-conflict`. Hosts MUST NOT cascade-delete or force-delete referrers.
  2. **Unresolved post-EOF write ownership:** Even after all referrers are deleted, while any post-EOF lost-response write ownership ([§6 Streaming Contract](#streaming-contract)) remains unresolved, `DELETE` MUST NOT succeed. Hosts MUST keep the delete Operation in `status: "pending"`, `reconciling: true`, `effect: "unknown"` until resolved, or fail with `status: "failed"` (`error.code: "retirement_failed"`) to prevent late writes from landing after deletion.
- **Data access & exit grace:** Authorized Principals MUST be able to read/export stored objects before `DELETE` and during Settlement Profile exit grace without requiring `PUT` and without placing secrets in `output` (via Worker Binding `list`/`head`/`get`, a read-only export path, or a `Discovery.extensions` `{root}/ext/...` streaming export). If writes or compute pause during exit grace after billing stops, objects MUST remain intact with reads/export, `GET` (including `?refresh=true`), billing switch, and free `DELETE` available until grace expires or explicit `DELETE`; reactivating billing resumes writes.

### Recovery, Concurrency & Operation Errors {#recovery}

- **Idempotency & pending lock:** Replays within `Discovery.limits.replayWindowSeconds` return the original Operation (or `204` for no-op `PUT`); after expiry, reconcile via `GET {root}/resources/{uid}` and `GET {root}/operations`. While an Operation is `status: "pending"` (regardless of `reconciling`), new `PUT`, `DELETE`, and `GET ?refresh=true` MUST fail with `409 resource-busy` (with `operationId`), excluding valid idempotent replays.
- **Reconciliation & failure:** Hosts persist target identifiers across restarts and keep `status: "pending"`, `reconciling: true`, `effect: "unknown"` while outcomes are indeterminate. Terminal failure sets `phase: "error"` and retains `Resource.lastError` past Operation retention until `phase: "idle"` clears it to `null`. Partial failures and orphans remain tracked on the same UID for convergence via `PUT`/`DELETE` with the latest `Expected-Generation`.
- **`effect` values:** `none` (confirmed zero external side effects — never from timeout/restart alone), `partial` (confirmed partial creation/deletion), `unknown` (indeterminate external effect or commit ownership).
- **Closed management `error.code` set:**

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Unremoved referencing Resource confirmed after acceptance or at delete start. |
| `retirement_failed` | Unable to resolve post-EOF lost-response write ownership or fence late writes for safe bucket retirement. |
| `backend_unavailable` | Object storage backend outage, unreachable, timeout, or authoritative absence during `update`. |
| `cleanup_failed` | Unable to finish removing the bucket or its objects during delete or post-failure cleanup. |

## 6. Worker Binding API {#binding}

Referencing this Resource in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `bucketBindings` injects the following asynchronous binding object at `env[NAME]`. `put`, `uploadPart`, and multipart operations are non-idempotent with no management Operation ID or `Idempotency-Key`; concurrent writes to the same key are last-write-wins, so callers should retain `uploadId`/part ETags and use conditional `put` when controlling retries.

```ts
type Body = string | ArrayBuffer | ReadableStream<Uint8Array>;
type Range = { offset: number; length?: number };
type GetOptions = {
  ifMatch?: string;
  ifNoneMatch?: string;
  range?: Range;
};
type PutOptions = {
  contentLength?: number;
  contentType?: string;
  ifMatch?: string;
  ifNoneMatch?: "*";
};
type ListOptions = {
  prefix?: string;
  cursor?: string;
  delimiter?: string;
  limit?: number;
};
type Head = {
  etag: string;
  size: number;
  contentType?: string;
  uploadedAtMillis?: number;
};
type ObjectBody = {
  body: ReadableStream<Uint8Array>;
  etag: string;
  size: number;
  partial: boolean;
  range?: Range;
  contentType?: string;
};
type Page = {
  objects: {
    key: string;
    etag: string;
    size: number;
    uploadedAtMillis?: number;
  }[];
  prefixes?: string[];
  truncated: boolean;
  cursor?: string;
};

interface ObjectBucketBinding {
  head(key: string): Promise<Head | null>;
  get(key: string, options?: GetOptions): Promise<ObjectBody | null>;
  put(
    key: string,
    body: Body,
    options?: PutOptions,
  ): Promise<{ etag: string; size: number }>;
  delete(key: string): Promise<void>;
  list(options?: ListOptions): Promise<Page>;
  createMultipartUpload(
    key: string,
    options?: { contentType?: string },
  ): Promise<{ uploadId: string }>;
  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Body,
    options?: { contentLength?: number },
  ): Promise<{ etag: string; partNumber: number }>;
  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<{ etag: string; size: number }>;
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;
}
```

### Methods

Missing keys on `head` and `get` MUST resolve to `null`, never reject with `not_found`.

| Method | Resolves To | Named `Error.name` Codes | Semantics |
| --- | --- | --- | --- |
| `head(key)` | `Head \| null` | `invalid_key`, `backend_unavailable` | Read-only. Current ETag and byte size. |
| `get(key, options?)` | `ObjectBody \| null` | `invalid_key`, `precondition_failed`, `range_not_satisfiable`, `backend_unavailable` | Read-only. Streams body; omits body on precondition failure. |
| `put(key, body, options?)` | `{ etag, size }` | `invalid_key`, `invalid_body`, `value_too_large`, `precondition_failed`, `backend_unavailable` | Non-idempotent. Replaces object atomically; immediately visible on resolve. |
| `delete(key)` | `undefined` | `invalid_key`, `backend_unavailable` | Idempotent; succeeds if absent. Absence immediately visible on resolve. |
| `list(options?)` | `Page` | `invalid_cursor`, `backend_unavailable` | Read-only. UTF-8 byte key order; reflects resolved mutations. |
| `createMultipartUpload(key, options?)` | `{ uploadId }` | `invalid_key`, `backend_unavailable` | Non-idempotent. Does not reserve `key` or affect existing object. |
| `uploadPart(key, uploadId, partNumber, body, options?)` | `{ partNumber, etag }` | `invalid_key`, `invalid_body`, `upload_not_found`, `backend_unavailable` | Non-idempotent. Same `partNumber` replaces that part within the upload. |
| `completeMultipartUpload(key, uploadId, parts)` | `{ etag, size }` | `invalid_key`, `invalid_part`, `upload_not_found`, `value_too_large`, `backend_unavailable` | Non-idempotent. Atomically publishes all parts as one object. |
| `abortMultipartUpload(key, uploadId)` | `undefined` | `invalid_key`, `upload_not_found`, `backend_unavailable` | Non-idempotent. Discards upload and parts; existing key unchanged. |

### Streaming, EOF, Cancellation & Post-EOF Ownership {#streaming-contract}

Hosts MUST enforce all 6 rules for `put` and `uploadPart`:

1. **Snapshot inputs before staging:** Validate and freeze `key`, `uploadId`, `partNumber`, `contentType`, conditions, `contentLength`, and options shape before starting async staging; copy `string` and `ArrayBuffer` bodies into Host-owned bytes so later caller mutations cannot alter destination, conditions, or payload.
2. **Single-pass bounded streaming:** Consume a `ReadableStream<Uint8Array>` at most once with backpressure in finite chunks while counting bytes. MUST NOT buffer the full body in memory merely to discover length. Hosts MAY stage chunks into private Host-owned temporary storage before publication, provided staging identifiers, endpoints, and credentials are never exposed and staged bytes are invisible to `get`, `head`, and `list`.
3. **Atomic publication only after clean EOF:** Publish a `put` or part replacement ONLY after confirming: clean producer EOF, every chunk is `Uint8Array`, exact match with declared `contentLength` (if provided), and compliance with the operation's byte limit. Do NOT treat an HTTP framing terminator that can mask producer errors or disconnects as proof of clean EOF. On pre-EOF error, disconnect, cancellation, invalid chunk, length mismatch, or limit overflow, MUST NOT publish; preserve existing objects and completed parts, and reject a surviving caller with `backend_unavailable` on cancel/disconnect.
4. **Atomic conditional `put`:** Apply `ifMatch` and `ifNoneMatch` atomically against the target object at publication time (MUST NOT emulate with `head` + unconditional `put`). Mismatch leaves state unchanged and rejects `precondition_failed`.
5. **Cancellation & bounded teardown:** Propagate cancellation to both producer and downstream transfer, releasing tracked Host I/O and staging storage. A hung producer `cancel()` Promise MUST NOT indefinitely delay failure reporting or bounded I/O cleanup.
6. **Post-EOF lost-response ownership:** If a commit response is lost after clean EOF, outcome is unknown. Hosts MUST NOT treat Promise rejection or disconnect as proof of non-persistence, and MUST NOT auto-retry body uploads, issue another `put` based on `head`, or unconditionally re-upload the same `partNumber`. Hosts MUST retain destination, frozen inputs, payload integrity, and commit evidence to reconcile, holding private staging and commit ownership until safely determined — never retiring ownership solely on timeout or retention expiry, and never completing bucket `DELETE` while late writes could land.

### Limits, Options & Multipart Rules

String limits use Unicode character count unless UTF-8 bytes are specified.

| Parameter | Constraint | Notes |
| --- | --- | --- |
| `key` | `1..979` UTF-8 bytes | Empty or `> 979` bytes -> `invalid_key`. |
| Single `put` / Object size | `put` `<= 314,572,800` B (300 MiB); object `<= 5,368,709,120` B (5 GiB) | Objects `> 300 MiB` require multipart. Unknown-length `ReadableStream<Uint8Array>` is allowed in `put` and `uploadPart` within each operation's actual byte limit. |
| `body` & `contentLength` | Safe integer `>= 0` | `string` uses UTF-8 byte length; `ArrayBuffer` uses `byteLength`. Omitting the `contentLength` own property means undeclared length (distinct from `0`). `contentLength: 0` declares an empty body requiring clean EOF before success. When specified (even for `string`/`ArrayBuffer`), actual bytes MUST match exactly. Returned `size` MUST reflect actual written bytes. |
| `contentType` | `1..256` chars (optional) | No default guaranteed when omitted. |
| ETag, `ifMatch`, `ifNoneMatch` | `1..256` chars (`put` `ifNoneMatch`: `"*"` only) | Opaque strong byte validator. `ifMatch` and `ifNoneMatch` are mutually exclusive (`TypeError` if both set). Mismatch -> `precondition_failed`. |
| `get` `range` | `offset`: `0..5,368,709,120`; `length?`: `1..5,368,709,120` (integers) | `offset >= object.size` -> `range_not_satisfiable`. Omitting `length` reads to EOF. Response `size` is total object size; `range` is the actual returned range. |
| `list` options | `prefix` `0..979` UTF-8 B (default `""`); `delimiter` `1..16` chars; `limit` integer `1..1,000` (default `100`); `cursor` `1..4,096` chars | Keys containing `delimiter` after `prefix` are excluded from `objects` and deduplicated into `prefixes`. Return `cursor` iff `truncated: true`. Unrecognized `cursor` -> `invalid_cursor`. |
| Multipart upload | `partNumber` integer `1..10,000`; part `<= 5 GiB`; total `<= 5 GiB`; `parts` `1..10,000` items | `parts` MUST be strictly ascending by `partNumber` with no duplicates and closed `{ partNumber, etag }` items (`TypeError` otherwise). Missing part, ETag mismatch, any non-final part `< 5,242,880` B (5 MiB), or unequal non-final part lengths -> `invalid_part` without modifying the object. Aborted/completed upload -> `upload_not_found`. |

Allowed option keys (closed plain objects): `get` (`ifMatch`, `ifNoneMatch`, `range`); `put` (`contentLength`, `contentType`, `ifMatch`, `ifNoneMatch`); `list` (`prefix`, `cursor`, `delimiter`, `limit`); `createMultipartUpload` (`contentType`); `uploadPart` (`contentLength`).

### Error Boundary

All failures reject the returned Promise (`Error.message` is unconstrained).

- **`TypeError` (rejected before consuming body):** Invalid argument types/shapes; extra positional arguments; unknown option keys; non-plain options or `parts` elements; `contentLength` present as an own property with a non-`number` value (including `{ contentLength: undefined }` and `{ contentLength: null }`); specifying both `ifMatch` and `ifNoneMatch`; `completeMultipartUpload` `parts` invalid type, count out of `1..10,000`, non-ascending order, duplicates, missing required fields, or unknown keys.
- **Named `Error` (closed `Error.name` set):**

| `Error.name` | Trigger |
| --- | --- |
| `invalid_key` | `key` empty or `> 979` UTF-8 bytes. |
| `invalid_body` | `contentLength` is `number` but non-finite, fractional, negative, outside safe integer range, or `> 5 GiB`; actual bytes do not match declared `contentLength`; stream yields a non-`Uint8Array` chunk; or `uploadPart` exceeds 5 GiB (distinct from `put` `value_too_large`). |
| `value_too_large` | `put` declared `contentLength`, `string`/`ArrayBuffer` byte length, or undeclared stream actual bytes exceed `314,572,800` bytes (valid declared or known-length excess rejected before body consumption); or `completeMultipartUpload` total exceeds `5,368,709,120` bytes (5 GiB). |
| `precondition_failed` | `get` or `put` `ifMatch`/`ifNoneMatch` does not match current object state. |
| `range_not_satisfiable` | `get` `range.offset >= object.size`. |
| `invalid_cursor` | Unrecognized or invalid `list` `cursor`. |
| `invalid_part` | `completeMultipartUpload` references a missing part, mismatched ETag, non-final part `< 5,242,880` bytes (5 MiB), or non-final parts with differing byte lengths. |
| `upload_not_found` | `uploadId` does not exist or was already aborted/completed. |
| `backend_unavailable` | Storage backend outage, unreachable, timeout, producer read error (mapped without leaking internal diagnostics), or pre-EOF cancel/disconnect. |
