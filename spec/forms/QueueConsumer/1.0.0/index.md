---
title: QueueConsumer 1.0.0
description: 一つのAtLeastOnceQueueを一つのModuleWorkerへ接続する消費AttachmentのEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/
hostApi: takoform.com/v1
---

# QueueConsumer 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、一つの [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/)（`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`）を一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）へ接続する消費 Attachment を表す。キューの消費は Worker Binding ではなく、キューから Worker の `queue` handler への内向きの起動関係である。

この Resource の作成、取得、更新、削除、認可、世代管理、および管理 Operation の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。配信されるバッチ形式および settlement API の実行 ABI は [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) に従い、キュー本体およびメッセージ形式は [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) に従う。

Canonical Form URL は `https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/` である。末尾スラッシュを含む完全な文字列一致を用い、URL 正規化、リダイレクト、または別名への読み替えを行ってはならない。本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。

### 規範語と非規範記述の区別

本仕様における「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容（MAY）を表す。「例（非規範）」または「注記（非規範）」と明示した記述、ならびに JSON コード例は理解を助けるための参考情報であり、規範的な要件を追加・緩和・変更しない。

Host が `GET {root}/forms` の `FormSupport` でこの Form URL（`form: "https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載するには、本仕様の CRUD、単一 Consumer 制約、DLQ 循環禁止、バッチ配信・settlement、世代境界、および削除時の安全停止境界を一体として実装し適合しなければならない。本仕様の公開は、特定の Host または Provider による対応、稼働、容量、可用性、または性能を主張・保証しない。

## 2. 入力と既定値 {#input}

公開 `spec` は次のフィールドのみを受け付ける閉じた JSON オブジェクトである。Form 由来の既定値は存在しない。整数フィールドに対して小数、文字列、または真偽値からの暗黙変換を行ってはならない。同一 `spec` の比較（no-op `PUT` 判定を含む）は全フィールドの厳密一致で行う（`deadLetterQueue` の有無を含む）。

| フィールド | 要件、範囲 | 作成後の変更 |
| --- | --- | --- |
| `queue` | 必須の `{"resourceUid": string}`。同一 Host・同一 Principal 名前空間の [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) を参照する。 | 不変。変更不可。 |
| `worker` | 必須の `{"resourceUid": string}`。同一 Host・同一 Principal 名前空間の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) を参照する。 | 不変。変更不可。 |
| `maxBatchSize` | 必須整数 `1..100`。1 回の呼出しで渡す最大メッセージ数。 | 変更可能。 |
| `maxBatchTimeoutSeconds` | 必須整数 `0..60`。バッチを満たすために待機する最大秒数。`0` は待機しない設定を表す。 | 変更可能。 |
| `maxConcurrency` | 必須整数 `1..250`。同時に実行するバッチ数の上限。 | 変更可能。 |
| `maxRetries` | 必須整数 `0..100`。初回配信後の再配信上限回数（最大配信回数は `1 + maxRetries`）。 | 変更可能。 |
| `retryDelaySeconds` | 必須整数 `0..43200`。失敗または明示的 retry（遅延省略時）のメッセージを再配信可能にするまでの既定遅延秒数。 | 変更可能。 |
| `deadLetterQueue` | 任意の `{"resourceUid": string}`。同一 Host・同一 Principal 名前空間の [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) を参照する。省略時は最大配信回数到達後のメッセージを破棄する。 | 変更・省略可能。 |

### 入力検証コード、占有制約、および循環・Deployment 検査

Host は CREATE および PUT の受理前に、副作用を起こさず次をすべて検証しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

1. **構文およびフィールド検証:** `spec` または入れ子参照オブジェクトの未知キー、余分なキー、型不正、範囲外は、`400 invalid-request`（HTTP/JSON エンベロープ違反）または `422 invalid-spec`（Form 入力仕様違反）で拒否しなければならない。特に `deadLetterQueue: null` は `422 invalid-spec` で拒否しなければならない（DLQ を解除するには `PUT` の `spec` から `deadLetterQueue` キー自体を省略する）。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。
2. **自己 DLQ の禁止:** `deadLetterQueue.resourceUid === queue.resourceUid` の場合、Host は副作用前に **`422 invalid-spec`** で拒否しなければならない。
3. **参照先の一致と認可:** `queue`、`worker`、および指定時の `deadLetterQueue` は、いずれも同一 Host・同一 Principal 名前空間に存在する生存中（live）かつ確認済み（`confirmed !== null`、`phase !== "deleting"`）の Resource であり、Form URL がそれぞれ `https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/` または `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（あるいはそれぞれの `1.0.0/` 対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に完全一致し、かつ呼出者に各参照先の読取り・参照および接続（対象への変更）権限がなければならない（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・参照不能な参照先は `422 reference-not-found`、参照可能だが必要な接続・変更権限を欠く場合は `403 forbidden`、Form URL 不一致は `422 invalid-spec`、参照先が `confirmed: null` または `deleting` の場合は `409 dependency-conflict` で拒否しなければならない。名前や「最新」からの再解決を行ってはならない。
4. **キュー単一占有と Worker 多重消費:**
   - 1 つの `AtLeastOnceQueue` UID が持てる削除未完了の `QueueConsumer` は、`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズ（受理済み作成 Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部消費接続・custody・バッチ配送が一切生じていないことが証明済みの未成立 `error` Resource を除く）を通じて**高々 1 つ**である。同一 `queue` に対する 2 つ目の `QueueConsumer` 作成は、副作用前に `409 dependency-conflict` で拒否しなければならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に単一 Consumer 占有、DLQ 循環、および有効 Deployment 整合性を改めて検証しなければならない。
   - 一方、1 つの `ModuleWorker` UID は、複数の別個の `QueueConsumer` Resource を通じて複数の異なる `AtLeastOnceQueue` Resource を消費してよい。
5. **複数段 DLQ 循環の禁止:** 削除未完了のすべての `QueueConsumer`（受理済みで未完了の作成・更新 Operation の適用予定を含み、上記第 4 項の未成立・無効果 `error` Resource を除く）が形成する有向辺 `queue -> deadLetterQueue` のグラフに長さ 2 以上の循環が生じる作成・更新は、副作用前に **`409 dependency-conflict`** で拒否しなければならない（DLQ 転送時に `attempts` が `1` へリセットされるため、無限ループを構造的に防止する）。
6. **有効 Deployment と `queue` handler 検証:** 参照先 `worker` には、有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が `queue` handler を宣言・export していなければならない。有効 Deployment が不在の場合、またはいずれかの weighted Version が `queue` handler を欠く場合は、副作用前に `409 dependency-conflict` で拒否しなければならない。対象 Worker の Deployment に対する変更または削除 Operation が並行進行中である場合は、副作用前に `409 resource-busy` で拒否し、相互デッドロックを起こしてはならない。

例（非規範）: `spec` の記述例（UID は説明用の架空値）。

```json
{
  "queue": { "resourceUid": "queue-uid" },
  "worker": { "resourceUid": "worker-uid" },
  "maxBatchSize": 10,
  "maxBatchTimeoutSeconds": 5,
  "maxConcurrency": 4,
  "maxRetries": 3,
  "retryDelaySeconds": 30
}
```

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form URL に対する `FormSupport` において `privateInputs: false` を広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` の値にかかわらない）。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前に、HTTP/JSON エンベロープ違反、`privateInputs` がオブジェクト以外の値、または `privateInputs` 内の非文字列メンバー値を `400 invalid-request` で拒否し、文字列マップ（空オブジェクト `{}` を含む）の `privateInputs` の存在を `422 invalid-spec` で拒否しなければならない（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

