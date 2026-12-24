---
title: ActorNamespace 2.0.0
description: Isolated namespace of single-threaded stateful actors aligned with DurableObjectNamespace, SQLite/KV transactions, alarms, WebSocket Hibernation, and Exit Grace export.
formUrl: https://edge.forms.takoform.com/forms/ActorNamespace/2.0.0/
hostApi: takoform.com/v1
---

# ActorNamespace 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/ActorNamespace/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

An `ActorNamespace` Resource owns one isolated namespace of single-threaded, stateful actors (Durable Objects), including all actor instances, their transactional KV and embedded SQLite storage, and pending alarms. `create` allocates the durable namespace identity. Attaching an owning `Worker` (`Worker.spec.bindings.actors`) binds the exported class implementation without creating a dependency cycle. `delete` destroys all actor instances and stored state in this namespace. `FormSupport.update` is `false` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type ActorNamespaceSpec = {
  className: string; // Exported JS class name (^[A-Za-z_][A-Za-z0-9_]{0,63}$) (immutable)
};
```

`className` is `(immutable)`. `privateInputs` is not accepted. Separating `ActorNamespace` from `Worker` keeps the Resource graph acyclic and allows replacing the owning `Worker` without destroying actor storage.

## 3. Runtime Interface (`DurableObjectNamespace` and `DurableObject` Aligned)

Bound at `env[name]` via `Worker.spec.bindings.actors` (owner) or `Worker.spec.bindings.actorClients` (cross-worker client). Directly compatible with `@cloudflare/workers-types` `DurableObjectNamespace`, `DurableObject`, and SQLite-backed `DurableObjectState`.

```ts
export interface ActorId {
  toString(): string;
  equals(other: ActorId): boolean;
  readonly name?: string;
}
export interface ActorStub {
  readonly id: ActorId;
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
export interface ActorNamespace {
  idFromName(name: string): ActorId;
  idFromString(hexId: string): ActorId;
  newUniqueId(): ActorId;
  get(id: ActorId): ActorStub;
  getByName(name: string): ActorStub;
}
export interface ActorSqlCursor<T = Record<string, unknown>> extends Iterable<T> {
  next(): { done?: false; value: T } | { done: true; value?: never };
  toArray(): T[];
  one(): T; // Throws if zero or more than one row matches
  raw<R = unknown[]>(): Iterable<R>;
  readonly columnNames: string[];
  readonly rowsRead: number;
  readonly rowsWritten: number;
}
export interface ActorStorageTransaction {
  get<T = unknown>(key: string): Promise<T | undefined>;
  get<T = unknown>(keys: string[]): Promise<Map<string, T>>;
  put(key: string, value: unknown): Promise<void>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(key: string): Promise<boolean>;
  delete(keys: string[]): Promise<number>;
  list<T = unknown>(options?: { prefix?: string; start?: string; end?: string; limit?: number; reverse?: boolean }): Promise<Map<string, T>>;
  rollback(): void;
}
export interface ActorStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  get<T = unknown>(keys: string[]): Promise<Map<string, T>>;
  put(key: string, value: unknown): Promise<void>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(key: string): Promise<boolean>;
  delete(keys: string[]): Promise<number>;
  deleteAll(): Promise<void>;
  list<T = unknown>(options?: { prefix?: string; start?: string; end?: string; limit?: number; reverse?: boolean }): Promise<Map<string, T>>;
  getAlarm(): Promise<number | null>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  deleteAlarm(): Promise<void>;
  transaction<T>(closure: (txn: ActorStorageTransaction) => Promise<T>): Promise<T>;
  transactionSync<T>(closure: () => T): T;
  readonly sql: {
    exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): ActorSqlCursor<T>;
    readonly databaseSize: number;
  };
}
export interface ActorWebSocket extends WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
export interface ActorState {
  readonly id: ActorId;
  readonly storage: ActorStorage;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  waitUntil(promise: Promise<unknown>): void;
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): ActorWebSocket[];
  getTags(ws: WebSocket): string[];
}
export interface ActorInstance<Env = Record<string, unknown>> {
  fetch(request: Request): Response | Promise<Response>;
  alarm?(): void | Promise<void>;
  webSocketMessage?(ws: ActorWebSocket, message: string | ArrayBuffer): void | Promise<void>;
  webSocketClose?(ws: ActorWebSocket, code: number, reason: string, wasClean: boolean): void | Promise<void>;
  webSocketError?(ws: ActorWebSocket, error: unknown): void | Promise<void>;
}
```

The owning `Worker` exports a class named `spec.className` constructible as `new ActorClass(ctx: ActorState, env: Env)` implementing `ActorInstance`. WebSocket upgrades construct `new WebSocketPair()` (yielding `{ 0: client, 1: server }`) and return `new Response(null, { status: 101, webSocket: client })`. Runtime calls to an unattached client stub (`bindings.actorClients`) when no live owning `Worker` is bound return HTTP `503` (data-plane error, distinct from control-plane `Operation.error.code`).

## 4. Normative Guarantees

1. `[ACT-1]` `idFromName(name)` MUST deterministically map a UTF-8 name within one `ActorNamespace` UID to the same `ActorId`, `getByName(name)` MUST equal `get(idFromName(name))`, and `idFromString(id.toString())` MUST round-trip identically. Concurrent requests to one `ActorId` MUST route to a single active instance executing one synchronous JS turn at a time. Invoking a client stub (`bindings.actorClients`) when no live owner `Worker` is attached MUST fail with HTTP `503`.
2. `[ACT-2]` `ctx.storage` KV calls (including multi-key `get(keys)` and `deleteAll()`) and `ctx.storage.sql.exec(...)` MUST be strongly consistent and durable per `ActorId`. `ActorSqlCursor.one()` MUST throw when zero or more than one row matches. Both `ctx.storage.transaction(async (txn) => ...)` and `ctx.storage.transactionSync(fn)` MUST commit atomically or roll back all mutations if the closure throws or calls `txn.rollback()`. `blockConcurrencyWhile(fn)` MUST queue incoming events until `fn` settles.
3. `[ACT-3]` At most one pending alarm exists per `ActorId`. `setAlarm(at)` replaces any prior alarm and fires `alarm()` at or after `at`, retrying with backoff on failure. `deleteAlarm()` cancels the pending alarm.
4. `[ACT-4]` Actors upgrading WebSockets via `new WebSocketPair()`, `ctx.acceptWebSocket(server, tags)`, and `new Response(null, { status: 101, webSocket: client })` MUST deliver `webSocketMessage`, `webSocketClose`, and `webSocketError` while the actor instance is active, preserving `ctx.getWebSockets(tag)`, `ctx.getTags(ws)`, and `ws.serializeAttachment()`/`ws.deserializeAttachment()`. When `observed.capabilities.hibernation === true`, those sockets, tags, and serialized attachments MUST also survive isolate eviction and wake the actor on the next incoming frame without dropping the connection.
5. `[ACT-5]` Actor IDs, storage, SQLite tables, WebSockets, and alarms MUST remain strictly isolated per `ActorNamespace` UID.

Compatibility Note: On Cloudflare Native hosts, Workers for Platforms dispatch scripts cannot export Durable Object classes directly; Hosts satisfy `ActorNamespace` using account-level SQLite-backed Durable Object host scripts owned by the Host and bound to tenant Workers.

## 5. Observable State, Outputs, and References

Provides `actor-namespace/2.0.0`. Holds no outgoing references. One live `Worker` binds as owner via `Worker.spec.bindings.actors.*` (exporting `className`), and other `Worker` Resources MAY bind as clients via `Worker.spec.bindings.actorClients.*`. Deleting an `ActorNamespace` referenced by any live `Worker` MUST fail with `dependency-conflict` (`409`).

```ts
type ActorNamespaceObserved = {
  exists: boolean;
  className?: string;
  ownerWorkerResourceUid?: Identifier | null;
  actorCount?: Integer;
  storageBytes?: Integer;
  capabilities?: { rpcMethods?: boolean; hibernation?: boolean };
};
type ActorNamespaceOutput = { namespaceId: Identifier; className: string };
```

## 6. Errors, Reconciliation, and Exit Grace

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `storage_limit_exceeded` | `none` | Namespace storage quota exceeded |

Reconciliation uses `(principal, resourceUid, className)` mapped 1-to-1 to the backend actor namespace. During normal operation and write-restricted Exit Grace, an authorized Principal lists persisted hex actor IDs via `GET {root}/ext/edge-v2/export/{uid}?cursor=<opaque>&limit=<1..1000>` (`application/json`) and downloads each actor's SQLite or KV snapshot via `GET {root}/ext/edge-v2/export/{uid}?actorId=<hexId>` per [Common Contract, Section 7](/v2/common-v2/#exit-grace), without issuing `PUT`. Export is required to return each persisted actor's hex `actorId` and stored state (including both SQL tables and `ctx.storage` KV entries inside the SQLite snapshot for SQLite-backed actors); original `idFromName` input strings are not required (matching Cloudflare Durable Objects REST `objects` and `export` APIs). Pausing compute stops HTTP, WebSocket, and alarm dispatch while keeping stored actor state exportable; resuming restores actor routing and pending alarms.
