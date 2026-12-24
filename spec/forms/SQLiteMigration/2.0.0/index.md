---
title: SQLiteMigration 2.0.0
description: Forward-only ordered SQL migration ledger and atomic control-plane runner targeting one SQLiteDatabase.
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigration/2.0.0/
hostApi: takoform.com/v1
---

# SQLiteMigration 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/SQLiteMigration/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `SQLiteMigration` Resource owns the forward-only migration ledger and ordered execution of a pinned manifest of `.sql` files against one live `SQLiteDatabase`. `create` applies all files in order. `update` verifies previously applied checksums and applies newly appended files. `delete` removes only this control-plane Resource and MUST NOT drop user tables or delete the target `SQLiteDatabase`. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type SQLiteMigrationManifest = {
  files: Array<ManifestFile & { transactional?: boolean }>;
};
type SQLiteMigrationSpec = {
  database: ResourceRef;         // Interface: sqlite-database/2.0.0 (immutable)
  manifest: ArtifactManifestRef; // JSON matching SQLiteMigrationManifest
  ledgerTable?: string;          // Default: "_takoform_migrations" (^[A-Za-z_][A-Za-z0-9_]{0,63}$) (immutable)
};
```

`database` and `ledgerTable` are `(immutable)`. Normalized `Resource.spec` materializes `ledgerTable` to `"_takoform_migrations"` when omitted. Every entry in `manifest.files` MUST have a clean relative `.sql` path sorted strictly ascending in unsigned UTF-8 code-point order (for example, `0001_init.sql`, `0002_posts.sql`) and a lowercase 64-hex `sha256`. `transactional` defaults to `true`; setting `transactional: false` opts one file out of an enclosing transaction when a migration requires `PRAGMA foreign_keys = OFF` outside a transaction. `privateInputs` is not accepted.

The Host initializes `ledgerTable` with the following schema before reading or applying pending files:

```sql
CREATE TABLE IF NOT EXISTS "<ledgerTable>" (
  path TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  applied_at TEXT NOT NULL
);
```

Migration files MUST contain standard SQLite statements separated by `;` (respecting quoted strings, `--` line comments, `/* ... */` block comments, and `BEGIN ... END` trigger bodies) and MUST NOT contain explicit `BEGIN`, `COMMIT`, or `ROLLBACK` statements when `transactional !== false`.

## 3. Runtime Interface

This Form operates on the control plane only and injects no Worker runtime binding.

## 4. Normative Guarantees

1. `[MIG-1]` A Host MUST execute migrations strictly in ascending `manifest.files` path order, serialize concurrent migration executions per target `database`, and support at least `100` SQL statements and `1 MiB` per `.sql` file atomically on the control-plane migration path (advertising higher per-file statement ceilings in `observed.capabilities.maxStatementsPerFile`).
2. `[MIG-2]` A Host MUST record each applied file in `ledgerTable` with `(path TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TEXT NOT NULL)`. On `update`, if any previously applied file is missing from `manifest.files`, reordered before an unapplied file, or has a different `sha256`, the Host MUST fail with `migration_history_mismatch` without executing any SQL.
3. `[MIG-3]` When `transactional !== false`, every SQL statement in the file and the `INSERT` into `ledgerTable` MUST commit in one atomic transaction. If any statement fails, all schema changes and the ledger row for that file MUST roll back (`migration_sql_failed`), while previously committed files remain recorded.
4. `[MIG-4]` When `transactional: false` is set on a file, a Host supporting non-transactional DDL runs statements sequentially outside an enclosing transaction and inserts the ledger row only after every statement succeeds. A batch-only Host that cannot disable transactions MUST fail closed with `unsupported_non_transactional_migration` without executing the file and MUST NOT silently substitute `PRAGMA defer_foreign_keys = ON`.
5. `[MIG-5]` Applying an already-applied manifest MUST be a no-op. After an interrupted run where file `N` committed its ledger row, reconciliation MUST read `ledgerTable` from the database and resume from file `N + 1`. Deleting `SQLiteMigration` MUST leave all database tables and data untouched.

## 5. Observable State, Outputs, and References

Provides no Interfaces. References `database` via Interface `sqlite-database/2.0.0` (immutable, mutating access). No other Form references `SQLiteMigration`; deleting it unblocks deleting `SQLiteDatabase`.

```ts
type SQLiteMigrationObserved = {
  exists: boolean;
  manifestSha256?: Sha256Hex;
  appliedCount?: Integer;
  lastAppliedPath?: string | null;
  lastAppliedSha256?: Sha256Hex | null;
  capabilities?: { nonTransactionalDdl?: boolean; maxStatementsPerFile?: Integer };
};
type SQLiteMigrationOutput = {
  databaseResourceUid: Identifier;
  ledgerTable: string;
  appliedCount: Integer;
};
```

## 6. Errors, Reconciliation, and Pause Behavior

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `migration_history_mismatch` | `none` | Previously applied file removed, reordered, or checksum altered |
| `migration_sql_failed` | `none` or `partial` | SQL error in a pending file (`partial` if earlier files in this run already committed) |
| `migration_order_invalid` | `none` | Manifest paths unsorted, duplicated, or not ending in `.sql` |
| `unsupported_non_transactional_migration` | `none` | Host cannot run a `transactional: false` file safely |

Reconciliation uses `(principal, database.resourceUid, ledgerTable)` read directly from the target database rather than trusting stale control-plane state. Because `SQLiteMigration` owns only the migration run and its ledger rows live inside the target database, data export happens on the referenced `SQLiteDatabase` Resource. Pausing compute blocks new migration runs while keeping the referenced `SQLiteDatabase` snapshot exportable.
