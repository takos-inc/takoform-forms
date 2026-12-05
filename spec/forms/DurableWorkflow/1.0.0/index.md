---
title: DurableWorkflow 1.0.0
description: 履歴replayとdurable stepを持つWorkflow classの同一性と実行契約を定めるEdge Form仕様。
formUrl: https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/
hostApi: takoform.com/v1
---

# DurableWorkflow 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）が export する単一の Workflow class について、その論理的な同一性、instance ID 空間、durable step 履歴、および待機イベントキューを定める。個別の Workflow instance はこの Resource が所有する実行データであり、個別の Takoform Resource ではない。実行コードは当該 Worker の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が選択する weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）から得る。

この Resource の作成、取得、更新、削除、認可、世代管理、および管理 Operation の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。一方、Caller Binding の `create`・`get`・`status`・`sendEvent`・`terminate` および実行時の `step.do`・`step.sleep`・`step.waitForEvent` はデータ面の実行契約であり、Takoform v1 の管理 Operation や `Idempotency-Key` を引数に取らない。

Canonical Form URL は `https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/` である。末尾スラッシュを含む完全な文字列一致を用い、URL 正規化、リダイレクト、または別名への読み替えを行ってはならない。本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。

### 規範語と非規範記述の区別

本仕様における「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容（MAY）を表す。「例（非規範）」または「注記（非規範）」と明示した記述、ならびに JSON コード例は理解を助けるための参考情報であり、規範的な要件を追加・緩和・変更しない。

Host が `GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載するには、本仕様の CRUD、instance ライフサイクル、durable step、決定的 replay、owner fencing、安全な停止・退役検証、データアクセス／離脱猶予、および削除 purge の全条件を一体として満たさなければならない。本仕様の公開は、特定の Host または Provider による対応、稼働、容量、可用性、または性能を主張・保証しない。

## 2. 入力と既定値 {#input}

公開 `spec` は次の 2 フィールドのみを必須とする閉じた JSON オブジェクトである。Form 由来の既定値は存在しない。同一 `spec` の比較（no-op `PUT` 判定を含む）は `worker.resourceUid` および `className` の厳密一致で行う。

| フィールド | 型・要件 | 作成後の変更 |
| --- | --- | --- |
| `worker` | 必須の `{"resourceUid": string}`。同一 Host・同一 Principal 名前空間に存在する [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) の Resource UID を指す。 | 不変。変更不可。 |
| `className` | 必須の `string`。`^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` に一致し、かつ main ES module の有効な named export 識別子でなければならない。`"default"`、`"__proto__"`、`"eval"`、`"arguments"`、および ECMAScript の予約語（キーワード、将来予約語、strict mode 予約語、`null`、`true`、`false` を含む export 識別子として使用できない語）は許可しない。 | 不変。変更不可。 |

`spec` または入れ子の参照オブジェクトに未知のキー、`null`、配列、プリミティブ値、あるいは上記制約に違反する値が含まれる場合、Host は副作用を起こす前に `400 invalid-request`（HTTP/JSON エンベロープ違反）または `422 invalid-spec`（Form 入力仕様違反）で拒否しなければならない。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。

### 参照検証、一意性、および Deployment ABI の事前検査

Host は CREATE 要求を受理する前に、副作用を起こさず次をすべて検証しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

1. **参照先 Worker の検証:** `worker.resourceUid` が同一 Host・同一 Principal 名前空間の生存中（live）かつ確認済み（`confirmed !== null`、`phase !== "deleting"`）の Resource を指し、その Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に完全一致し、かつ呼出者にその Worker の読取り・参照および接続（対象への変更）権限があること（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・参照不能な参照先は `422 reference-not-found`、参照可能だが必要な接続・変更権限を欠く場合は `403 forbidden`、Form URL 不一致は `422 invalid-spec`、参照先が `confirmed: null` または `deleting` の場合は `409 dependency-conflict` で拒否しなければならない。UID 参照を名前や「最新」へ再解決してはならない。
2. **`(worker, className)` の一意性:** 同一の `worker.resourceUid` と `className` の組を持つ削除未完了の `DurableWorkflow`（`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズおよび受理済み作成 Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部 instance 空間・履歴・custody が一切生じていないことが証明済みの未成立 `error` Resource を除く）は高々一つとする。重複作成は副作用前に `409 dependency-conflict` で拒否しなければならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に `(worker, className)` の一意性に加えて、下記第 3 項の有効 Deployment および適用予定配分の Workflow class ABI 検査を改めて検証しなければならない。
3. **有効 Deployment と適用予定配分の ABI 検査:** Workflow 作成要求の受理前に、Host は「現在有効な Deployment の配分」と「先に受理された未完了の Deployment 作成・配分更新の適用予定」（[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) および受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL を含む）に含まれるすべての weighted Version（[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) およびその Deployment が対応するバージョン）について、この `className` が第 7.2 節の Workflow class ABI を満たすことを検証しなければならない。
   - 対象 Version に `className` の欠落または ABI 不適合が確定した場合は、副作用前に `409 dependency-conflict` で拒否し、既存の Deployment とその配分を変更してはならない。
   - 対象 Version の検証が未完了で判定できない場合、または競合する Deployment 変更の進行中は、副作用前に `409 resource-busy` で拒否しなければならない。未検証を不適合と断定してはならない。
   - 有効な Deployment も、先に受理された未完了の Deployment 作成・配分更新も存在しない場合は、Deployment に先行する Workflow 作成を許可しなければならない。この場合、全 weighted Version に適合する class が揃う有効な Deployment が成立するまで `observed.ready` を `true` にしてはならない。
