---
title: SQLiteDatabase 1.0.0
description: Persistent embedded SQLite database with serializable transactions and a bounded portable SQL value model.
formUrl: https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/
hostApi: takoform.com/v1
---

# SQLiteDatabase 1.0.0

A persistent embedded SQLite database and its internal migration ledger, exposing `execute`, rollback-only `query`, and serializable `transaction` to Workers with an identical SQL value model and boundary across all Hosts. Schema changes and migration history are owned by [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/). Resource framing, auth, idempotency, errors, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Transactions | Serializable (`transaction`); rollback-only (`query`) |
| Status & License | Stable `1.0.0` — MIT (`LICENSE`) |

## 1. Overview & Conformance {#conformance}

`SQLiteDatabase` owns one persistent SQLite database, its schema, its Host-managed migration ledger, all rows, all BLOBs, and its Worker JavaScript Binding ([§6](#binding)). SQL execution happens through Worker binding calls, not Takoform management operations or Core HTTP endpoints. Worker queries cannot modify schema, access or mutate system catalogs or the migration ledger, or attach external databases.

- **Exact Form identity:** Hosts and clients MUST match the canonical Form URL verbatim (including the trailing slash) without normalization, redirects, or aliasing.
- **Conformance gate:** A Host MAY advertise this Form in `GET {root}/forms` only if it implements all management operations (`create`, `read` including `?refresh=true`, `update`, `delete`) and the complete [§6 Worker Binding API](#binding). Hosts need not fetch this URL at runtime.
- **Closed shapes & versioning:** `spec`, `observed`, `output`, `Statement`, `EdgeSqlBlobValue`, and positional binding arguments are closed — unknown fields or extra arguments MUST be rejected, never ignored or forwarded. This version is independent of `https://edge.forms.takoform.com/forms/SQLiteDatabase/0.2.0/` (no aliasing, redirects, auto-migration, or silent reinterpretation). Normative changes require a new Form URL.

## 2. Spec (`spec`) {#input}

`spec` MUST be an empty JSON object `{}`. There are no configuration fields, Form defaults, mutable fields, engine/schema/transaction knobs, or Host-specific settings.

```json
{}
```

- Any non-object value (`null`, array, primitive) or object with unknown keys MUST be rejected before side effects with `422 invalid-spec` (malformed HTTP/JSON or Core envelope errors return `400 invalid-request`).
- Normalized `spec` for safe no-op `PUT` comparison against `confirmed.spec` is `{}` only.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

This Form defines no `privateInputs`. Hosts MUST advertise `FormSupport.privateInputs: false` even when `Discovery.privateInputs` is `true`.

- Clients MUST omit `privateInputs`. If present, Hosts MUST reject before side effects: `400 invalid-request` if non-object or containing non-string values, or `422 invalid-spec` for any well-formed object (including `{}`).
- Credentials and encryption keys are not accepted as `privateInputs`; SQL parameters are ordinary operational inputs, not secret storage.

## 4. Observed State & Output {#output}

Before the first confirmed observation, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. Once created (or recovered via `update`), `confirmed` records `{ generation, spec }`.

### Observed State (`observed`) {#observed}

After confirmed observation, `observed` MUST be a closed object with exactly one field:

| Field | Type | Description |
| --- | --- | --- |
| `databaseExists` | `boolean` | `true` if confirmed present; `false` on authoritative absence. |

```json
{
  "databaseExists": true
}
```

- **Authoritative absence vs. transient failure:** Hosts MUST NOT fabricate `databaseExists: false` on transient errors or timeouts; preserve the last confirmed `observed` and `observedAt` (or `{}` / `null` if never observed).
- **`?refresh=true`:** Returns HTTP `200` (not `404`) with `{"databaseExists": false}` on authoritative absence. If unreachable, returns `503 temporarily-unavailable` without returning stale data or overwriting `observed`, `output`, or `observedAt`.
- **`output` & readiness:** `output` is always `{}`. No readiness state is defined (database creation does not imply query success, a specific schema version, or app availability).

## 5. Lifecycle, Updates & Deletion {#lifecycle}

`PUT` and `DELETE` require `Idempotency-Key` and `Expected-Generation` (missing/malformed -> `400 invalid-request`; mismatch -> `412 generation-mismatch`).

| Operation | Behavior |
| --- | --- |
| `create` | Creates one empty database and empty migration ledger. MUST NOT initialize, overwrite, or adopt an existing database as another Resource, nor blindly recreate under a new UID on unknown outcome. Atomically commits `confirmed`, `observed`, `output`, `observedAt`, `phase: "idle"`, `lastError: null` on success; on failure leaves `confirmed: null`, sets `phase: "error"` and `Resource.lastError`. |
| `read` / `?refresh=true` | Read-only; never executes or repairs. `?refresh=true` verifies live backend state without creating an Operation or mutating `generation`, `confirmed`, `phase`, Settlement holds, or usage. Rejects with `409 resource-busy` (with `operationId`) while `phase` is `"pending"` or `"deleting"`, and `400 invalid-request` for `refresh` values other than `"true"`/`"false"`. |
| `update` | Rejects non-`{}` `spec` with `422 invalid-spec`. **Safe no-op:** when `phase: "idle"`, `confirmed !== null`, normalized `spec` equals `confirmed.spec` (`{}`), `privateInputs` omitted, `force !== true`, and preconditions pass, returns `204 No Content` without a new `generation` or Operation (replayed as `204` on same `Idempotency-Key`). Send `force: true` to re-verify an idle confirmed database, or send `PUT` with latest `Expected-Generation` to recover from `phase: "error"` or `confirmed: null`. For a confirmed (`confirmed !== null`) database, `update` verifies identity and MUST NOT silently recreate an empty database on authoritative absence — record `{"databaseExists": false}`, fail the Operation (`status: "failed"`, `effect: "none"`, `error.code: "backend_unavailable"`), and set `phase: "error"` and `Resource.lastError`. |
| `delete` | Accepts no request body. Rejects with `409 dependency-conflict` before side effects if any live referrer exists. Deletes the entire database (schema, migration ledger, all rows, all BLOBs), resuming partial deletions from saved progress. Authoritative absence completes deletion and releases `name`. |

### Ownership, References & Exit Grace {#ownership}

- **Ownership:** Owns the database, schema, migration ledger, all rows, and all BLOBs.
- **References:** Referrers — including [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) (`sqliteBindings`) and [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) — pin this Resource via `{"resourceUid": "..."}` and exact Form URL match within the same Host and Principal namespace. No name-based lookup or cross-Host/cross-Principal references are allowed. References confer no new authorization; Hosts validate permissions on creation and execution (per [Core §5.6](https://takoform.com/spec/v1/http#56-references): missing/deleted/no-read -> `422 reference-not-found`, insufficient modification permission such as schema migration rights -> `403 forbidden`, `confirmed: null` or `phase: "deleting"` -> `409 dependency-conflict`).
- **Deletion guard:** While any live referrer (including unselected/inactive `WorkerVersion` `sqliteBindings` and undeleted `SQLiteMigrationApplication` resources in the Core §5.6 live reference set) references this database, `DELETE` MUST fail before side effects with `409 dependency-conflict`. Hosts MUST NOT cascade-delete or force-delete referrers. Deleting a `SQLiteMigrationApplication` does NOT roll back applied schema or the migration ledger. Once unreferenced, `DELETE` verifies UID-to-backend identity and deletes the database.
- **Data access & exit grace:** Authorized Principals MUST be able to read/export stored database data and checkpoints before `DELETE` and during Settlement Profile exit grace without requiring `PUT` and without placing secrets in `output` (via Worker Binding read-only `query`, a read-only dump/export path, or a `Discovery.extensions` `{root}/ext/...` export). If writes or compute pause during exit grace after billing stops, database data and the migration ledger MUST remain intact with reads/export, `GET` (including `?refresh=true`), billing switch, and free `DELETE` available until grace expires or explicit `DELETE`; reactivating billing resumes writes.

### Recovery, Concurrency & Operation Errors {#recovery}

- **Idempotency & pending lock:** Replays within `Discovery.limits.replayWindowSeconds` return the original Operation (or `204` for no-op `PUT`); after expiry, reconcile via `GET {root}/resources/{uid}` and `GET {root}/operations`. While an Operation is `status: "pending"` (regardless of `reconciling`), new `PUT`, `DELETE`, and `GET ?refresh=true` MUST fail with `409 resource-busy` (with `operationId`), excluding valid idempotent replays.
- **Reconciliation & failure:** Hosts persist target identifiers across restarts and keep `status: "pending"`, `reconciling: true`, `effect: "unknown"` while outcomes are indeterminate. Terminal failure sets `phase: "error"` and retains `Resource.lastError` past Operation retention until `phase: "idle"` clears it to `null`. Partial failures and orphans remain tracked on the same UID for convergence via `PUT`/`DELETE` with the latest `Expected-Generation`.
- **`effect` values:** `none` (confirmed zero external side effects — never from timeout/restart alone), `partial` (confirmed partial creation/deletion), `unknown` (indeterminate).
- **Closed management `error.code` set:**

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Unremoved referencing Resource confirmed after acceptance or at delete start. |
| `backend_unavailable` | Database backend outage, unreachable, timeout, or authoritative absence during `update`. |
| `cleanup_failed` | Unable to finish removing the database during delete or post-failure cleanup. |

Worker Binding calls are not management Operations and carry no Operation ID or `Idempotency-Key`; if `execute` or `transaction` rejects or disconnects, SQL effects may be indeterminate and callers decide whether non-idempotent SQL is safe to retry.

## 6. Worker Binding API {#binding}

Referencing this Resource in [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) `sqliteBindings` injects the following asynchronous binding object at `env[NAME]`.

```ts
type EdgeSqlBlobValue = {
  encoding: "base64";
  data: string;
};

type EdgeSqlValue = null | number | string | EdgeSqlBlobValue;

type Row = Record<string, EdgeSqlValue>;

type Statement = {
  sql: string;
  params?: EdgeSqlValue[];
};

interface SQLiteDatabaseBinding {
  execute(
    sql: string,
    params?: EdgeSqlValue[],
  ): Promise<{ rows: Row[]; rowsWritten: number }>;
  query(
    sql: string,
    params?: EdgeSqlValue[],
  ): Promise<{ rows: Row[]; rowsWritten: 0 }>;
  transaction(
    statements: Statement[],
  ): Promise<{ results: { rows: Row[]; rowsWritten: number }[] }>;
}
```

Example (non-normative):

```js
const result = await env.DB.query(
  "SELECT id, payload FROM item WHERE id = ?1",
  [7],
);
```

### Methods

| Method | Input | Resolves To | Named `Error.name` Codes | Transaction Semantics |
| --- | --- | --- | --- | --- |
| `execute(sql, params?)` | `sql`, `params?` | `{ rows, rowsWritten }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | Non-idempotent. Runs 1 statement; validates all results and limits before commit; rolls back on failure. |
| `query(sql, params?)` | `sql`, `params?` | `{ rows, rowsWritten: 0 }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | Runs in a rollback-only transaction; even write statements always roll back with zero persisted side effects. |
| `transaction(statements)` | `1..100` `Statement` items | `{ results: { rows, rowsWritten }[] }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | Non-idempotent. Executes all statements sequentially in one serializable transaction; validates all results and limits before commit; rolls back entirely on any failure with no partial results. |

### Value Model, Placeholders & SQL Restrictions

- **`EdgeSqlValue`:** Strictly `null`, finite binary64 `number` (`|n| <= 9,007,199,254,740,991`), UTF-8 `string`, or `{ encoding: "base64", data: string }` (RFC 4648 §4 standard alphabet, padded, no newlines). Disallow `boolean`, `bigint`, `undefined`, `Uint8Array`, `ArrayBuffer`, and other/tagged objects on both input and output; BLOBs remain base64 objects in JS.
- **Numeric normalization & overflow:** Normalize `-0` to `+0` on both input and output. Both SQLite `INTEGER` and `REAL` return as `number`. Hosts MUST NOT round, stringify, tag, or coerce out-of-range values: any DB result with `|n| > 9,007,199,254,740,991` (64-bit integer or real) or non-finite real (`NaN`, `±Infinity`) MUST reject with `numeric_out_of_range` and roll back the transaction.
- **Placeholders:** Positional only (`?` or `?1`..`?N`; omitted `params` = `[]`; `?1` maps to `params[0]`). Mixing `?` and `?N`, named placeholders (`:name`, `@name`, `$name`), count mismatches, or gaps in `?1`..`?N` MUST reject with `sql_error` (never implicitly bind missing parameters as `NULL`).
- **Column names & `rowsWritten`:** Duplicate result column names (exact case-sensitive match) MUST reject with `sql_error` and roll back the entire transaction (use `AS` aliases). `rowsWritten` is the non-negative integer count of direct changes (`INSERT`/`UPDATE`/`DELETE`) by that statement (including with `RETURNING`, where `rows` contains returned rows AND `rowsWritten` reports direct changes), excluding indirect `TRIGGER` or `FOREIGN KEY CASCADE` changes; `query` always returns `rowsWritten: 0`.
- **Single-statement rule & forbidden actions (parser + authorizer):** Each `sql` string MUST contain exactly one SQL statement (trailing whitespace/comments allowed); empty, comment-only, or multi-statement strings reject with `sql_error`. All three methods MUST forbid (`sql_error`):
  - Transaction control: `BEGIN`, `COMMIT`, `END`, `ROLLBACK`, `SAVEPOINT`, `RELEASE`
  - Schema DDL: `CREATE`, `ALTER`, `DROP` (including temporary schemas, tables, indexes, views, triggers)
  - Database administration & extensions: `ATTACH`, `DETACH`, `VACUUM`, `PRAGMA`, `REINDEX`, `load_extension`
  - System catalogs & ledger: `sqlite_master`, `sqlite_schema`, `sqlite_temp_master`, `sqlite_temp_schema`, and Host-managed migration ledger tables
  - Hosts MUST enforce these via the SQLite parser and authorizer — never naive substring/keyword scanning. Valid SQL MUST NOT be rejected merely because forbidden words appear in string literals, comments, ordinary identifiers, or existing triggers fired by an allowed statement.

### Input & Output Limits

All limits are enforced before commit, including the full return structure.

| Scope | Limit | Violation |
| --- | --- | --- |
| Input `sql` | `<= 100,000` UTF-8 bytes | `> 100,000` -> `TypeError`; empty/whitespace-only -> `sql_error` |
| Input `params` | `<= 100` items | `TypeError` |
| Input `statements` | `1..100` items | `TypeError` |
| Input string / BLOB | String `<= 1,000,000` UTF-8 B; BLOB `<= 1,000,000` decoded B | `TypeError` |
| Output rows / columns | `<= 10,000` rows per statement; `<= 100` columns per row | `sql_error` + full rollback |
| Output column name | `<= 128` UTF-8 bytes, unique, valid UTF-8 | `sql_error` + full rollback |
| Output string / BLOB | String `<= 1,000,000` UTF-8 B; BLOB `<= 1,000,000` decoded B | `sql_error` + full rollback |
| Output row / total call | Single row RFC 8785 JSON `<= 2,000,000` UTF-8 B; total return payload `<= 8,388,608` UTF-8 B (8 MiB) | `sql_error` + full rollback |

### Error Boundary

All failures reject the returned Promise (`Error.message` is unconstrained).

- **`TypeError` (pre-execution JS shape/type errors):**
  - `sql` not `string`, contains unpaired surrogates, or `> 100,000` UTF-8 bytes.
  - Defined `params` not an array or `> 100` items; `statements` not an array, empty `[]`, or `> 100` items.
  - `Statement` element not a plain object, missing `sql`, or containing unknown keys outside `{ sql, params }`.
  - Extra positional arguments.
  - Any `params` element outside `EdgeSqlValue` (`undefined`, `boolean`, `bigint`, `Uint8Array`, `ArrayBuffer`, function, Symbol, invalid object).
  - Input `number` non-finite (`NaN`, `±Infinity`) or `|n| > 9,007,199,254,740,991`.
  - Input string containing unpaired surrogates or `> 1,000,000` UTF-8 bytes.
  - Input BLOB not an exact 2-key plain object `{ encoding: "base64", data: string }`, invalid RFC 4648 §4 padded no-newline base64, or `> 1,000,000` decoded bytes.
- **Named `Error` (closed `Error.name` set):**

| `Error.name` | Trigger |
| --- | --- |
| `sql_error` | SQL syntax error, constraint violation, empty/comment-only/multi-statement SQL, forbidden statement/action/catalog/ledger access, named or mixed placeholders, parameter count mismatch/gaps, duplicate column names, or any output limit overflow. |
| `numeric_out_of_range` | Query result contains a number with `abs(n) > 9,007,199,254,740,991` (64-bit integer or real) or non-finite real (`NaN`, `±Infinity`). |
| `busy` | Retryable write or lock conflict; entire call rolled back. |
| `backend_unavailable` | Database backend outage, unreachable, or timeout. |
