---
title: WorkerVersion 1.0.0
description: 実行コード、環境、型付きBinding、および静的Asset構成を固定する不変のWorkerスナップショット
formUrl: https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/
hostApi: takoform.com/v1
---

# WorkerVersion 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）に属する、配信および実行のための不変なスナップショットを定義する。任意のコード bundle、handler 宣言、非秘密変数、秘密変数の名前宣言と封入された値、型付き Binding、および任意の静的 asset 構成を一つの Resource UID として固定する。秘密値は公開 Resource には現れないが、この Version UID に結び付く実行内容の一部である。この Version が新規トラフィックやイベントを受理するかどうかは、[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）が独立して決定する。

この Resource の作成・取得・更新・削除、認可、世代管理、および管理 Operation の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。このバージョンの正規識別子は末尾スラッシュを含む完全な Form URL 文字列 `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/` である。

本仕様において、「〜しなければならない」「〜してはならない」「〜してよい」は規範要件（normative requirement）を表す。「例（非規範）」および「注記（非規範）」と明示した箇所は理解を補助するための非規範情報（informative）であり、適合要件を追加または変更しない。

Host は、本仕様に定める create、read（`?refresh=true` を含む）、update、delete の全操作、厳格な参照 URL 固定、実行スナップショットの封入、静的 asset 配信規則、および安全な退役・所有境界のすべてを実装し適合する場合にのみ、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/"`、`update: true`、`privateInputs`、`interfaces: []`）を掲載しなければならない（`update: true` は `force: true` による明示的再照合、`privateInputs` の再投入・確認、および `phase: "error"` からの収束 `PUT` に対応することを示す）。秘密入力の対応可否は `GET /.well-known/takoform` の `Discovery.privateInputs` および `GET {root}/forms` の `FormSupport.privateInputs`（`true` または `false`）で広告する（`FormSupport.privateInputs: true` は `Discovery.privateInputs: true` かつ本 Form の秘密入力を実装する場合に限る）。`requiredSensitiveVars` が空（`[]`）で `privateInputs` を省略する利用は本 Form の正当かつ完全な利用であり、`privateInputs: false` を広告する Host であっても、その他の全規範要件を満たす限り適合してよい。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。特定の Host または Provider の対応・稼働・公開を主張しない。

## 2. 入力と正規化比較 {#input}

公開 `spec` は以下のキーだけを持つ閉じた JSON オブジェクトでなければならない。`spec` およびすべての入れ子オブジェクトにおいて、未知のキー、`null`（`vars` の JSON 値としての `null` を除く）、暗黙の型変換、および不正な Unicode 文字列は、副作用を起こす前に `400 invalid-request` または `422 invalid-spec` で拒否しなければならない。省略可能フィールドに対して `null` を指定しても省略とはみなさない。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。

