---
title: SQLiteMigrationApplication 1.0.0
description: Applies an immutable ordered SQLiteMigrationSet to a UID-pinned SQLiteDatabase with append-only migration history and bounded SQL/PRAGMA rules.
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/
hostApi: takoform.com/v1
---

# SQLiteMigrationApplication 1.0.0

Applies an immutable, UID-pinned [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) in order to a UID-pinned [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/), recording progress in the database's persistent migration ledger. Rejects any mutation, reordering, or removal of previously applied entries before running SQL, and executes each unapplied file in a single Host transaction. Deleting this Resource never rolls back schema, data, or the migration ledger. Resource framing, auth, idempotency, errors, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | Immutable (`database` and `migrationSet` UIDs fixed at creation) |
| Status & License | Stable `1.0.0` — MIT (`LICENSE`) |

## 1. Overview & Conformance {#conformance}

`SQLiteMigrationApplication` owns SQL migration execution, append-only ledger enforcement, and the bounded `PRAGMA`/introspection rules below. File custody and size limits belong to [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/); the database and Worker SQL binding belong to [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/).

- **Exact Form identity & UID pinning:** Hosts and clients MUST match the canonical Form URL verbatim (including the trailing slash) without normalization, redirects, or aliasing. Target databases and migration sets MUST be pinned by opaque Host Resource UID — never resolved by name or silently retargeted to "latest".
- **Conformance gate:** A Host MAY advertise this Form in `GET {root}/forms` only if it implements `create`, `read` (including `?refresh=true`), `update`, `delete`, and all SQL execution, ledger, `PRAGMA`, and introspection rules in [§5](#lifecycle). Hosts need not fetch this URL at runtime.
- **Closed shapes & versioning:** `spec`, reference objects, `observed`, entry items, and `output` are closed — unknown fields (including extra `name`/`kind`/`apiVersion`/`locator`) MUST be rejected, never ignored or forwarded. This version is independent of `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.2.0/`, `0.3.0/`, and `0.4.0/` (no aliasing, redirects, auto-migration, or silent reinterpretation). Changing reference shape, ledger semantics, SQL/PRAGMA/introspection boundaries, or deletion semantics requires a new Form URL.

## 2. Spec (`spec`) {#input}

`spec` is a closed object with two required, immutable fields (no defaults). Each reference MUST contain `resourceUid` only, where `Identifier` is a non-empty, case-sensitive opaque Takoform v1 string.

| Field | Target Form URL & Permissions | Mutability |
| --- | --- | --- |
| `database` | `{ "resourceUid": Identifier }`. Target Form URL MUST match `https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/` (or a future `1.x` Form URL whose own normative spec explicitly declares additive backward compatibility with `SQLiteDatabase/1.0.0/`, provided the Host explicitly implements both canonical URLs; pinned to its exact accepted URL with no silent promotion). Requires read/reference AND modification permission (schema, data, ledger) on the target database. | Immutable |
| `migrationSet` | `{ "resourceUid": Identifier }`. Target Form URL MUST match `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/` (same explicit additive `1.x` successor pinning rule). Read-only reference; does not mutate the migration set. | Immutable |

```json
{
  "database": { "resourceUid": "res-db-7N4wQ0Jm" },
  "migrationSet": { "resourceUid": "res-set-2kL9sD1p" }
}
```

- Unknown fields, invalid types, extra reference properties, or changing either UID MUST be rejected before side effects with `422 invalid-spec` (malformed HTTP/JSON or Core envelope errors return `400 invalid-request`). Changing either target requires creating a new `SQLiteMigrationApplication` Resource.
- Normalized `spec` equivalence for safe no-op `PUT` requires exact match of both `database.resourceUid` and `migrationSet.resourceUid`.

## 3. Private Inputs (`privateInputs`) {#private-inputs}

This Form defines no `privateInputs`. Hosts MUST advertise `FormSupport.privateInputs: false` even when `Discovery.privateInputs` is `true`.

- Clients MUST omit `privateInputs`. If present, Hosts MUST reject before side effects: `400 invalid-request` if non-object or containing non-string values, or `422 invalid-spec` for any well-formed object (including `{}`).
- Migration SQL, artifacts, and credentials are never accepted as `privateInputs`; SQL and operation documents are public inputs, and Hosts MUST NOT forward caller credentials when accessing artifacts.

## 4. Observed State & Output {#output}

Before both targets and the database migration ledger are confirmed, `confirmed` is `null`, `observed` is `{}`, `output` is `{}`, and `observedAt` is `null`. Once created (or recovered via `update`), `confirmed` records `{ generation, spec }`.

### Observed State (`observed`) {#observed}

Once both targets and the ledger are confirmed, `observed` MUST be a closed object with exactly these 5 fields:

| Field | Type / Constraint | Description |
| --- | --- | --- |
| `databaseUid` | `string` | Exact match to `spec.database.resourceUid`. |
| `migrationSetUid` | `string` | Exact match to `spec.migrationSet.resourceUid`. |
| `appliedEntries` | Ordered array (`0..512`) | Entries recorded in the target database's persistent migration ledger. |
| `targetEntries` | Ordered array (`1..512`) | Entries from the fully verified `SQLiteMigrationSet` manifest. |
| `ready` | `boolean` | `true` ONLY when both UIDs match targets AND `appliedEntries` matches `targetEntries` identically in `path`, `sha256`, and order (count-only or prefix-only match is insufficient). |

Each entry in `appliedEntries` and `targetEntries` MUST be a closed 2-field object: `{ path, sha256 }` (`path`: `1..1024` UTF-8 bytes relative POSIX path; `sha256`: 64 lowercase hex chars, no prefix).

```json
{
  "databaseUid": "res-db-7N4wQ0Jm",
  "migrationSetUid": "res-set-2kL9sD1p",
  "appliedEntries": [
    {
      "path": "migrations/001-create.sql",
      "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    }
  ],
  "targetEntries": [
    {
      "path": "migrations/001-create.sql",
      "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    },
    {
      "path": "migrations/002-add-index.sql",
      "sha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
    }
  ],
  "ready": false
}
```

- Hosts MUST NOT synthesize partial observations when either target or the ledger cannot be verified; preserve the last confirmed `observed` and `observedAt` (or `{}` / `null`).
- `GET {root}/resources/{uid}?refresh=true` reads the database ledger and `SQLiteMigrationSet` without executing migrations or mutating state; if either is unreachable, return `503 temporarily-unavailable` without returning stale data or overwriting `observed`, `output`, or `observedAt`.
- `output` is always `{}`. `ready: true` confirms ledger alignment only — not application health or external reachability.

## 5. Lifecycle, Updates & Deletion {#lifecycle}

`PUT` and `DELETE` require `Idempotency-Key` and `Expected-Generation` (missing/malformed -> `400 invalid-request`; mismatch -> `412 generation-mismatch`).

Before accepting `create` or `update`, Hosts MUST validate both references per [Core §5.6](https://takoform.com/spec/v1/http#56-references):

- Both UIDs exist in the same Host and Principal namespace and are readable/referenceable by the caller (else `422 reference-not-found`).
- Caller holds modification permission (schema, data, ledger) on the target `SQLiteDatabase` (else `403 forbidden`; `SQLiteMigrationSet` is read-only).
- Target Form URLs match [§2](#input) and introduce no reference cycle (else `422 invalid-spec`).
- Both targets are confirmed (`confirmed !== null`, with `SQLiteMigrationSet` fully verified) and not `phase: "deleting"` (else `409 dependency-conflict`, or `409 resource-busy` if Form-locked).

### Migration Execution & Ledger Integrity

Hosts MUST verify `SQLiteMigrationSet` bytes and read the target `SQLiteDatabase` persistent migration ledger before executing SQL:

- **Immutable applied prefix:** `targetEntries` MUST contain all recorded `appliedEntries` as an exact ordered prefix matching both `path` and `sha256`. Any modification, reordering, or deletion of an applied entry MUST fail with `migration_history_conflict` before executing a single SQL statement. Never re-execute applied entries; execute only unapplied entries in array order.
- **File decoding & zero-statement files:** Each file is `<= 16 MiB` and decoded as strict UTF-8 without a leading UTF-8 BOM. Files may contain multiple SQLite statements. Valid UTF-8 files with zero executable SQL statements (0-byte empty files or whitespace/comment-only files) MUST be accepted as valid zero-statement files and atomically append `(path, sha256)` to the ledger in one Host transaction, preserving 1:1 alignment with `SQLiteMigrationSet.files`.
- **One file = one Host transaction:** For each unapplied file, begin one SQLite transaction, execute all statements in order, and atomically commit both SQL effects and appending `(path, sha256)` to the migration ledger. On any syntax error, runtime error, limit breach, or forbidden action, roll back both SQL changes and ledger append. Prior committed files remain durable; subsequent reconciliation resumes from the first unrecorded file.
- **Parser + authorizer enforcement:** Hosts MUST inspect actual per-statement syntax and runtime effects via the SQLite parser and authorizer — never naive substring/keyword search (e.g., `BEGIN`/`END` inside a trigger body is not transaction control). Migration SQL may alter schema and user data, but MUST NOT:
  - Read, write, rename, or drop the Host-managed migration ledger, or corrupt history tracking.
  - Execute transaction control statements (`BEGIN`, `COMMIT`, `END`, `ROLLBACK`, `SAVEPOINT`, `RELEASE`).
  - Execute `ATTACH`, `DETACH`, `VACUUM`, any `PRAGMA` outside the explicit allowlists below, or any action escaping the Host transaction.
  - Declare triggers or SQL objects whose runtime effects cross these forbidden boundaries.
  - Connect to external databases, load extensions (`load_extension`, etc.), or access external files, networks, or processes.

### Allowed `PRAGMA defer_foreign_keys` Assignment

The ONLY permitted state-changing `PRAGMA` is the exact assignment form:

```sql
PRAGMA defer_foreign_keys = ON;
PRAGMA defer_foreign_keys = OFF;
PRAGMA defer_foreign_keys = TRUE;
PRAGMA defer_foreign_keys = FALSE;
PRAGMA defer_foreign_keys = 1;
PRAGMA defer_foreign_keys = 0;
```

- `PRAGMA`, `defer_foreign_keys`, and value keywords are ASCII case-insensitive.
- Requires one or more ASCII whitespace characters (`U+0009..U+000D`, `U+0020`) between `PRAGMA` and `defer_foreign_keys`; optional ASCII whitespace around the statement, `=`, and optional trailing `;`.
- MUST reject quoted names or values, schema qualification, parenthesized argument syntax, expressions, inline comments within the assignment form, Unicode case folding, and non-ASCII whitespace.
- Continues to forbid `PRAGMA defer_foreign_keys;` (read), `PRAGMA foreign_keys = ON|OFF;`, and all other PRAGMAs outside the 4 read-only introspection PRAGMAs below.
- `ON`/`TRUE`/`1` defers foreign-key checks until commit of the current Host transaction; `OFF`/`FALSE`/`0` disables deferral; `foreign_keys` itself is unchanged. MUST NOT persist across commit or rollback to the next file, and MUST NOT weaken Host transaction or ledger isolation.
- Hosts MUST parse the file into individual statements and apply this allowlist strictly per single PRAGMA statement (never approving multi-statement bundles or remaining SQL in the file).

### Allowed Read-Only Schema Introspection

Migration SQL MAY read schema metadata using ONLY these 4 PRAGMA statements (without a `pragma_` prefix) and their corresponding table-valued functions:

| PRAGMA Statement | Table-Valued Function | Metadata Returned |
| --- | --- | --- |
| `table_info` | `pragma_table_info` | Column definitions of a table or view. |
| `foreign_key_list` | `pragma_foreign_key_list` | Foreign key definitions of a table. |
| `index_list` | `pragma_index_list` | Indexes on a table. |
| `index_info` | `pragma_index_info` | Column definitions of an index. |

```sql
PRAGMA table_info('child');
PRAGMA main.foreign_key_list('child');
PRAGMA index_list = 'child';
PRAGMA main.index_info('child_parent_idx');
SELECT * FROM pragma_table_info('child');
SELECT * FROM pragma_index_info('child_parent_idx', 'main');
SELECT source.name, fk."from", fk."table"
  FROM main.sqlite_master AS source
  JOIN pragma_foreign_key_list(source.name, 'main') AS fk
 WHERE source.type = 'table' AND source.name = 'child';
```

- **PRAGMA statement form:** Permits `PRAGMA [main.]name(object)` and `PRAGMA [main.]name = object` (optional `main.` and trailing `;`; here `= object` selects the target and is not a config write). Standard SQLite identifier/string quoting, case, and comment rules apply to `object`. Native SQLite empty results for omitted arguments or missing objects MUST NOT be rejected solely for being read-only.
- **Table-valued function form:** Permits `pragma_name(object)` and `pragma_name(object, 'main')` inside `SELECT`, `WHERE`, `JOIN`, CTEs, and subqueries, with `object` as any SQL expression (including correlated references like `pragma_foreign_key_list(source.name)`). Optional schema is the final argument. Equivalent eponymous virtual-table queries constraining hidden `arg`/`schema` columns MUST follow identical limits. Native empty-result reads with omitted `object` MUST NOT be rejected by form-specific required-arg rules; invalid SQLite syntax/arguments fail as `migration_sql_error`.
- **Strict `main`-schema scoping:** Introspection MUST target `main` of the referenced `SQLiteDatabase` ONLY (unqualified and ASCII case-insensitive `main` resolve identically). Reject `temp` and attached schemas; do not confuse function-name qualification with the trailing schema argument. Hosts MUST enforce this across parsed syntax and runtime resolution even through dynamic expressions, omitted schema, aliases, views, CTEs, subqueries, and triggers. Dynamic `object` expressions MUST NOT allow direct introspection or row reads of the Host migration ledger.
- **`main.sqlite_master` / `main.sqlite_schema`:** Read queries (`SELECT`) against `main.sqlite_master` and `main.sqlite_schema` (or unqualified resolving to `main` only) are permitted to inspect table, index, view, and trigger definitions. The Host ledger table name appearing in catalog rows is distinct from reading ledger rows, and catalog access MUST NOT permit direct ledger introspection or ledger row read/write/rename/drop. `sqlite_temp_master`, `sqlite_temp_schema`, and `temp`/attached catalogs remain forbidden.
- **No direct catalog mutation vs. legitimate DDL:** Direct `INSERT`/`UPDATE`/`DELETE` on schema catalogs, enabling `writable_schema`, and mutating schema/configuration via metadata MUST be rejected by parser/authorizer. Internal catalog updates performed by SQLite during legitimate `CREATE`/`ALTER`/`DROP` DDL MUST remain allowed (except DDL targeting the Host ledger, which stays forbidden).
- **Strict boundary isolation:** All other PRAGMAs and `pragma_*` functions — even read-only (`foreign_keys` read/write, `defer_foreign_keys` read, `table_xinfo`, `table_list`, config changes) — remain forbidden. Standard SQL expressions and built-in scalar functions are unaffected. These permissions apply exclusively to `SQLiteMigrationApplication` and do NOT relax [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) Worker Binding restrictions. (Non-normative reference: [SQLite PRAGMA functions](https://www.sqlite.org/pragma.html#pragfunc), [SQLite Schema Table](https://www.sqlite.org/schematab.html).)

### Management Operations

| Operation | Behavior |
| --- | --- |
| `create` | Pins both UIDs and executes unapplied files 1-per-transaction. Atomically commits `confirmed`, `observed`, `output`, `observedAt`, `phase: "idle"`, `lastError: null` on success; on failure leaves `confirmed: null`, sets `phase: "error"` and `Resource.lastError`. Reconciles unknown outcomes against the original Operation and DB ledger, resuming from the first unrecorded file. |
| `read` / `?refresh=true` | Read-only. `?refresh=true` reads live targets and DB ledger without executing migrations, creating an Operation, or mutating `generation`, `confirmed`, `phase`, Settlement holds, or usage. Returns `409 resource-busy` (with `operationId`) while `pending`/`deleting`, `400 invalid-request` on invalid `refresh`, and `503 temporarily-unavailable` (no overwrite) if unreachable. |
| `update` | Immutable: rejects any UID change with `422 invalid-spec` before side effects. **Safe no-op:** when `phase: "idle"`, `confirmed !== null`, matching `spec`, `privateInputs` omitted, `force !== true`, and preconditions pass, returns `204 No Content` (replayed as `204`). Use `force: true` to explicitly re-verify/reconcile, or send `PUT` with latest `Expected-Generation` to recover from `phase: "error"` or `confirmed: null` (creates a new `generation` and Operation). |
| `delete` | Accepts no request body. Deletes ONLY this `SQLiteMigrationApplication` record and releases `name`. Never runs down migrations, never alters/truncates/removes the migration ledger, schema, `SQLiteDatabase`, or `SQLiteMigrationSet`, and never cascade-deletes. |

### Ownership, References & Deletion Guards {#ownership}

- **No target ownership:** `SQLiteMigrationApplication` owns neither `SQLiteDatabase` nor `SQLiteMigrationSet`. Holding a UID string grants no authorization.
- **Symmetric deletion guard on targets:** While ANY live `SQLiteMigrationApplication` (regardless of succeeded, failed, or in-progress status, per Core §5.6 live reference set) references a `SQLiteDatabase` or `SQLiteMigrationSet`, Hosts MUST reject `DELETE` on **either** target before side effects with `409 dependency-conflict`.
- **In-flight deletion guard on self:** While a `create`, `update`, or `delete` Operation is non-terminal (`status: "pending"`, regardless of `reconciling`) on this Application UID, new `PUT`, **`DELETE`**, and `GET ?refresh=true` MUST fail before side effects with `409 resource-busy` (with `operationId`), excluding valid idempotent replays — preventing running SQL migration transactions from being orphaned.
- **Exit grace:** Owns no independent user data beyond ledger/reference metadata (database export follows [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/)). During Settlement Profile exit grace, `GET` (including `?refresh=true`), billing switch, and free `DELETE` MUST remain available without requiring `PUT` or leaking secrets in `output`.

### Recovery, Concurrency & Operation Errors {#recovery}

- **Per-database serialization:** Hosts MUST serialize migration execution per target `SQLiteDatabase` (including across multiple Applications targeting the same database) and re-check the ledger prefix each run. If lock acquisition exceeds Host's bounded wait (or cannot be serialized), fail with `status: "failed"` (`error.code: "database_busy"`) without modifying the ledger.
- **Lost responses & non-idempotency:** Migration execution mutates persistent schema and data. Never resolve unknown outcomes by creating a new Application or retrying with a new `Idempotency-Key`. Replay with the original `Idempotency-Key` within `Discovery.limits.replayWindowSeconds`, or reconcile via `GET {root}/resources/{uid}`, `GET {root}/operations`, and the database ledger to resume from the first unrecorded file.
- **Operation states, `effect`, & `lastError`:** Indeterminate outcomes remain `status: "pending"`, `reconciling: true`, `effect: "unknown"`. Partial progress before failure records `status: "failed"` with `effect: "partial"` (never falsify `ready: true`). Report `effect: "none"` only when zero side effects are confirmed. Terminal failure sets `phase: "error"` and retains `Resource.lastError` past Operation retention until `phase: "idle"` clears it to `null`; converge via `PUT`/`DELETE` with latest `Expected-Generation`.
- **Closed management `error.code` set:**

| `error.code` | Condition |
| --- | --- |
| `artifact_invalid` | Referenced `SQLiteMigrationSet` manifest, bytes, digest, UTF-8/non-BOM, or size validation failed. |
| `migration_history_conflict` | Corrupted database ledger, mutated/reordered/deleted applied entry, or prefix mismatch. |
| `migration_sql_error` | SQL syntax error, forbidden statement/PRAGMA/action, or runtime SQL failure. |
| `database_busy` | Serialization or lock conflict on target `SQLiteDatabase` exceeding bounded wait (ledger unmodified). |
| `backend_unavailable` | Target database or Host infrastructure outage, unreachable, or timeout. |

## 6. Runtime Binding & Resource API {#binding}

None. This Form defines no Worker JavaScript binding, data-plane functions, or custom HTTP routes (`FormSupport.interfaces: []`). All operations run exclusively through the Takoform v1 Resource HTTP API:

```text
type ResourceRef = { resourceUid: Identifier }
type Spec = {
  database: ResourceRef;     // https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/
  migrationSet: ResourceRef; // https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/
}
POST   {root}/resources (Idempotency-Key) { form: "https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/", name, spec: Spec } -> Operation
GET    {root}/resources/{uid}[?refresh=true] -> Resource
PUT    {root}/resources/{uid} (Expected-Generation, Idempotency-Key) { spec: Spec, force?: boolean } -> 204 No Content | Operation
DELETE {root}/resources/{uid} (Expected-Generation, Idempotency-Key) -> Operation
```