4. **受理済み Operation の保護:** 受理済み Operation の結果を後から HTTP の事前拒否へ置き換えてはならない。

例（非規範）: `spec` の記述例（UID は説明用の架空値）。

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "className": "ReportWorkflow"
}
```

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form URL に対する `FormSupport` において `privateInputs: false` を広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` の値にかかわらない）。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前に、HTTP/JSON エンベロープ違反、`privateInputs` がオブジェクト以外の値、または `privateInputs` 内の非文字列メンバー値を `400 invalid-request` で拒否し、文字列マップ（空オブジェクト `{}` を含む）の `privateInputs` の存在を `422 invalid-spec` で拒否しなければならない（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

初回の確定観測が完了する前の `confirmed` は `null`、`observed` は `{}`、`observedAt` は `null` である。確定後は `confirmed.generation` および `confirmed.spec` が最新の確認済み構成を表す。確定観測後の `observed` は正確に次の 2 フィールドのみを持つ閉じたオブジェクトであり、未知のフィールドを含めてはならない。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `ready` | `boolean` | 有効な Deployment が存在し、全 weighted Version が本 `className` の Workflow class ABI を満たし、Host が新規 instance の作成を受理できる状態であれば `true`、そうでなければ `false`。 |
| `instanceCounts` | オブジェクト | 7 状態それぞれの件数を持つ閉じたオブジェクト。必須キーは `queued`、`running`、`sleeping`、`waiting`、`complete`、`errored`、`terminated` の正確に 7 つであり、各値は非負安全整数でなければならない。 |