初回の確定観測が完了する前の `confirmed` は `null`、`observed` は `{}`、`observedAt` は `null` である。確定後は `confirmed.generation` と `confirmed.spec` が最新の確認済み構成を表す。確定観測後の `observed` は次の真偽値フィールドのみを持つ閉じたオブジェクトであり、未知のフィールドを含めてはならない。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `queueExists` | 任意、`boolean` | 参照先 `queue` の実在が確認済みなら `true`、権威ある確認により不在なら `false`。確認できない場合は省略する。 |
| `workerExists` | 任意、`boolean` | 参照先 `worker` の実在が確認済みなら `true`、権威ある確認により不在なら `false`。確認できない場合は省略する。 |
| `consumerAttached` | 任意、`boolean` | この Attachment が有効に接続・稼働していることを確認済みなら `true`、権威ある確認により未接続なら `false`。確認できない場合は省略する。 |

一時的な障害やタイムアウトにより確認できない項目は省略しなければならず、未確認を `false` として捏造してはならない。`false` は権威ある確認による不在・未接続のみに用いる。

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host は実行先を変更せず、管理 Operation を作らず、`generation`・`confirmed`・`phase` を変えずにライブ状態を照会して `observed` と `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。Attachment が実行先で権威ある形で未接続・不在と確認された場合は HTTP `404` ではなく `200` で `consumerAttached: false`（および権威ある確認が取れた `queueExists` / `workerExists`）を返さなければならない。

例（非規範）: 確定観測後の `observed` 例。

```json
{
  "queueExists": true,
  "workerExists": true,
  "consumerAttached": true
}
```

`output` は常に `{}` である。本 Form は利用可能状態を別途定義しない。Attachment の作成・更新成功は設定が受理されたことを意味するにとどまり、Worker handler の成功、キューが空であること、またはアプリケーションの健全性を保証しない。

## 5. 操作、ライフサイクル、管理失敗 {#lifecycle}

- **CREATE（作成）:** `POST {root}/resources` は `Idempotency-Key` を必須とし、第 2 節のすべての検証を通過した後に、この Attachment を作成して消費接続を有効化する。
- **READ（取得）:** `GET {root}/resources/{uid}` は Attachment の管理記録、`spec`、および最後に確定観測した `observed` を返す（`?refresh=true` 指定時は §4 に従う）。`GET` によってメッセージ配信を開始したり、設定修復を行ったりしてはならない。
- **UPDATE（更新）:** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` 全体を置換する。不変の `queue` または `worker` を変更する要求は副作用前に `422 invalid-spec` で拒否しなければならない。`deadLetterQueue` を省略した場合は DLQ 設定を解除する。他の可変設定（`maxBatchSize`、`maxBatchTimeoutSeconds`、`maxConcurrency`、`maxRetries`、`retryDelaySeconds`、`deadLetterQueue`）を変更する場合も、第 2 節の制約検証が完了するまで適用してはならない。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true`:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、正規化後の `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作成せず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト修復には `force: true` を用いる（`phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。
  - **PUT 時の進行中バッチ設定世代境界:** `PUT` により可変設定を更新する場合、旧設定世代のもとですでに claim（引当）済みの進行中バッチは、claim 時点の世代スナップショットに従って settlement・再試行・DLQ 判定を完了しなければならない（あるいは Host が旧世代の custody を安全に drain・退役させてから新世代を有効化する）。単一の進行中バッチに対して旧世代と新世代の規則を混在させて適用してはならない。
- **DELETE（削除）:** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、この Attachment の接続のみを解除する。参照先 `queue`、`worker`、および `deadLetterQueue` を削除してはならず、未処理メッセージを別キューへ移してはならない。実行先で接続が既に不在であると権威ある形で確認できた場合は削除を完了とし、削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。
  - **未 settled メッセージの保護と停止境界（強制フェンス付きリース回収を含む）:** キューに未 settled メッセージが残存していても、Attachment 解除によってそれらを暗黙に ACK してはならない。Host は、新規バッチの引当を閉じたうえで、進行中の全 handler 実行について **(a) 実行終了と settlement の確定**、または **(b) プラットフォームによる異常終了・退避（eviction）等で完了通知が失われた場合において、当該バッチの有界実行 lease が満了しかつバッチに発行された fencing token およびすべての Binding / settlement capability が同期的に失効・遮断されて旧実行が一切の観測可能な副作用や settlement を確定できない状態** を証明し、未 settled メッセージを安全に再配信可能な状態（`attempts === 1 + maxRetries` に達したものは §7.3 に従う DLQ 転送または破棄）へ戻してから DELETE Operation を完了にしなければならない。停止境界の確定途上で部分進捗が確認されている間は `status: "pending"`・`reconciling: false`・`effect: "partial"` を、停止境界や結果を安全に確定できない間は `status: "pending"`・`reconciling: true`・`effect: "unknown"` を維持しなければならない。

### 応答喪失時の回復と並行制御 {#recovery}

この Resource に対して非終端（`status: "pending"`）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない（同一の認証主体・経路・本文・`Expected-Generation`・`Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従い、`GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、同じ認証主体、同じ HTTP 経路、同じ要求本文、同じ `Expected-Generation`（必須ルートの場合）、同じ `Idempotency-Key` を再送して元の結果（Operation または no-op `PUT` の `204`）を取得する。`replayWindowSeconds` を過ぎた場合、または Operation 保持期間外になった場合は、`GET` で対象 Resource および既存 Operation の状態を照合してから次の操作を判断しなければならない。タイムアウトや接続切断だけを根拠に成功・失敗・無効果を推定してはならず、別の名前や新しい UID で盲目的に Consumer を追加作成してはならない。

Host は副作用を起こす前に、Resource UID、Operation ID、generation、および実行基盤との所有対応記録を永続化し、再起動後も未完了 Operation の照合を継続しなければならない。Operation `status` は `"pending" | "succeeded" | "failed"` の 3 状態と真偽値 `reconciling` で表す。外部設定の反映が一部のみ確定して進行中の場合は `status: "pending"`・`reconciling: false`・`effect: "partial"` とし、結果を確定できない場合（応答喪失や再起動後を含む）は `status: "pending"`・`reconciling: true`・`effect: "unknown"` に保つ。`status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは、当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。`effect: "none"` は外部基盤に一切の副作用が生じていないと証明できた場合にのみ使用する。Resource が `phase: "error"` になった場合、失敗要約は Operation 保持期限経過後も `Resource.lastError` に保持され（`phase: "idle"` 遷移時に `null`）、クライアントは同一 Resource UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって、その同一 UID 上で状態を収束または後始末できなければならない。

