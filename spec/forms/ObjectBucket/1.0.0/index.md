---
title: ObjectBucket 1.0.0
description: 一つの名前空間を持つ強い整合性のobject保管場所。byte streamによる読書きと完了後の即時可視化を定めるEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/
hostApi: takoform.com/v1
---

# ObjectBucket 1.0.0

このFormは、一つの名前空間を持つ永続的なobject保管場所を表す。本文はJSON文字列ではなく、Worker Bindingへ渡す不透明なbyte streamである。`put`または`delete`の解決後に実行される`get`、`head`、`list`はその変更を直ちに観測する（strong read-after-write）。CORS、有効期限による自動削除、書込みロック、バージョン履歴はこのFormに含まない。この仕様は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) 用の規範契約であり、公開だけで特定HostやProviderの対応・実装・稼働を示すものではない。

Resourceの作成・取得・更新・削除、認可、世代、管理OperationのHTTP形式は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。本書では、この保管場所固有の管理契約と、Worker内から直接呼び出す非同期JavaScript Binding契約を定める。object本文の読書きはTakoform v1の管理OperationやCore HTTP endpointではなく、Worker Binding呼出しによって行う。

## 1. 目的、範囲、適合性 {#conformance}

`ObjectBucket` は一つのobject集合を所有する。各objectは一つのkeyで識別され、`delimiter` は一覧表示を階層状にまとめるためだけに用いる。既存keyへの上書きは旧内容を完全に置換し、バージョン履歴は保持しない。ETagによるobject単位の条件付き読書きを提供するが、複数keyをまたぐtransactionや一括確定は提供しない。

本Formは、長さを事前に申告しない `ReadableStream<Uint8Array>` を含むEOF計数型の `put` / `uploadPart` と、正常EOF後の応答喪失時における確定所有権の保持を単一の規範契約として定める。

Canonical Form URLは `https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/` である。末尾スラッシュまで含む完全な文字列一致を識別子とし、URLの正規化、リダイレクト、または別名による置換を行ってはならない。

本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（リポジトリ直下の `LICENSE`）の下で提供する。Hostが実行時に本仕様URLを取得する必要はない。