観測値は `observedAt` および `confirmed`（`confirmed.generation`・`confirmed.spec`）時点のものであり、通常の `GET`（`refresh` 省略または `"false"`）での即時同期照会を保証する必要はない。一時的な障害やタイムアウトにより外部状態を確定できない場合、Host は `ready: false` や `0` を捏造せず、最後に確定観測した `observed` と `observedAt` を保持しなければならない（初回観測前であれば `{}` と `null` を維持する）。

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host は実行先を変更せず、管理 Operation を作らず、`generation`・`confirmed`・`phase` を変えずにライブ状態を照会して `observed` と `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。Workflow 実体または有効 Deployment が実行先で権威ある形で不在と確認された場合は HTTP `404` ではなく `200` で `ready: false` かつ `instanceCounts` の 7 項目すべてが `0` の `observed` を返さなければならない。

`ready: true` は新規 instance を受理できることだけを表し、アプリケーションの成功や外部到達性を保証しない。削除（DELETE）が完了した時点の最終確定 `observed` は、`ready: false` かつ `instanceCounts` の 7 項目すべてが `0` でなければならない。

`output` は常に `{}` である。

例（非規範）: 確定観測後の `observed` 例。

```json
{
  "ready": true,
  "instanceCounts": {
    "queued": 1,
    "running": 2,
    "sleeping": 4,
    "waiting": 3,
    "complete": 120,
    "errored": 2,
    "terminated": 1
  }
}
```

## 5. 操作、ライフサイクル、管理失敗 {#lifecycle}

- **CREATE（作成）:** `POST {root}/resources` は `Idempotency-Key` を必須とし、第 2 節の検証通過後、新しい Resource UID と空の instance ID 空間を確保する。
- **READ（取得）:** `GET {root}/resources/{uid}` は Resource の管理記録、`spec`、および最後に確定観測した `observed` を返す（`?refresh=true` 指定時は §4 に従う）。`GET` は instance の実行や修復を開始してはならない。管理記録がある間、実行基盤の一時的不在を `404` に置き換えてはならない。
- **UPDATE（更新）:** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` の全体置換を行う。作成時と同一の `worker` および `className` のみを受け付け、異なる値への変更要求は副作用前に `422 invalid-spec` で拒否しなければならない。コードの昇格は Deployment で行い、本 Resource の `PUT` で既存の実行履歴を改変・移行してはならない。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true` 再照合の非中断保証:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、正規化後の `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作成せず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト確認を行う場合は `force: true` を指定する（`phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。これら再照合 `PUT` は、実行中の instance の owner fencing や中断、予定された起床（`sleep`・retry・timeout）、および `sendEvent` 配送を妨げてはならない。受理遮断と owner fencing を行うのは明示的な `DELETE` のみである。
- **DELETE（削除）:** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とする。
  1. 削除が完了していない [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（または本 Form URL を参照する削除未完了の WorkerVersion）の `workflowBindings` から本 Resource UID への参照が残る間、Host は副作用前に `409 dependency-conflict` で拒否しなければならない。その Version が weighted であるかどうかを問わない。
  2. Binding 参照がすべて解消された後、本 Resource の明示的な `DELETE` は、この UID に属する `queued`、`running`、`sleeping`、`waiting` を含むすべての instance を一括して廃止できる。利用者が事前に各 instance へ `terminate()` を呼んだり、terminal 状態への遷移を待ったりする必要はない。
  3. Host はまず新規の `create`、`sendEvent`、および起床（wake）の受理を閉じ、全実行 owner を fence し、将来の continuation を取消し、すべての child 実行 context の安全な停止・退役（ランタイムによる物理的終了確認、または単調 owner fencing token が全 step 履歴・イベントキュー・Binding・外部副作用 capability で同期的に強制遮断され有界実行リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認してから、この UID に属する全 instance ID、step 履歴、および未一致 event を完全に purge する。実行先で既に不在であると権威ある形で確認できた場合は削除を完了とする。
  4. Host は停止・退役、fence、および purge を証明できるまで DELETE Operation を成功にしてはならない。古い owner token は fence 後にいかなる commit も行えてはならない。単なる Promise rejection や未強制の DB フラグだけを停止・退役の証明としてはならない。
  5. 削除完了後に同じ Resource 名で再作成しても、それは新しい Resource UID と空の履歴である。削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。

### 応答喪失時の回復と並行制御 {#recovery}

この Resource に対して非終端（`status: "pending"`）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない（同一の認証主体・経路・本文・`Expected-Generation`・`Idempotency-Key` による冪等再送を除く）。短時間の並行変更による `resource-busy` と、存続する Binding や依存による `dependency-conflict` は明確に区別しなければならない。

CREATE / PUT / DELETE の応答を失った場合、クライアントは [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従い、`GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、同じ認証主体、同じ HTTP 経路、同じ要求本文、同じ `Expected-Generation`（必須ルートの場合）、同じ `Idempotency-Key` を再送して元の結果（Operation または no-op `PUT` の `204`）を取得する。`replayWindowSeconds` を過ぎた場合、または Operation 保持期間外になった場合は、`GET` で対象 Resource と既存 Operation の状態を照合してから次の操作を判断しなければならない。タイムアウトや切断だけを根拠に成功・失敗・無効果を推定して別 UID を作り直してはならない。

