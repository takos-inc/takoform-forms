---
title: ObjectBucket 2.0.0
description: Private strongly consistent object storage exposing a portable R2Bucket subset with HTTP/custom metadata, conditional ETag writes, ranges, and Exit Grace export.
formUrl: https://edge.forms.takoform.com/forms/ObjectBucket/2.0.0/
hostApi: takoform.com/v1
---

# ObjectBucket 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/ObjectBucket/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

An `ObjectBucket` Resource owns one private, isolated object storage bucket holding binary blobs with HTTP metadata, custom metadata, and ETag conditional writes. `create` provisions an empty private bucket. `delete` permanently destroys the bucket and all stored objects. `FormSupport.update` is `false` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type ObjectBucketSpec = {
  locationHint?: string; // Optional non-binding region hint (^[A-Za-z0-9_-]{1,32}$) (immutable)
};
```

`spec: {}` is valid and canonical. Buckets are always private and expose no unauthenticated public URL. `privateInputs` is not accepted.

## 3. Runtime Interface (Portable `R2Bucket` Subset)

Bound at `env[name]` via `Worker.spec.bindings.buckets`. Directly compatible with `@cloudflare/workers-types` `R2Bucket` (a native `R2Bucket` satisfies `ObjectBucket`).

```ts
export interface ObjectHttpMetadata {
  contentType?: string;
  contentLanguage?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  cacheExpiry?: Date;
}
export interface ObjectConditional {
  etagMatches?: string;
  etagDoesNotMatch?: string; // "*" enforces create-if-absent (If-None-Match: *)
}
export type ObjectRange =
  | { offset: number; length?: number }
  | { offset?: number; length: number }
  | { suffix: number };
export interface ObjectGetOptions {
  onlyIf?: ObjectConditional | Headers;
  range?: ObjectRange | Headers;
}
export interface ObjectPutOptions {
  httpMetadata?: ObjectHttpMetadata | Headers;
  customMetadata?: Record<string, string>;
  onlyIf?: ObjectConditional | Headers;
}
export interface StoredObject {
  readonly key: string;
  readonly size: number;
  readonly etag: string;
  readonly httpEtag: string;
  readonly uploaded: Date;
  readonly httpMetadata?: ObjectHttpMetadata;
  readonly customMetadata?: Record<string, string>;
  readonly range?: ObjectRange;
  writeHttpMetadata(headers: Headers): void;
}
export interface StoredObjectBody extends StoredObject {
  readonly body: ReadableStream<Uint8Array>;
  readonly bodyUsed: boolean;
  arrayBuffer(): Promise<ArrayBuffer>;
  bytes(): Promise<Uint8Array>;
  text(): Promise<string>;
  json<T = unknown>(): Promise<T>;
  blob(): Promise<Blob>;
}
export type ObjectPutValue =
  | ReadableStream<Uint8Array>
  | ArrayBuffer
  | ArrayBufferView
  | string
  | Blob
  | null;
export interface ObjectBucket {
  head(key: string): Promise<StoredObject | null>;
  get(
    key: string,
    options: ObjectGetOptions & { onlyIf: ObjectConditional | Headers },
  ): Promise<StoredObjectBody | StoredObject | null>;
  get(key: string, options?: ObjectGetOptions): Promise<StoredObjectBody | null>;
  put(
    key: string,
    value: ObjectPutValue,
    options: ObjectPutOptions & { onlyIf: ObjectConditional | Headers },
  ): Promise<StoredObject | null>;
  put(key: string, value: ObjectPutValue, options?: ObjectPutOptions): Promise<StoredObject>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: {
    prefix?: string;
    limit?: number;            // 1..1000
    cursor?: string;
    delimiter?: string;
    startAfter?: string;
    include?: Array<"httpMetadata" | "customMetadata">;
  }): Promise<{ objects: StoredObject[]; truncated: boolean; cursor?: string; delimitedPrefixes: string[] }>;
}
```

## 4. Normative Guarantees

1. `[OBJ-1]` `put()` followed by `head()`, `get()`, or `list()` MUST be strongly consistent. `httpMetadata` and `customMetadata` (up to `2 KiB` UTF-8 total) written on `put()` MUST be returned intact by `head()`, `get()`, and `list({ include })`, and `writeHttpMetadata(headers)` MUST apply stored `httpMetadata` fields to `headers`.
2. `[OBJ-2]` Conditional `put()` accepting `ObjectConditional` or `Headers` (`If-None-Match: *`, `If-Match: <etag>`) MUST write atomically if and only if the precondition holds, returning `null` without mutating otherwise; unconditional `put()` MUST return `StoredObject`. Conditional `get(key, { onlyIf })` MUST return `null` when absent, `StoredObjectBody` when the precondition holds, and `StoredObject` (without `.body`) when the object exists but the precondition fails.
3. `[OBJ-3]` `get(key, { range })` MUST accept `{ offset, length }`, `{ suffix }`, and `Headers` (`Range`), returning the exact requested byte slice and setting `object.range` when in bounds. `put()` MUST accept `ArrayBuffer`, `ArrayBufferView` (respecting `byteOffset` and `byteLength`), `string`, `Blob`, `null` (zero-byte object), and known-length `ReadableStream` up to at least `64 MiB`. `StoredObjectBody.bytes()` MUST resolve to `Uint8Array`. Unknown-length streams, multipart uploads, and presigned URLs are optional via `observed.capabilities`.
4. `[OBJ-4]` `list({ prefix, delimiter, startAfter, limit, cursor })` MUST return keys strictly greater than `startAfter` (when set) in lexicographical UTF-8 order and populate `delimitedPrefixes` when `delimiter` is set. `delete(keys)` MUST accept one key or an array of up to `1000` keys and succeed idempotently on absent keys.
5. `[OBJ-5]` Objects MUST never be publicly readable without Worker or Principal authorization, and keys (`1..1024` UTF-8 bytes) MUST remain strictly isolated per `ObjectBucket` UID.

## 5. Observable State, Outputs, and References

Provides `object-bucket/2.0.0`. Holds no outgoing references. Deleting an `ObjectBucket` referenced by a live `Worker` MUST fail with `dependency-conflict` (`409`).

```ts
type ObjectBucketObserved = {
  exists: boolean;
  objectCount?: Integer;
  sizeBytes?: Integer;
  capabilities?: {
    multipartUpload?: boolean;
    presignedUrls?: boolean;
    unknownLengthStreams?: boolean;
    maxSinglePutBytes?: Integer;
  };
};
type ObjectBucketOutput = { bucketId: Identifier };
```

## 6. Errors, Reconciliation, and Exit Grace

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `storage_limit_exceeded` | `none` | Bucket storage quota exceeded |

Reconciliation uses `(principal, resourceUid)` mapped 1-to-1 to the backend bucket identifier. During normal operation and write-restricted Exit Grace, an authorized Principal lists objects via `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` (`application/json`) and downloads each object via `GET {root}/ext/edge-v2/export/{uid}?key=<url-encoded-key>` per [Common Contract, Section 7](/v2/common-v2/#exit-grace), without issuing `PUT`. Importing into another Host streams objects via `put()`. Pausing compute blocks Worker writes while keeping export readable; resuming restores binding access.