他 Resource への参照値はすべて `{"resourceUid": "<非空UID文字列>"}` という 1 キーのみの閉じたオブジェクトでなければならない。Host は参照先の各 Resource について、同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）に存在すること、呼出者がその参照先を利用する権限を持つこと、および下表に定める**正確な正規 Form URL**（または下表の `1.0.0/` 対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示的に宣言した将来の `1.x` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に完全一致することを副作用前に検証しなければならない。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility) および [§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・または呼出 Principal が読取・参照できない Resource を参照した場合は `422 reference-not-found`、読取・参照可能であっても必要な操作権限を欠く場合は `403 forbidden`、Form URL 不一致または参照グラフ循環は `422 invalid-spec`、参照先が未確定（`confirmed: null`）・削除中（`phase: "deleting"`）または Form 固有の整合性制約違反の場合は `409 dependency-conflict`（進行中 Operation によるロック時は `409 resource-busy`）で副作用前に拒否する。名前による解決、kind の推測、URL redirect、「最新」バージョンへの再解決を行ってはならない。参照先の削除後に再作成された別 UID へ既存の参照を自動で付け替えてはならない。また、将来 `1.x` 後継 URL を受理する場合であっても、Host は受理時に検証した exact Form URL をこの Version の不変スナップショットへ封入し、既存 UID を暗黙に別バージョンへ昇格・再解釈してはならない。

| フィールド | 必須・既定 | 型・制約と参照先 Form URL |
| --- | --- | --- |
| `worker` | 必須 | [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の参照。この Version を所有する Worker。 |
| `bundle` | 条件付き | [WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/`）の参照。`handlers` に 1 つ以上宣言する場合は必須。省略できるのは後述の静的専用構成に限る。 |
| `handlers` | 必須 | 重複のない 0〜3 個の文字列配列。要素は閉じた集合 `fetch`、`scheduled`、`queue` に限る。`bundle` がある場合は entrypoint の `default` export が提供する callable な own property と完全一致させなければならない。空配列 `[]` は handler を提供しない。 |
| `vars` | 任意（既定 `{}`） | 最大 64 キーの非秘密 JSON オブジェクト。実行環境 `env` へ投影する。 |
| `requiredSensitiveVars` | 任意（既定 `[]`） | 重複のない最大 64 件の文字列配列。秘密変数の**名前のみ**を宣言する。値は [第 3 節](#private-inputs) の `privateInputs` で与える。 |
| `kvBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [EdgeKVNamespace 1.0.0](../../EdgeKVNamespace/1.0.0/)（`https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/`）。 |
| `sqliteBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`）。 |
| `bucketBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/)（`https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`）。 |
| `queueProducerBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/)（`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`）。 |
| `serviceBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）。 |
| `actorBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/)（`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`）。 |
| `workflowBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/)（`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`）。 |
| `containerBindings` | 任意（既定 `[]`） | 最大 64 件の Binding 配列。参照先は [Container 1.0.0](../../Container/1.0.0/)（`https://edge.forms.takoform.com/forms/Container/1.0.0/`）。 |
| `assets` | 任意（省略時は配信なし） | 指定する場合は閉じたオブジェクトとし、`bundle`（[StaticAssetBundle 1.0.0](../../StaticAssetBundle/1.0.0/)、`https://edge.forms.takoform.com/forms/StaticAssetBundle/1.0.0/` への参照）、`runWorkerFirst`（`boolean`）、`notFoundHandling`（`"none"` または `"single_page_application"`）の 3 キーすべてを必須とする。 |

8 種類の Binding 配列の各要素は、正確に `{"name": string, "resource": {"resourceUid": string}}` の 2 キーだけを持つ閉じたオブジェクトでなければならない。

### 2.1 静的専用構成と最小構成制約

`bundle` と `assets` の双方を省略した `spec` は、副作用前に `422 invalid-spec` で拒否しなければならない。

`bundle` を省略する**静的専用構成**は、次のすべての条件を満たす場合にのみ許可する。

1. 検証済みの [StaticAssetBundle 1.0.0](../../StaticAssetBundle/1.0.0/) を参照する `assets` が指定されていること。
2. `handlers` が `[]` であること。
3. `assets.runWorkerFirst` が `false` であること。
4. `vars` が `{}`（省略を含む）であること。
5. `requiredSensitiveVars` が `[]`（省略を含む）であること。
6. 8 種類すべての Binding 配列が `[]`（省略を含む）であること。

静的専用構成の Version は handler、named Actor/Workflow class、実行用 `vars`、秘密変数、および Binding を持てない。参照先の `StaticAssetBundle` の検証・永続保持が未完了である間、この Version を `ready: true` にしてはならない。

`bundle` を指定した構成では `handlers: []` も許可するが、Host は module graph、`mediaType`、および `default` export を検証しなければならない。`handlers` に `fetch` を含まない構成では、`assets.runWorkerFirst: true` を副作用前に `422 invalid-spec` で拒否しなければならない。

### 2.2 名前文法、単一 `env` 名前空間、および `vars` 上限

- `vars` のトップレベルキーおよび入れ子オブジェクト内のキーは `^[A-Za-z][A-Za-z0-9._-]{0,63}$` に一致しなければならない。
- 8 種類の Binding 配列の `name` は JavaScript 識別子文法 `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` に一致しなければならない。
- `requiredSensitiveVars` の各要素は `^[A-Z][A-Z0-9_]{0,63}$` に一致しなければならない。

`vars` のトップレベルキー、`requiredSensitiveVars` の名前、および 8 種類すべての Binding 配列の `name` は**単一の `env` 名前空間**を共有する。同一配列内での重複だけでなく、種類をまたぐ名前の重複も副作用前に `422 invalid-spec` で拒否しなければならない。

本 Form は、`vars` のキーおよび `requiredSensitiveVars` の名前に対して、上記の正規表現および単一 `env` 名前空間の一意性以外の**予約接頭辞（reserved prefix）を課さない**。

注記（非規範）: OS プロセスの起動環境変数へ注入する [Container 1.0.0](../../Container/1.0.0/#input) では基盤衝突を防ぐための予約接頭辞が存在するが、`WorkerVersion 1.0.0` の `env` は JavaScript 実行環境オブジェクトへの閉じた投影であるため、予約接頭辞の制限を設けていない。

`vars` の値は、有限の JSON 数値、真偽値、`null`、有効な Unicode 文字列、通常の配列、および通常のオブジェクトからなる JSON 値に限る。ネストはルートの `vars` オブジェクトを深さ `0` として最大 `8` 段（`depth <= 8`。`vars` 直下のキーの値を深さ `1` とし、配列要素またはオブジェクトプロパティに入るたびに深さが `1` 増加する。深さ `8` の位置にはスカラー値のみを許し、配列およびオブジェクトは深さ `7` 以下に限る）、各配列の要素数および各オブジェクトのキー数は最大 64、各文字列は最大 8,192 Unicode スカラー値とする。非秘密変数である `vars` に credential や秘密値を置いてはならない。

### 2.3 正規化 `spec` 比較と冪等再送比較の区別

同一 `spec` の判定（`PUT` における不変性検証および [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) の safe no-op `204 No Content` 判定）では、次の正規化を適用して比較しなければならない。

- 省略可能な `vars` は `{}`、`requiredSensitiveVars` および 8 種類の Binding 配列はそれぞれ `[]` へ展開する。省略と明示した既定値は同一とみなす。一方、`bundle` および `assets` の省略と存在は別とみなす。
- `handlers`、`requiredSensitiveVars`、および各 Binding 配列は順序に依存しない集合として扱い、文字列または Binding `name` の辞書順（Unicode スカラー値昇順）に整列して比較する。
- `spec`、入れ子オブジェクト、および `vars` 内のオブジェクトのキー順は無視する。一方、`vars` 内の配列の要素順は保持して比較する。
- 文字列は Unicode 正規化を行わず、厳密な Unicode スカラー列として比較する。JSON 数値は数学的な値で比較する。

この Form 固有の正規化比較は、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) の `Idempotency-Key` 冪等再送比較とは別である。同一の `Idempotency-Key` で配列順や省略・明示の有無だけを変えた要求は同一再送とみなしてはならず、共通プロトコルに従い `409 idempotency-conflict` として拒否しなければならない。

例（非規範）: 同一 Principal 名前空間の既存 Worker と Bundle を参照する最小の `spec`（UID は説明用であり、実在や Host 対応を示さない）:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "bundle": { "resourceUid": "bundle-uid" },
  "handlers": ["fetch"]
}
```

例（非規範）: [Container 1.0.0](../../Container/1.0.0/) を `APP` として Binding するスナップショット（UID は説明用）:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "bundle": { "resourceUid": "bundle-uid" },
  "handlers": ["fetch"],
  "containerBindings": [
    { "name": "APP", "resource": { "resourceUid": "container-uid" } }
  ]
}
```

