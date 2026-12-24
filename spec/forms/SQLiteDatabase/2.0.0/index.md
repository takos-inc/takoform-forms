---
title: SQLiteDatabase 2.0.0
description: Isolated SQLite 3.45+ database exposing a runtime-compatible portable D1Database subset with atomic batch transactions and Exit Grace export.
formUrl: https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/
hostApi: takoform.com/v1
---

# SQLiteDatabase 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `SQLiteDatabase` Resource owns one isolated SQLite database instance, its tables, indexes, triggers, views, and migration history. `create` provisions an empty database. `delete` destroys the database and all stored rows permanently. `FormSupport.update` is `false` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type SQLiteDatabaseSpec = {
  locationHint?: string; // Optional non-binding region hint (^[A-Za-z0-9_-]{1,32}$) (immutable)
};
```

`spec: {}` is valid and canonical. `locationHint` is `(immutable)` and advisory; a Host MAY ignore unrecognized hints. `privateInputs` is not accepted.

## 3. Runtime Interface (Portable `D1Database` Subset)

Bound at `env[name]` via `Worker.spec.bindings.sqlite`. This interface defines a runtime-compatible portable subset of `@cloudflare/workers-types` `D1Database` (a native `D1Database` satisfies `SQLiteDatabase`, and `drizzle-orm/d1` runs directly on top of it).

```ts
export type SQLiteParam = null | number | string | ArrayBuffer | ArrayBufferView;
export interface SQLiteResultMeta {
  changes: number;               // 0 for SELECT/zero-row DML; exact rows on trigger-free DML; MAY include trigger/cascade rows
  last_row_id: number;           // Last inserted ROWID (0 if none)
  changed_db: boolean;           // true iff the statement modified the database
  rows_read?: number;
  rows_written?: number;
  duration?: number;
  size_after?: number;
}
export interface SQLiteResult<T = Record<string, unknown>> {
  results: T[];
  success: true;
  meta: SQLiteResultMeta;
}
export interface SQLitePreparedStatement {
  bind(...values: SQLiteParam[]): SQLitePreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  first<T = unknown>(colName: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<SQLiteResult<T>>;
  all<T = Record<string, unknown>>(): Promise<SQLiteResult<T>>;
  raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
  raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
}
export interface SQLiteDatabase {
  prepare(query: string): SQLitePreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: SQLitePreparedStatement[],
  ): Promise<SQLiteResult<T>[]>;
}
```

## 4. Normative Guarantees

1. `[SQL-1]` The underlying engine MUST be SQLite 3.45 or newer (verified via `SELECT sqlite_version()` or `observed.sqliteVersion` when the SQL authorizer restricts `sqlite_version()`) with FTS5 (`fts5`), JSON1 (`json_*`), and `PRAGMA foreign_keys = ON` active by default on every statement and batch.
2. `[SQL-2]` `batch(statements)` MUST run all statements sequentially in one atomic transaction. If any statement raises a SQL or constraint error, all prior writes and trigger side effects in that batch MUST roll back and `batch()` MUST reject.
3. `[SQL-3]` `bind()` MUST support at least 100 positional parameters (`?`, `?N`) per statement, SQL text up to 100,000 UTF-8 bytes, and `batch()` up to 100 statements. `null`, UTF-8 `string`, finite IEEE-754 `number` (exact safe integers in `-(2^53 - 1)..(2^53 - 1)`), and `ArrayBuffer`/`ArrayBufferView` (`BLOB`) MUST round-trip; `undefined`, `bigint`, `NaN`, and `+/-Infinity` MUST reject. Portable callers pass `0` or `1` integers rather than JS `boolean` (Hosts MAY coerce `boolean` to `1`/`0` for D1 compatibility or reject it).
4. `[SQL-4]` `first()` MUST return `null` when zero rows match (or the named column when `colName` is passed). `raw({ columnNames: true })` MUST return column names as row 0. `meta.changes` MUST be `0` on `SELECT` and zero-row DML, MUST equal exact modified rows on trigger-free DML, and MAY include indirect trigger or cascade modifications (`sqlite3_total_changes()` delta, matching Cloudflare D1). Applications requiring exact direct DML counts alongside triggers use `RETURNING` or check `changes > 0`.
5. `[SQL-5]` One `SQLiteDatabase` UID MUST never observe or mutate another UID's tables, `ATTACH` external files, or load untrusted extensions. Multi-statement strings inside `prepare()` MUST be rejected or restricted to single-statement execution.

Compatibility Note: Hosts are not required to expose `sqlite3_set_authorizer`, post-result rollback, write-rolling-back `query()`, in-Worker `dump()`, or interactive `BEGIN`/`COMMIT` across separate RPCs. Native D1 `withSession()` and `exec()` MAY be exposed and advertised in `observed.capabilities`. Cloudflare D1 returns `BLOB` columns as `number[]` (`0..255`), whereas DO SQLite and native SQLite return `ArrayBuffer` or `Uint8Array`; portable applications normalize both shapes on reads, and Hosts SHOULD report `observed.capabilities.blobReturnType`.

## 5. Observable State, Outputs, and References

Provides `sqlite-database/2.0.0`. Holds no outgoing references. Deleting a `SQLiteDatabase` referenced by a live `Worker` or `SQLiteMigration` MUST fail with `dependency-conflict` (`409`). Hosts whose SQL authorizer restricts `sqlite_version()` (such as Cloudflare Durable Object SQLite) report the engine version (`3.45` or newer) via `observed.sqliteVersion`.

```ts
type SQLiteDatabaseObserved = {
  exists: boolean;
  sqliteVersion?: string;
  sizeBytes?: Integer;
  capabilities?: {
    d1Sessions?: boolean;
    exec?: boolean;
    blobReturnType?: "array" | "uint8array";
  };
};
type SQLiteDatabaseOutput = { databaseId: Identifier };
```

## 6. Errors, Reconciliation, and Exit Grace

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `storage_limit_exceeded` | `none` | Database size quota exceeded |

Reconciliation uses `(principal, resourceUid)` mapped 1-to-1 to the backend database identifier and MUST NOT create a duplicate empty database when a target record already exists for `resourceUid`. During normal operation and write-restricted Exit Grace, an authorized Principal exports a consistent SQLite 3 snapshot via `GET {root}/ext/edge-v2/export/{uid}` (`application/vnd.sqlite3`) per [Common Contract, Section 7](/v2/common-v2/#exit-grace), without issuing `PUT`. Importing into another Host applies schema via `SQLiteMigration` or a Host restore extension. Pausing compute blocks Worker writes while keeping snapshot export readable; resuming restores binding access.