Hostは本Formの `create`、`read`（`?refresh=true` を含む）、`update`、`delete` の全管理操作および §7 に定めるWorker JavaScript Binding契約のすべてを実装し、本書に定めるすべての規範要件に適合する場合に限り、`GET {root}/forms` の `FormSupport` に本Form（`form: "https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載してよい。`FormSupport` への掲載は技術的対応のみを示し、容量予約や個別Principalへの認可を意味しない。

本書において、「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容要件（MAY）を表す。本文中で「非規範」と明示した例（`例（非規範）:`）および注記（`注（非規範）:`）は理解を助けるための参考情報であり、適合性判定の規範要件ではない。

## 2. 入力と既定値 {#input}

`spec` は空のJSON object `{}` のみを受け付けなければならない。設定フィールド、Form由来の既定値、作成後に変更できるフィールド、およびHost固有の設定項目は存在しない。

例（非規範）:

```json
{}
```

`null`、配列、プリミティブ値、または未知のフィールドを含むobjectは、副作用を起こす前に `422 invalid-spec`（Coreエンベロープの構文・型違反やHTTP/JSONリクエスト構文違反は `400 invalid-request`）で拒否しなければならない。CORS、期限削除、書込みロック等の設定を `spec` に追加してはならない。HostがSettlement Profileに基づきOfferingを提供する場合も、それはTakoform v1の共通選択であり `spec` の一部ではない。no-op `PUT` 判定における正規化後 `spec`（`confirmed.spec` との比較）では `{}` のみを有効としなければならない。

Core API要求JSON（`spec` を含む）において、Clientは同一JSON object内に重複キーを送ってはならない。Hostは重複キーを `400 invalid-request` で拒否するか、最後にデコードされた値を採用してよく、検証・認可・実行・冪等性判定のすべてはその単一のパース済みobjectを消費しなければならない（[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#13-json-and-framing)）。

§7 の各JavaScript関数の引数およびoptions objectは、本書で定義したフィールドだけを受け付けなければならない。UTF-8 byte長と明記する場合を除き、文字列長の上限はUnicode文字数で計測する。

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET {root}/forms` の `FormSupport` において本Formの `privateInputs` を `false` として広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` が `true` であるHostであっても同様）。

クライアントは作成・更新要求から `privateInputs` フィールドを省略しなければならない（[Takoform v1 Core Protocol の privateInputs](https://takoform.com/spec/v1/http#8-private-inputs)）。要求に `privateInputs` が存在する場合、Hostは副作用を起こす前に拒否しなければならない。`privateInputs` がJSON objectでない場合やその値に文字列以外を含む場合は `400 invalid-request`、形式上妥当な `privateInputs`（空object `{}` を含む）の存在は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に生じた場合、Hostは [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、非公開対象の存在を漏らさない任意の該当 `4xx` Problemを返してよい。

object本文および `contentType` は `privateInputs` ではないが、Hostはobject本文をResource状態、管理Operation JSON、または通常の管理ログへ出力してはならない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および初回の確定観測前は、`confirmed: null`、`observed: {}`、`output: {}`、`observedAt: null` でなければならない。初回の作成（または失敗からの回復 `update`）が成功して確定すると、`confirmed` に `{ generation, spec }`（`confirmed.generation`、`confirmed.spec`）が記録される。

初回の確定観測が完了した後、`observed` は次の6フィールドすべてを持つ閉じたJSON objectでなければならず、未知のフィールドを追加してはならない。

| フィールド | 型・固定値 | 意味 |
| --- | --- | --- |
| `bucketExists` | `boolean` | 保管場所の存在確認結果。`true` は存在確認済み、`false` は権威ある確認による不在。 |
| `maxKeyBytes` | 整数 `979` | keyの最大UTF-8 byte長。 |
| `maxObjectBytes` | 整数 `5368709120` | objectの最大byte長（5 GiB）。 |
| `maxSinglePutBytes` | 整数 `314572800` | 単一 `put` の最大byte長（300 MiB）。 |
| `maxMultipartParts` | 整数 `10000` | multipart uploadの最大part数。 |
| `consistency` | `"strong-read-after-write"` | 整合性モデル（強い読取り一貫性で固定）。 |

例（非規範）:

```json
{
  "bucketExists": true,
  "maxKeyBytes": 979,
  "maxObjectBytes": 5368709120,
  "maxSinglePutBytes": 314572800,
  "maxMultipartParts": 10000,
  "consistency": "strong-read-after-write"
}
```

上記の上限値（key 979 UTF-8 byte、object 5,368,709,120 byte、単一put 314,572,800 byte、multipart 10,000 parts）または `consistency: "strong-read-after-write"` を変更したHostは本Formに適合しない。

削除完了後やバックエンドからの権威ある応答により保管場所の不在を確実に確認できた場合は、`bucketExists: false` とともに上記6フィールドすべてを `observed` に記録しなければならない。一時的な障害やタイムアウト等により外部状態を確定できない場合、Hostは不在と断定して `bucketExists: false` を捏造してはならず、最後に確実に観測した `observed` と `observedAt` を保持しなければならない（初回観測前であれば `observed: {}` および `observedAt: null` を維持する）。`GET {root}/resources/{uid}?refresh=true` で権威ある不在を確認した場合も HTTP `404` ではなく HTTP `200` で応答し、`observed` に `bucketExists: false` を含む全6フィールドを記録しなければならない。一方、`?refresh=true` で外部バックエンドが到達不能な場合は古いキャッシュを返さず、`observed`・`output`・`observedAt` を上書きせずに `503 temporarily-unavailable` を返さなければならない。

`observedAt` は最後に全6フィールドを確定確認した時刻であり、個別objectの新しさや更新時刻を示すものではない。`output` は常に `{}` でなければならない。

本Formは利用可能状態を定義しない。保管場所の作成成功は、特定利用者からの到達性、CORS設定、利用資格、または任意objectの存在を意味しない。

## 5. 操作と失敗 {#lifecycle}

HostはResourceの `create`、`read`（`?refresh=true` を含む）、`update`、`delete` を実装しなければならない。HTTP受付、RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`）、認可、世代、およびOperation状態遷移は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。`PUT` および `DELETE` は `Idempotency-Key` と `Expected-Generation` を必須とする（欠落・不正形式は `400 invalid-request`、現在世代との不一致は `412 generation-mismatch`）。