Host は副作用を起こす前に、Resource UID、Operation ID、generation、および実行基盤との所有対応記録を永続化しなければならない。Operation `status` は `"pending" | "succeeded" | "failed"` の 3 状態と真偽値 `reconciling` で表す。DELETE の drain・停止確認・purge の途中で Host が障害停止または再起動した場合でも、Host は新規 `create` / `sendEvent` / wake の遮断を維持したまま、部分進捗が確定して進行中の間は `status: "pending"`・`reconciling: false`・`effect: "partial"`、結果を確定できない間は `status: "pending"`・`reconciling: true`・`effect: "unknown"` として保持し、再起動後に同一 Operation での停止確認と purge を継続しなければならない。タイムアウトだけを理由に `effect: "none"` と判定してはならず、`status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。`effect: "none"` は副作用が一切生じていないと証明できた場合にのみ使用する。

Resource が `phase: "error"` になった場合、失敗要約は Operation 保持期限経過後も `Resource.lastError` に保持される（`phase: "idle"` 遷移時に `null`）。クライアントは同一 Resource UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって、その同一 UID 上で状態を収束または後始末できなければならない。

受理前の同期拒否は Takoform v1 の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の管理 Operation が終端失敗（`failed`）となる場合、本 Form が用いる Form 定義 `error.code` は以下の閉じた集合に限る（加えて Takoform v1 Core の一般失敗コード `execution_failed` を使用してよい）。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の `workflowBindings` 参照または重複 Workflow 等の依存競合が確定した。 |
| `class_abi_mismatch` | 受理後の照合において、有効 Deployment の weighted Version が本 `className` の Workflow class ABI を満たさないことが確定した。 |
| `retirement_failed` | 削除時に実行中 context の安全な停止・退役（物理的終了または強制フェンス付きリース境界）または owner fencing を確認できなかった。 |
| `cleanup_failed` | 削除または失敗後の後始末において、この Workflow UID の instance ID、step 履歴、または未一致 event の purge を完了できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な到達不能により、Workflow の確保、再照合、または解放を完了できなかった。 |

## 6. 参照、所有、削除の範囲 {#ownership}

この Resource が所有するのは、本 Workflow UID、その instance ID 空間、step 履歴、未一致 event キュー、および continuation である。`worker` 参照は同一 Host・同一 Principal 名前空間の `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または第 2 節の規則に従い `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に UID および受理済み exact Form URL で固定され、参照の存在自体は管理操作やデータ面操作の認可を付与しない。

- **`workflowBindings` による本 Resource の削除保護:** 削除未完了の `WorkerVersion` の `workflowBindings` が本 UID を参照している間（weighted か否かを問わない）、Host は本 `DurableWorkflow` の DELETE を副作用前に `409 dependency-conflict` で拒否しなければならない。
- **参照先 ModuleWorker の削除保護:** 本 `DurableWorkflow` が削除未完了である間（作成 Operation を受理済みの状態を含むすべての生存（live）フェーズ）、Host は参照先 `ModuleWorker` の DELETE を副作用前に `409 dependency-conflict` で拒否しなければならない。
- **休眠 instance と旧 WorkerVersion 削除の独立性:** `sleeping`、`waiting`、または terminal 状態の instance とその履歴は本 `DurableWorkflow` UID のデータであり、稼働中の実行 context がない限り古い `WorkerVersion` の削除を妨げてはならない。
- **連鎖削除の禁止:** 本 Resource の削除は、Worker、WorkerVersion、WorkerDeployment、他 Resource、または外部データを連鎖削除してはならない。

### データアクセスと離脱猶予（Exit Grace）

本 Form は永続的な Workflow instance ID 空間、durable step 履歴、出力・エラー記録、および待機イベントキューを所有するため、認可された Principal は明示的な `DELETE` の前および Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に、`PUT {root}/resources/{uid}` を必要とせず（かつ `output` へ秘密値を置くことなく）instance 状態および step 履歴を読み取り・エクスポートできなければならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。

- **確認およびエクスポート・移行経路:** 認可された Principal は `GET {root}/resources/{uid}?refresh=true` で `ready` と 7 状態の `instanceCounts` を確認し、実行が一時停止されていない間は既存の Caller Binding `get()` / `status()`、または Host が `Discovery.extensions` で広告する `{root}/ext/...` エクスポート経路（もしくはクライアント指定のデータ面認証情報）を用いて instance 状態・step 履歴・出力・未消費イベントを読み取り・エクスポートし、別 Host 上の代替 `DurableWorkflow` での再作成や引き継ぎに利用できる。
- **離脱猶予中の `paused: true` 挙動:** Settlement Profile の離脱猶予中に Host が `Resource.settlement.paused: true` とする場合、Host は新規 `create()` 受付（`workflow_not_ready` または `backend_unavailable`）および予定された step / 起床進行を一時停止してよいが、保持済み instance 履歴・`sleeping` / `waiting` チェックポイント・未消費イベントを改変または早期 purge してはならず、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、Host 広告の `{root}/ext/...` エクスポート経路、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を `exitDeadline` まで利用可能に保たなければならない。課金が再有効化（`/fund` または `/billing`）されると `paused: false` へ復帰し、一時停止していた continuation / 起床および `create()` 受付を再開する。

## 7. Caller Binding、Class ABI、Replay、Step {#interface}

### 7.1 Caller Binding と Instance 操作 {#binding}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の `workflowBindings[].resource` が本 `DurableWorkflow` UID を参照すると、呼出し元 Worker の `env[NAME]` は次の JavaScript インターフェースを提供する。

```typescript
type WorkflowStatus =
  | "queued"
  | "running"
  | "sleeping"
  | "waiting"
  | "complete"
  | "errored"
  | "terminated";

