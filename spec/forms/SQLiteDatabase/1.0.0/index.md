---
title: SQLiteDatabase 1.0.0
description: 直列化可能なtransactionと有界なportable SQL値モデルを備える組込みSQLite databaseのEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/
hostApi: forms.takoform.com/v2
---

# SQLiteDatabase 1.0.0

このFormは、SQLiteに従う一つの永続的な組込みdatabaseを表す。SQL値の表現、transaction、Workerから実行できるSQLの範囲はどのHostでも同一であり、製品固有の実行方式を切り替える設定を持たない。schema変更の履歴と適用は [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`、migration適用を担うForm）が所有する。この仕様は [Takoform Host API v2](https://takoform.com/spec/host-api/v2/http) 用の契約であり、公開だけで特定HostやProviderの対応・実装を示すものではない。

Resourceの作成・取得・更新・削除と管理OperationのHTTP形式は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。SQL実行はWorker Bindingから行う直接の非同期呼出しであり、Host APIの管理OperationやHTTP endpointではない。SQLと結果の制約は本書がすべて定める。

## 1. 目的と範囲 {#conformance}

`SQLiteDatabase` は一つの永続SQLite databaseとその内部migration ledgerを表す。Workerからは `execute`、副作用を残さない `query`、直列化可能な `transaction` を呼び出せる。これらのWorker関数でschemaを変更したり、システムテーブルやmigration ledgerへアクセス・改変したり、別のdatabaseへ接続したりすることはできない。schema変更は [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）が管理する。

Canonical Form URLは `https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/` である。末尾スラッシュを含む完全な文字列一致を用い、URL正規化、リダイレクト、別名による置換を行ってはならない。

本仕様の「〜しなければならない」「〜してはならない」は適合性判定の規範要件であり、「例（非規範）」または「注記（非規範）」と明示した記述・サンプル JSON は参考情報である。

## 2. 入力と既定値 {#input}

`spec` は空のJSON object `{}` のみを受け付ける。

例（非規範）:

```json
{}
```

設定フィールド、Form由来の既定値、作成後に変更できるフィールド、engine・schema・transactionの意味を切り替える入力、およびHost個別設定はいずれも存在しない。`null`、配列、プリミティブ、または未知のフィールドを含むobjectは副作用前に `422 invalid_spec`（HTTP/JSONリクエスト構文違反は `400 invalid_request`）で拒否する。

HostがOfferingを提供する場合も、それはHost API v2共通の選択であり `spec` の一部ではない。同一 `spec` の比較では `{}` のみを有効とする。

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET /support` において本Formの `privateInputs` を `false` として広告しなければならない。

クライアントは要求から `privateInputs` フィールドを省略しなければならない。`privateInputs` が存在する場合、Hostは副作用前にまず構文・型を検証し（HTTP/JSONエンベロープ違反やobject以外の値は `400 invalid_request`、非文字列値など入力値型違反は `422 invalid_spec`）、形式妥当な `privateInputs`（空object `{}` を含む）の存在を `422 capability_required` で拒否しなければならない。

認証情報や暗号鍵を本Formの秘密入力として受け取らない。SQLパラメータは通常の操作入力であり、秘密情報の安全な保管経路ではない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および初回の確定観測前は `observed: {}`、`output: {}`、`observedAt: null` である。

確定観測後の `observed` は `{"databaseExists": boolean}` のみを持つ閉じたobjectであり、未知のフィールドを追加してはならない。

例（非規範）:

```json
{
  "databaseExists": true
}
```

`databaseExists: false` は権威ある確認による不在を表す。一時的な障害やタイムアウト等により外部状態を確認できない場合は `databaseExists: false` を捏造せず、最後に確実に観測した `observed` と `observedAt` を保持する（初回観測前であれば `observed: {}`、`observedAt: null` を維持する）。

`output` は常に `{}` である。本Formは利用可能状態を定義しない。databaseの作成完了はqueryの成功、特定のschema version、アプリケーション稼働を保証しない。

## 5. 操作、失敗、応答喪失時の回復 {#lifecycle}

HostはResourceの `create`、`read`、`update`、`delete` を実装する。HTTP受付、Problem Details、Operation状態遷移は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。

- **作成 (`create`):** 空のdatabaseと空のmigration ledgerを一つ作成する。既存のdatabaseを初期化・上書き・別Resourceとして引き継いではならない。結果不明のまま新しいUIDで盲目的に作り直してはならない。
- **取得 (`read`):** 管理記録と最後に確定した `observed` 状態を返す。Resource GETおよびOperation GETは観測のみを行い、実行・修復を始めない。外部状態を確認できない場合は不在と断定しない。
- **更新 (`update`):** 空object `{}` と異なる `spec` による更新は副作用前に `422 invalid_spec` で拒否する。同一の空 `spec`（`{}`）による `PUT` はHost API v2に従い新generation・新Operationとして受理し、既存のdatabaseの実在と管理対応を再確認する。`update` は既存databaseの検証操作であり、databaseの不在が権威ある形で確認された場合にデータ喪失を隠蔽して新しい空のdatabaseを暗黙に再作成・初期化してはならない。権威ある不在を確認した場合は `observed` に `{"databaseExists": false}` を記録し、Operationを `failed`（`effect: "none"`、`error.code: "backend_unavailable"`）で終了する。
- **削除 (`delete`):** database全体（schema、migration ledger、全行、全BLOB）を削除する。未削除の参照元Resourceがある場合は副作用前に `409 dependency_conflict` で拒否する（詳細は §6）。既知の部分削除は保存した進捗から再開し、対象の不在を権威ある形で確認できれば削除を完了できる。

### 応答喪失時の回復と並行制御 {#recovery}

作成・更新・削除の応答を失った場合の再送は [Host API v2の再試行と保持](https://takoform.com/spec/host-api/v2/http#retry) に従う。`replayWindowSeconds` 内の同一要求・同一 `Idempotency-Key` の再送は元のOperationを返す。保持期限後はResource GETおよびOperation GETで状態を照合し、結果不明のまま盲目的に再送してはならない。

Hostは元の実行先と識別子を永続化し、再起動後もバックグラウンドで結果の照合を試みる。結果を安全に判定できない間は `effect: "unknown"` のまま `reconciling` を維持し、後続の照合または運用者による確定を待つ。非終端のOperationが存在する間、同じResourceへの新しい `PUT` / `DELETE` は副作用前に `409 resource_busy` で拒否しなければならない。

元Operationが `failed` で終了した後は、最新generationを指定した新しい `PUT` / `DELETE` で同じUIDの状態を収束させる。既知の部分失敗または孤児状態は同一UIDの管理記録に残し、後続の操作で収束・後始末できなければならない。

### Operation の `effect` と閉じた `error.code` 集合

管理Operationの失敗または照合中における `effect` は次の規則に従う。

- `none`: 外部バックエンドに副作用が生じていないと確実に確認できた場合のみ使用する。応答待ち時間超過や再起動だけを理由に `none` としてはならない。
- `partial`: databaseの作成途中や部分的な削除残存など、部分的な副作用が残存していると確定した場合に使用する。
- `unknown`: 外部副作用の有無を確定できない場合に使用する。

本Formの管理Operationが失敗時に返す `error.code` は次の閉じた集合に限る。

| `error.code` | 意味 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元Resourceが残存していることが確定した場合。 |
| `backend_unavailable` | 外部databaseバックエンドの障害、到達不能、タイムアウト、または `update` 時の権威あるdatabase不在確認。 |
| `cleanup_failed` | 削除または失敗後の後始末において、databaseの除去を完了できなかった場合。 |

HTTP受付時の同期拒否コード（`400 invalid_request`、`409 dependency_conflict`、`409 resource_busy`、`422 invalid_spec`、`422 capability_required` 等）はHost API v2のProblem Detailsに従う。

Worker Binding呼出しはHost管理Operationではないため、管理Operation履歴や `Idempotency-Key` から再実行安全性を得られない。`execute` や `transaction` のPromise拒否やWorker切断時はSQL効果の有無が未確定になり得るため、非冪等SQLの再実行可否はアプリケーション側が判断する。

## 6. 参照、所有、削除 {#ownership}

Database Resourceは自身のdatabase、schema、migration ledger、全行および全BLOBを所有する。

参照元Resource（[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `sqliteBindings`、および [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）など）は、同一Host・同一Space上で `{"resourceUid": "..."}` と本Formの正確なForm URL一致によってこのResourceを参照できる。名前による対象推測や別Host/Spaceの参照を行ってはならない。参照自体は呼出者やWorkerに新しいHost認可を与えず、Hostは参照元Resourceの作成および実行時に権限を検証する。

未削除の任意のResource（未選択・非稼働の `WorkerVersion` の `sqliteBindings` および未削除の `SQLiteMigrationApplication` を含む）がこの `SQLiteDatabase` を参照している間、Hostは `DELETE` を副作用前に **`409 dependency_conflict`** で拒否し、何も削除してはならない。参照元を暗黙に連鎖削除・強制削除してはならない。

すべての参照元が明示的に削除された後の `DELETE` はUIDと実行先識別子を照合し、database全体を削除する。なお、`SQLiteMigrationApplication` Resourceを削除しても、databaseに適用済みのschemaやmigration ledgerは巻き戻らない。

## 7. Worker Binding 契約 {#interface}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `sqliteBindings` からこのResourceをUIDで参照すると、Worker内の `env[NAME]`（`NAME` は宣言されたJavaScript識別子）に次の非同期Bindingオブジェクトが渡される。本契約は本Formが直接所有し、独立したInterfaceバージョンやデータ操作用のHost HTTP endpointを持たない。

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

例（非規範）:

```js
const result = await env.DB.query(
  "SELECT id, payload FROM item WHERE id = ?1",
  [7],
);
```

### メソッド一覧

| 関数 | 入力 | Promiseが解決する値 | 拒否時の `Error.name` | 再実行・transaction |
| --- | --- | --- | --- | --- |
| `execute(sql, params?)` | `sql`: 文字列、`params`?: 値配列 | `{ rows: Row[]; rowsWritten: number }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | 非冪等。1 statementを実行し全結果・全制限を検査後にcommit。失敗時はrollback。 |
| `query(sql, params?)` | `sql`: 文字列、`params`?: 値配列 | `{ rows: Row[]; rowsWritten: 0 }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | rollback-only transactionで実行。書込み文であっても必ずrollbackし副作用を残さない。 |
| `transaction(statements)` | 1〜100件の `Statement` 配列 | `{ results: { rows: Row[]; rowsWritten: number }[] }` | `sql_error`, `numeric_out_of_range`, `busy`, `backend_unavailable` | 非冪等。全statementを一つのserializable transactionで順に実行し、全結果・全制限を検査後に確定。失敗時は全体をrollbackし部分結果を返さない。 |

### SQL値モデル (`EdgeSqlValue`) と数値正規化

- `EdgeSqlValue` は `null`、有限binary64 `number`（絶対値 `9,007,199,254,740,991` 以下）、UTF-8文字列、または `{"encoding": "base64", "data": "..."}` のみである。
- `boolean`、`bigint`、`undefined`、`Uint8Array` / `ArrayBuffer`、その他のobjectやtag付きobjectは入力・出力ともに許可しない。BLOB値はJavaScript BindingでもBase64 objectのまま渡し、`ArrayBuffer` やStreamへ変換しない。
- `-0` は入力・出力ともに `0`（`+0`）へ正規化する。
- SQLiteの `INTEGER` と `REAL` の保存形式の差は返却型で区別せず `number` として返す。Hostは範囲外の値を丸めたり、文字列化・tag化・暗黙変換してはならない。DB結果に絶対値が `9,007,199,254,740,991` を超える数値（64-bit整数および実数）または非有限実数（`NaN`、`±Infinity`）が含まれる場合は `numeric_out_of_range` で拒否し、transaction全体をrollbackする。
- Base64文字列はRFC 4648 section 4の標準アルファベット・padding付き・改行なし形式のみを受け付ける。

### プレースホルダ、結果列名、`rowsWritten`

- **位置プレースホルダのみ:** 位置プレースホルダ（`?` または `?1`..`?N`）のみを受け付ける。省略した `params` は空配列 `[]` として扱う。`?1` は `params[0]`、`?N` は `params[N - 1]` を指す。同一文内で無番号 `?` と番号付き `?N` を混在させる曖昧な形式、および名前付きプレースホルダ（`:name`、`@name`、`$name`）は禁止し `sql_error` とする。SQL文が要求するパラメータ数（または `?1`..`?N` の欠番を含む束縛範囲）と `params.length` が一致しない場合は `sql_error` で拒否し、不足パラメータを暗黙に `NULL` として束縛してはならない。
- **重複列名の禁止:** 結果セットに同一の列名（大文字・小文字を含め完全一致する文字列）が2つ以上含まれる場合、`Record<string, EdgeSqlValue>` への投影による暗黙のデータ欠落を防ぐため、必ず `sql_error` で拒否しtransaction全体をrollbackする（利用者は `AS` 句で一意な列名を付与する）。
- **`rowsWritten` の定義:** `execute` および `transaction` の各結果における `rowsWritten` は、そのstatementが直接変更（`INSERT` / `UPDATE` / `DELETE`）した行数（SQLiteの直接変更行数）を表す0以上の整数である。`RETURNING` 句を伴う変更文では `rows` に返却行を含めるとともに、`rowsWritten` に直接変更行数を報告する。`TRIGGER` の発火や外部キーの `CASCADE` による間接的な変更行数は `rowsWritten` に含めない。`query` は常にrollback-onlyで実行するため、`rowsWritten` は常に `0` である。

### 単一文の制約と禁止操作（parser + authorizer 強制）

各SQL文字列はちょうど1つのSQL文のみを含み、後続には空白とcommentのみを許す。空文字列、空白・commentのみ、または複数statementは `sql_error` で拒否する。

次の文および作用は `execute`、`query`、`transaction` のすべてで禁止し `sql_error` とする。

- transaction制御文: `BEGIN`、`COMMIT`、`END`、`ROLLBACK`、`SAVEPOINT`、`RELEASE`
- schemaを変更する文: `CREATE`、`ALTER`、`DROP`（一時schema、table、index、view、triggerを含む）
- database管理・拡張機能: `ATTACH`、`DETACH`、`VACUUM`、`PRAGMA`、`REINDEX`、`load_extension`
- システムカタログおよび内部台帳への参照・変更: `sqlite_master`、`sqlite_schema`、`sqlite_temp_master`、`sqlite_temp_schema`、およびHostが管理するmigration ledgerテーブル

HostはSQLiteのparserおよびauthorizer等の構文・実作用検査機構によってこれらを禁止しなければならない。SQL本文に対する単純な単語・部分文字列検索で判定してはならない。文字列リテラル、comment、通常識別子、または許可された文から呼び出される既存triggerの本文に禁止語が含まれることだけを理由に、実際には禁止作用を持たないSQLを拒否してはならない。

### 入出力の上限

すべての制限は確定前に検査し、返却形式全体を含めて適用する。

- **入力上限（SQL実行前に検証）:**
  - `sql`: 最大100,000 UTF-8 byte（空・空白のみは `sql_error`、100,000 UTF-8 byte超過は `TypeError`）
  - `params`: 最大100要素
  - `statements`: 1〜100件
  - 入力文字列値: 最大1,000,000 UTF-8 byte
  - 入力BLOB値: 復号後最大1,000,000 byte
- **出力上限（commit前に全結果を検証、超過時は `sql_error` で全体rollback）:**
  - 1 statementの結果行数: 最大10,000 rows
  - 1 rowの列数: 最大100 columns
  - 列名: 最大128 UTF-8 byte
  - 出力文字列値: 最大1,000,000 UTF-8 byte
  - 出力BLOB値: 復号後最大1,000,000 byte
  - 1 rowのRFC 8785 canonical JSON表現: 最大2,000,000 UTF-8 byte
  - 1呼出しの全出力（返却形式全体を含む）: 最大8,388,608 UTF-8 byte

### エラー境界の完全対応

すべての失敗はPromise rejectionで通知し、SQL実行前のJavaScript引数・形状検証エラー（`TypeError`）とSQL/DB実行エラー（名前付き `Error`）を1対1で分離する。`Error.message` の文面は固定しない。

**`TypeError` で拒否する条件（SQL実行前のJavaScript引数・値形状の不正）:**

- `sql` が `string` でない、孤立サロゲートを含む、または100,000 UTF-8 byte超過。
- `params` が `undefined` 以外で配列でない、または100要素超過。
- `statements` が配列でない、空配列 `[]`、または100件超過。
- `Statement` 要素がplain objectでない、`sql` 欠落、または `sql`・`params` 以外の未知キーを含む。
- 関数の余分な位置引数。
- `params` 内の要素が `EdgeSqlValue` に適合しない（`undefined`、`boolean`、`bigint`、`Uint8Array` / `ArrayBuffer`、関数、Symbol、不正なobject）。
- 入力 `number` が非有限（`NaN`、`±Infinity`）または `|n| > 9,007,199,254,740,991`。
- 入力文字列が孤立サロゲートを含む、または1,000,000 UTF-8 byte超過。
- 入力BLOB objectが `encoding`・`data` の2キーのみのplain objectでない、`encoding !== "base64"`、`data` が文字列でない、RFC 4648 section 4（padding付き・改行なし）として不正、または復号後1,000,000 byte超過。

**`Error`（`Error.name` に以下の閉じたコードを設定）で拒否する条件:**

| `Error.name` | 発生条件 |
| --- | --- |
| `sql_error` | SQL構文エラー、制約違反、空文字列・空白のみ・複数statement、禁止文・禁止作用・禁止システムテーブル/migration ledger参照、名前付きまたは混在プレースホルダ、パラメータ数不一致・欠番、結果列名の重複、結果の行数・列数・列名長・値サイズ・rowサイズ・総出力サイズ上限超過。 |
| `numeric_out_of_range` | DBクエリ結果に絶対値が `9,007,199,254,740,991` を超える数値（64-bit整数および実数）または非有限実数（`NaN`、`±Infinity`）が含まれる場合。 |
| `busy` | 書込み競合またはロック競合により呼出し全体をrollbackした再試行可能な競合結果。 |
| `backend_unavailable` | 実行先databaseバックエンド障害、到達不能、タイムアウト等で操作を完了できない場合。 |

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、`observed`、`Statement`、`EdgeSqlBlobValue` object、および各位置引数は閉じた形であり、未定義の未知フィールドや未知引数を拒否する（無視・保持・転送しない）。`Row` の列名はSQL結果ごとに異なるが、128 UTF-8 byte以内の重複のない有効なUTF-8文字列と許可された `EdgeSqlValue` のみを含む。Host API Resource/Operationの共通エンベロープ拡張は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。SQL値モデルやtransactionの意味を変更する場合は新しいForm URLを公開する。

本バージョン（`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/SQLiteDatabase/0.2.0/` から独立した契約である。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行わない。

本仕様の公開は、特定Hostまたは特定Providerによる対応・実装、容量、性能、可用性、料金、アプリケーション稼働を保証しない。