データ面の未 settled メッセージは、durable な ACK が確定するまで再配信義務として保持しなければならない。Host 再起動後も settlement 記録および未 settled 状態を復元しなければならず、再起動やタイムアウトから ACK 済みと推測してはならない。ACK または retry 要求の結果が不明な場合は同じ batch / message 識別子を照合し、処理済みと確定しない限りメッセージを消失扱いにしてはならない。

受理前の同期拒否は Takoform v1 の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の管理 Operation が終端失敗（`failed`）となる場合、本 Form が用いる Form 定義 `error.code` は以下の閉じた集合に限る（加えて Takoform v1 Core の一般失敗コード `execution_failed` を使用してよい）。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合時に、単一 Consumer 占有違反、参照先 Resource の不在・削除競合、または有効 Deployment 不在等の依存競合が確定した。 |
| `handler_mismatch` | 受理後の照合時に、参照先 Worker の有効 Deployment における weighted Version が `queue` handler を提供していないことが確定した。 |
| `dlq_cycle` | 受理後の照合時に、dead-letter 参照グラフに循環が生じることが確定した。 |
| `retirement_failed` | 削除または世代切替時に、進行中バッチの安全な停止境界または custody 退役を確認できなかった。 |
| `backend_unavailable` | キュー基盤または実行基盤の障害・到達不能により、Attachment の確保、更新、再照合、または解除を完了できなかった。 |
| `cleanup_failed` | 削除または失敗後の後始末において、消費設定の解除を完了できなかった。 |