type WorkflowFailure =
  | "run_threw"
  | "step_failed"
  | "step_limit_exceeded"
  | "lifetime_exceeded"
  | "step_definition_mismatch";

interface WorkflowBinding {
  create(input?: {
    id?: string;
    params?: DataDocument;
  }): Promise<WorkflowInstance>;
  get(id: string): Promise<WorkflowInstance>;
}

interface WorkflowInstance {
  readonly id: string;
  status(): Promise<{
    status: WorkflowStatus;
    output?: DataDocument;
    error?: { reason: WorkflowFailure; message?: string };
  }>;
  sendEvent(input: {
    type: string;
    payload?: DataDocument;
  }): Promise<void>;
  terminate(): Promise<void>;
}
```

#### `create`、`get`、`status`、`terminate`、`sendEvent` の規則

- **`create(input?)`:** `input` は省略可能であり、`input` を省略または `undefined` を渡した場合は `{}`（Host による一意 ID の自動発行、`params` なし）と等価である。`id` を指定する場合は 1〜256 個の有効な Unicode スカラー値（孤立サロゲートなし）とする。既に保持中の ID を `create` へ渡した場合は `Error.name === "instance_exists"` で拒否し、応答喪失後の再試行が同名の二重実行に化けることを防ぐ。
- **`ready: false` 時の挙動:** 本 `DurableWorkflow` が `ready: false`（有効な Deployment が存在しない、または未 Ready 等）である間、あるいは DELETE による受理遮断中は、`create()` は副作用を起こさず `Error.name === "workflow_not_ready"` で拒否しなければならない。一方、本 Resource が削除未完了かつ DELETE 受理遮断前である間、`ready: false` であっても既存の保持中 instance に対する `get()`、`status()`、`terminate()` は引き続き呼び出せるものとし、`sendEvent()` も既存の非 terminal instance のイベントキューへ（キュー上限の範囲内で）永続受理してよい。DELETE による受理遮断開始後は、`sendEvent()` は `instance_terminal` または `backend_unavailable` で拒否しなければならない。
- **`get(id)`:** 未知の ID または保持期限経過後に破棄された ID に対しては `Error.name === "unknown_instance"` で拒否する。
- **`status()`:** 状態は正確に `queued`、`running`、`sleeping`、`waiting`、`complete`、`errored`、`terminated` の 7 値である。`output` は `complete` かつ戻り値が `undefined` でない場合のみ存在し、`error` は `errored` の場合のみ存在する。失敗（`errored`）または強制終了（`terminated`）した instance でも `status()` 自体は成功（resolve）する。`error.reason` は正確に `run_threw`、`step_failed`、`step_limit_exceeded`、`lifetime_exceeded`、`step_definition_mismatch` の 5 値に限る。
- **`sendEvent(input)` と応答喪失境界:** `type`（1〜256 個の有効な Unicode スカラー値）と任意の `payload`（`DataDocument`）を永続受理し、instance ごとの受理順序を確定してから resolve する。消費完了までは保証しない。terminal instance への送信は `instance_terminal`、未知 ID は `unknown_instance` で拒否する。待機中の一致 wait へ直接引き渡せる場合を除き、未消費イベントは instance あたり最大 **1,024 件** かつ保存形式 `{ type, payload? }` の RFC 8785 canonical UTF-8 総量最大 **1,048,576 bytes** とし、超過時は受理せず `event_queue_full` で拒否する。terminal 遷移時には未一致イベントをすべて purge する。
  - **応答喪失時の重複境界:** `create({ id })` が `instance_exists` による重複排除を提供するのとは異なり、`sendEvent` には重複排除キーが存在しない。したがって、応答喪失後にクライアントが `sendEvent` を再試行した場合、同一内容のイベントが複数回配送され得る（at-least-once）。重複排除が必要なアプリケーションは、`payload` または `type` にアプリケーション固有の識別子を含めて冪等に処理しなければならない。
- **`terminate()`:** 実行 owner を fence し、将来の continuation を取消し、実行 context の安全な停止・退役（物理的終了確認、または単調 owner fencing token が全 step 履歴・イベントキュー・Binding・外部副作用 capability で同期的に強制遮断され有界実行リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認してから `terminated` を公開して resolve する。停止・退役を証明できない間は成功を返してはならない。すでに terminal 状態の instance に対する `terminate()` は冪等に成功する。

#### `DataDocument` の厳密な値モデル

すべての document（`params`、step の戻り値、event `payload`、および `run` の `output`）は、次のすべてを満たさなければならない。

- ルートは plain object または null-prototype object であり、own property 数は最大 **1,024**、RFC 8785 canonical UTF-8 表現で最大 **1,048,576 bytes** である。
- 内部値は `null`、`boolean`、有限 `number`、孤立サロゲートを含まない有効な Unicode 文字列、同条件を満たす plain / null-prototype object、または穴（sparse hole）と余分な非インデックス property を持たない通常の `Array` に限る。
- **`-0` の正規化:** RFC 8785 に従い、数値 `-0` は `0`（`+0`）へ正規化しなければならない。
- **禁止値:** accessor（getter/setter）、`Symbol`、`function`、`BigInt`、非有限数（`NaN`、`±Infinity`）、非 plain オブジェクト（`Date`、`RegExp`、`Map`、`Set`、`Uint8Array` 等）、循環参照、配列の余分な property、および入れ子の `undefined` は拒否する。非循環なオブジェクトの共有参照は許可する。
- Host は getter や `toJSON` メソッドを実行してはならず、property descriptor を直接検査して直列化しなければならない。
- 省略可能な document 全体のトップレベル `undefined` のみを「値なし」とみなす。

#### Caller Binding のエラー境界（`TypeError` と閉じた `Error.name` 集合）

Caller Binding 呼出しの失敗はすべて Promise rejection で通知する。`Error.message` の文面は固定しない。Host が生成する下記の名前付き `Error` は、第 7.2 節の Step Host Error と同じく、正確な snake_case の `name` を own・読取専用（`writable: false`）・非列挙（`enumerable: false`）プロパティとして持たなければならない。

**`TypeError` で拒否する条件（JavaScript 引数型・形状・未知キー・孤立サロゲート）:**

- `create(input?)` に `undefined` および plain / null-prototype object 以外の値を渡した場合、または `id`・`params` 以外の未知キーを含む場合。
- `sendEvent(input)` に plain / null-prototype object 以外の値を渡した場合、`type` 欠落、または `type`・`payload` 以外の未知キーを含む場合。
- 各メソッドへ余分な位置引数を渡した場合。
- `id` または `type` が文字列でない、1〜256 Unicode スカラー値の範囲外である、または孤立サロゲートを含む場合。
- 任意の文字列値（`params` や `payload` 内のキーおよび文字列値を含む）に孤立サロゲート（unpaired surrogate）が含まれる場合。

**`Error`（`Error.name` に以下の閉じたコードを設定）で拒否する条件:**

| `Error.name` | 発生条件 |
| --- | --- |
| `workflow_not_ready` | `ready: false`（有効 Deployment 不在・未 Ready 等）または DELETE 受理遮断中に `create()` を呼び出した。 |
| `instance_exists` | `create({ id })` に既存の保持中 instance ID を指定した。 |
| `unknown_instance` | `get()`、`status()`、`sendEvent()`、または `terminate()` の対象 ID が未知または保持期限経過後に破棄済みである。 |
| `invalid_params` | `params` または `payload` が `DataDocument` の構造制約に違反している（非 plain ルート、accessor、symbol、function、`BigInt`、非有限数、循環参照、入れ子 `undefined`、sparse array、1,024 own property 超過等。ただし `params` / `payload` 内のキーおよび文字列値に含まれる孤立サロゲートは上記のとおり `TypeError` とする）。 |
| `document_too_large` | `params` または `payload` が RFC 8785 canonical UTF-8 で 1,048,576 bytes を超える。 |
| `instance_terminal` | terminal 状態（`complete`、`errored`、`terminated`）の instance、または DELETE により廃止された instance に対して `sendEvent()` を呼び出した。 |
| `event_queue_full` | `sendEvent()` により未消費イベント件数（1,024 件）または総容量（1,048,576 bytes）の上限を超える。 |
| `backend_unavailable` | Host またはバックエンドの障害、到達不能、タイムアウト、または DELETE 遮断等により操作を完了できない。 |

### 7.2 Class ABI、Replay、Step {#runtime}

有効な Deployment のすべての weighted Version の main ES module は、`className` の constructible な named export と、callable な prototype メソッド `run` を持たなければならない。accessor やインスタンスごとのメソッド差替えは ABI 要件を満たさない。Host の ABI 検査はアプリケーションコードの副作用を起こしてはならない。

```typescript
interface WorkflowRetryPolicy {
  maxAttempts?: number;
  initialDelaySeconds?: number;
  backoff?: "constant" | "exponential";
  maxDelaySeconds?: number;
}

