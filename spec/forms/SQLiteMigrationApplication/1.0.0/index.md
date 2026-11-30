---
title: SQLiteMigrationApplication 1.0.0
description: UIDで固定したSQLiteDatabaseへ順序付きのSQLiteMigrationSetを適用し、適用済み履歴を不変に保つEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/
hostApi: forms.takoform.com/v2
---

# SQLiteMigrationApplication 1.0.0

このFormは、UIDで固定した [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) を、UIDで固定した [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) へ順序どおりに適用し、進行状況を永続的に記録する。database内の永続migration ledgerを基準として、適用済みmigrationの内容や順序の書換えをSQL実行前に拒否し、未適用分だけを1ファイル1transactionで実行する。`SQLiteMigrationApplication` Resourceを削除しても、databaseのschema、データ、およびmigration ledgerは巻き戻さない。

Resourceの作成・取得・更新・削除、認可、世代、管理Operation、失敗応答と再送規則は [Takoform Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。この仕様の公開は、特定HostやProviderによる対応・実装・稼働を示すものではない。

## 1. 目的、範囲、適合性 {#conformance}

`SQLiteMigrationApplication` Resourceは、指定した `SQLiteDatabase` と `SQLiteMigrationSet` の対応関係を記録し、databaseをそのSetが定める履歴の末尾まで前進させる。`SQLiteMigrationSet` の入力、manifest、URL取得の安全制限、およびバイト列の検証・永続保持は [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`）が所有する。対象database本体とWorker実行時のSQL Binding契約は [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`）が所有する。

対象databaseおよびMigration Setは、Hostが発行した不透明なResource UIDによって固定する。名前で検索したり、「最新」のResourceへ暗黙に付け替えたりしてはならない。

Canonical Form URLは `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/` である。末尾スラッシュまで含む完全な文字列一致を識別子とし、URLの正規化、リダイレクト、または別名による置換を行ってはならない。

Hostは `create`、`read`、`update`、`delete` の全管理操作および §5 に定めるSQL実行・履歴保護・PRAGMA/introspection制限のすべてを実装し、本書に定めるすべての規範要件に適合する場合に限り、`GET /support` で `supported: true` を宣言してよい。

本書において、「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容要件（MAY）を表す。本文中で「非規範」と明示した例（`例（非規範）:`）および注記（`注（非規範）:`）は参考情報であり、適合性判定の規範要件ではない。

## 2. 入力と既定値 {#input}

`spec` は次の2つの必須フィールドのみを持つ閉じたJSON objectでなければならない。既定値はなく、作成後に変更できない。

| フィールド | 型・制約 | 既定値 | 作成後 |
| --- | --- | --- | --- |
| `database` | `{ "resourceUid": string }`。Host API v2で定義する不透明で空でないUID。参照先ResourceのForm URLは [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) の `https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`（または `SQLiteDatabase/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであって、Hostが双方の正規Form URLを明示的に実装するもの。受理時はそのexact Form URLを封入・固定し暗黙昇格しない）と完全一致しなければならない。 | なし（必須）。 | 不変。 |
| `migrationSet` | `{ "resourceUid": string }`。不透明で空でないUID。参照先ResourceのForm URLは [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) の `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`（または `SQLiteMigrationSet/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであって、Hostが双方の正規Form URLを明示的に実装するもの。受理時はそのexact Form URLを封入・固定し暗黙昇格しない）と完全一致しなければならない。 | なし（必須）。 | 不変。 |

UIDは大文字・小文字を区別する不透明な文字列であり、内容を解釈し直したり、名前・path・slug・digestで置き換えたりしてはならない。各参照objectは `resourceUid` のみを持たなければならない。別のdatabaseまたは別のMigration Setへの差替えを更新として受け付けてはならず、新しい組合せには別の `SQLiteMigrationApplication` Resourceを作成しなければならない。

例（非規範）:

```json
{
  "database": { "resourceUid": "res-db-7N4wQ0Jm" },
  "migrationSet": { "resourceUid": "res-set-2kL9sD1p" }
}
```

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは本Formに対する `GET /support` 応答において、`privateInputs: false` を広告しなければならない。

クライアントは作成・更新要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Hostは副作用を起こす前にまず構文と型を検証し（HTTP/JSONエンベロープ違反やJSON object以外の値は `400 invalid_request`、非文字列値など値型・形状違反は `422 invalid_spec`）、形式妥当な `privateInputs`（空object `{}` を含む）の存在を副作用前に `422 capability_required` で拒否しなければならない。

Migration SQL、配布ファイル、および認証情報を秘密入力として受け付けてはならない。SQLおよび操作文書は公開入力として扱う。Hostが配布物へアクセスする際も呼出者の認証情報を転送してはならない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および2つの参照先とdatabase履歴をすべて確認する前は、`observed: {}`、`output: {}`、`observedAt: null` でなければならない。

2つのResource参照とdatabase内のmigration ledgerをすべて確定確認した後、`observed` は次の5フィールドすべてを持つ閉じたJSON objectでなければならず、未知のフィールドを含めてはならない。

| フィールド | 型・制約 | 意味 |
| --- | --- | --- |
| `databaseUid` | 文字列 | `spec.database.resourceUid` と完全一致する対象database UID。 |
| `migrationSetUid` | 文字列 | `spec.migrationSet.resourceUid` と完全一致する対象Migration Set UID。 |
| `appliedEntries` | 順序付き配列（`0..512` 要素） | 対象databaseの永続migration ledgerに記録済みの `{ path, sha256 }` 列。 |
| `targetEntries` | 順序付き配列（`1..512` 要素） | `SQLiteMigrationSet` の全件検証済みmanifestに対応する `{ path, sha256 }` 列。 |
| `ready` | `boolean` | 2つのUIDが参照先と一致し、`appliedEntries` が `targetEntries` と `path`・`sha256`・順序のすべてで完全一致したことを観測した場合のみ `true`。 |

例（非規範）:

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

`appliedEntries` および `targetEntries` の各要素は `path`（`1..1024` UTF-8 byteの相対POSIX path）と `sha256`（接頭辞なし小文字16進64桁）の2フィールドのみを持ち、未知フィールドを含めてはならない。`ready: true` の判定において、件数だけの一致やprefix一致だけでは不十分である。参照先またはdatabase履歴を確認できないときは部分観測を合成してはならず、最後に確定した完全観測とその `observedAt` を保持しなければならない（初回観測前であれば `observed: {}` および `observedAt: null` を維持する）。

`output` は常に `{}` でなければならない。`ready: true` はmigration履歴が目標Setと一致したことのみを示し、アプリケーションの稼働や外部到達性を保証しない。

## 5. 操作と失敗 {#lifecycle}

HostはResourceの `create`、`read`、`update`、`delete` を実装しなければならない。`create` 受付前に、Hostは両UIDが同一Host・同一Spaceに存在すること、参照先Form URLが §2 の期待値と完全一致すること、呼出者に各Resourceを個別に利用する権限があること、および両Resourceが削除中・削除済みでないことを検査しなければならない。UID参照文字列の提示だけで利用権限は得られない。Hostは参照先ResourceをUIDに固定し、以後名前で再解決してはならない。

### 履歴整合性と 1ファイル 1transaction 実行

Hostは `SQLiteMigrationSet` の全manifestとファイルバイト列の整合性を確認し、対象 `SQLiteDatabase` の永続migration ledgerを読み取らなければならない。

- **不変な適用済みprefix:** `targetEntries` はdatabaseに記録済みの `appliedEntries` 全体を順序どおりのprefixとして含み、過去の各entryの `path` と `sha256` が完全一致しなければならない。適用済みentryの内容変更、並べ替え、または削除が検出された場合、HostはSQLを1文も実行する前に `migration_history_conflict` で失敗させなければならない。適用済みentryを再実行してはならず、未適用分だけを配列順に実行しなければならない。
- **ファイル解釈と0文ファイル:** 各migration fileは上限16 MiB以内であり、厳密なUTF-8（先頭UTF-8 BOMなし）として解釈する。1ファイル内には複数のSQLite SQL statementを記述してよい。有効なUTF-8ファイルであっても実行可能なSQL statementを0件しか含まないファイル（0バイトの空ファイル、または空白・SQLコメントのみのファイル）は有効な0文ファイルとして受理しなければならず、1つのHost transaction内で当該entryの `(path, sha256)` をmigration ledgerへ追記して原子的にcommitしなければならない。これにより `appliedEntries` と `SQLiteMigrationSet.files` の決定的な1対1対応を保ち、空のプレースホルダmigrationを安全に扱える。
- **1ファイル = 1 Host transaction:** Hostは各未適用ファイルについて一つのSQLite transactionを開始し、そのファイル内の全statementを順に実行したうえで、最終statementの効果と当該entryのmigration ledger追記を一体でcommitしなければならない。SQL構文エラー、実行エラー、制限違反、または禁止作用が生じた場合、HostはそのファイルのSQL変更とledger追記の両方をrollbackしなければならない。直前までのファイルでcommit済みの進捗は保持され、同じApplicationに対する再調整は最初の未記録ファイルから再開しなければならない。
- **構文・作用検査と禁止操作:** HostはSQLiteのparserおよびauthorizer等を用いて文ごとの実際の構文・作用を判定しなければならず、単純な単語・部分文字列検索で拒否してはならない（たとえばtrigger本文中の `BEGIN` / `END` はtransaction制御ではない）。migration SQLは対象databaseのschemaと利用者データを変更してよいが、次の作用はすべて禁止しなければならない。
  - Host管理のmigration ledgerの読取り・書込み・改名・削除、および履歴対応を破壊する作用
  - transaction制御文（`BEGIN`、`COMMIT`、`END`、`ROLLBACK`、`SAVEPOINT`、`RELEASE`）
  - `ATTACH` / `DETACH`、`VACUUM`、次節で明示許可する以外のすべての `PRAGMA`、およびHost transaction外へ効果を逃がす作用
  - trigger等のSQLオブジェクト本文内で宣言され、実行時の効果が上記禁止範囲に達する作用
  - 外部database接続、拡張モジュール読込み（`load_extension` 等）、およびHost外のファイル・ネットワーク・プロセスへのアクセス

`SQLiteMigrationSet` はファイルバイト列の検証と永続保持のみを所有し、上記のSQL実行制約は本Formが所有する。

### `PRAGMA defer_foreign_keys` の代入

PRAGMAによる設定変更は、次の代入形だけを許可しなければならない。`ON`、`OFF`、`TRUE`、`FALSE`、`1`、`0` は選択肢であり、`|` をSQLに記述する意味ではない。

```sql
PRAGMA defer_foreign_keys = ON;
PRAGMA defer_foreign_keys = OFF;
PRAGMA defer_foreign_keys = TRUE;
PRAGMA defer_foreign_keys = FALSE;
PRAGMA defer_foreign_keys = 1;
PRAGMA defer_foreign_keys = 0;
```

- `PRAGMA`、`defer_foreign_keys`、および値のASCII英字は大文字・小文字を区別しない。
- `PRAGMA` と `defer_foreign_keys` の間には1文字以上のASCII空白（`U+0009..U+000D` および `U+0020`）が必要である。文の前後、`=` の前後、および末尾の `;` の前後にもASCII空白を置いてよい。末尾の `;` は省略してよい。
- 名前や値をquoteした形、schema修飾、括弧による引数、式、およびこの代入形の中へコメントを挿入した表記は許可してはならない。Unicodeのcase foldingやASCII以外の空白でこの範囲を広げてはならない。
- `PRAGMA defer_foreign_keys;` のような値読取り、`PRAGMA foreign_keys = ON;`、`PRAGMA foreign_keys = OFF;`、および次節の読取り専用4種以外のすべてのPRAGMAは引き続き禁止しなければならない。
- `ON`、`TRUE`、`1` は現在のHost transactionにおける外部キー検査をcommit時まで遅延させ、`OFF`、`FALSE`、`0` は遅延設定を無効にする。`foreign_keys` による外部キー検査自体の有効・無効は変更しない。Hostはこの例外を理由に、ファイル単位のtransaction開始・終了やledger操作をmigration SQLへ許してはならない。commitまたはrollback後、この設定を次のファイルへ引き継いではならない。
- Hostはファイル全体をSQLite parserで分離し、文ごとに構文と作用を制限しなければならない。上記の許可は単一のPRAGMA statementに対するものであり、複数statementをまとめて許可形と判定したり、ファイル内に許可PRAGMAが1つあるだけで残りのSQLを許可したりしてはならない。

### 読取り専用の schema introspection

migration SQLでは、次の4種に限って、PRAGMA statementおよび対応するtable-valued PRAGMA functionによる読取りを許可しなければならない。PRAGMA statement名には `pragma_` 接頭辞を付けない。

| PRAGMA statement名 | table-valued function名 | 読み取る情報 |
| --- | --- | --- |
| `table_info` | `pragma_table_info` | 指定tableまたはviewのcolumn定義。 |
| `foreign_key_list` | `pragma_foreign_key_list` | 指定tableの外部キー定義。 |
| `index_list` | `pragma_index_list` | 指定tableのindex一覧。 |
| `index_info` | `pragma_index_info` | 指定indexのcolumn定義。 |

- **PRAGMA statement形式:** SQLiteの読取り構文 `PRAGMA [main.]name(object)` または `PRAGMA [main.]name = object` を許可する（ここで `[main.]` は省略可能であることを示す記法であり、角括弧をSQLへ記述する意味ではない）。これら4種における `= object` は対象objectの指定であり、設定書込みではない。対象名にはSQLiteのidentifier/string quoting、大文字・小文字、およびコメント規則をそのまま適用する。末尾の `;` は省略してよい。対象objectはtable/view/indexの1つの名前である。引数を省略した形や存在しないobjectがSQLiteの通常の意味で空結果を返す場合も、読取り専用であることだけを理由に失敗させてはならない。
- **table-valued function形式:** `pragma_name(object)` または `pragma_name(object, 'main')` のように、objectと省略可能なschema指定を渡せる。`object` は任意のSQL式でよく、`pragma_foreign_key_list(source.name)` のような相関参照を許可しなければならない。SQLiteの通常の `SELECT` としてprojection、`WHERE`、`JOIN`、CTE、subquery等へ組み込める。省略可能なschemaは最後の引数である。SQLiteのeponymous virtual tableとしてhiddenな `arg` / `schema` columnを制約する等価な読取りも同じ制限に従わなければならない。`object` 省略で空結果となるnativeな読取りを、本Form独自の必須引数規則で拒否してはならない。SQL構文や引数がSQLite自体で不正な場合は通常の `migration_sql_error` とする。

例（非規範）:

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

- **対象schemaの厳格な限定:** introspectionの対象databaseは、参照先 `SQLiteDatabase` の `main` のみに限定しなければならない。schema省略時も、明示した `main`（ASCII大文字・小文字を区別しない）も同じ `main` を指す。`temp` またはattached databaseを対象とする指定・解決は拒否しなければならない。function名の修飾とfunction末尾のschema引数を混同してはならない。Hostはparseした構文と実行時に解決されるdatabase・objectを検査し、動的引数、schema省略、alias、view、CTE、subquery、およびtrigger経由であってもこの境界を維持しなければならない。objectを動的に指定できることは、Host管理migration ledgerの直接introspectionまたはその行の読取りを許可するものではない。
- **`main.sqlite_master` / `main.sqlite_schema`:** `main` の `sqlite_master` および `sqlite_schema` は同じschema catalogを読む名前として許可し、schema省略も同じ `main` への解決に限って許可する。catalogからの `SELECT` や通常の読取りqueryはtable/index/view/triggerの定義を参照してよい。schema一覧にHost ledgerの名前が現れること自体はledger行の読取りとは区別するが、catalogを読めることを根拠にledgerの直接introspection、行の読取り・書込み・改名・削除を許可してはならない。`sqlite_temp_master`、`sqlite_temp_schema`、および `temp`・attached schemaのcatalogはこの許可に含めてはならない。
- **catalog直接変更の禁止と正当DDLの許可:** migration SQLからschema catalogを直接 `INSERT` / `UPDATE` / `DELETE` すること、`writable_schema` 等で直接書込みを有効にすること、およびmetadata経由でschemaや設定を書き換えることは禁止し、Hostはparser/authorizerで拒否しなければならない。一方、認可された通常の `CREATE` / `ALTER` / `DROP` 等のDDLをSQLite engineが実行する際の内部catalog更新はそのDDLの一部であり、catalogへの全書込みを機械的に禁止して正当なDDLを拒否してはならない。Host ledgerを対象とするDDLは引き続き禁止しなければならない。
- **その他のPRAGMAとWorker Bindingとの分離:** 上記4種以外のPRAGMA statementおよび `pragma_*` table-valued functionは、読取りだけであっても禁止しなければならない（`foreign_keys` の読取り・代入、`defer_foreign_keys` の読取り、`table_xinfo`、`table_list`、schema/configuration変更等を含む）。通常のSQL式や組込みscalar functionを上記4種にないことだけを理由に禁止するものではない。いずれのmetadata読取りも、SQL副作用・ledger・transaction制約を弱めてはならない。また、この許可は本 `SQLiteMigrationApplication` の実行に限り、[SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) が定めるWorker Binding側のSQL制限を一切変更しない。

注（非規範）: SQLite側の構文およびschema catalogの一般的説明は [PRAGMA functions](https://www.sqlite.org/pragma.html#pragfunc) および [Schema Table](https://www.sqlite.org/schematab.html) を参照できる。許可範囲と保護境界の正本は本書である。

### 管理操作の概要

| 操作 | 成功時の意味 | 失敗・復旧 |
| --- | --- | --- |
| `create` | 2つのUIDを固定し、未適用ファイルを1ファイル1transactionで順に実行する。 | 参照・認可・履歴prefixをSQL実行前に検査。不明結果は元Operationとdatabase履歴を照合し、最初の未記録ファイルから継続する。 |
| `read` | 固定参照、検証済み `targetEntries`、`appliedEntries`、および `ready` を返す。 | 参照先またはdatabaseが一時利用不可なら最後の完全観測を保持し、`observedAt` を更新しない。 |
| `update` | 現在の2つのUIDと同一の `spec` のみを受理する。新generation・新Operationを必ず作り、参照と履歴を再照合・再調整する。 | UID変更は副作用前に `422 invalid_spec` で拒否。別の組合せには新しいApplication Resourceを作成する。 |
| `delete` | `SQLiteMigrationApplication` Resourceだけを削除する。 | 管理状態の不確実さを照合する。database、履歴、Migration Set、ファイルを削除せず、down migrationや連鎖削除を行わない。 |

### 応答喪失時の回復と並行制御 {#recovery}

- **同一 `SQLiteDatabase` 上の直列化:** 複数の `SQLiteMigrationApplication` が同一の `SQLiteDatabase` を参照する場合を含め、Hostは対象 `SQLiteDatabase` ごとにmigration実行を直列化し、毎回migration ledgerのprefix一致を確認しなければならない。別のmigration transactionがロックを保持しておりHostの有界なロック待機時間を超過した場合（または即時に直列化できない場合）、Hostはmigration ledgerを変更せずに当該Operationを `database_busy` で失敗させなければならない。
- **同一Application UID上の並行制御と削除保護:** 同一の `SQLiteMigrationApplication` UIDに対して非終端（nonterminal: `pending`、`running`、`reconciling`）の `CREATE`、`UPDATE`、または `DELETE` Operationが存在する間、Hostは別の新しい `PUT` および **`DELETE`** を副作用前に **`409 resource_busy`** で拒否しなければならない（`replayWindowSeconds` 内の同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。進行中の `CREATE` / `UPDATE` に対して `DELETE` を受理してはならず、実行中のSQL migration transactionが孤児化することを防がなければならない。
- **応答喪失と非冪等性:** migration適用は永続schemaおよびデータを変更する非冪等操作である。応答不明を新しいApplicationの作成や新しい `Idempotency-Key` による最初からのやり直しで解決してはならない。`replayWindowSeconds` 内は元の `Idempotency-Key` で元のOperationを特定し、期限後はResource GET、Operation GET、およびdatabaseの永続履歴を照合して、最初の未記録ファイルから収束させる。
- **Operation の `effect` と閉じた `error.code` 集合:** 効果が不明な間は `reconciling`（`effect: "unknown"`）を維持し、一部ファイルのみ適用済みの状態で失敗した場合は `failed`（`effect: "partial"`）を記録しなければならない。未完了または不明の状態を `ready: true` に偽装してはならない。副作用が生じていないと確実に確認できた場合のみ `effect: "none"` を用いる。

Operation受付前の入力・権限・参照・並行制御の失敗は、Host API v2のProblem Details（`400 invalid_request`、`403 forbidden`、`404 not_found`、`409 dependency_conflict`、`409 resource_busy`、`409 idempotency_conflict`、`422 invalid_spec`、`422 capability_required` 等）としてSQL実行前に拒否しなければならない。

受理後のOperationが終端失敗（`failed`）となる場合、本Formが返す `error.code` は次の閉じた集合に限らなければならない。

| `error.code` | 発生条件 |
| --- | --- |
| `artifact_invalid` | 参照先 `SQLiteMigrationSet` のmanifest、ファイルバイト列、digest、UTF-8/非BOM、またはサイズ制約の検証に失敗した場合。 |
| `migration_history_conflict` | databaseのmigration ledger破損、適用済みentryの内容変更・並べ替え・削除、または履歴prefix不一致が検出された場合。 |
| `migration_sql_error` | migration SQLの構文エラー、禁止されたSQL文・PRAGMA・作用、またはSQL実行失敗が生じた場合。 |
| `database_busy` | 対象 `SQLiteDatabase` 上で別のmigration実行または排他利用と競合し、有界なロック待機内で直列化できなかった場合（ledgerを変更せずに失敗）。 |
| `backend_unavailable` | 実行先databaseまたはHost内部基盤の障害、到達不能、タイムアウトにより操作を完了できない場合。 |

migration fileのbyte上限は [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) が定め、SQL実行とtransaction制約は本Formが所有する。[SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) のWorker向けSQL Bindingはmigrationの代替ではない。

## 6. 参照、所有、削除 {#ownership}

両参照の形は `{ "resourceUid": string }` である。UIDは不透明で空でなく、Hostは参照ごとに次のすべてを検査しなければならない。

- 参照先Resourceが同一Host・同一Spaceに属すること。
- 参照先ResourceのForm URLが §2 で定めるバージョン固定 `1.0.0` URL（または対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであってHostが双方の正規Form URLを明示的に実装するもの）と完全一致し、受理時のexact Form URLで固定されていること。
- 呼出者にその個別Resourceを読み取る・利用する権限があること。
- 参照先Resourceが削除中・削除済みでないこと（`SQLiteMigrationSet` については全ファイルのバイト列とdigestを検証できること）。

参照文字列の提示は権限を与えず、同一Spaceに存在することだけでも十分ではない。`SQLiteMigrationApplication` は `SQLiteDatabase` も `SQLiteMigrationSet` も所有しない。

- **参照先に対する対称な削除保護:** 削除が完了していない任意の `SQLiteMigrationApplication` Resource（操作の成功・失敗や実行中であるか否かを問わない）が、ある [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) またはある [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) を参照している間、Hostは **対象 `SQLiteDatabase` および対象 `SQLiteMigrationSet` のいずれに対する `DELETE` も** 副作用前に **`409 dependency_conflict`** で拒否しなければならず、何も削除してはならない。
- **Application 自身の削除:** `SQLiteMigrationApplication` に対する `DELETE` は、このApplication Resource管理記録のみを除去する。down migrationを実行してはならず、migration ledgerを消去・短縮・書換えしてはならず、参照先の `SQLiteDatabase` や `SQLiteMigrationSet` を削除または変更してはならない（連鎖削除禁止）。また、同一Application UID上で `CREATE` / `UPDATE` Operationが非終端の間は、§5 の規則に従い `DELETE` を副作用前に `409 resource_busy` で拒否しなければならない。databaseやMigration Setの削除は、参照するすべてのApplicationが削除された後に各Resourceへの別要求として行う。

## 7. Host API 操作と Interface {#interface}

本FormにWorker向けJavaScript Bindingやdata-plane関数は存在しない。すべての管理操作は [Host API v2](https://takoform.com/spec/host-api/v2/http) のResource APIを通じて行い、作成・更新・削除の結果は管理Operationで確認する。

```text
type ResourceRef = { resourceUid: string }
type Spec = {
  database: ResourceRef;     // https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/
  migrationSet: ResourceRef; // https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/
}
POST /resources { form: "https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/", space, name, spec: Spec }: Operation<Resource>
GET /resources/{resourceUid}: Resource
PUT /resources/{resourceUid} (expectedGeneration, idempotencyKey, spec: Spec): Operation<Resource>
DELETE /resources/{resourceUid} (expectedGeneration, idempotencyKey): Operation<Resource>
```

HTTP path、header名、Operationフィールド、HTTP status、およびProblem Detailsの完全な構文は [Host API v2](https://takoform.com/spec/host-api/v2/http) が定める。本Formは別のHTTP routeを追加しない。同一 `spec` の `PUT` も新しいgenerationとOperationを必ず生成し、両参照とdatabaseのmigration ledgerを再照合・再調整する。`DELETE` はApplication Resourceだけに作用し、schema、データ、およびledgerを巻き戻さない。

## 8. 未知フィールド、旧バージョンとの境界、拡張 {#compatibility}

`spec` は `database` と `migrationSet` のみ、各参照objectは `resourceUid` のみを持つ閉じた形である。未知フィールド、余分な `name` / `kind` / `apiVersion` / locator、`privateInputs` を拒否しなければならない。`observed` は未観測時の空object `{}`、または §4 で定める全5フィールド（および各entryの `path`・`sha256` のみ）を持つ閉じたobjectに限られ、Hostは余分な観測フィールドや不完全な配列を返してはならない。`output` は常に `{}` である。Host API Resource/Operation共通エンベロープの未知拡張は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。

本バージョン（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）は、旧バージョン `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.2.0/`、`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.3.0/`、および `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.4.0/` とは独立したバージョン固定Form URLである。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行ってはならない。

参照形式、履歴・ledgerの意味、許可SQL/PRAGMA/introspectionの境界、または削除の意味を変更する場合は、新しいForm URLを発行しなければならない。本仕様の公開は、いかなるHostまたはProviderによる対応・実装、容量、可用性、またはアプリケーション稼働も保証しない。