例（非規範）: 静的ファイルのみを公開する最小の静的専用 `spec`（コード用空 bundle やダミーの `fetch` export は不要。UID は説明用）:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "handlers": [],
  "assets": {
    "bundle": { "resourceUid": "assets-uid" },
    "runWorkerFirst": false,
    "notFoundHandling": "none"
  }
}
```

## 3. 秘密入力 {#private-inputs}

`requiredSensitiveVars` に宣言した各名前が、Takoform v1 Core Protocol の [`privateInputs`](https://takoform.com/spec/v1/http#8-private-inputs) における入力名に対応する。各秘密値は次の値制約をすべて満たさなければならない。

- 有効な UTF-8 文字列であり、長さは `1..16,384` Unicode スカラー値であること（空文字列は不可）。
- NUL 文字（`U+0000`）を含まないこと。
- 要求内の全秘密値を通じた UTF-8 バイト長の合計が `65,536` バイト以下であること。

### 3.1 検証規則とエラーコード

Host は CREATE および PUT 要求の `privateInputs` を副作用前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) および [§10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従って検証しなければならない。

1. **構文・エンベロープ・型検証（`400 invalid-request`）:** 不正な JSON、HTTP エンベロープ違反、`privateInputs` 自体が JSON オブジェクトでない値（`null`、配列、プリミティブ等）、または `privateInputs` 内のメンバー値が文字列でない場合を `400 invalid-request` で拒否する。
2. **対応可否・文字列制約・名前集合および一致検証（`422 invalid-spec`）:**
   - **対応可否:** `privateInputs` フィールドが要求に存在する（空オブジェクト `{}` を含む）場合、または `requiredSensitiveVars` が非空である場合、`GET /.well-known/takoform` の `Discovery.privateInputs` と `GET {root}/forms` の本 Form に対する `FormSupport.privateInputs` の**双方**が `true` でなければ `422 invalid-spec` で拒否する。一方、`requiredSensitiveVars` が空（`[]`）かつ `privateInputs` が**省略**されている場合、`privateInputs: false` の Host でも成功しなければならない。
   - **文字列値制約:** 空文字列、NUL（`U+0000`）を含む値、単一値が `16,384` Unicode スカラー値を超える値、または全値の合計 UTF-8 バイト長が `65,536` バイトを超える値を `422 invalid-spec` で拒否する。
   - **名前集合および一致検証:** 下表に従い、未知キー・不足キー・部分マップ、および `PUT` 時の既設定値（未確定時は直前の受理済み一時保持値）との不一致を `422 invalid-spec` で拒否する（`PUT` で `privateInputs` を省略した場合は既設定値を継承し、`privateInputs` を明示した場合は全量置換として要求内の全キーが宣言名集合および既設定値と完全一致することを検証する）。
3. **複数前提条件違反時の扱い:** 複数の独立したクライアント前提条件違反が同時に存在する場合（例: `privateInputs` 内の非文字列値と未対応能力、または古い `Expected-Generation` と不正な `privateInputs` 等）、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) のセキュリティおよび冪等性不変条件を保った上で、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。

| 要求 | `requiredSensitiveVars` | `privateInputs` | 結果 |
| --- | --- | --- | --- |
| CREATE / PUT | 任意（空を含む） | 非オブジェクトまたは非文字列メンバー値 | `400 invalid-request`（他前提条件との同時違反時は §10.2 に従う） |
| CREATE / PUT | 任意（空を含む） | 文字列値制約違反（空・NUL・上限超過） | `422 invalid-spec` |
| CREATE | 空（`[]`） | 省略 | 秘密なし（`privateInputs: false` の Host でも成功） |
| CREATE | 空（`[]`） | `{}` | 秘密なし（`Discovery.privateInputs` と `FormSupport.privateInputs` の双方が `true` の場合のみ成功、そうでなければ `422 invalid-spec`） |
| CREATE | 空（`[]`） | 形式妥当な非空マップ（余分なキー） | `422 invalid-spec` |
| CREATE | 非空 | 宣言名集合と完全一致する形式妥当な全値 | 全値をこの Version UID へ封入して保存（双方 `privateInputs: true` 必須、そうでなければ `422 invalid-spec`） |
| CREATE | 非空 | 省略、または形式妥当だが宣言名集合と過不足・不一致 | `422 invalid-spec` |
| PUT | 同一の空集合 | 省略 | `privateInputs: false` の Host でも受理可能。`phase: "idle"` かつ `confirmed !== null` かつ `force` 非 `true` なら `204 No Content`、`force: true` または `phase: "error"` / `confirmed: null` なら再照合・回復 |
| PUT | 同一の空集合 | `{}` | 双方 `privateInputs: true` の場合のみ成功（そうでなければ `422 invalid-spec`）。`privateInputs` が存在するため safe no-op `204` にならず再照合 Operation を作成 |
| PUT | 同一の空集合 | 形式妥当な非空マップ（余分なキー） | `422 invalid-spec` |
| PUT | 同一の非空集合 | 省略 | 双方 `privateInputs: true` 必須（そうでなければ `422 invalid-spec`）。既設定（未確定時は直前受理済み）の封入秘密値を継承し、`phase: "idle"` かつ `confirmed !== null` かつ `force` 非 `true` なら `204 No Content`、`force: true` または `phase: "error"` / `confirmed: null` なら再照合・回復 |
| PUT | 同一の非空集合 | 宣言名集合と完全一致する全値（全値が既設定値と一致） | 双方 `privateInputs: true` 必須（そうでなければ `422 invalid-spec`）。既設定値との一致を確認して再照合・回復（`privateInputs` 存在により `204` にはならない） |
| PUT | 同一の非空集合 | 形式妥当だが部分マップ・不足・余分・既設定値と異なる値 | `422 invalid-spec` |

### 3.2 不変性、非公開、および保持喪失時の扱い

- Host は `privateInputs` の生値、照合用ハッシュ、または値由来の比較材料を、`spec`、`observed`、`output`、Operation、診断情報、および通常ログのいずれにも複製・露出してはならない。冪等性比較においては [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、`privateInputs` の省略と `{}` を区別した上で、冪等性テーブル外に保管した Host 鍵による `HMAC-SHA-256` 等の鍵付きダイジェストのみを保持する。
- `PUT` で `privateInputs` を与えた場合、Host は内部の安全な保管・照合手段によって既設定値との完全一致を検証し、1 つでも異なる値があれば副作用前に `422 invalid-spec` で拒否しなければならない。秘密値を変更するには、新しい `WorkerVersion` を作成し、[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) を明示的に切り替えなければならない。
- `phase: "idle"` かつ `confirmed !== null`、正規化 `spec` が `confirmed.spec` と一致、`privateInputs` が省略、かつ `force` が `true` でない `PUT` には、`204 No Content` を返す（[Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update)）。明示的にスナップショットと秘密封入を再照合する場合は、`force: true` を付与するか、既設定値と完全一致する全量 `privateInputs` を含めて `PUT` を送る（`phase: "error"` または `confirmed: null` からの回復 `PUT` を含む）。
- Host がこの Version に封入済みの秘密値を喪失し、一致確認または実行環境への注入を行えない場合、Host は同じ UID へ新しい値を上書き設定して復旧したように装ってはならない。`observed.ready` を `false` として不確実性を露出しなければならない。
- 受理済みで非終端の Operation が一時保持していた `privateInputs` を使用前に喪失・期限切れとした場合、Host は [Takoform v1 Core Protocol §6](https://takoform.com/spec/v1/http#6-operations) に従い、Operation を `status: "failed"`（Core `error.code: "private_inputs_expired"`、または封入済み秘密保管の復元不能時は Form `error.code: "secret_unavailable"`）で終了し、Resource を `phase: "error"`（`Resource.lastError` を保持）へ遷移させなければならない。クライアントは同一 UID の最新 `generation` を `Expected-Generation` に指定し、元の要求と同一の正規化 `spec` および全量 `privateInputs` を指定した明示的な `PUT` によって秘密値を再投入し収束させる。

## 4. 実行、型付きBinding、およびスナップショット封入 {#bindings}

`bundle` を持つ Version では、Host は [ModuleWorker 1.0.0 の実行モデル](../../ModuleWorker/1.0.0/#runtime) に従って module graph、`mediaType`、および `default` export を検証しなければならない。実行時にハンドラへ渡される `env` の own enumerable key 集合は、宣言した `vars` のキー、`requiredSensitiveVars` の名前、および全 Binding 名の和集合と正確に一致しなければならず、宣言外の能力を与えてはならない。

Binding は参照先 Resource への型付き操作能力のみを付与する。参照 UID や Form URL の存在だけでは、呼出者の管理認可、Host credential、または参照先の秘密値を取得できない。解決できない必須 Binding がある Version は `ready: true` にしてはならない。

`env[name]` へ投影する JavaScript メソッドと契約の所有先は次のとおりである。

| Binding 配列 | 参照先 Form（厳格一致） | `env[name]` の投影インターフェース |
| --- | --- | --- |
| `kvBindings` | [EdgeKVNamespace 1.0.0](../../EdgeKVNamespace/1.0.0/) | `get`、`getWithMetadata`、`put`、`delete`、`list` |
| `sqliteBindings` | [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) | `execute`、`query`、`transaction` |
| `bucketBindings` | [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) | `head`、`get`、`put`、`delete`、`list`、`createMultipartUpload`、`uploadPart`、`completeMultipartUpload`、`abortMultipartUpload` |
| `queueProducerBindings` | [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) | `send`、`sendBatch` のみ（consumer settlement メソッドは含めない） |
| `serviceBindings` | [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#service-binding) | `fetch(Request)` または `fetch(url, init?)`（streaming `Response` を返す） |
| `actorBindings` | [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) | 同期 `idFromName(name)`、`newUniqueId()`、`get(id)`、stub の `fetch` |
| `workflowBindings` | [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/) | `create({id?, params?})`、`get(id)`、instance の `status()`、`sendEvent({type, payload?})`、`terminate()` |
| `containerBindings` | [Container 1.0.0](../../Container/1.0.0/#worker-binding) | `fetch(Request): Promise<Response>` のみ。論理 Container UID への private HTTP であり、基盤のオブジェクト名前空間やプロセス管理権限を持たない |

各メソッドの引数、戻り値 Promise、`Error.name`、整合性モデル、および上限は、それぞれリンク先 `1.0.0` Form のバージョン固定 Worker Binding 節に従わなければならない。これらはデータ面の実行インターフェースであり、Takoform v1 の管理 HTTP や管理 Operation とは独立している。たとえば管理 PUT の `Idempotency-Key` や Operation ID を Binding 呼出しへ渡してはならない。独立した Interface バージョン系列や旧 package digest を本仕様の適合条件としてはならない。

同一の `ModuleWorker` が [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) または [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/) を提供する場合、その Worker の稼働対象となる全 weighted Version の main module は、参照中のすべての `className` を named export と callable prototype ABI で提供しなければならない。`WorkerVersion` 作成時点で Namespace/Workflow がまだ存在しなくても作成を妨げず（循環した作成順序を要求しない）、後の [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) の有効化・更新時に検証する。`bundle` のない静的専用 Version は named class を提供できないため、Actor/Workflow を持つ Worker の稼働バージョンとして選択してはならない。

### 4.1 Container への非伝播

`containerBindings` を通じて [Container 1.0.0](../../Container/1.0.0/) を呼び出す場合、Host はこの `WorkerVersion` の `vars`、封入済み秘密値、他 Binding、および呼出者・Host の credential を対象 Container へ渡してはならない。

### 4.2 不変スナップショットの封入、配備時検証、および再解釈禁止

Host は受理時および有効化時に検証した固定入力、各参照先の Resource UID・Principal 名前空間・認可・**正確な受理済み Form URL**、Binding の投影挙動、および実行 module/asset バイト列・export・named class ABI・closure digest を、一つの不変なスナップショットとしてこの Version UID に封入し永続保持しなければならない。

実行時、読取時、再照合時、および障害復旧時において、Host はこの Version UID に封入済みの正確な Form URL、Binding 挙動、module バイト列、実装 identity、および closure digest に一致するものだけを使用しなければならない。将来の `1.x` 世代の参照先 Form 仕様や新しい既定コンパイラ・facade を用いて、封入済みの `WorkerVersion 1.0.0` スナップショットを暗黙に再解釈、再生成、または移行してはならない。

- **配備時検証と実行時ホットパスの分離:** 不変スナップショット固有の属性（bundle digest、module graph、handler export、named Actor/Workflow class ABI、closure digest、および封入済み Form URL）の厳格検証は、Version 作成時・Deployment 配備時・明示的再照合時に行う義務である。データ面の各リクエスト実行時（ホットパス）において、Host は有効 Deployment の epoch・失効／fencing 状態・現在の認可境界を強制しなければならないが、配備時に永続検証・封印されたスナップショット証明書（publication attestation）に依拠してよく、リクエストごとに bundle 再取得、class ABI 再検査、closure 再計算、または上位制御面 API への同期読戻しを行う義務を負わない（ドリフト監査はバックグラウンドまたは管理操作時に実施してよい）。

## 5. 静的Assetの探索と配信規則 {#assets}

`assets` を指定した Version に対する HTTP 要求では、Host は次の探索・配信規則を厳密に適用しなければならない。

1. **探索キーの生成:** Worker へ渡される `Request.url` の URL pathname（percent-encoded のまま、query 文字列は除外）を `/` で分割し、各 segment を**1 回だけ** UTF-8 として percent-decode する。次のいずれかに該当する場合は**探索不能（asset miss）**として扱い、SPA fallback も適用してはならない。
   - 不正な percent-escape または不正な UTF-8 バイト列を含む。
   - 1 回の decode 後の segment に `/`、backslash（`\`）、または制御文字（`U+0000..U+001F`、`U+007F`）を含む。
   - segment が `.` または `..` である。
   - 途中に空の segment（例: `//`）を含む。