interface WorkflowStep {
  do(
    name: string,
    effect: () => DataDocument | undefined | Promise<DataDocument | undefined>,
    retryPolicy?: WorkflowRetryPolicy,
  ): Promise<DataDocument | undefined>;
  sleep(name: string, seconds: number): Promise<void>;
  waitForEvent(
    name: string,
    options: { type: string; timeoutSeconds: number },
  ): Promise<DataDocument | undefined>;
}

interface WorkflowInstanceRun {
  run(
    event: { readonly instanceId: string; readonly params?: DataDocument },
    step: WorkflowStep,
  ): DataDocument | undefined | Promise<DataDocument | undefined>;
}
```

- **コンテキスト生成と決定的 Replay:** Host は新しい実行 context ごとに `new Export(env)` を生成し、`instance.run({ instanceId, params? }, step)` を 1 回だけ呼び出す。`env` は選択された Version の宣言済み環境のみを含み（[ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) に従って隔離される）、Host の管理 control を含めない。`run` の戻り値は `DataDocument | undefined`（直接または Promise）であり、`{ output: ... }` のような wrapper を要求しない。`run` が不正な非 `DataDocument` 値（または上限超過）を返却した場合は `run_threw` として terminal `errored` に遷移する。
- constructor および module 評価を含む step 外のコードは、履歴に対して決定的かつ副作用を持たないように記述しなければならない。replay は常に新しいオブジェクト・クロージャ・module state から開始し、前 context のインメモリ変数や未 settle Promise は引き継がない。
- 各実行 context は開始時点の有効 Deployment 配分から 1 バージョンを選択して固定する。retry や wake は新しいバージョンを選択し得るため、履歴の step name・効果・出力の互換性はアプリケーション作者の責任とする。Host は履歴を暗黙に書き換えず、検証不能な互換性を保証しない。
- **`step` の共通規則と上限:** `step` は現在の instance / context に束縛され、アプリケーションから `instanceId` を渡さない。`name` およびイベント `type` は 1〜256 個の有効な Unicode スカラー値（孤立サロゲートなし）とする。
  - 同時に重なる複数 step の開始、未 settle の step を残した `run` の settlement、および未完了 step 名の異種再利用は、アプリケーションが catch できない `step_definition_mismatch` として実行を終了する。
  - 完了済みの step 名は、成功・失敗を問わず履歴に記録された結果で replay し、新たな副作用を起こしてはならない。Host は `name` を先に検証し、完了済み名に対する残りの引数は評価・使用しない。
  - 未完了名に対する不正な JavaScript 引数は `TypeError` で拒否する。同種の保留中 step は最初に保存した設定を維持する。
  - 1 instance あたり最大 **1,024 step**、instance 寿命は作成から最大 **31,536,000 秒** とする。上限超過（`step_limit_exceeded`）および寿命超過（`lifetime_exceeded`）は Host が強制する terminal 失敗であり、アプリケーションが catch して延命できる sentinel ではない。
- **`step.do(name, effect, retryPolicy?)`:**
  - `effect` は零引数の callable であり、戻り値は `DataDocument | undefined`（同期または Promise）である。
  - `retryPolicy` を省略した場合は `maxAttempts: 1` とする。指定時は閉じた plain object であり、許可されるキーは `maxAttempts`（整数 `1..100`、既定 `1`）、`initialDelaySeconds`（整数 `0..43,200`、既定 `0`）、`backoff`（`"constant"` または `"exponential"`、既定 `"constant"`）、`maxDelaySeconds`（整数 `0..43,200`、既定 `43,200`）のみとする。未知キー、型・範囲不正、または **`initialDelaySeconds > maxDelaySeconds`** の指定は `TypeError` で拒否しなければならない。
  - 失敗した試行 `k`（1 始まり）の次の遅延秒数は、`constant` なら `min(maxDelaySeconds, initialDelaySeconds)`、`exponential` なら `min(maxDelaySeconds, initialDelaySeconds * 2^(k - 1))` とする。
  - 各試行の結果を履歴へ commit してから次へ進む。失敗後の retry は delay が `0` 秒であっても新しい実行 context で行う。効果の実行後、結果 commit 前に Host が障害停止した場合は効果が重複し得るため、`effect` は冪等に設計しなければならない。
  - **非 `DataDocument` 戻り値の扱い:** `effect()` が `undefined` でも有効な `DataDocument` でもない値（非 plain ルート、関数、`BigInt`、循環参照、孤立サロゲート、上限超過等）を返却した場合、Host は暗黙の型変換や自動リトライを行ってはならず、即座に**再試行不能な終端 step エラー**として `step_failed` を履歴へ記録し、当該 step Promise を `step_failed` で拒否しなければならない。
  - 最終試行まで失敗した場合は `step_failed` を履歴へ記録して拒否する。
- **`step.sleep(name, seconds)`:** `seconds` は `0..31,536,000` の整数とし、初回実行時に起床期限を固定する。未来の sleep では、Host はまず実行 context の安全な停止・退役（下記「停止先行の公開と owner fencing」に従う）を確認してから `sleeping` を公開し、その context 内の Promise は resolve しない。期限到達後に新しい context で履歴へ成功を記録して resolve する。`0` 秒の sleep は現在の context でそのまま完了する。期限が instance 寿命を超える場合でも、寿命より手前へ短縮してはならない。
- **`step.waitForEvent(name, { type, timeoutSeconds })`:** オプションオブジェクトは閉じた形であり、`type`（1〜256 Unicode スカラー値）および `timeoutSeconds`（整数 `1..31,536,000`）の双方を必須とする。未知キーまたは不正引数は `TypeError` とする。一致する未消費イベントが存在すれば最古の 1 件を原子的に消費して step 結果と共に commit し、イベントの `payload` そのもの（payload が無ければ `undefined`；`{ payload: ... }` 等の wrapper は返さない）で resolve する。他 type のイベントは保持され、1 イベントを複数の wait へ重複配送してはならない。該当イベントがなければ実行 context の安全な停止・退役（下記「停止先行の公開と owner fencing」に従う）を確認してから `waiting` を公開する。イベント受理時刻と timeout 時刻が同時刻の場合は、timeout 時刻に受理されたイベントが優先される。期限経過後は `wait_timeout` を履歴へ記録し、新しい context で拒否する。
- **Step Host Error の由来とプロパティ規約:** `step_failed` および `wait_timeout` の Host Error は、正確な snake_case 文字列の `name` を own・読取専用（`writable: false`）・非列挙（`enumerable: false`）プロパティとして持ち、その由来は当該 Error オブジェクトおよび実行 context に非公開で紐づけられる。同一 Error オブジェクトの再 throw は由来を保持するが、`name` 文字列だけをコピーした別の `Error` オブジェクトは由来を持たない。未捕捉の本物の `step_failed` のみが terminal `errored` の `reason: "step_failed"` となり、未捕捉の `wait_timeout`、`TypeError`、または偽造・通常エラーは `reason: "run_threw"` となる。アプリケーションが step エラーを catch して適切に処理すれば、`run` は継続して `complete` に至ることができる。
- **停止先行の公開と owner fencing:** `sleeping`、`waiting`、または任意の terminal 状態（`complete`、`errored`、`terminated`）を公開する前に、Host は実行コードの安全な停止・退役（物理的終了確認、または単調 owner fencing token の同期強制遮断と有界リース／失効境界）を確認し、古い owner の commit を fence しなければならない。遷移後の状態を先に公開してから実行コードを停止してはならない。
- **terminal 履歴の保持期間:** terminal 遷移した instance の ID および履歴は、terminal 遷移から**少なくとも 2,592,000 秒（30 日）**保持しなければならない。保持期間経過後は Host が破棄してよく、以後の `get()` は `unknown_instance` を返し得る。本 `DurableWorkflow` Resource に対する明示的な DELETE の成功のみが、保持期間満了前の早期 purge を許す唯一の例外である。

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、参照オブジェクト、`observed`、`output`、Caller Binding 入力オブジェクト、および step オプションオブジェクトは閉じた形であり、未知のフィールドを拒否しなければならない（無視・保存・転送してはならない）。本 Form URL に新しい入力、status、step 種別、または失敗意味を暗黙に追加してはならず、契約変更には新しい Form URL を発行する。

本バージョン（`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/DurableWorkflow/0.3.0/` から完全に独立した契約である。旧バージョン URL との同一視、リダイレクト、暗黙の読み替え、および自動移行を行ってはならない。本バージョンと旧バージョンの Resource は別個の Resource UID、別個の instance ID 空間、および別個の step 履歴・イベントキューを持つ。

本仕様の公開は、いかなる Host または Provider による対応、実装、容量、性能、可用性、料金、またはアプリケーション稼働も保証しない。