## 6. 参照、所有、削除の範囲 {#ownership}

この Resource が所有するのは、本 `QueueConsumer` Attachment のみである。`queue`、`worker`、および任意の `deadLetterQueue` は `{"resourceUid": "..."}` による同一 Host・同一 Principal 名前空間の不変・厳密な Form URL 参照であり、名前変更や削除・再作成後に別 Resource へ自動的に付け替えてはならない。参照の存在自体は管理操作または実行時の利用権限を付与しない。

### 4 つの削除・変更保護境界

本 `QueueConsumer` が削除未完了である間（作成 Operation を受理済みの状態を含むすべての生存（live）フェーズ）、Host は以下の 1〜3 の操作を副作用前に **`409 dependency-conflict`** で拒否しなければならず、さらに第 4 項については第 2 節第 4 項に定める未成立・無効果の `error` フェーズ例外（初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、外部消費接続・custody 0 件）に該当する場合を除き副作用前に **`409 dependency-conflict`** で拒否しなければならない。

1. 参照先 **`queue`**（[AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/)）の DELETE。
2. 参照先 **`deadLetterQueue`**（設定されている場合の [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/)）の DELETE。
3. 参照先 **`worker`**（[ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)）の DELETE。
4. 参照先 `worker` の有効な **`WorkerDeployment`**（[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment`）の DELETE、または `queue` handler を宣言していない weighted Version を選択しようとする配分更新。なお、当該 Deployment の変更・削除と本 `QueueConsumer` の管理操作が並行競合する場合は、相互デッドロックを避けつつ `409 resource-busy` で直列化しなければならない。

本 `QueueConsumer` の削除は接続のみを外し、参照先の Queue、Worker、dead-letter Queue、または格納メッセージを一切連鎖削除してはならない。

### データアクセスと離脱猶予（Exit Grace）

本 Form は独立した利用者データを所有しない（キュー内メッセージは [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) が所有する）。Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に Host が `Resource.settlement.paused: true` とする場合、新規バッチの引当・配信のみを一時停止してよい（未 settled メッセージを暗黙 ACK・破棄してはならない）。この一時停止は参照先の Queue・dead-letter Queue・Worker を削除せず、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を妨げてはならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。課金が再有効化されると `paused: false` へ復帰し、消費配信を再開する。

## 7. 配信モデル、バッチ Settlement、DLQ 転送 {#interface}

### 7.1 バッチ配信と At-Least-Once 保証

Host は参照先 Worker の有効 Deployment が選択した Version の `queue` handler へ、[ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) 所定の `QueueBatch` オブジェクトを渡して呼び出す。

- 1 バッチは `1..maxBatchSize`（最大 100）件の順序付きメッセージを含む。
- 各メッセージは、1〜256 文字の安定した不透明 `id`、UTC Unix エポックミリ秒の非負整数 `timestampMillis`、元の不透明バイト列（0〜127,000 bytes）のコピーである `body: Uint8Array`（文字列や JSON へ暗黙変換しない）、および初回 `1` から始まる整数 `attempts` を持つ。
- バッチは 1〜256 文字の `batchId` と、対象 Queue Resource の `name` そのまま（1〜128 文字）を `queue` プロパティとして持つ。
- 配信は at-least-once であり、順序は保証されない。同一メッセージが複数回、または送信順と異なる順序で届き得るため、handler の外部副作用は冪等に設計しなければならない。

### 7.2 バッチ Settlement メソッドとエラー境界

settlement メソッドは当該 `batch` オブジェクトへ束縛されており、JavaScript 呼出しに `batchId` を渡さない。これは Takoform v1 の管理 HTTP API ではなく、配信中メッセージのデータ面 settlement である。`env` の queue producer Binding にこれら settlement メソッドを露出してはならない。

| JavaScript 操作 | 引数 | 成功結果 | 拒否時の `Error.name` |
| --- | --- | --- | --- |
| `batch.acknowledge(messageId)` | このバッチ内の `messageId`（文字列、1〜256 文字） | `Promise<undefined>` | `unknown_batch`, `unknown_message`, `already_settled`, `backend_unavailable` |
| `batch.retry(messageId, delaySeconds?)` | バッチ内 `messageId`；任意の整数遅延 `0..43200`（省略時は `retryDelaySeconds`） | `Promise<undefined>` | `unknown_batch`, `unknown_message`, `already_settled`, `backend_unavailable` |
| `batch.acknowledgeAll()` | なし | `Promise<undefined>` | `unknown_batch`, `backend_unavailable` |
| `batch.retryAll(delaySeconds?)` | 任意の整数遅延 `0..43200`（省略時は `retryDelaySeconds`） | `Promise<undefined>` | `unknown_batch`, `backend_unavailable` |

エラー境界は [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) と完全に一致しなければならない。

- **`TypeError` で拒否する条件:** `messageId` が文字列でない場合、`delaySeconds` が `undefined` 以外で有限整数でない値（小数、`NaN`、`±Infinity`、文字列、`null` 等）または `0..43,200` の範囲外である場合、または余分な位置引数が渡された場合、Host は settlement を実行せず返却 Promise を `TypeError` で reject しなければならない。
- **`Error.name` による拒否:**
  - `unknown_batch`: 未知のバッチ、またはバッチ lease の有効期限が切れている。
  - `unknown_message`: 指定された `messageId` がこのバッチに含まれていない。
  - `already_settled`: `acknowledge(messageId)` または `retry(messageId, ...)` を、すでに settle 済みのメッセージに対して再呼出しした（一度確定した settlement 結果は反転できない）。
  - `backend_unavailable`: 基盤障害またはタイムアウトにより durable な settlement を確定できない。
- **`acknowledgeAll()` / `retryAll()` の冪等挙動:** これらは当該バッチ内で**まだ settle されていない残余メッセージのみ**を対象とし、すでに settle 済みのメッセージ結果を反転しない。一部またはすべてのメッセージがすでに settle 済みで残余が 0 件の場合であっても、バッチ lease が有効であれば `undefined` で resolve しなければならず、未 settle 件数が 0 であることだけを理由に `already_settled` で拒否してはならない。
- **Handler 終了時の既定 settlement とバッチ lease 期限切れ回収:**
  - handler が例外なく return / resolve した場合、Host は当該バッチの残余未 settled メッセージをすべて acknowledge する。
  - handler が同期 throw または返却 Promise が reject した場合、Host はすでに明示的に settle された結果を維持したまま、残余未 settled メッセージをすべて `retryDelaySeconds` の遅延で retry する。
  - 実行基盤による異常終了や退避（eviction）等で完了通知が戻らない場合であっても、バッチの有界実行 lease が満了し、かつ当該バッチの fencing token と発行済み Binding / settlement capability が失効して旧実行が二度と副作用・settlement を確定できないと保証された時点で、Host は残余未 settled メッセージを安全に retry（または上限到達時の DLQ 転送・破棄）へ進めてよい。

### 7.3 再試行上限到達と Dead-Letter Queue 転送の障害境界

`maxRetries` は初回配信後の再配信回数であり、最大配信回数は `1 + maxRetries` である。`attempts === 1 + maxRetries` の配信が retry（明示的 `retry` / `retryAll`、handler 例外、または lease 期限切れを含む）によって再試行上限を使い切った場合、Host は次のとおり処理する。

- `deadLetterQueue` が省略されている場合: 当該メッセージを破棄する。
- `deadLetterQueue` が設定されている場合: 当該メッセージの元の `body` バイト列を `deadLetterQueue` へ新しいメッセージとして転送する。転送先キューでは新しい `messageId` と新しい `timestampMillis` が付与され、`attempts` は `1` にリセットされる。元メッセージとの対応を表す移植可能なメタデータは定義しない。
- **DLQ 転送中の障害境界（二重喪失の禁止）:** `attempts === 1 + maxRetries` に達し `deadLetterQueue` が設定されているメッセージの転送途中で Host 障害やプロセス停止が発生した場合、Host は**転送元キューと `deadLetterQueue` の双方から当該メッセージを黙って消失させてはならない**。回復時には at-least-once の原則に従い、`deadLetterQueue` への重複投入または転送元キューからの再配信のいずれかが生じてよいが、双方からの暗黙喪失は厳格に禁止する。

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、参照オブジェクト、`observed`、`output`、および JavaScript Interface の呼出しオブジェクト・位置引数は閉じた形であり、未知のフィールドや未知の引数を拒否しなければならない（無視・保存・転送してはならない）。入力や配信意味を変更・拡張する場合は新しい Form URL を発行する。

本バージョン（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/QueueConsumer/0.3.0/` から完全に独立した契約である。旧バージョン URL との同一視、リダイレクト、暗黙の読み替え、および自動移行を行ってはならない。

本仕様の公開は、いかなる Host または Provider による対応、実装、容量、配信遅延、可用性、料金、またはアプリケーション稼働も保証しない。