2. **正規化禁止と完全一致:** Unicode 正規化、大文字・小文字変換、二重 percent-decode、拡張子補完、および外部取得を行ってはならない。先頭の `/` のみを除去し、root（`/`）または末尾が `/` の場合は `index.html` を補う。得られた相対 path を [StaticAssetBundle 1.0.0](../../StaticAssetBundle/1.0.0/) の manifest 内の `path` と厳密な文字列完全一致で照合する。query 文字列は探索キーに影響しない。
3. **対象メソッドと応答:** asset 探索および SPA fallback は `GET` および `HEAD` 要求にのみ適用する。一致した asset は、manifest に宣言された `mediaType` を持つ HTTP 200 応答として返す。`HEAD` 応答は同じ path に対する `GET` の asset 応答と同一のヘッダを持ち、応答本文のみを送らない。
4. **`runWorkerFirst` による優先順位:**
   - `runWorkerFirst: false`: まず asset 探索（該当時は SPA fallback を含む）を行い、miss の場合にのみ宣言済み `fetch` handler を呼び出す。
   - `runWorkerFirst: true`: まず宣言済み `fetch` handler を呼び出し、その応答が HTTP 404 の場合に限り asset 探索（該当時は SPA fallback を含む）を行う。asset が見つかればその asset 応答を返し、miss であれば元の `fetch` 応答（HTTP 404）をそのまま保持して返す。