- **作成 (`create`):** 空のobject保管場所を一つ作成しなければならない。所有権を確認できない既存bucketを初期化・上書き・別Resourceとして引き継いではならない。応答不明のまま新しいUIDで盲目的に再作成してはならない。作成成功時は `confirmed`（`confirmed.generation`、`confirmed.spec`）・`observed`・`output`・`observedAt`・`phase: "idle"`・`lastError: null` を原子的に確定し、失敗時は `confirmed: null` のまま `phase: "error"` と `Resource.lastError` を記録する。
- **取得 (`read` / `?refresh=true`):** `GET {root}/resources/{uid}`（`refresh` 省略または `"false"`）は管理記録、`spec`、および最後に確定した `observed` 状態を返さなければならない。`GET {root}/resources/{uid}?refresh=true` は実行先から最新状態を変更なしで読み取り、Operationを作成せず、`generation`・`confirmed`・`phase`・Settlement hold・課金使用量を変更してはならない。`?refresh=true` で権威ある不在を確認した場合は HTTP `200` かつ `observed` に `bucketExists: false`（全6フィールド）を返し、到達不能時は `observed`・`output`・`observedAt` を上書きせず `503 temporarily-unavailable` を返さなければならない。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）、`refresh` に `"true"` / `"false"` 以外を指定した場合は `400 invalid-request` を返す。Resource GETおよびOperation GETは観測のみを行い、作成・更新・削除・修復を開始してはならない。
- **更新 (`update`):** `PUT {root}/resources/{uid}` は `Idempotency-Key` と `Expected-Generation` を必須とする。`{}` と異なる `spec` による更新は、副作用を起こす前に `422 invalid-spec` で拒否しなければならない。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化後 `spec` が `confirmed.spec`（`{}`）と一致、`privateInputs` が省略され、`force` が `true` でない場合（かつ拡張変更がなく `Expected-Generation` 等の前提条件を満たす場合）、Hostは安全no-opとして新しい `generation` およびOperationを作らず `204 No Content` を返さなければならない（当該 `Idempotency-Key` の再送も `204` を再生する）。`phase: "idle"` かつ `confirmed !== null` の状態で既存保管場所の実在と管理対応を明示的に再照合したい場合、Clientは `force: true` を指定して `PUT` する。また、`phase: "error"` または `confirmed: null` からの回復時は最新 `Expected-Generation` を指定して `PUT` する（安全no-opにならず新 `generation`・新Operationを作成する）。確定済み（`confirmed !== null`）の保管場所に対する `update` Operationは既存保管場所の同一性と健全性を検証する操作であり、保管場所の不在が権威ある形で確認された場合にデータ喪失を隠蔽して新しい空の保管場所を暗黙に作成・初期化してはならない。権威ある不在を確認した場合、Hostは `observed` に `bucketExists: false` を含む全6フィールドを記録し、当該Operationを `status: "failed"`（`effect: "none"`、`error.code: "backend_unavailable"`）で終了し、`phase: "error"` と `Resource.lastError` を記録しなければならない。
- **削除 (`delete`):** `DELETE {root}/resources/{uid}` は `Idempotency-Key` と `Expected-Generation` を必須とし、要求本文を受け付けない。この保管場所と配下の全objectを削除する。生きた参照元Resourceが存在する間は、副作用を起こす前に `409 dependency-conflict` で拒否しなければならない（§6）。また、すべての参照元が削除された後であっても、正常EOF後の応答喪失による確定所有権が未解決のまま残存している間は、削除を成功完了させてはならない（§6 および下節）。既知の部分削除は保存した進捗から再開し、対象の不在と未解決書込みの不存在を権威ある形で確認できた場合に限り削除を成功完了させ、成功時に `name` を解放する。

### 応答喪失時の回復と並行制御 {#recovery}

