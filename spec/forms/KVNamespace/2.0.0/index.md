---
title: KVNamespace 2.0.0
description: Isolated eventually consistent key-value namespace aligned with @cloudflare/workers-types KVNamespace, TTL expiration, and Exit Grace export.
formUrl: https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/
hostApi: takoform.com/v1
---

# KVNamespace 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/KVNamespace/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `KVNamespace` Resource owns one isolated key-value namespace holding UTF-8 or binary entries with optional expiration TTLs and JSON metadata. `create` provisions an empty namespace. `delete` destroys the namespace and every entry stored in it. `FormSupport.update` is `false` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type KVNamespaceSpec = Record<string, never>; // Canonical empty object `{}`
```

`spec: {}` is the only valid configuration. `privateInputs` is not accepted.

## 3. Runtime Interface (`KVNamespace` Aligned)

Bound at `env[name]` via `Worker.spec.bindings.kv`. Directly compatible with `@cloudflare/workers-types` `KVNamespace`.

```ts
export type KVGetType = "text" | "json" | "arrayBuffer" | "stream";
export interface KVPutOptions {
  expiration?: number;          // Unix epoch seconds (>= now + 60)
  expirationTtl?: number;       // Relative seconds (>= 60)
  metadata?: unknown;           // JSON-serializable value (<= 1024 UTF-8 bytes) or null
}
export interface KVListOptions {
  prefix?: string;
  limit?: number;               // 1..1000, default 1000
  cursor?: string;
}
export interface KVListResult<M = unknown> {
  keys: Array<{ name: string; expiration?: number; metadata?: M }>;
  list_complete: boolean;
  cursor?: string;
}
export interface KVGetWithMetadataResult<T = string, M = unknown> {
  value: T | null;
  metadata: M | null;
  cacheStatus: string | null;
}
export interface KVNamespace {
  get(key: string, options?: "text" | { type?: "text"; cacheTtl?: number }): Promise<string | null>;
  get<T = unknown>(key: string, options: "json" | { type: "json"; cacheTtl?: number }): Promise<T | null>;
  get(key: string, options: "arrayBuffer" | { type: "arrayBuffer"; cacheTtl?: number }): Promise<ArrayBuffer | null>;
  get(key: string, options: "stream" | { type: "stream"; cacheTtl?: number }): Promise<ReadableStream<Uint8Array> | null>;
  getWithMetadata<T = string, M = unknown>(
    key: string,
    options?: KVGetType | { type?: KVGetType; cacheTtl?: number },
  ): Promise<KVGetWithMetadataResult<T, M>>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array>,
    options?: KVPutOptions,
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list<M = unknown>(options?: KVListOptions): Promise<KVListResult<M>>;
}
```

## 4. Normative Guarantees

1. `[KVN-1]` A Host MUST accept UTF-8 keys from `1` to `512` bytes (rejecting empty keys, `.`, `..`, and keys above `512` bytes), values up to at least `1 MiB` (larger limits advertised in `observed.capabilities.maxValueBytes`), and JSON `metadata` up to `1024` UTF-8 bytes.
2. `[KVN-2]` `KVNamespace` is eventually consistent across globally distributed readers, matching Cloudflare Workers KV. Applications requiring linearizable locks or compare-and-swap MUST use `ActorNamespace` or `ObjectBucket` `onlyIf` instead. Single-region or self-hosted backends MAY advertise `observed.capabilities.strongConsistency: true`.
3. `[KVN-3]` `expirationTtl` (`>= 60` seconds) and `expiration` (`>= now + 60` Unix seconds) MUST reject values below `60` seconds. Passing both `expiration` and `expirationTtl` in one `put()` call is non-portable (Hosts MAY reject the call or apply `expiration` precedence; portable applications pass at most one). Once an entry expires, `get()` MUST return `null` and `list()` MUST omit it within the Host's eventual-consistency propagation window.
4. `[KVN-4]` `list({ prefix, limit, cursor })` MUST return matching keys in lexicographical UTF-8 order, return `list_complete: false` with an opaque `cursor` when more keys exist, and terminate with `list_complete: true` without duplicates on a quiescent namespace.
5. `[KVN-5]` `delete(key)` on an absent key MUST resolve without error. Each `KVNamespace` UID MUST remain isolated from all other Principals and UIDs.

## 5. Observable State, Outputs, and References

Provides `kv-namespace/2.0.0`. Holds no outgoing references. Deleting a `KVNamespace` referenced by a live `Worker` MUST fail with `dependency-conflict` (`409`).

```ts
type KVNamespaceObserved = {
  exists: boolean;
  keyCount?: Integer;
  sizeBytes?: Integer;
  capabilities?: {
    maxValueBytes?: Integer;
    strongConsistency?: boolean;
    bulkGet?: boolean;
  };
};
type KVNamespaceOutput = { namespaceId: Identifier };
```

## 6. Errors, Reconciliation, and Exit Grace

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `storage_limit_exceeded` | `none` | Namespace storage quota exceeded |

Reconciliation uses `(principal, resourceUid)` mapped 1-to-1 to the backend KV namespace identifier. During normal operation and write-restricted Exit Grace, an authorized Principal exports unexpired entries as paginated NDJSON via `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` (`application/x-ndjson`) per [Common Contract, Section 7](/v2/common-v2/#exit-grace), without issuing `PUT`. Importing into another Host replays entries via `put()` or a Host import extension. Pausing compute blocks Worker writes while keeping export readable; resuming restores binding access.