5. **`notFoundHandling` と `index.html` 検証:** `notFoundHandling: "single_page_application"` は、有効な探索キーが manifest に一致しなかった場合に限り、asset bundle root の `index.html` を返す。参照先 asset bundle に root の `index.html` が存在しない場合、Host はこの Version を保存・Ready にしてはならない（事前検証可能なら `422 invalid-spec`、非同期検証時は `asset_invalid` で失敗させる）。
6. **非 `GET`/`HEAD` と `fetch` 未宣言時:** `GET` / `HEAD` 以外のメソッドでは asset を探索せず、宣言済み `fetch` があればその handler へ渡し、なければ HTTP 404 を返す。`fetch` を宣言しない Version では `runWorkerFirst: true` を拒否し、asset 探索および SPA fallback の双方が miss の場合に HTTP 404 を返す。未宣言 handler を暗黙に呼び出してはならない。
7. **入口間の一貫性と無副作用:** [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、および `serviceBindings` 経由の HTTP 要求は、すべて選択済み Version の本節の規則で同一に配送しなければならず、入口ごとに asset 優先順位を変えてはならない。`assets` の添付は `WorkerBundle` を変更せず、`env` に隠れた Binding を追加しない。

## 6. 観測状態と出力 {#observed}

初回の観測が完了する前の `observed` は `{}` である。観測済みの場合、`observed` は次のフィールドだけを持つ閉じたオブジェクトでなければならず、未知のフィールドを含めてはならない。

| フィールド | 存在条件 | 型 | 意味 |
| --- | --- | --- | --- |
| `ready` | 観測済み時は必須 | `boolean` | 必要な参照、asset バイト列、秘密値、および宣言済み module export がすべて検証・解決され、この Version が選択可能であることを示す。 |
| `resolvedBindings` | 観測済み時は必須 | `boolean` | 宣言されたすべての Binding 参照先が解決可能であることを示す（Binding が空の場合は `true`）。 |
| `bundleVerified` | `spec.bundle` 指定時のみ必須 | `boolean` | 参照先 `WorkerBundle` の module graph と export 検証が完了していることを示す。`spec.bundle` を省略した静的専用構成では**省略しなければならず、`false` で代用してはならない**。 |

`ready: true` はこの Version が選択可能であることだけを示し、現在トラフィックを受理していることや外部到達性を保証しない。`observedAt` および `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 共通の観測時点および確定状態を表す。`GET {root}/resources/{uid}` は最後に確認した観測結果を返し、`GET {root}/resources/{uid}?refresh=true` において実行先で管理対象スナップショットが権威ある確認により不在である場合は HTTP `404` にせず、不在・未準備を反映した `observed`（例: `ready: false`、未確定時は `{}`）を含む `200` を返す。`output` は常に `{}` である。

例（非規範）: コード bundle を持つ Version の観測済み `observed`:

```json
{
  "ready": true,
  "resolvedBindings": true,
  "bundleVerified": true
}
```

例（非規範）: `bundle` を省略した静的専用 Version の観測済み `observed`（`bundleVerified` は省略される）:

```json
{
  "ready": true,
  "resolvedBindings": true
}
```

## 7. ライフサイクル、操作、および失敗コード {#lifecycle}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、`spec`、秘密入力、参照先の存在・認可・正確な Form URL、bundle の module graph と export、asset、および Binding を検証し、不変なスナップショットを確保する。必須条件のいずれかを満たせない場合、`ready: true` にしてはならない。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は管理記録、`spec`、および最後に確認した `observed` を返し、新しい管理 Operation を開始しない。`GET {root}/resources/{uid}?refresh=true` は実行先の最新スナップショット・Binding・秘密整合性を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに読み取り、実行先で対象が権威ある確認により不在である場合は不在・未準備を反映した `observed` を含む `200` を返す（管理記録が存在する間 `404` にしない）。実行先へ到達不能な場合は `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返し、`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、**同一の正規化 `spec`**（および省略された `privateInputs`、または既設定値と完全一致する全量 `privateInputs`）による `PUT` のみを受け付ける。`worker`、`bundle`、`handlers`、`vars`、`requiredSensitiveVars`、各 Binding、または `assets` を変更する `PUT` は、副作用前に `422 invalid-spec` で拒否しなければならない。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化 `spec` が `confirmed.spec` と一致、`privateInputs` が省略、かつ `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。明示的な再照合を行う場合は `force: true`（または既設定値と完全一致する全量 `privateInputs`）を付与して `PUT` し、`phase: "error"` または `confirmed: null` からの回復時（一時的な `privateInputs` の期限切れ後の再投入を含む）は同一正規化 `spec`（必要に応じ全量 `privateInputs`）で `PUT` する。これら受理された `PUT` は新しい `generation` と Operation を作成し、封入済みスナップショットの整合性を再照合・収束させる。実行内容や秘密値を変えるには新しい `WorkerVersion` を作成する。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とする。[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) の weighted 選択対象である間、または未退役の invocation・実行 context がこの Version を参照している間、Host は副作用前に `409 dependency-conflict` で削除を拒否しなければならない。
  - **退役の完了条件:** 削除を成功にする前に、この Version を参照するすべての実行 context および外部 I/O が安全に終了・退役したことを確認しなければならない。単なる JavaScript の Promise 拒否や未強制の DB フラグだけを退役の証明としてはならない。isolate／実行 context の退役は、(a) ランタイムによる物理的終了確認、または (b) 単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界実行 lease が満了した（もしくは権威ある失効が確認された）強制フェンス付きリース境界によって証明する。ただし、参照先 [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) への正常 EOF 後かつ確定結果未確定の書込所有権（`ObjectBucket 1.0.0` の確定・照合所有規則に従うこと）、および参照先 [Container 1.0.0](../../Container/1.0.0/) への要求 body upload のネイティブ側の物理終了（JavaScript 要求 body stream の取消だけで終了とみなさないこと）が完了するまで DELETE を成功にしてはならない。
  - 退役と参照消失を確認した後の DELETE は、この Version の管理記録、Host 管理の実行コピー、およびこの Version に封入された秘密値の保管のみを削除する（実行先の実行コピーや秘密保管が既に不在であり、参照および未退役 context も残っていない場合は後始末完了として成功させる）。
  - [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) の休眠 store・alarm・socket identity、および [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/) の sleeping/waiting instance や履歴は各 Resource が所有するデータであり、稼働中の実行 context が残っていない限り、古い `WorkerVersion` UID の削除を妨げる理由にはならない。
  - 削除は連鎖しない。`ModuleWorker`、`WorkerBundle`、`StaticAssetBundle`、および Binding 先の Resource やそのデータを削除してはならない。

この Resource に対して未終了（nonterminal）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否しなければならない（同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。

受理前の拒否には Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `private_inputs_expired`（一時的な `privateInputs` の使用前期限切れ）および `execution_failed`（[Takoform v1 Core Protocol §6](https://takoform.com/spec/v1/http#6-operations)）に加え、本 Form が返す `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、有効な Deployment 選択または削除を妨げる参照・依存衝突が確定した。 |
| `bundle_invalid` | 参照先 `WorkerBundle` の未検証、破損、構文エラー、不正 `mediaType`、または静的 import 解決失敗。 |
| `export_mismatch` | `bundle` の entrypoint が `default` export の形または `handlers` 宣言と一致しない。 |
| `asset_invalid` | 参照先 `StaticAssetBundle` の未検証、破損、または `single_page_application` 指定時の root `index.html` 不在。 |
| `binding_unavailable` | 宣言された Binding 参照先の不在、認可取消、または実行 Binding 構成の解決不能。 |
| `secret_unavailable` | 必要な封入秘密値を復元できない、または秘密保管障害により注入・照合を行えない（一時的な `privateInputs` の使用前期限切れには Core `error.code: "private_inputs_expired"` を用いる）。 |
| `retirement_failed` | 削除時に未完了 invocation（物理的終了または強制フェンス付きリース境界）、未確定の `ObjectBucket` 書込所有権、または `Container` 物理 upload 終了を含む安全な退役を確認できなかった。 |
| `backend_unavailable` | Host 基盤障害または恒常的な接続不能により、スナップショット確保・再照合・解放を完了できなかった。 |
| `cleanup_failed` | 削除または失敗後の後始末において、Host 管理の実行コピーまたは封入秘密保管の除去を完了できなかった。 |

## 8. 応答喪失時の回復と照合 {#recovery}

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、封入対象の全参照 UID と正確な Form URL、スナップショットの実装 identity / closure digest、および封入秘密値の保管参照を永続化しなければならない。

CREATE / PUT / DELETE の応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` 内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い元の認証主体、経路、要求本文、および `Idempotency-Key` を再送して元の Operation（または no-op `PUT` の `204`）を取得する。保持期間経過後は `GET {root}/resources/{uid}` と `GET {root}/operations` で対象 Resource と Operation の状態を照合してから次操作を判断しなければならず、タイムアウトや切断から成功・失敗・無効果を推定して新しい UID で盲目的に作り直してはならない。

Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。処理中断、Host 再起動、またはタイムアウトにより外部効果が確定できない間、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に保ち、永続化した所有記録と実状態を照合し続けなければならない。タイムアウトだけを根拠に `effect: "none"` にしてはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよい。無効果を証明できた場合のみ `effect: "none"`、部分的な副作用が残存する場合に `effect: "partial"` を報告する。終端失敗により `phase: "error"` となった Resource は、`phase: "error"` の間 `Resource.lastError` を保持し（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、クライアントは同一 UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT`（必要に応じて全量 `privateInputs` を再投入）または `DELETE` によって収束・後始末できなければならない。

## 9. 参照、所有、および依存関係 {#ownership}

この Resource が所有するのは、この Version UID の管理記録、封入済み不変スナップショット（Host 管理の実行コピーを含む）、およびこの Version UID に結び付いた封入秘密値の保管だけである。参照先 Resource およびそのデータは所有しない。

作成処理中（pending）や未選択（unweighted）を含む**削除未完了の生きた `WorkerVersion`** は、それが参照する [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)、[WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/)、[StaticAssetBundle 1.0.0](../../StaticAssetBundle/1.0.0/)、および 8 種類すべての Binding 先 Resource（[Container 1.0.0](../../Container/1.0.0/) を含む）の削除を妨げる（参照先 DELETE は `409 dependency-conflict` で拒否される）。

`WorkerVersion` の明示的な DELETE が完了すると、これら参照先への依存関係と実行能力が取り除かれるが、参照先 Resource 自体は変更・削除されない。参照の存在自体は呼出者や実行コードへ管理操作権限を付与しない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form は不変の実行構成スナップショットのみを所有し、独立した永続利用者データを所有しない（`spec` は `GET` で読取可能であり、`privateInputs` はクライアント側が保持する書込専用入力である）。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に実行を一時停止（`Resource.settlement.paused: true`）する場合、新規 invocation の実行を停止してよいが、Binding 先の状態保持 Resource の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

## 10. 互換性、旧バージョンとの境界、非保証 {#compatibility}

本仕様は `1.0.0` コホートとして独立しており、既定の参照先をそれぞれの `1.0.0/` 正規 Form URL に固定する（将来、第 2 節の規則に従い `1.0.0/` 対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した `1.x` Form URL であって Host が双方の正規 Form URL を明示的に実装するものは受理しなければならず、受理時の exact Form URL をスナップショットへ封入して暗黙昇格しない）。旧バージョン（`https://edge.forms.takoform.com/forms/WorkerVersion/0.5.0/`、`0.6.0/`、`0.7.0/`、`0.8.0/` 等）の定義、受理済み参照、および実行スナップショットを変更せず、旧バージョンからの自動移行や暗黙の読み替えを行わない。

`spec`、`observed`、`output` は閉じた構造である。未知のフィールドを受け入れる拡張、新しい参照先 Form URL の追加（第 2 節の後方互換な追加的後継 `1.x` Form URL の受理を除く）、または実行・観測の意味変更を行う場合は、新しい Form URL を発行しなければならない。本文書の存在・公開は、いかなる Host・Provider の対応、稼働、容量、SLA、または外部到達性も保証しない。