作成・更新・削除の応答を失った場合の再送は [Takoform v1 Core Protocol の冪等性](https://takoform.com/spec/v1/http#7-idempotency) に従う。`GET /.well-known/takoform` で広告される `Discovery.limits.replayWindowSeconds` 内の同一要求・同一 `Idempotency-Key` の再送に対して、Hostは現在の結果（元のOperation、または安全no-op `PUT` であれば `204`）を返さなければならない。保持期限後は `GET {root}/resources/{uid}` および `GET {root}/operations` / `GET {root}/operations/{id}` で状態を照合しなければならず、結果不明のまま盲目的に再送してはならない。

Operationの `status` は `"pending" | "succeeded" | "failed"` の3状態であり、boolean の `reconciling` と組み合わせて表現する。Hostは元の実行先と識別子を永続化し、再起動後もバックグラウンドで結果の照合を試みなければならない。結果を安全に判定できない間は `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` を維持し、後続の照合またはフェンス済みの終端化を待つ。非終端（`status: "pending"`）のOperationが存在する間、Hostは同じResourceへの新しい `PUT`・`DELETE` および `GET ?refresh=true` を副作用前に `409 resource-busy`（`operationId` 付き）で拒否しなければならない（保持期間内の同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。

元Operationが `status: "failed"` で終了したとき、Resourceは `phase: "error"` となり `Resource.lastError` を保持する（`Resource.lastError` はOperation保持期限の経過後も `phase: "error"` の間保持され、`phase: "idle"` への遷移時に `null` へクリアされる）。失敗後は最新 `generation` を `Expected-Generation` に指定した新しい `PUT` または `DELETE` により同じUIDの状態を収束させる。既知の部分失敗や孤児状態は同一UIDの管理記録に残し、後続の操作で収束・後始末できなければならない。`PUT` による一般的な保管場所の再作成・初期化は保証しない。

管理Operationの失敗または照合中における `effect` は次の規則に従わなければならない。

- `none`: 外部バックエンドに副作用が生じていないと確実に確認できた場合のみ使用する。応答待ち時間超過や再起動だけを理由に `none` としてはならない。
- `partial`: 作成途中やobjectの一部削除残存など、部分的な副作用が残存していると確定した場合に使用する。
- `unknown`: 外部副作用の有無または確定所有権の帰結を安全に判定できない場合に使用する。

本Formの管理Operationが終端失敗（`status: "failed"`）時に返すForm固有の `error.code`（`snake_case`）は、次の閉じた集合に限らなければならない。

| `error.code` | 意味 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、未削除の参照元Resourceが残存していることが確定した場合。 |
| `retirement_failed` | 正常EOF後の応答喪失による未確定書込みの所有権を解決できない、または遅延書込みの到達を遮断した安全な退役を確定できないため、削除を完了できない場合。 |
| `backend_unavailable` | 外部object保管バックエンドの障害、到達不能、タイムアウト、または `update` 時の権威ある保管場所不在確認。 |
| `cleanup_failed` | 削除または失敗後の後始末において、保管場所または配下objectの除去を完了できなかった場合。 |

HTTP受付時の同期拒否（`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#10-errors) のRFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`）に従う。

### 本文のEOF、取消し、公開、および応答喪失時の所有権

Worker Bindingによる `put`、`uploadPart` およびmultipart関数は非冪等であり、Takoform v1のCore HTTP経路、管理Operation ID、または管理用 `Idempotency-Key` を持たない。呼出元はPromise拒否や接続切断時に管理Operationから本文操作を照合できると仮定してはならず、必要に応じてアプリケーション側で `uploadId` や各partのETagを保持し、条件付き `put` を用いて再実行の影響を制御する。同じkeyへの書込みは後勝ちであり、key間transactionや旧バージョン復元は提供しない。

Hostは本文の入力固定、stream消費、EOF検証、取消し、公開、および応答喪失時の所有権について、次のすべてを満たさなければならない。

1. **入力の検証と固定:** Hostは最初の非同期staging処理を開始する前に、`key`、`uploadId`、`partNumber`、`contentType`、条件、`contentLength`、options形状を検証して固定し、文字列および `ArrayBuffer` の本文はHost所有のbyte列へ複製して固定しなければならない。呼出し後のoptions objectや `ArrayBuffer` の書き換えによって送信先、条件、または本文が差し替わってはならない。
2. **一回消費と非全量バッファリング:** Hostは一つの `ReadableStream<Uint8Array>` producerを高々一回だけ消費し、backpressureに従って有限のchunk単位で転送および計数しなければならない。長さ発見だけを目的に本文全体をメモリへbufferしてはならない。Host所有のprivateな一時保管領域へchunk単位でstageしてから最終公開することは許容してよいが、その名称、provider endpoint、認証情報、一時保管識別子をBindingやResource状態へ露出してはならず、stage中の本文が `get`、`head`、`list` から見えてはならない。
3. **正常EOF後の原子的公開:** Hostが `put` またはpart置換を可視化してよいのは、producerの正常EOF、全chunkがbyte chunk（`Uint8Array`）であること、`contentLength` 申告がある場合は実byte数の完全一致、および操作ごとの実byte上限の遵守をすべて確認した後だけである。HTTP本文の終端がproducer例外や切断を隠蔽し得る場合、その終端だけを正常EOFの証拠としてはならない。正常EOF前の例外、切断、取消し、型・件数・上限違反では書込みを公開してはならず、既存のobjectおよび同番号の完成済みpartを保持しなければならない。存続する呼出元へ取消し・切断による失敗を報告できる場合は `backend_unavailable` で拒否しなければならない。
4. **条件付きputの原子性:** `put` の `ifMatch` および `ifNoneMatch` は、最終公開時の対象objectに対して原子的に適用しなければならず、事前の `head` と無条件 `put` の組合せで代用してはならない。条件不一致時は何も変更せず `precondition_failed` で拒否しなければならない。
5. **取消しの伝播と有限停止:** 取消しはproducerと転送先へ伝播させ、Host所有のI/Oと一時保管を追跡して解放しなければならない。producer側の取消しPromiseが解決せず停止した場合でも、失敗報告および有限のI/O停止処理を無期限に遅延させてはならない。
6. **正常EOF後の応答喪失と所有権保持:** 正常EOFの確認後に送出した確定処理の応答を失った場合、書込みが確定したか否かが不明になり得る。HostはPromise拒否や接続切断を「保存されていない」ことの証拠としてはならず、本文の自動再送、`head` の一致だけに基づく別 `put`、または同一 `partNumber` への無条件再送を行ってはならない。Hostは元の送信先、固定入力、本文整合性、および確定証拠を保持して照合し、安全に結果を確定できるまで必要なprivate一時保管と確定所有権を保持しなければならない。タイムアウトや保持期限の経過だけを理由に未確定書込みの所有権を解放・退役してはならず、後から到着する書込みを許したままbucket削除を成功完了させてはならない。注（非規範）: この要件は新しい公開管理Operationや照合APIを追加するものではない。

## 6. 参照、所有、削除 {#ownership}

`ObjectBucket` Resourceは自身の保管場所本体とそこに属する全objectを所有する。

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `bucketBindings` 等の参照元Resourceは、同一Host・同一Principal名前空間（同一Host上の同一Principalが所有・参照可能なResource）において `{"resourceUid": "..."}` と本Formの正確なForm URL完全一致によってこのResourceを参照できる。名前による対象推測や別Host・別Principal名前空間の参照を行ってはならない。参照宣言自体は呼出者やWorkerに新しいHost認可を与えず、Hostは参照元Resourceの作成時およびBinding構築時に双方の認可を検証しなければならない。参照先が存在しない・削除済み・読取または参照権限がない場合は `422 reference-not-found`、読取可能でも要求される変更権限が不足する場合は `403 forbidden`、参照先が未確定（`confirmed: null`）または削除中（`phase: "deleting"`）の場合は `409 dependency-conflict` で拒否される（[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#56-references)）。

Hostは `ObjectBucket` の `DELETE` に対して次の二つの保護境界を両方とも強制しなければならない。

1. **参照元Resourceによる削除保護:** 生きた参照元Resource（未選択・非稼働の `WorkerVersion` や作成中の参照元を含み、Takoform v1 Core Protocol §5.6 の生きた参照集合に属する任意のResource）がこの `ObjectBucket` を参照している間、Hostは `DELETE` を副作用前に **`409 dependency-conflict`** で拒否し、何も削除してはならない。参照元Resourceを暗黙に強制削除または連鎖削除してはならない。
2. **未解決の確定所有権による削除保護:** すべての参照元Resourceが明示的に削除された後であっても、§5 に定める正常EOF後の応答喪失による未確定書込みの所有権が解決していない間、Hostは `DELETE` を成功完了させてはならない。Hostは当該所有権の確定が完了するまで削除Operationを `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に維持するか、安全な退役を完了できない場合は `status: "failed"`（`error.code: "retirement_failed"`）で失敗させ、削除成功後に遅延書込みが着地する事態を防がなければならない。

すべての参照元が削除され、かつ未解決の確定所有権が存在しないことを確認できた後の `DELETE` は、この保管場所と配下の全objectのみを削除する。object本文をResource状態、管理Operation JSON、または通常ログへ複製してはならない。

### データアクセスと退出猶予（Exit Grace）

本Formは永続的なobjectデータを管理する。認可されたPrincipalは、`DELETE {root}/resources/{uid}` の実行前およびSettlement Profile有効Hostの退出猶予期間中（`Resource.settlement.exitDeadline` まで）において、`PUT {root}/resources/{uid}` を要求されることなく（`Allowance.stoppedAt` 後は `PUT` が制限される）、かつ `output` へ秘密情報を配置することなく、格納済みobjectを読み出し・エクスポートできなければならない（認可されたWorker Bindingによる `list` / `head` / `get`、読取専用エクスポート経路、またはHostが `Discovery.extensions` で広告する `{root}/ext/...` ストリーミングエクスポート拡張を用い、別Hostの代替 `ObjectBucket` へインポートする）。

Settlement Profile有効Hostが `Allowance.stoppedAt` 後の退出猶予期間中に書込みまたはアクティブ計算を一時停止する場合（`Resource.settlement.paused: true`）、格納済みobjectは破損・消去されずに保持され、`exitDeadline` の経過または明示的な無償 `DELETE {root}/resources/{uid}` までデータ読取り・エクスポート、および `GET {root}/resources/{uid}`（`?refresh=true` を含む）・`POST {root}/resources/{uid}/billing`・無償 `DELETE` を利用可能に保たなければならない。`/fund` または `/billing` により課金が再活性化されたときは、通常の書込みおよび利用を再開（`paused: false`）しなければならない。

## 7. Worker JavaScript Binding 契約 {#interface}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `bucketBindings` がこのResourceをUIDで参照すると、Worker内の `env[NAME]`（`NAME` は宣言されたJavaScript識別子）に次の非同期Bindingオブジェクトが渡される。本契約は本Formが直接所有し、独立したInterfaceバージョンを持たず、Takoform v1 Core Protocolのdata-plane HTTP経路を追加しない（`FormSupport.interfaces: []`）。Binding構築時にHostは `WorkerVersion` と `ObjectBucket` Resource双方の認可を検査しなければならない。Binding宣言は認可や容量予約を付与しない。

```ts
type Body = string | ArrayBuffer | ReadableStream<Uint8Array>;
type Range = { offset: number; length?: number };
type GetOptions = {
  ifMatch?: string;
  ifNoneMatch?: string;
  range?: Range;
};
type PutOptions = {
  contentLength?: number;
  contentType?: string;
  ifMatch?: string;
  ifNoneMatch?: "*";
};
type ListOptions = {
  prefix?: string;
  cursor?: string;
  delimiter?: string;
  limit?: number;
};
type Head = {
  etag: string;
  size: number;
  contentType?: string;
  uploadedAtMillis?: number;
};
type ObjectBody = {
  body: ReadableStream<Uint8Array>;
  etag: string;
  size: number;
  partial: boolean;
  range?: Range;
  contentType?: string;
};
type Page = {
  objects: {
    key: string;
    etag: string;
    size: number;
    uploadedAtMillis?: number;
  }[];
  prefixes?: string[];
  truncated: boolean;
  cursor?: string;
};

interface ObjectBucketBinding {
  head(key: string): Promise<Head | null>;
  get(key: string, options?: GetOptions): Promise<ObjectBody | null>;
  put(
    key: string,
    body: Body,
    options?: PutOptions,
  ): Promise<{ etag: string; size: number }>;
  delete(key: string): Promise<void>;
  list(options?: ListOptions): Promise<Page>;
  createMultipartUpload(
    key: string,
    options?: { contentType?: string },
  ): Promise<{ uploadId: string }>;
  uploadPart(
    key: string,
    uploadId: string,
    partNumber: number,
    body: Body,
    options?: { contentLength?: number },
  ): Promise<{ etag: string; partNumber: number }>;
  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: { partNumber: number; etag: string }[],
  ): Promise<{ etag: string; size: number }>;
  abortMultipartUpload(key: string, uploadId: string): Promise<void>;
}
```

### メソッド一覧

全9関数はPromiseを返し、成功時は表の値で解決する。不在keyに対する `head` と `get` は `null` で解決しなければならず、`not_found` で拒否してはならない。読み出した本文は `body` の `ReadableStream<Uint8Array>` として返す。

| 関数 | 入力 | 成功時の解決値 | Promise拒否時の `Error.name` | 再実行と一貫性 |
| --- | --- | --- | --- | --- |
| `head` | `key` | `Head` または `null` | `invalid_key`, `backend_unavailable` | 読取専用。現ETagとbyte sizeを返す。 |
| `get` | `key, options?` | `ObjectBody` または `null` | `invalid_key`, `precondition_failed`, `range_not_satisfiable`, `backend_unavailable` | 読取専用。条件不一致時は本文を返さない。 |
| `put` | `key, body, options?` | `{ etag, size }` | `invalid_key`, `invalid_body`, `value_too_large`, `precondition_failed`, `backend_unavailable` | 非冪等。既存object全体を置換。解決後の `get`/`head`/`list` は変更を観測。 |
| `delete` | `key` | `undefined` | `invalid_key`, `backend_unavailable` | 冪等。不在keyでも成功。解決後の `get`/`head`/`list` は不在を観測。 |
| `list` | `options?` | `Page` | `invalid_cursor`, `backend_unavailable` | 読取専用。keyのUTF-8 byte順。解決済みの変更を反映。 |
| `createMultipartUpload` | `key, options?` | `{ uploadId }` | `invalid_key`, `backend_unavailable` | 非冪等。keyを予約せず、完了まで現objectに影響しない。 |
| `uploadPart` | `key, uploadId, partNumber, body, options?` | `{ partNumber, etag }` | `invalid_key`, `invalid_body`, `upload_not_found`, `backend_unavailable` | 非冪等。同じ `partNumber` への書込みは当該upload内のpartを置換。 |
| `completeMultipartUpload` | `key, uploadId, parts` | `{ etag, size }` | `invalid_key`, `invalid_part`, `upload_not_found`, `value_too_large`, `backend_unavailable` | 非冪等。全partsを一つのobjectとして一括可視化。 |
| `abortMultipartUpload` | `key, uploadId` | `undefined` | `invalid_key`, `upload_not_found`, `backend_unavailable` | 非冪等。uploadとpartsを破棄し、現keyは変更しない。 |

### 引数、サイズ、条件、一覧、Multipart の詳細規則

- **keyとサイズ上限:** `key` は `1..979` UTF-8 byteでなければならない。object最大サイズは `5,368,709,120` byte（5 GiB）、単一 `put` の最大サイズは `314,572,800` byte（300 MiB）である。単一 `put` 上限を超えるobjectにはmultipartを使用しなければならない。事前に長さが分からない `ReadableStream<Uint8Array>` も、各操作の実byte上限内であれば `put` または `uploadPart` へ渡せる。
- **本文と `contentLength`:** `put` および `uploadPart` の `body` はUTF-8文字列、`ArrayBuffer`、または `ReadableStream<Uint8Array>` である。文字列はUTF-8符号化後のbyte数、`ArrayBuffer` はそのbyte長を用いる。`ReadableStream<Uint8Array>` では `options` または `contentLength` を省略してよい。`contentLength` のown propertyが存在しないことは未申告の長さを意味し、`0` とは明確に区別しなければならない。`contentLength: 0` は直ちに正常EOFへ到達する空本文の宣言であり、正常EOFを確認する前に成功にしてはならない。`contentLength` を指定する場合は `0` 以上の有限な安全整数とし、実際のbyte数と完全一致しなければならない（文字列および `ArrayBuffer` で指定した場合も固有のbyte数と完全一致しなければならない）。成功時に返す `size` は申告値から推定してはならず、実際に書き込んだbyte数でなければならない。
- **`contentType`:** 省略可能。指定する場合は `1..256` Unicode文字とする。本Formは省略時の既定 `contentType` を保証しない。
- **ETagと条件付き読書き:** ETagはobjectのbyte列を強く検証する不透明な `1..256` Unicode文字である。`get` の `ifMatch` と `ifNoneMatch` は同時指定できず、各値は `1..256` Unicode文字とする。`put` の `ifMatch` と `ifNoneMatch` も同時指定できず、`put` の `ifNoneMatch` は `"*"` のみを受け付ける。条件不一致では何も変更せず `precondition_failed` で拒否しなければならない。
- **Range読取り:** `get` の `range` は `{ offset, length? }` とし、`offset` は `0..5,368,709,120` の整数、`length` は `1..5,368,709,120` の整数とする。`offset` が対象objectの `size` 以上であれば `range_not_satisfiable` で拒否しなければならない。`length` 省略時は末尾までを返す。応答の `size` はobject全体のbyte数、`range` は実際に返した範囲である。
- **一覧 (`list`):** `prefix` は省略時空文字列、最大 `979` UTF-8 byte。`delimiter` は省略または `1..16` Unicode文字。`limit` は省略時 `100`、指定時は `1..1000` の整数。`cursor` は不透明な `1..4096` Unicode文字とし、次頁要求へ変更せず渡す。`prefix` の後ろに `delimiter` を含むkeyは `objects` から除外し、共通prefixを重複なしで `prefixes` へ格納する。`truncated: true` の場合に限り `cursor` を返さなければならない。認識されない `cursor` は `invalid_cursor` で拒否しなければならない。
- **Multipart upload:** `partNumber` は `1..10,000` の整数、各partは最大 `5,368,709,120` byte（5 GiB）、完成objectも最大 `5,368,709,120` byte（5 GiB）とする。`createMultipartUpload` はkeyを予約せず、完了まで既存objectへ影響しない。`uploadPart` で同一 `partNumber` へ再度書き込んだ場合は当該upload内のpartを置換する。`completeMultipartUpload` の `parts` は `1..10,000` 件の配列で、入力時点で `partNumber` が厳密に昇順かつ重複なしであり、各要素が `{ partNumber, etag }` の閉じたobjectでなければならない（配列・要素の型、順序、重複、必須フィールド、または未知フィールドの違反は `TypeError`）。形が正しい場合でも、未登録のpart、ETag不一致、または最大番号以外のpartが `5,242,880` byte（5 MiB）未満もしくは非最終part間でbyte長が異なる場合は `invalid_part` で拒否し、完成objectを変更してはならない。完成時にのみ全partsを一つのobjectとして原子的に可視化する。中断後にHostが破棄したuploadへの操作は `upload_not_found` で拒否しなければならない。
- **閉じたoptions object:** optionsはすべて閉じたplain objectであり、各関数が許可するキーは `get`: `{ ifMatch, ifNoneMatch, range }`、`put`: `{ contentLength, contentType, ifMatch, ifNoneMatch }`、`list`: `{ prefix, cursor, delimiter, limit }`、`createMultipartUpload`: `{ contentType }`、`uploadPart`: `{ contentLength }` に限る。余分な位置引数、未知のoptionキー、および型・形状の不正は本文消費前に `TypeError` で拒否しなければならない。

### Binding エラー境界

すべての失敗はPromise rejectionで通知する。`Error.message` の文面は契約で固定しない。

- **`TypeError`（本文消費前に拒否）:** 引数型・形状の不正、余分な位置引数、未知のoptionキー、optionsや配列要素がplain objectでない場合、`contentLength` がown propertyとして存在し型が `number` でない場合（own propertyの `undefined` および `null` を含む）、`get`/`put` で `ifMatch` と `ifNoneMatch` を同時指定した場合、`completeMultipartUpload` の `parts` 配列の型・件数範囲外・非昇順・重複・必須フィールド欠落・未知フィールド。
- **関数固有の `Error`（`Error.name` に次の閉じたコードを設定）:**

| `Error.name` | 発生条件 |
| --- | --- |
| `invalid_key` | `key` が空、または `979` UTF-8 byteを超過した場合。 |
| `invalid_body` | `contentLength` が `number` だが非有限・小数・負数・安全整数外・5 GiB超過の場合、実byte数が申告 `contentLength` と不一致（不足・超過）の場合、streamから非 `Uint8Array` chunkを得た場合、または **`uploadPart` がpartのbyte上限（5 GiB）を超過した場合**（`put` の上限超過 `value_too_large` と区別する）。 |
| `value_too_large` | **`put` において**有効な申告 `contentLength`、文字列・`ArrayBuffer` の固有byte数、または未申告streamの実byte数が単一 `put` 上限（`314,572,800` byte）を超過した場合（有効な申告超過および既知長bodyの超過は本文消費前に拒否）、または `completeMultipartUpload` の完成objectが `5,368,709,120` byte（5 GiB）を超過した場合。 |
| `precondition_failed` | `get` または `put` の `ifMatch` / `ifNoneMatch` 条件が対象objectの現状態と一致しない場合。 |
| `range_not_satisfiable` | `get` の `range.offset` が対象objectの `size` 以上である場合。 |
| `invalid_cursor` | `list` に渡された `cursor` がHostによって認識されない、または不正な場合。 |
| `invalid_part` | `completeMultipartUpload` において、未登録partの指定、ETag不一致、または非最終partの `5,242,880` byte未満・相互長不一致がある場合。 |
| `upload_not_found` | `uploadPart`、`completeMultipartUpload`、または `abortMultipartUpload` で指定した `uploadId` が存在しない、または中断・完了済みで破棄されている場合。 |
| `backend_unavailable` | バックエンド保管領域の障害、到達不能、タイムアウト、producerの読取例外（内部診断を漏らさず変換）、または正常EOF前の取消し・切断により操作を完了できない場合。 |

## 8. 未知フィールド、旧バージョンとの境界、拡張 {#compatibility}

`spec`、`observed`、`output`、各Binding関数のoptions object、および配列要素は閉じた形であり、未知のフィールドを拒否しなければならない（無視・保持・転送してはならない）。Takoform v1のResourceおよびOperation共通エンベロープおよび `extensions` は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。Hostは本文長を厳密に検査し、申告長との不一致を保存成功にしてはならない。

本バージョン（`https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`）は、旧バージョン `https://edge.forms.takoform.com/forms/ObjectBucket/0.2.0/` および `https://edge.forms.takoform.com/forms/ObjectBucket/0.3.0/` とは独立したバージョン固定Form URLである。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行ってはならない。`WorkerVersion` は参照先Resourceの受理済みForm URLの完全一致によってBindingの挙動を選択しなければならず、呼出元フラグ、Binding名、同一kind、または既定値だけで別バージョンへ読み替えてはならない。また、v1の `edge.objects` Interfaceおよびそのdigestを本バージョンの別名として扱ってはならない。

保管規則、サイズ上限、一貫性モデル、またはBinding契約を変更する場合は、新しいForm URLを発行しなければならない。本仕様の公開は、いかなるHostまたはProviderによる対応・実装、容量、性能、可用性、または料金も保証しない。
