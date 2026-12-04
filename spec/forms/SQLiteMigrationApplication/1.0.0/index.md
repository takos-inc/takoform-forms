---
title: SQLiteMigrationApplication 1.0.0
description: UIDで固定したSQLiteDatabaseへ順序付きのSQLiteMigrationSetを適用し、適用済み履歴を不変に保つEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/
hostApi: takoform.com/v1
---

# SQLiteMigrationApplication 1.0.0

このFormは、UIDで固定した [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) を、UIDで固定した [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) へ順序どおりに適用し、進行状況を永続的に記録する。database内の永続migration ledgerを基準として、適用済みmigrationの内容や順序の書換えをSQL実行前に拒否し、未適用分だけを1ファイル1transactionで実行する。`SQLiteMigrationApplication` Resourceを削除しても、databaseのschema、データ、およびmigration ledgerは巻き戻さない。

Resourceの作成・取得・更新・削除、認可、世代、管理Operation、失敗応答と再送規則は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。この仕様の公開は、特定HostやProviderによる対応・実装・稼働を示すものではない。

## 1. 目的、範囲、適合性 {#conformance}

`SQLiteMigrationApplication` Resourceは、指定した `SQLiteDatabase` と `SQLiteMigrationSet` の対応関係を記録し、databaseをそのSetが定める履歴の末尾まで前進させる。`SQLiteMigrationSet` の入力、manifest、URL取得の安全制限、およびバイト列の検証・永続保持は [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`）が所有する。対象database本体とWorker実行時のSQL Binding契約は [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`）が所有する。

対象databaseおよびMigration Setは、Hostが発行した不透明なResource UIDによって固定する。名前で検索したり、「最新」のResourceへ暗黙に付け替えたりしてはならない。

Canonical Form URLは `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/` である。末尾スラッシュまで含む完全な文字列一致を識別子とし、URLの正規化、リダイレクト、または別名による置換を行ってはならない。

本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（リポジトリ直下の `LICENSE`）の下で提供する。Hostが実行時に本仕様URLを取得する必要はない。

Hostは `create`、`read`（`?refresh=true` を含む）、`update`、`delete` の全管理操作および §5 に定めるSQL実行・履歴保護・PRAGMA/introspection制限のすべてを実装し、本書に定めるすべての規範要件に適合する場合に限り、`GET {root}/forms` の `FormSupport` に本Form（`form: "https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載してよい。`FormSupport` への掲載は技術的対応のみを示し、容量予約や個別Principalへの認可を意味しない。

本書において、「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容要件（MAY）を表す。本文中で「非規範」と明示した例（`例（非規範）:`）および注記（`注（非規範）:`）は参考情報であり、適合性判定の規範要件ではない。

## 2. 入力と既定値 {#input}

`spec` は次の2つの必須フィールドのみを持つ閉じたJSON objectでなければならない。既定値はなく、作成後に変更できない。

| フィールド | 型・制約 | 既定値 | 作成後 |
| --- | --- | --- | --- |
| `database` | `{ "resourceUid": Identifier }`。Takoform v1で定義する不透明で空でない `Identifier`。参照先ResourceのForm URLは [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) の `https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`（または `SQLiteDatabase/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであって、Hostが双方の正規Form URLを明示的に実装するもの。受理時はそのexact Form URLを封入・固定し暗黙昇格しない）と完全一致しなければならない。本参照は対象databaseのschema・データ・migration ledgerを変更するため、Principalに読取・参照権限に加えて対象databaseへの変更権限を要求する。 | なし（必須）。 | 不変。 |
| `migrationSet` | `{ "resourceUid": Identifier }`。Takoform v1で定義する不透明で空でない `Identifier`。参照先ResourceのForm URLは [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) の `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`（または `SQLiteMigrationSet/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであって、Hostが双方の正規Form URLを明示的に実装するもの。受理時はそのexact Form URLを封入・固定し暗黙昇格しない）と完全一致しなければならない。本参照は読取専用であり、対象 `SQLiteMigrationSet` を変更しない。 | なし（必須）。 | 不変。 |

UIDは大文字・小文字を区別する不透明な文字列であり、内容を解釈し直したり、名前・path・slug・digestで置き換えたりしてはならない。各参照objectは `resourceUid` のみを持たなければならない。余分なメンバー・未知フィールド・型違反・不変メンバーの変更は `422 invalid-spec`（Coreエンベロープの構文・型違反やHTTP/JSONリクエスト構文違反は `400 invalid-request`）で拒否しなければならない。別のdatabaseまたは別のMigration Setへの差替えを更新として受け付けてはならず、新しい組合せには別の `SQLiteMigrationApplication` Resourceを作成しなければならない。

Core API要求JSON（`spec` を含む）において、Clientは同一JSON object内に重複キーを送ってはならない。Hostは重複キーを `400 invalid-request` で拒否するか、最後にデコードされた値を採用してよく、検証・認可・実行・冪等性判定のすべてはその単一のパース済みobjectを消費しなければならない（[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#13-json-and-framing)）。no-op `PUT` 判定における正規化後 `spec`（`confirmed.spec` との比較）では、`database.resourceUid` と `migrationSet.resourceUid` の双方が作成時と完全一致するとき等価と判定する。

例（非規範）:

```json
{
  "database": { "resourceUid": "res-db-7N4wQ0Jm" },
  "migrationSet": { "resourceUid": "res-set-2kL9sD1p" }
}
```

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET {root}/forms` の `FormSupport` において本Formの `privateInputs` を `false` として広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` が `true` であるHostであっても同様）。

クライアントは作成・更新要求から `privateInputs` フィールドを省略しなければならない（[Takoform v1 Core Protocol の privateInputs](https://takoform.com/spec/v1/http#8-private-inputs)）。要求に `privateInputs` が存在する場合、Hostは副作用を起こす前に拒否しなければならない。`privateInputs` がJSON objectでない場合やその値に文字列以外を含む場合は `400 invalid-request`、形式上妥当な `privateInputs`（空object `{}` を含む）の存在は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に生じた場合、Hostは [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、非公開対象の存在を漏らさない任意の該当 `4xx` Problemを返してよい。

Migration SQL、配布ファイル、および認証情報を秘密入力として受け付けてはならない。SQLおよび操作文書は公開入力として扱う。Hostが配布物へアクセスする際も呼出者の認証情報を転送してはならない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および2つの参照先とdatabase履歴をすべて確認する前は、`confirmed: null`、`observed: {}`、`output: {}`、`observedAt: null` でなければならない。初回の作成（または失敗からの回復 `update`）が成功して確定すると、`confirmed` に `{ generation, spec }`（`confirmed.generation`、`confirmed.spec`）が記録される。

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

`appliedEntries` および `targetEntries` の各要素は `path`（`1..1024` UTF-8 byteの相対POSIX path）と `sha256`（接頭辞なし小文字16進64桁）の2フィールドのみを持ち、未知フィールドを含めてはならない。`ready: true` の判定において、件数だけの一致やprefix一致だけでは不十分である。参照先またはdatabase履歴を確認できないときは部分観測を合成してはならず、最後に確定した完全観測とその `observedAt` を保持しなければならない（初回観測前であれば `observed: {}` および `observedAt: null` を維持する）。`GET {root}/resources/{uid}?refresh=true` は対象 `SQLiteDatabase` のmigration ledgerと参照先 `SQLiteMigrationSet` を変更せずに読み取り、Operationを作成せず、`generation`・`confirmed`・`phase` を変えずに最新の `observed` を返す。参照先またはdatabaseが到達不能な場合、`?refresh=true` は古いキャッシュを返さず `observed`・`output`・`observedAt` を上書きせずに `503 temporarily-unavailable` を返さなければならない。

`output` は常に `{}` でなければならない。`ready: true` はmigration履歴が目標Setと一致したことのみを示し、アプリケーションの稼働や外部到達性を保証しない。

## 5. 操作と失敗 {#lifecycle}

HostはResourceの `create`、`read`（`?refresh=true` を含む）、`update`、`delete` を実装しなければならない。`PUT` および `DELETE` は `Idempotency-Key` と `Expected-Generation` を必須とする（欠落・不正形式は `400 invalid-request`、現在世代との不一致は `412 generation-mismatch`）。`create`（および `update`）受付前に、Hostは [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#56-references) に従い、両UIDが同一Host・同一Principal名前空間（同一Host上の同一Principalが所有・参照可能なResource）に存在し読取・参照可能であること（不在・削除済み・権限なしは `422 reference-not-found`）、対象 `SQLiteDatabase` に対する変更権限があること（読取・参照可能だが変更権限不足は `403 forbidden`）、参照先Form URLが §2 の期待値と完全一致し循環を生じないこと（違反は `422 invalid-spec`）、および両Resourceが確定済み（`confirmed !== null`）かつ削除中（`phase: "deleting"`）でないこと（未確定・削除中・未検証は `409 dependency-conflict`、Formロック中は `409 resource-busy`）を検査しなければならない。UID参照文字列の提示だけで利用権限は得られない。Hostは参照先ResourceをUIDに固定し、以後名前で再解決してはならない。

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
| `create` | 2つのUIDを固定し、未適用ファイルを1ファイル1transactionで順に実行する。初回成功時に `confirmed`（`confirmed.generation`、`confirmed.spec`）と `phase: "idle"`・`lastError: null` を確定する。 | 参照・認可・履歴prefixをSQL実行前に検査。失敗時は `confirmed: null`・`phase: "error"`・`Resource.lastError` を記録する。不明結果は元Operationとdatabase履歴を照合し、最初の未記録ファイルから継続する。 |
| `read` / `?refresh=true` | `GET {root}/resources/{uid}` は固定参照、検証済み `targetEntries`、`appliedEntries`、および `ready` を返す。`?refresh=true` は実行先の最新状態を変更・migration実行なしで読み取り、Operationを作らず `observed` と `observedAt` を更新する。 | `?refresh=true` で参照先またはdatabaseが到達不能なら `observed`/`observedAt` を上書きせず `503 temporarily-unavailable` を返す。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）、不正な `refresh` 値は `400 invalid-request`。 |
| `update` | `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、現在の2つのUIDと同一の `spec` のみを受理する。`FormSupport.update: true`・`phase: "idle"`・`confirmed !== null`・同一正規化 `spec`・`privateInputs` 省略・`force` が `true` でない場合は安全no-opとして新 `generation`・新Operationを作らず `204 No Content` を返す（`Idempotency-Key` 再送も `204`）。明示的な再照合・再調整は `force: true` を指定し、`phase: "error"` または `confirmed: null` からの回復は最新 `Expected-Generation` で `PUT` して新 `generation`・新Operationを作る。 | UID変更は副作用前に `422 invalid-spec` で拒否。別の組合せには新しいApplication Resourceを作成する。 |
| `delete` | `Idempotency-Key` と `Expected-Generation` を必須とし（本文不可）、`SQLiteMigrationApplication` Resourceだけを削除し成功時に `name` を解放する。 | 管理状態の不確実さを照合する。database、履歴、Migration Set、ファイルを削除せず、down migrationや連鎖削除を行わない。 |

### 応答喪失時の回復と並行制御 {#recovery}

- **同一 `SQLiteDatabase` 上の直列化:** 複数の `SQLiteMigrationApplication` が同一の `SQLiteDatabase` を参照する場合を含め、Hostは対象 `SQLiteDatabase` ごとにmigration実行を直列化し、毎回migration ledgerのprefix一致を確認しなければならない。別のmigration transactionがロックを保持しておりHostの有界なロック待機時間を超過した場合（または即時に直列化できない場合）、Hostはmigration ledgerを変更せずに当該Operationを `status: "failed"`（`error.code: "database_busy"`）で失敗させなければならない。
- **同一Application UID上の並行制御と削除保護:** 同一の `SQLiteMigrationApplication` UIDに対して非終端（`status: "pending"`、`reconciling` の真偽を問わない）の `create`、`update`、または `delete` Operationが存在する間、Hostは別の新しい `PUT`、**`DELETE`**、および `GET ?refresh=true` を副作用前に **`409 resource-busy`**（`operationId` 付き）で拒否しなければならない（`GET /.well-known/takoform` で広告される `Discovery.limits.replayWindowSeconds` 内の同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。進行中の `create` / `update` に対して `DELETE` を受理してはならず、実行中のSQL migration transactionが孤児化することを防がなければならない。
- **応答喪失と非冪等性:** migration適用は永続schemaおよびデータを変更する非冪等操作である。応答不明を新しいApplicationの作成や新しい `Idempotency-Key` による最初からのやり直しで解決してはならない。[Takoform v1 Core Protocol の冪等性](https://takoform.com/spec/v1/http#7-idempotency) に従い、`Discovery.limits.replayWindowSeconds` 内は元の `Idempotency-Key` で現在の結果（元のOperation、または安全no-op `PUT` であれば `204`）を特定し、期限後は `GET {root}/resources/{uid}`、`GET {root}/operations` / `GET {root}/operations/{id}`、およびdatabaseの永続履歴を照合して、最初の未記録ファイルから収束させる。
- **Operation の3状態、`effect`、および `Resource.lastError`:** Operationの `status` は `"pending" | "succeeded" | "failed"` の3状態であり、boolean の `reconciling` と組み合わせて表現する。効果が不明な間は `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` を維持し、一部ファイルのみ適用済みの状態で失敗した場合は `status: "failed"`（`effect: "partial"`）を記録しなければならない。未完了または不明の状態を `ready: true` に偽装してはならない。副作用が生じていないと確実に確認できた場合のみ `effect: "none"` を用いる。終端失敗により `phase: "error"` となったResourceは `Resource.lastError` を保持し（Operation保持期限の経過後も `phase: "error"` の間維持、`phase: "idle"` 遷移時に `null`）、回復または後始末は最新 `generation` を `Expected-Generation` に指定した `PUT` または `DELETE` で行う。

Operation受付前の入力・権限・参照・並行制御の失敗は、[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#10-errors) のRFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）としてSQL実行前に拒否しなければならない。複数の独立したクライアント前提条件違反が同時に生じた場合、Hostは [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、非公開対象の存在を漏らさない任意の該当 `4xx` Problemを返してよい。

受理後のOperationが終端失敗（`status: "failed"`）となる場合、本Formが返すForm固有の `error.code`（`snake_case`）は次の閉じた集合に限らなければならない。

| `error.code` | 発生条件 |
| --- | --- |
| `artifact_invalid` | 参照先 `SQLiteMigrationSet` のmanifest、ファイルバイト列、digest、UTF-8/非BOM、またはサイズ制約の検証に失敗した場合。 |
| `migration_history_conflict` | databaseのmigration ledger破損、適用済みentryの内容変更・並べ替え・削除、または履歴prefix不一致が検出された場合。 |
| `migration_sql_error` | migration SQLの構文エラー、禁止されたSQL文・PRAGMA・作用、またはSQL実行失敗が生じた場合。 |
| `database_busy` | 対象 `SQLiteDatabase` 上で別のmigration実行または排他利用と競合し、有界なロック待機内で直列化できなかった場合（ledgerを変更せずに失敗）。 |
| `backend_unavailable` | 実行先databaseまたはHost内部基盤の障害、到達不能、タイムアウトにより操作を完了できない場合。 |

migration fileのbyte上限は [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) が定め、SQL実行とtransaction制約は本Formが所有する。[SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) のWorker向けSQL Bindingはmigrationの代替ではない。

## 6. 参照、所有、削除 {#ownership}

両参照の形は `{ "resourceUid": Identifier }` である。UIDは不透明で空でなく、Hostは参照ごとに [Takoform v1 Core Protocol §5.6](https://takoform.com/spec/v1/http#56-references) に従い次のすべてを検査しなければならない。

- 参照先Resourceが同一Host・同一Principal名前空間（同一Host上の同一Principalが所有・参照可能なResource）に属し、呼出者に読取・参照権限があること（不在・削除済み・読取または参照権限なしは `422 reference-not-found`）。
- 対象 `SQLiteDatabase` に対して呼出者に変更権限（schema・データ・migration ledgerの変更権限）があること（読取・参照可能だが変更権限が不足する場合は `403 forbidden`）。`SQLiteMigrationSet` への参照は読取専用である。
- 参照先ResourceのForm URLが §2 で定めるバージョン固定 `1.0.0` URL（または対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URLであってHostが双方の正規Form URLを明示的に実装するもの）と完全一致し、受理時のexact Form URLで固定されていること、および参照グラフに循環を生じないこと（違反は `422 invalid-spec`）。
- 参照先Resourceが確定済み（`confirmed !== null`）かつ削除中（`phase: "deleting"`）でないこと（`SQLiteMigrationSet` については全ファイルのバイト列とdigestを検証済みであること。違反は `409 dependency-conflict`、Formロック中は `409 resource-busy`）。

参照文字列の提示は権限を与えず、同一Principal名前空間に存在することだけでも十分ではない。`SQLiteMigrationApplication` は `SQLiteDatabase` も `SQLiteMigrationSet` も所有しない。

- **参照先に対する対称な削除保護:** 生きた `SQLiteMigrationApplication` Resource（操作の成功・失敗や実行中であるか否かを問わず、Takoform v1 Core Protocol §5.6 の生きた参照集合を通じて参照する未削除のResource）が、ある [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) またはある [SQLiteMigrationSet 1.0.0](../../SQLiteMigrationSet/1.0.0/) を参照している間、Hostは **対象 `SQLiteDatabase` および対象 `SQLiteMigrationSet` のいずれに対する `DELETE` も** 副作用前に **`409 dependency-conflict`** で拒否しなければならず、何も削除してはならない。
- **Application 自身の削除:** `SQLiteMigrationApplication` に対する `DELETE` は、このApplication Resource管理記録のみを除去する。down migrationを実行してはならず、migration ledgerを消去・短縮・書換えしてはならず、参照先の `SQLiteDatabase` や `SQLiteMigrationSet` を削除または変更してはならない（連鎖削除禁止）。また、同一Application UID上で `create` / `update` Operationが非終端（`status: "pending"`）の間は、§5 の規則に従い `DELETE` を副作用前に `409 resource-busy` で拒否しなければならない。databaseやMigration Setの削除は、参照するすべてのApplicationが削除された後に各Resourceへの別要求として行う。

### データアクセスと退出猶予（Exit Grace）

本Formは対象 `SQLiteDatabase` 上の適用済みmigration履歴（ledger）および参照関係の管理記録以外に独立した利用者データを所有しない（database本体のデータ読出し・エクスポートは参照先 `SQLiteDatabase` の契約に従う）。Settlement Profile有効Hostの退出猶予期間中（`Resource.settlement.exitDeadline` まで）も、`PUT {root}/resources/{uid}` を要求されることなく、かつ `output` へ秘密情報を露出することなく、`GET {root}/resources/{uid}`（`?refresh=true` による `appliedEntries`・`targetEntries`・`ready` の確認を含む）、`POST {root}/resources/{uid}/billing`、および無償 `DELETE {root}/resources/{uid}` が引き続き利用可能でなければならない。

## 7. Takoform v1 操作と Interface {#interface}

本FormにWorker向けJavaScript Bindingやdata-plane関数は存在しない（`FormSupport.interfaces: []`）。すべての管理操作は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) のResource APIを通じて行い、作成・更新・削除の結果は管理Operation（または安全no-op `PUT` の `204 No Content`）で確認する。

```text
type ResourceRef = { resourceUid: Identifier }
type Spec = {
  database: ResourceRef;     // https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/
  migrationSet: ResourceRef; // https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/
}
POST {root}/resources (Idempotency-Key) { form: "https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/", name, spec: Spec }: Operation
GET {root}/resources/{uid}[?refresh=true]: Resource
PUT {root}/resources/{uid} (Expected-Generation, Idempotency-Key) { spec: Spec, force?: boolean }: 204 No Content | Operation
DELETE {root}/resources/{uid} (Expected-Generation, Idempotency-Key): Operation
```

HTTP path、header名、Operationフィールド、HTTP status、およびRFC 9457 Problem Detailsの完全な構文は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) が定める。本Formは別のHTTP routeを追加しない。`phase: "idle"` かつ `confirmed !== null` での同一 `spec` の `PUT` は `force: true` を付けない限り安全no-op（`204 No Content`）となり、`force: true` 指定時または `phase: "error"` / `confirmed: null` からの回復時に新しい `generation` とOperationを生成して両参照とdatabaseのmigration ledgerを再照合・再調整する。`DELETE` はApplication Resourceだけに作用し、schema、データ、およびledgerを巻き戻さない。

## 8. 未知フィールド、旧バージョンとの境界、拡張 {#compatibility}

`spec` は `database` と `migrationSet` のみ、各参照objectは `resourceUid` のみを持つ閉じた形である。未知フィールド、余分な `name` / `kind` / `apiVersion` / locator、`privateInputs` を拒否しなければならない。`observed` は未観測時の空object `{}`、または §4 で定める全5フィールド（および各entryの `path`・`sha256` のみ）を持つ閉じたobjectに限られ、Hostは余分な観測フィールドや不完全な配列を返してはならない。`output` は常に `{}` である。Takoform v1のResource/Operation共通エンベロープおよび `extensions` は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。

本バージョン（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）は、旧バージョン `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.2.0/`、`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.3.0/`、および `https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.4.0/` とは独立したバージョン固定Form URLである。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行ってはならない。

参照形式、履歴・ledgerの意味、許可SQL/PRAGMA/introspectionの境界、または削除の意味を変更する場合は、新しいForm URLを発行しなければならない。本仕様の公開は、いかなるHostまたはProviderによる対応・実装、容量、可用性、またはアプリケーション稼働も保証しない。
