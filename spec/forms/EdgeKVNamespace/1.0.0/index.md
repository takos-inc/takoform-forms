---
title: EdgeKVNamespace 1.0.0
description: Globally replicated, eventually consistent key-value namespace storing opaque byte values with optional metadata and TTL.
formUrl: https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/
hostApi: takoform.com/v1
---

# EdgeKVNamespace 1.0.0

A globally replicated, eventually consistent key-value namespace mapping keys to opaque byte values with optional metadata and TTL. Writes propagate asynchronously; reads immediately following a write may return stale data or `null`. Resource framing, auth, idempotency, errors, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Consistency | `eventual` (fixed; no multi-key transactions or strong reads) |
| Status & License | Stable `1.0.0` — MIT (`LICENSE`) |

## 1. Overview & Conformance {#conformance}

`EdgeKVNamespace` owns one persistent key-value namespace and its Worker JavaScript Binding ([§6](#binding)). Data reads and writes execute through asynchronous Worker binding calls, not Takoform management operations or Core HTTP endpoints.

- **Exact Form identity:** Hosts and clients MUST match the canonical Form URL verbatim (including the trailing slash) without normalization, redirects, or aliasing.
- **Eventual consistency only:** No read-after-write, linearizability, snapshot isolation, or cross-key transactions are provided; Hosts MUST NOT override this model via configuration. TTL expiration begins after the configured duration with no exact deletion-time guarantee.
- **Conformance gate:** A Host MAY advertise this Form in `GET {root}/forms` only if it implements all management operations (`create`, `read` including `?refresh=true`, `update`, `delete`) and the complete [§6 Worker Binding API](#binding). Hosts need not fetch this URL at runtime.
- **Closed shapes & versioning:** `spec`, `observed`, `output`, `PutOptions`, `ListOptions`, and positional binding arguments are closed — unknown fields or extra arguments MUST be rejected, never ignored or forwarded. This version is independent of `https://edge.forms.takoform.com/forms/EdgeKVNamespace/0.2.0/` (no aliasing, redirects, auto-migration, or silent reinterpretation). Normative changes require a new Form URL.

## 2. Spec (`spec`) {#input}

`spec` MUST be an empty JSON object `{}`. There are no configuration fields, Form defaults, mutable fields, or Host-specific settings.

```json
{}
```

- Any non-object value (`null`, array, primitive) or object with unknown keys MUST be rejected before side effects with `422 invalid-spec` (malformed HTTP/JSON or Core envelope errors return `400 invalid-request`).
- Normalized `spec` for safe no-op `PUT` comparison against `confirmed.spec` is `{}` only.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

This Form defines no `privateInputs`. Hosts MUST advertise `FormSupport.privateInputs: false` even when `Discovery.privateInputs` is `true`.

- Clients MUST omit `privateInputs`. If present, Hosts MUST reject before side effects: `400 invalid-request` if non-object or containing non-string values, or `422 invalid-spec` for any well-formed object (including `{}`).
- KV values and metadata are ordinary application data, not secret storage.

## 4. Observed State & Output {#output}

Before the first confirmed observation, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. Once created (or recovered via `update`), `confirmed` records `{ generation, spec }`.

### Observed State (`observed`) {#observed}

After confirmed observation, `observed` MUST be a closed object with exactly these 5 fields:

| Field | Type / Fixed Value | Description |
| --- | --- | --- |
| `namespaceExists` | `boolean` | `true` if confirmed present; `false` on authoritative absence. |
| `maxKeyBytes` | `467` | Fixed maximum key length in UTF-8 bytes. |
| `maxValueBytes` | `26214400` | Fixed maximum value size in bytes (25 MiB). |
| `maxMetadataBytes` | `1024` | Fixed maximum RFC 8785 canonical JSON metadata size in UTF-8 bytes. |
| `consistency` | `"eventual"` | Fixed consistency model. |

```json
{
  "namespaceExists": true,
  "maxKeyBytes": 467,
  "maxValueBytes": 26214400,
  "maxMetadataBytes": 1024,
  "consistency": "eventual"
}
```

- Hosts that alter any of the fixed limits or `consistency` are non-conformant.
- **Authoritative absence vs. transient failure:** Hosts MUST NOT fabricate `namespaceExists: false` on transient errors or timeouts; preserve the last confirmed `observed` and `observedAt` (or `{}` / `null` if never observed). On authoritative absence (including after deletion), record `namespaceExists: false` alongside all 5 fields.
- **`?refresh=true`:** Returns HTTP `200` (not `404`) with all 5 fields (`namespaceExists: false`) on authoritative absence. If the backend is unreachable, returns `503 temporarily-unavailable` without returning stale data or overwriting `observed`, `output`, or `observedAt`.
- **`observedAt`, `output`, & readiness:** `observedAt` marks when all 5 fields were last verified (not key freshness or replication state). `output` is always `{}`. No readiness state is defined.

## 5. Lifecycle, Updates & Deletion {#lifecycle}

`PUT` and `DELETE` require `Idempotency-Key` and `Expected-Generation` (missing/malformed -> `400 invalid-request`; mismatch -> `412 generation-mismatch`).

| Operation | Behavior |
| --- | --- |
| `create` | Creates one empty namespace. MUST NOT adopt or initialize an existing namespace as another Resource, nor blindly recreate under a new UID on unknown outcome. Atomically commits `confirmed`, `observed`, `output`, `observedAt`, `phase: "idle"`, `lastError: null` on success; on failure leaves `confirmed: null`, sets `phase: "error"` and `Resource.lastError`. |
| `read` / `?refresh=true` | Read-only; never creates, updates, deletes, or repairs. `?refresh=true` verifies live backend state without creating an Operation or mutating `generation`, `confirmed`, `phase`, Settlement holds, or usage. Rejects with `409 resource-busy` (with `operationId`) while `phase` is `"pending"` or `"deleting"`, and `400 invalid-request` for `refresh` values other than `"true"`/`"false"`. |
| `update` | Rejects non-`{}` `spec` with `422 invalid-spec`. **Safe no-op:** when `phase: "idle"`, `confirmed !== null`, normalized `spec` equals `confirmed.spec` (`{}`), `privateInputs` omitted, `force !== true`, and preconditions pass, returns `204 No Content` without a new `generation` or Operation (replayed as `204` on same `Idempotency-Key`). Send `force: true` to explicitly re-verify an idle confirmed namespace, or send `PUT` with latest `Expected-Generation` to recover from `phase: "error"` or `confirmed: null` (creates a new `generation` and Operation). For a confirmed (`confirmed !== null`) namespace, `update` verifies identity and MUST NOT silently recreate a new namespace on authoritative absence — instead record `namespaceExists: false` (all 5 fields), fail the Operation (`status: "failed"`, `effect: "none"`, `error.code: "backend_unavailable"`), and set `phase: "error"` and `Resource.lastError`. |
| `delete` | Accepts no request body. Rejects with `409 dependency-conflict` before side effects if any live referrer exists. Deletes the namespace and all keys, values, and metadata, resuming partial deletions from saved progress. Authoritative absence completes deletion and releases `name`. |

### Ownership, References & Exit Grace {#ownership}

- **Ownership:** Owns the namespace and all contained keys, values, and metadata.
- **References:** Referrers (such as [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `kvBindings`) pin this Resource via `{"resourceUid": "..."}` and exact Form URL match within the same Host and Principal namespace. No name-based lookup or cross-Host/cross-Principal references are allowed. References confer no new authorization; Hosts validate permissions on referrer creation and Worker execution (per [Core §5.6](https://takoform.com/spec/v1/http#56-references): missing/deleted/no-read -> `422 reference-not-found`, insufficient write auth -> `403 forbidden`, `confirmed: null` or `phase: "deleting"` -> `409 dependency-conflict`).
- **Deletion guard:** While any live referrer (including unselected/inactive `WorkerVersion` resources in the Core §5.6 live reference set) references this namespace, `DELETE` MUST fail before side effects with `409 dependency-conflict`. Hosts MUST NOT cascade-delete or force-delete referrers. Once unreferenced, `DELETE` verifies UID-to-backend identity and deletes only this namespace.
- **Data access & exit grace:** Authorized Principals MUST be able to read/export stored keys, values, and metadata before `DELETE` and during Settlement Profile exit grace without requiring `PUT` and without placing secrets in `output` (via Worker Binding `list`/`get`/`getWithMetadata`, a read-only export path, or a `Discovery.extensions` `{root}/ext/...` export). If writes or compute pause during exit grace after billing stops, stored data MUST remain intact with reads/export, `GET` (including `?refresh=true`), billing switch, and free `DELETE` available until grace expires or explicit `DELETE`; reactivating billing resumes writes.

### Recovery, Concurrency & Operation Errors {#recovery}

- **Idempotency & pending lock:** Replays within `Discovery.limits.replayWindowSeconds` return the original Operation (or `204` for no-op `PUT`); after expiry, reconcile via `GET {root}/resources/{uid}` and `GET {root}/operations` instead of blindly retrying. While an Operation is `status: "pending"` (regardless of `reconciling`), new `PUT`, `DELETE`, and `GET ?refresh=true` MUST fail with `409 resource-busy` (with `operationId`), excluding valid idempotent replays.
- **Reconciliation & failure:** Hosts persist target identifiers across restarts and keep `status: "pending"`, `reconciling: true`, `effect: "unknown"` while outcomes are indeterminate. Terminal failure (`status: "failed"`) sets `phase: "error"` and retains `Resource.lastError` past Operation retention until `phase: "idle"` clears it to `null`. Partial failures and orphans remain tracked on the same UID for convergence via `PUT`/`DELETE` with the latest `Expected-Generation`.
- **`effect` values:** `none` (confirmed zero backend side effects — never inferred solely from timeout or restart), `partial` (confirmed partial creation/deletion), `unknown` (indeterminate).
- **Closed management `error.code` set:**

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Unremoved referencing Resource confirmed after acceptance or at delete start. |
| `backend_unavailable` | KV backend outage, unreachable, timeout, or authoritative absence during `update`. |
| `cleanup_failed` | Unable to finish removing the namespace or its data during delete or post-failure cleanup. |

Worker Binding calls are not management Operations and carry no Operation ID or `Idempotency-Key`; callers are responsible for `put` retry safety.

## 6. Worker Binding API {#binding}

Referencing this Resource in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `kvBindings` injects the following asynchronous binding object at `env[NAME]`.

```ts
type Metadata = Record<string, string>;

type PutOptions = {
  metadata?: Metadata;
  expirationTtlSeconds?: number;
};

type ListOptions = {
  prefix?: string;
  limit?: number;
  cursor?: string;
};

interface EdgeKVNamespaceBinding {
  get(key: string): Promise<ArrayBuffer | null>;
  getWithMetadata(
    key: string,
  ): Promise<{ value: ArrayBuffer; metadata?: Metadata } | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string,
    options?: PutOptions,
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: ListOptions): Promise<{
    keys: { name: string }[];
    listComplete: boolean;
    cursor?: string;
  }>;
}
```

### Methods

| Method | Resolves To | Named `Error.name` Codes | Semantics |
| --- | --- | --- | --- |
| `get(key)` | `ArrayBuffer \| null` | `invalid_key`, `backend_unavailable` | Read-only, idempotent. May return stale data or `null`. |
| `getWithMetadata(key)` | `{ value, metadata? } \| null` | `invalid_key`, `backend_unavailable` | Read-only, idempotent. `value` and `metadata` come from the same replica. |
| `put(key, value, options?)` | `undefined` | `invalid_key`, `value_too_large`, `metadata_too_large`, `invalid_ttl`, `backend_unavailable` | Non-idempotent. Replaces value, metadata, and TTL completely. |
| `delete(key)` | `undefined` | `invalid_key`, `backend_unavailable` | Idempotent; succeeds if key is absent. Stale reads may persist briefly across replicas. |
| `list(options?)` | `{ keys, listComplete, cursor? }` | `invalid_key`, `invalid_limit`, `invalid_cursor`, `backend_unavailable` | Read-only, idempotent. Sorted in UTF-8 byte order; no cross-page snapshot consistency. |

### Limits & Rules

| Parameter | Constraint | Notes |
| --- | --- | --- |
| `key` | `1..467` UTF-8 bytes | Valid Unicode scalar sequence; empty or `> 467` bytes -> `invalid_key`. |
| `value` | `0..26,214,400` bytes (25 MiB) | `string` (UTF-8 encoded), `ArrayBuffer`, or `ArrayBufferView` (`byteOffset..byteLength`). Returned `ArrayBuffer` MUST be a copy isolated from stored bytes. |
| `metadata` | `<= 64` entries; key `0..256` UTF-8 bytes; value `0..8,192` Unicode scalar values; canonical JSON `<= 1,024` UTF-8 bytes | Plain `Record<string, string>` measured via RFC 8785 canonical JSON. Omitted/`undefined` stores unset and omits `metadata` from `getWithMetadata`; explicit `{}` stores empty map and returns `metadata: {}`. Subsequent `put` never inherits prior metadata or TTL. |
| `expirationTtlSeconds` | Integer `60..315,360,000` | Optional (omitted = no expiration). Deletion progresses after TTL with no exact timestamp guarantee. |
| `ListOptions.prefix` | `0..467` UTF-8 bytes | Default `""`. `> 467` bytes -> `invalid_key`. |
| `ListOptions.limit` | Integer `1..1,000` | Default `100`. Out-of-range integer -> `invalid_limit`. |
| `ListOptions.cursor` | `1..4,096` Unicode scalar values | Opaque Host token passed unmodified. Empty, `> 4,096`, malformed, expired, cross-namespace, or reused with a different `prefix` -> `invalid_cursor`. Omit `cursor` when `listComplete: true`; include when `false`. |

Immediate `get`, `getWithMetadata`, or `list` calls after `put` (even from the same Worker or location) are not guaranteed to observe the new value.

### Error Boundary

All failures reject the returned Promise (`Error.message` is unconstrained).

- **`TypeError` (invalid JS argument type or shape):**
  - Wrong argument type (`key` not `string`; `value` not `string`/`ArrayBuffer`/`ArrayBufferView`; `options` neither `undefined` nor plain object; defined `prefix`/`cursor` not `string`; extra positional arguments).
  - Detached `ArrayBuffer` or `ArrayBufferView` backed by a detached buffer.
  - Unpaired surrogates in `key`, string `value`, `prefix`, `cursor`, or any metadata key/value.
  - Defined `expirationTtlSeconds` or `limit` that is not a finite integer (float, `NaN`, `±Infinity`, non-number).
  - Unknown keys on `PutOptions` or `ListOptions`.
  - Defined `metadata` that is not a plain object (`null`, Array, Date, Map, class instance) or contains non-string values.
- **Named `Error` (closed `Error.name` set):**

| `Error.name` | Trigger |
| --- | --- |
| `invalid_key` | `key` empty or `> 467` UTF-8 bytes, or `list` `prefix` `> 467` UTF-8 bytes. |
| `value_too_large` | `value` exceeds `26,214,400` bytes. |
| `metadata_too_large` | `metadata` exceeds 64 entries, key `> 256` UTF-8 bytes, value `> 8,192` scalar values, or RFC 8785 JSON `> 1,024` UTF-8 bytes. |
| `invalid_ttl` | Integer `expirationTtlSeconds` `< 60` or `> 315,360,000`. |
| `invalid_limit` | Integer `limit` `< 1` or `> 1,000`. |
| `invalid_cursor` | `cursor` empty, `> 4,096` scalar values, malformed, expired, or reused across namespaces or different `prefix`. |
| `backend_unavailable` | Backend outage, unreachable, or timeout. |
