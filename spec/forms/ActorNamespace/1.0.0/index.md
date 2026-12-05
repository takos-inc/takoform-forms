---
title: ActorNamespace 1.0.0
description: 単一writerのActor ID空間、private SQL、alarm、およびHost所有WebSocketを定めるEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/
hostApi: takoform.com/v1
---

# ActorNamespace 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）が export する単一の Actor class について、その論理的な Actor ID 空間、単一 writer の逐次実行、ID ごとの private SQLite store、alarm、および Host 所有 WebSocket（Hibernation を含む）を定める。個別の Actor ID、store、alarm、socket はこの Resource が所有する実行データであり、個別の Takoform Resource ではない。

この Resource の作成、取得、更新、削除、認可、世代管理、および管理 Operation の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。一方、Caller Binding からの `stub.fetch`、Actor 内部の private SQL・alarm・WebSocket 操作、および Host から Actor へのイベント配送はデータ面の実行契約であり、管理用の `Idempotency-Key` や管理 Operation ID を引数に取らない。

Canonical Form URL は `https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/` である。末尾スラッシュを含む完全な文字列一致を用い、URL 正規化、リダイレクト、または別名への読み替えを行ってはならない。本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。

### 規範語と非規範記述の区別

本仕様における「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容（MAY）を表す。「例（非規範）」または「注記（非規範）」と明示した記述、ならびに JSON コード例は理解を助けるための参考情報であり、規範的な要件を追加・緩和・変更しない。

Host が `GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載するには、本仕様の CRUD、参照・削除保護、Actor class ABI、単一 writer 逐次実行、private SQL、alarm、隔離、データアクセス／離脱猶予、および Hibernation を含む Host 所有 WebSocket を一体として実装し、すべてに適合しなければならない。本仕様の公開は、特定の Host または Provider による対応、稼働、容量、可用性、または性能を主張・保証しない。

## 2. 入力と既定値 {#input}

公開 `spec` は次の 2 フィールドのみを必須とする閉じた JSON オブジェクトである。Form 由来の既定値は存在しない。同一 `spec` の比較（no-op `PUT` 判定を含む）は `worker.resourceUid` および `className` の厳密一致で行う。

| フィールド | 型・要件 | 作成後の変更 |
| --- | --- | --- |
| `worker` | 必須の `{"resourceUid": string}`。同一 Host・同一 Principal 名前空間に存在する [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) の Resource UID を指す。 | 不変。変更不可。 |
| `className` | 必須の `string`。`^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` に一致し、かつ main ES module の有効な named export 識別子でなければならない。`"default"`、`"__proto__"`、`"eval"`、`"arguments"`、および ECMAScript の予約語（キーワード、将来予約語、strict mode 予約語、`null`、`true`、`false` を含む export 識別子として使用できない語）は許可しない。 | 不変。変更不可。 |

`spec` または入れ子の参照オブジェクトに未知のキー、`null`、配列、プリミティブ値、あるいは上記制約に違反する値が含まれる場合、Host は副作用を起こす前に `400 invalid-request`（HTTP/JSON エンベロープ違反）または `422 invalid-spec`（Form 入力仕様違反）で拒否しなければならない。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。

### 参照検証、一意性、および Deployment ABI の事前検査

Host は CREATE 要求を受理する前に、副作用を起こさず次をすべて検証しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

1. **参照先 Worker の検証:** `worker.resourceUid` が同一 Host・同一 Principal 名前空間の生存中（live）かつ確認済み（`confirmed !== null`、`phase !== "deleting"`）の Resource を指し、その Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に完全一致し、かつ呼出者にその Worker の読取り・参照および接続（対象への変更）権限があること（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・参照不能な参照先は `422 reference-not-found`、参照可能だが必要な接続・変更権限を欠く場合は `403 forbidden`、Form URL 不一致は `422 invalid-spec`、参照先が `confirmed: null` または `deleting` の場合は `409 dependency-conflict` で拒否しなければならない。名前や「最新」からの再解決を行ってはならない。
2. **`(worker, className)` の一意性:** 同一の `worker.resourceUid` と `className` の組を持つ削除未完了の `ActorNamespace`（`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズおよび受理済み作成 Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部 ID 空間・実行データ・custody が一切生じていないことが証明済みの未成立 `error` Resource を除く）が他に存在しないこと。重複する場合は副作用前に `409 dependency-conflict` で拒否しなければならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に `(worker, className)` の一意性に加えて、下記第 3 項の有効 Deployment および適用予定配分の Actor class ABI 検査を改めて検証しなければならない。
3. **有効 Deployment と適用予定配分の ABI 検査:** コードは当該 Worker に対して現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）、または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL が選ぶ全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）から得る。Namespace 作成要求の受理前に、Host は「現在有効な Deployment の配分」と「先に受理された未完了の Deployment 作成・配分更新の適用予定」に含まれるすべての weighted Version について、この `className` が第 7.1 節の Actor class ABI を満たすことを検証しなければならない。
   - 対象 Version に `className` の欠落または ABI 不適合が確定した場合は、副作用前に `409 dependency-conflict` で拒否し、既存の Deployment とその配分を変更してはならない。
   - 対象 Version の検証が未完了で適合性を判定できない場合、または Deployment に対する競合操作により安全に確定できない場合は、副作用前に `409 resource-busy` で拒否しなければならない。未検証を ABI 不適合と断定してはならない。
   - 有効な Deployment も、先に受理された未完了の Deployment 作成・配分更新も存在しない場合、Host は Deployment に先行する Namespace 作成を許可しなければならない。この場合、適合する weighted Version を持つ有効な Deployment が成立するまで `observed.ready` を `true` にしてはならない。
4. **受理済み Operation の保護:** いったん受理した管理 Operation の結果を、後から HTTP の事前拒否へ置き換えてはならない。

例（非規範）: `spec` の記述例（UID は説明用の架空値）。

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "className": "CounterActor"
}
```

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form URL に対する `FormSupport` において `privateInputs: false` を広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` の値にかかわらない）。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前に、HTTP/JSON エンベロープ違反、`privateInputs` がオブジェクト以外の値、または `privateInputs` 内の非文字列メンバー値を `400 invalid-request` で拒否し、文字列マップ（空オブジェクト `{}` を含む）の `privateInputs` の存在を `422 invalid-spec` で拒否しなければならない（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

初回の確定観測が完了する前の `confirmed` は `null`、`observed` は `{}`、`observedAt` は `null` である。確定後は `confirmed.generation` および `confirmed.spec` が最新の確認済み構成を表す。確定観測後の `observed` は正確に次の 4 フィールドのみを持つ閉じたオブジェクトであり、未知のフィールドを含めてはならない。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `ready` | `boolean` | 当該 Worker に有効な Deployment が存在し、全 weighted Version が本 `className` の Actor class ABI を満たし、Host が同一 ID の逐次実行・private SQL・alarm・Host 所有 WebSocket を提供できる状態であれば `true`、そうでなければ `false`。 |
| `activeActorCount` | 非負安全整数 | 観測時点で live execution context を持つ Actor ID 件数。 |
| `pendingAlarmCount` | 非負安全整数 | 観測時点で次回配送待ちの alarm が設定されている Actor ID 件数。 |
| `openSocketCount` | 非負安全整数 | 観測時点でこの Namespace UID に属する live / closing 状態の Host 所有 WebSocket 総数。 |

各計数と `ready` は `observedAt` および `confirmed`（`confirmed.generation`・`confirmed.spec`）時点の観測値（point-in-time observation）であり、通常の `GET`（`refresh` 省略または `"false"`）で実行先へ同期照会する義務を負わない。一時的な障害やタイムアウトにより外部状態を確定できない場合、Host は `ready: false` や `0` を捏造してはならず、最後に確定観測した `observed` と `observedAt` を保持しなければならない（初回観測前であれば `{}` と `null` を維持する）。

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host は実行先を変更せず、管理 Operation を作らず、`generation`・`confirmed`・`phase` を変えずにライブ状態を照会して `observed` と `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。Namespace 実体または有効 Deployment が実行先で権威ある形で不在と確認された場合は HTTP `404` ではなく `200` で `{"ready": false, "activeActorCount": 0, "pendingAlarmCount": 0, "openSocketCount": 0}` を返さなければならない。

有効な Deployment が存在しない間、`ready` は必ず `false` でなければならない。`ready: true` は Host がこの Namespace に対する実行・永続化・socket 基盤を提供可能であることだけを表し、個別のアプリケーション handler の成功や外部到達性を保証しない。

`output` は常に `{}` である。内部実行基盤 ID、秘密値、未宣言のエンドポイントを `observed` または `output` に含めてはならない。

例（非規範）: 確定観測後の `observed` 例。

```json
{
  "ready": true,
  "activeActorCount": 3,
  "pendingAlarmCount": 2,
  "openSocketCount": 5
}
```

## 5. 操作、ライフサイクル、管理失敗 {#lifecycle}

- **CREATE（作成）:** `POST {root}/resources` は `Idempotency-Key` を必須とし、第 2 節の検証通過後、新しい Resource UID、初期 epoch、および空の Actor ID 空間を確保する。既存の別 Namespace のデータを引き継いではならない。
- **READ（取得）:** `GET {root}/resources/{uid}` は Resource の管理記録、`spec`、および最後に確定観測した `observed` を返す（`?refresh=true` 指定時は §4 に従う）。`GET` によって Actor を実体化したり、イベント配送や修復を開始したりしてはならない。管理記録が存在する間、実行基盤の一時的な不在や障害を `404` に置き換えてはならない。
- **UPDATE（更新）:** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` の全体置換を行う。作成時と同一の `worker` および `className` のみを受け付け、異なる `worker` または `className` への変更要求は副作用前に `422 invalid-spec` で拒否しなければならない。`worker` や `className` を変更するには新しい `ActorNamespace` UID を作成する必要があり、Host は既存の Actor データを暗黙に移行してはならない。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true`:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、正規化後の `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作成せず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト確認には `force: true` を用いる（`phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。これらの再照合 `PUT` は、進行中の Actor turn、永続化された SQL・alarm、および接続中の Host 所有 WebSocket を中断・遮断してはならない。
- **DELETE（削除）:** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とする。
  1. 第 6 節に定める「生きた Actor Binding」が残存する間、Host は副作用前に `409 dependency-conflict` で拒否し、状態を変更してはならない。
  2. 依存参照がない場合、Host はまずこの Namespace UID への新規イベント配送（`fetch`、alarm、WebSocket upgrade、socket callback）を閉じ、epoch を進め、進行中の実行 context・HTTP stream・WebSocket upgrade 予約を取消し、接続中の Host 所有 WebSocket を best effort で close code `1001` により閉じる。
  3. 続いて、この Namespace UID に属するすべての private SQL store、alarm、socket attachment、および ID 空間を**この Namespace UID に限って**完全に除去する。実行先で既に不在であると権威ある形で確認できた場合は削除を完了とする。
  4. Host は、すべての child 実行・stream・予約の安全な退役と、この Namespace UID の実行データおよび所有実体の権威ある不在確認が完了するまで DELETE Operation を成功にしてはならない。単なる Promise rejection や未強制の DB フラグだけを退役の証明としてはならない。なお、退役の証明は (a) ランタイム／プロセス監督による実行コンテキスト・stream の物理的終了確認、または (b) プロセス終了ハンドルを持たない isolate／サーバレス基盤において、単調増加する epoch／fencing token が永続的に進行して当該実行へ付与されたすべての storage・alarm・socket・Binding・外部副作用 capability で同期的に強制遮断され、かつ当該実行の有界リース／プラットフォーム実行上限が経過した（または権威ある退避・失効が確認された）強制フェンス付きリース境界のいずれかによって成立する。
  5. 削除完了後に同じ Resource 名で再作成しても、それは新しい Resource UID・新しい epoch・空の ID 空間であり、旧 UID の ID・データ・配送を復活させてはならない。削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。

### 応答喪失時の回復と並行制御 {#recovery}

この Resource に対して非終端（`status: "pending"`）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない（同一の認証主体・経路・本文・`Expected-Generation`・`Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従い、`GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、同じ認証主体、同じ HTTP 経路、同じ要求本文、同じ `Expected-Generation`（必須ルートの場合）、同じ `Idempotency-Key` を再送して元の結果（Operation または no-op `PUT` の `204`）を取得する。`replayWindowSeconds` を過ぎた場合、または Operation 保持期間外になった場合は、`GET` で対象 Resource および既存 Operation の状態を照合してから次の操作を判断しなければならない。タイムアウトや接続切断だけを根拠に成功・失敗・無効果を推定してはならず、別の名前や新しい UID で盲目的に Namespace を作り直してはならない。

Host は副作用を起こす前に、Resource UID、Operation ID、generation、epoch、および実行基盤との所有対応記録を永続化しなければならない。Operation `status` は `"pending" | "succeeded" | "failed"` の 3 状態と真偽値 `reconciling` で表す。障害、再起動、またはタイムアウトにより外部効果や退役・除去の完了を確定できない場合、Host は Operation を `status: "pending"`・`reconciling: true`・`effect: "unknown"` に保ち（部分的な反映や削除進捗が確定して進行中の間は `status: "pending"`・`reconciling: false`・`effect: "partial"`）、所有記録と実状態を照合し続けなければならない。特に DELETE 途中で障害が発生した場合、新規配送の遮断を維持したまま照合を継続し、安全な退役（物理的終了確認または強制フェンス付きリース境界）と権威ある不在を証明できるまで完了としてはならない。`status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは、当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。

管理 Operation の `effect` フィールドは次の規則に従わなければならない。

- `none`: 外部基盤および実行データに一切の副作用が生じていないと確実に証明できた場合にのみ用いる。タイムアウトや再起動だけを理由に `none` としてはならない。
- `partial`: 一部の管理状態・データ・実行実体に変更または削除残存が残っていると確定した場合に用いる。
- `unknown`: 外部効果の有無または退役完了を安全に確定できない場合に用いる。

Resource が `phase: "error"` になった場合、失敗要約は Operation 保持期限経過後も `Resource.lastError` に保持される（`phase: "idle"` 遷移時に `null`）。クライアントは同一 Resource UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって、その同一 UID 上で状態を収束または後始末できなければならない。

受理前の拒否は Takoform v1 の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の管理 Operation が終端失敗（`failed`）となる場合、本 Form が用いる Form 定義 `error.code` は以下の閉じた集合に限る（加えて Takoform v1 Core の一般失敗コード `execution_failed` を使用してよい）。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元（生きた Actor Binding、重複 Namespace、または依存競合）が残存していることが確定した。 |
| `class_abi_mismatch` | 受理後の照合において、有効 Deployment の weighted Version が本 `className` の Actor class ABI を満たさないことが確定した。 |
| `retirement_failed` | 削除時に未完了の Actor 実行 context、HTTP stream、または WebSocket upgrade 予約の安全な退役（物理的終了または強制フェンス付きリース境界）を確認できなかった。 |
| `cleanup_failed` | 削除または失敗後の後始末において、この Namespace UID の private SQL store、alarm、socket attachment、または ID 空間の除去を完了できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な到達不能により、Namespace の確保、再照合、または解放を完了できなかった。 |

## 6. 参照、所有、削除の範囲 {#ownership}

この Resource が所有するのは、本 Namespace UID、その Actor ID 空間、ID ごとの private SQL store、alarm、Host 所有 WebSocket の識別子と attachment、および epoch である。`worker` 参照は同一 Host・同一 Principal 名前空間の `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または第 2 節の規則に従い `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）に UID および受理済み exact Form URL で固定され、参照の存在自体は管理操作やデータ面操作の認可を付与しない。

- **生きた Actor Binding による本 Resource の削除保護:** 「生きた Actor Binding」とは、削除が完了していない [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（または本 Form URL を参照する削除未完了の WorkerVersion）の `actorBindings` に本 Namespace UID への参照が残っている状態を指し、その Version が現在 weighted であるかどうかを問わない。生きた Actor Binding が 1 件でも存在する間、Host は本 `ActorNamespace` の DELETE を副作用前に `409 dependency-conflict` で拒否しなければならない。
- **参照先 ModuleWorker の削除保護:** 本 `ActorNamespace` が削除未完了である間（作成 Operation を受理済みの状態を含むすべての生存（live）フェーズ）、Host は参照先 `ModuleWorker` の DELETE を副作用前に `409 dependency-conflict` で拒否しなければならない。
- **休眠データと旧 WorkerVersion 削除の独立性:** 休眠中の WebSocket、待機中の alarm、および private SQL store はこの `ActorNamespace` UID の Host 管理データであり、稼働中の実行 context がない限り古い `WorkerVersion` UID への参照を保持しない。したがって、これらは古い `WorkerVersion` の削除を妨げてはならない。有効な Deployment が存在しない間、Host は新しい socket callback や alarm event を配送してはならない。
- **連鎖削除の禁止:** 本 Resource の削除は、他の Worker、WorkerVersion、WorkerDeployment、他 Namespace、または外部 Resource を一切削除してはならない。

### データアクセスと離脱猶予（Exit Grace）

本 Form は Actor ID ごとの永続 private SQLite store、alarm、および socket attachment を所有するため、認可された Principal は明示的な `DELETE` の前および Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に、`PUT {root}/resources/{uid}` を必要とせず（かつ `output` へ秘密値を置くことなく）永続データを読み取り・エクスポートし、別 Host 上の代替 `ActorNamespace` へ移行できなければならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。

- **確認およびエクスポート・移行経路:** 認可された Principal は `GET {root}/resources/{uid}?refresh=true` で Namespace の観測状態を確認し、実行が一時停止されていない間は既存 Actor の読取専用 `fetch` 経路、または Host が `Discovery.extensions` で広告する `{root}/ext/...` エクスポート経路（もしくはクライアント指定のデータ面認証情報）を用いて Actor ID ごとの private SQLite データおよび alarm 状態を読み取り・エクスポートし、移行先の `ActorNamespace` へアプリケーション経路またはインポート手段で復元できる。
- **離脱猶予中の `paused: true` 挙動:** Settlement Profile の離脱猶予中に Host が `Resource.settlement.paused: true` とする場合、Host は新規 `stub.fetch`・alarm 配送・WebSocket upgrade および callback 実行を一時停止し（`backend_unavailable`、接続中 WebSocket は close code `1001` または `1012` で終了してよい）、永続 private SQLite store および alarm 記録を破壊せずに保持したまま、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、Host 広告の `{root}/ext/...` エクスポート経路、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を `exitDeadline` まで利用可能に保たなければならない。課金が再有効化（`/fund` または `/billing`）されると `paused: false` へ復帰し、保持済みデータを失わずに Actor 実行・alarm・WebSocket 受付を再開する。

## 7. 実行モデル、Caller Binding、SQL・Alarm、WebSocket {#interface}

### 7.1 Actor Class ABI、逐次実行、および Hibernation {#runtime}

有効な Deployment が選択するすべての weighted Version の main ES module は、`className` に一致する constructible な named export を持たなければならない。Host は新しい実行 context ごとに `new Export(context, env)` によってインスタンス化する。

クラスの `prototype`（継承したアプリケーションメソッドを含む）には、次の必須 5 メソッドが callable として定義されていなければならない。`start` のみ任意である。accessor（getter/setter）やインスタンスごとのプロパティ差替えは prototype ABI 要件を満たさない。Host の ABI 検査はアプリケーションコードの副作用を起こしてはならない。

```typescript
interface ActorTurn {
  readonly signal: AbortSignal;
}

interface ActorInstance {
  start?(turn: ActorTurn): void | Promise<void>;
  fetch(request: Request, turn: ActorTurn): Response | Promise<Response>;
  alarm(turn: ActorTurn): void | Promise<void>;
  socketMessage(
    socket: ActorSocket,
    data: string | Uint8Array,
    turn: ActorTurn,
  ): void | Promise<void>;
  socketClose(
    socket: ActorSocket,
    event: { code: number; reason: string; wasClean: boolean },
    turn: ActorTurn,
  ): void | Promise<void>;
  socketError(
    socket: ActorSocket,
    event: { code: "transport_error" },
    turn: ActorTurn,
  ): void | Promise<void>;
}
```

- **`constructor` と `start`:** `constructor(context, env)` は同期的に `context` と `env` を保存するにとどめ、非同期の副作用を開始してはならない。`start(turn)` が定義されている場合、Host は新しい実行 context へ最初のイベントを配送する前に `start(turn)` を `await` しなければならない。`start` は eviction や Hibernation からの復帰のたびに再度呼び出されるため、冪等でなければならない。
- **Hibernation からのコールドウェイク ABI:** Host 所有 WebSocket を保持したまま実行 context が休眠（Hibernation）または eviction された後に復帰（cold wake）する場合、Host は起動要因となったイベント（`socketMessage`、`socketClose`、`socketError`、`alarm`、または `fetch`）を配送する**前**に、選択した Version で `new Export(context, env)` を再構築し、任意メソッド `start(turn)` が存在する場合はそれを完了まで `await` しなければならない。`start(turn)` および後続のすべてのコールバックの時点で、`context.sockets.get(id)` および `context.sockets.list()` は、その Actor ID に属するすべての生存中 Host 所有 WebSocket と永続化された attachment をすでに反映していなければならない。実行境界を越えて渡される `env` および `context` オブジェクトは、Actor インスタンスごとに構造的に妥当かつ独立して隔離されていなければならない。
- **`env` と `turn`:** `env` は選択された Version の [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) に定める宣言済み環境のみを持ち、Host の管理 credential を含めてはならない。`turn.signal` は当該ターンの取消を通知する `AbortSignal` である。
- **単一 writer の逐次実行とバージョン選択:** 同一の `(namespace UID, Actor ID)` に対して同時に存在できる live execution context は高々一つである。Host は一つのイベントを完了、中断、または安全に退役（物理的終了確認または強制フェンス付きリース境界）させてから次のイベントを開始しなければならない。異なる Actor ID のイベントは並行実行してよい。実行 Version はイベントごとに現在の有効 Deployment から選択し、そのイベントの終了まで固定する。次のイベントで別 Version が選ばれても、private SQL store、alarm、および Host 所有 socket identity は保持される。永続データのスキーマ互換性はアプリケーション作者の責任であり、Host は eviction やバージョン切替でストアを暗黙に初期化・ロールバックしてはならない。
- **ストリーミング応答と退役境界:** HTTP `fetch` で応答ヘッダを送信した後であっても、Actor が所有する response body producer が残存する間、同じ Actor ID に対する次のイベントは待機しなければならない。呼出者取消や期限超過が発生した場合、Host は stream および WebSocket upgrade 予約を取消し、child 実行の安全な退役（ランタイムによる物理的終了確認、または単調 epoch／fencing token が当該実行へ付与されたすべての storage・alarm・socket・Binding・外部副作用 capability で同期的に強制遮断され有界リース経過もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認してから次のイベントを通さなければならない。単なる Promise rejection や未強制の DB フラグだけを退役の証明としてはならない。
- **時間および CPU 上限:**
  - `constructor` と `start` の合計 wall 期限: **30 秒**。
  - 各イベントの active CPU 上限: **30 秒**。
  - 接続中の HTTP `fetch`: 独立した総 wall 期限は設けない（接続状態、abort、active CPU 上限に従う）。
  - `alarm`、`socketMessage`、`socketClose`、`socketError` コールバックの wall 上限: **15 分（900 秒）**。
- **実行失敗の分類:** イベント開始後の未捕捉例外は、機密を含まない Host 生成 HTTP 500 応答（`fetch` 時）またはコールバック失敗（socket 時は close code `1011`、alarm 時は配送失敗）となる。実行を開始できない場合のみ `Error.name === "backend_unavailable"` とする。HTTP 応答ヘッダ送信前の期限切れは HTTP 504、ヘッダ送信後の body 中断は `Error.name === "response_aborted"`、呼出者取消は `Error.name === "request_aborted"` として区別しなければならない。

### 7.2 Caller Binding {#binding}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の `actorBindings[].resource` がこの `ActorNamespace` UID を参照すると、呼出し元 Worker の `env[NAME]` は次のオブジェクトを提供する。

```typescript
interface ActorStub {
  fetch(request: Request): Promise<Response>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

interface ActorNamespaceBinding {
  idFromName(name: string): string;
  newUniqueId(): string;
  get(id: string): ActorStub;
}
```

- `idFromName(name)`、`newUniqueId()`、および `get(id)` は同期メソッドである。`get(id)` は stub を返すのみで Host とのネットワーク往復を行わない。また、Host は `env[NAME]` を投影するだけの段階（当該 Binding を一度も呼び出さない HTTP・cron・queue 実行）で遠隔制御面への事前ネットワーク往復を行う義務を負わず、実際の `stub.fetch` 実行時に epoch・認可・有効 Deployment を遅延検証してよい（その場合もエラー境界は同一とする）。
- `name` は 1〜2,048 個の有効な Unicode スカラー値（孤立サロゲートを含まない文字列）でなければならない。不正な `name`（空文字列、2,048 スカラー値超過、孤立サロゲート、または文字列以外の値）は `Error.name === "invalid_name"` のエラーを同期的に throw する。
- 返却される Actor ID は非空・最大 256 文字の不透明文字列である。同一 Namespace UID 内では同じ `name` から常に同じ ID が導出され、`newUniqueId()` の返す ID はいかなる `name` からも導出できない。呼出側は ID の内部構造を解釈してはならず、同じ `name` を再生成できることをデータ所有権の証明として扱ってはならない。
- `stub.fetch(request)` または `stub.fetch(url, init?)` は `Promise<Response>` を返し、リクエスト・レスポンス双方の body を stream 処理する。`url` 文字列は絶対 HTTP(S) URL でなければならず、相対 URL や非 HTTP(S) スキームは [ModuleWorker 1.0.0 §service-binding](../../ModuleWorker/1.0.0/#service-binding) と同様に `TypeError` で拒否する。
- 最初の `stub.fetch` 配送が Actor の実体化であり、`create` や `exists` メソッドは存在しない。
- Actor 内の未捕捉例外による Host 生成 HTTP 500 は `Promise<Response>` の resolve として返却する。実行を開始できない場合（有効 Deployment 不在、未 Ready、基盤障害等）のみ `Error.name === "backend_unavailable"` で reject する。呼出者取消は `request_aborted`、応答ヘッダ後の body 中断は `response_aborted` で区別する。
- 別 Worker への service Binding 転送を経由して、元のクライアント要求が持つ Host の WebSocket upgrade 権限を伝播させてはならない。

### 7.3 Private SQL と Alarm {#storage-alarm}

Actor の `context` は次の構造を提供する。

```typescript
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

interface ActorStorage {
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

interface ActorAlarm {
  set(atMillis: number): Promise<void>;
  get(): Promise<number | null>;
  clear(): Promise<void>;
}

interface ActorContext {
  readonly id: string;
  readonly storage: ActorStorage;
  readonly alarm: ActorAlarm;
  readonly sockets: ActorSocketRegistry;
}
```

#### Private SQL 規則

`context.storage` は現在の `(namespace UID, context.id)` 専用の永続 SQLite store であり、同一 ID の逐次実行によって単一 writer となる。値モデル、プレースホルダ規則、結果列名の一意性、`rowsWritten` 定義、および SQL 安全検査の原則は [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) と共通であり、Actor 固有の差異として**当該 Actor 自身の private store に対するスキーマ DDL（`CREATE`、`ALTER`、`DROP`）を許可する**。

- `execute(sql, params?)`: 単一の SQL 文を実行し、全結果と上限を検証してから commit して `{ rows, rowsWritten }` を返す。
- `query(sql, params?)`: 常に rollback される読取専用 transaction で単一文を実行し、`rowsWritten: 0` を返す。
- `transaction(statements)`: 1〜100 件の単一 SQL 文を serializable な単一 transaction として順に実行し、全結果を materialize して上限・値域を検証してから一括 commit し `{ results }` を返す。all-or-none であり、部分 commit を行ってはならない。
- **単一文・禁止作用の強制とスキーマ進化用 PRAGMA / Introspection:** 各 SQL 文字列はちょうど 1 文のみを含み、複数 statement を禁止する。transaction 制御文（`BEGIN`、`COMMIT`、`END`、`ROLLBACK`、`SAVEPOINT`、`RELEASE`）、外部接続・拡張・管理文（`ATTACH`、`DETACH`、`VACUUM`、`REINDEX`、`load_extension`）、および Host 内部システムテーブルへの不正操作は、SQLite の parser および authorizer 等の実作用検査機構で禁止しなければならない（文字列リテラルやコメントに対する単純な部分文字列検索で誤拒否してはならない）。
  - Actor 自身の private store 上での安全なスキーマ進化（外部キー付きテーブル再構築等）を可能にするため、[SQLiteMigrationApplication 1.0.0 §5](../../SQLiteMigrationApplication/1.0.0/#lifecycle) と同じ厳格な構文・作用境界に従い、以下に限って許可しなければならない。
    1. **`PRAGMA defer_foreign_keys` の代入:** `PRAGMA defer_foreign_keys = ON | OFF | TRUE | FALSE | 1 | 0` の厳密な代入形のみ（`foreign_keys` 自体の有効化状態は変更しない。当該 `execute()` または `transaction()` の commit / rollback 時に必ずリセットし、後続の呼出しへ持ち越してはならない）。
    2. **読取り専用の schema introspection 4 種:** `main` スキーマに厳格限定した `table_info` / `pragma_table_info`、`foreign_key_list` / `pragma_foreign_key_list`、`index_list` / `pragma_index_list`、`index_info` / `pragma_index_info`（Host 内部システムテーブルを対象とする introspection を禁止）。
    3. **`main.sqlite_master` / `main.sqlite_schema` の読取り専用 `SELECT`:** `main` スキーマのみに限定し、`sqlite_temp_*` や attached schema の参照、直接書込み、`writable_schema`、および Host 内部システムテーブルの読書き・DDL は引き続き禁止する。
  - 上記 1〜3 以外のすべての `PRAGMA` 文および `pragma_*` 関数（`foreign_keys` の読書き、`defer_foreign_keys` の読取り、`table_xinfo`、`table_list` 等）は引き続き `invalid_sql` で禁止しなければならない。
- **プレースホルダと列名:** 位置プレースホルダ（`?` または `?1`..`?N`）のみを許可し、混在・名前付きプレースホルダ・パラメータ数不一致は `invalid_sql` とする。結果セット内の重複列名は `invalid_sql` で拒否しロールバックする。
- **上限と値モデル:**
  - `sql`: 1〜100,000 文字（かつ 100,000 UTF-8 byte 以内）。
  - `params`: 最大 100 値。
  - `EdgeSqlValue`: `null`、有限 binary64 `number`（絶対値 `9,007,199,254,740,991` 以下、`-0` は入出力とも `0` に正規化）、最大 1,000,000 文字（かつ 1,000,000 UTF-8 byte 以内）の有効な UTF-8 文字列、または `{"encoding": "base64", "data": string}`（RFC 4648 section 4 標準・padding 付き・改行なし、復号後最大 1,000,000 byte）。
  - **数値範囲外検査:** DB 結果に絶対値が `9,007,199,254,740,991`（`2^53 - 1`）を超える数値（64-bit 整数および実数の双方を含む）または非有限実数（`NaN`、`±Infinity`）が含まれる場合、Host は丸め・文字列化・暗黙変換を行わず `Error.name === "numeric_out_of_range"` で拒否し、transaction 全体をロールバックしなければならない。
- **SQL エラー分類:** 失敗時は `Error.name` に `invalid_sql`、`constraint_violation`、`numeric_out_of_range`、`result_too_large`、`storage_full`、`busy`、`backend_unavailable` のいずれかを設定して拒否しなければならない。

#### Alarm 規則

- `context.alarm.set(atMillis)` は非負安全整数の UTC Unix エポックミリ秒を受け取り、この Actor ID に対する唯一の次回 alarm を置換する。過去時刻を指定した場合は可能になり次第配送する。
- `context.alarm.get()` は設定中の次回 alarm 時刻（非負安全整数）または `null` を返す。
- `context.alarm.clear()` は次回 alarm を解除する。設定されていなくても成功する。
- **配送中 alarm と次回 alarm の分離:** 配送中の alarm と次回予定の alarm は別に記録しなければならない。`alarm(turn)` の失敗によって配送中 alarm の再配送義務を暗黙に消去してはならず、配送中の `set()` / `clear()` は次回分のみを変更する。
- Alarm と private SQL store は eviction および Hibernation を越えて永続化する。Actor イベントには `waitUntil` や切り離された非同期作業を持ち込まず、イベントの完了境界より後に同じ Actor ID への書込みを残してはならない。

### 7.4 Host 所有 WebSocket {#sockets}

```typescript
interface ActorSocketAcceptOptions {
  protocol?: string;
  attachment?: Uint8Array;
}

interface ActorSocket {
  readonly id: string;
  send(data: string | Uint8Array): void;
  close(code?: number, reason?: string): void;
  getAttachment(): Uint8Array | null;
  setAttachment(bytes: Uint8Array | null): void;
}

interface ActorSocketRegistry {
  accept(
    request: Request,
    options?: ActorSocketAcceptOptions,
  ): { response: Response; socket: ActorSocket };
  get(id: string): ActorSocket | null;
  list(): ActorSocket[];
}
```

- **Upgrade 予約と brand 付き 101 応答:** `context.sockets.accept(request, options?)` は、元のクライアント HTTP WebSocket-upgrade 要求からこの Actor へ直接届いた invocation に対してのみ許可する。`options.protocol` を指定する場合は、元要求が提示した単一のサブプロトコル token に一致しなければならず、一致しない場合や upgrade 対象外要求は `Error.name === "invalid_upgrade"` で拒否する。
- `accept` は `{ response, socket }` を返す。`response` は Host が brand した `status: 101`、`body: null` の一回限りの予約であり、元 invocation の外へ転送・直列化できない。
  - `new Response(upgrade.body, upgrade)` のみが同じ予約の有効な alias となる。
  - `response.clone()` は `TypeError` を throw しなければならない。
  - Host の brand を持たない `status: 101` の `Response` 生成・返却は `RangeError` としなければならない。
  - 外側 handler が予約済み handshake header を矛盾して上書きした場合、Host は 101 を送信する前に HTTP 502 として失敗させなければならない。
  - 外側 handler が予約 `response` を返却しない場合、例外を送出した場合、または応答ヘッダ送信に失敗した場合、Host は予約および暫定ソケット上の送信をすべて破棄する。予約単独の独立タイマーは設けず、元の接続と abort に従う。
- **ライフサイクルと一覧:** `context.sockets.get(id)` は live または closing 状態の `ActorSocket`、あるいは `null` を返す。`context.sockets.list()` はそれらを `id` の辞書順で返す。upgrade 確定前の暫定ソケットは `accept` の戻り値以外（`get` / `list`）に露出してはならない。
- **コールバックと終端状態:** 同一 Actor ID の全コールバックは逐次実行され、1 ソケットに対する終端コールバックは `socketClose` または `socketError` の高々一方である。終端後は `get()` / `list()` から即座に除外し、以後の `send`、`close`、`setAttachment` は `Error.name === "socket_closed"` で失敗させる。`getAttachment()` は終端コールバックの settlement まで読取り可能でなければならない。
- **ソケット ID と Attachment:** ソケット ID は生存中一意であり再利用してはならない。eviction、Hibernation、および Worker Version 切替を越えて同一の ID と attachment を保持し、クライアント再接続には新しい ID を発行する。attachment は読み書き時にコピーされ、ポータブル上限は最大 **2,048 bytes（2 KiB）** とする（エッジランタイムのネイティブ Hibernation attachment 機能との高い移植性を保つため）。`null` で消去でき、サイズ超過時は旧値を保持したまま `Error.name === "attachment_too_large"` とする。
- **上限と送信・切断規則:**
  - Actor ID あたり同時接続数: 適合 Host は少なくとも **1,000** 同時ソケットをサポートしなければならない（Offering または Host 公開上限として最大 **10,000** まで設定してよい）。
  - 最大フレームサイズ（送受信各方向）: **1,048,576 bytes（1 MiB）**。
  - ソケットあたり最大 outbound queue サイズ: **1,048,576 bytes（1 MiB）**（さらに Host は isolate / ノード全体のメモリ保護のため総量バックプレッシャにより `transport_overloaded` を返してよい）。
  - `send(data)` は broker によるローカル受理で復帰し、peer への到達を保証しない。サイズ超過は `Error.name === "message_too_large"`、outbound queue 満杯またはバックプレッシャ超過は `Error.name === "transport_overloaded"` とし、部分フレームを送信してはならない。
  - `close(code?, reason?)` の既定値は `code: 1000`、`reason: ""` である。アプリケーションが指定できる `code` は `1000` または `3000..4999`、`reason` は UTF-8 で 123 bytes 以下とし、違反時は `Error.name === "invalid_close"` とする。
  - Host が生成する切断コード: 受信フレームサイズ超過は `1009`、コールバック失敗または期限超過は `1011`、計画再起動は `1012`、Namespace 削除は `1001`。
- **障害境界:** broker またはプロセス喪失時には終端コールバックが届かない場合があるため、アプリケーションは `socketClose` を永続データの必須クリーンアップ手段とみなしてはならない。Host は永続ソケット ID・ack・admission 制御を保持し、同一 Actor ID の重複 live execution context を防がなければならない。

### 7.5 データ面エラーコード一覧

本 Form のデータ面（Caller Binding、Actor 実行、private SQL、Host 所有 WebSocket）で用いる `Error.name` の閉じた集合は次のとおりである。これらは Takoform v1 の管理 HTTP Problem Details や管理 `Operation.error` とは別のエラー境界である。

| `Error.name` | 適用領域 | 意味 |
| --- | --- | --- |
| `invalid_name` | Caller Binding | `idFromName(name)` への不正な名前入力。 |
| `backend_unavailable` | 全般 | Actor 実行の開始不能、有効 Deployment 不在・未 Ready、または基盤障害・到達不能。 |
| `request_aborted` | Caller Binding / HTTP | 呼出者による取消により要求が中断された。 |
| `response_aborted` | Caller Binding / HTTP | HTTP 応答ヘッダ送信後に response body ストリームが中断された。 |
| `invalid_sql` | Private SQL | SQL 構文不正、複数文、禁止作用、プレースホルダ不正、重複列名、または SQL/パラメータ上限超過。 |
| `constraint_violation` | Private SQL | SQLite 制約違反（`UNIQUE`、`FOREIGN KEY`、`CHECK`、`NOT NULL` 等）。 |
| `numeric_out_of_range` | Private SQL | 結果に `\|n\| > 9,007,199,254,740,991` の整数・実数または非有限実数が含まれる。 |
| `result_too_large` | Private SQL | クエリ結果サイズの上限超過。 |
| `storage_full` | Private SQL | private SQL store の容量上限到達。 |
| `busy` | Private SQL | 競合またはロックにより transaction 全体がロールバックされた。 |
| `invalid_upgrade` | WebSocket | 非 upgrade 要求、service 転送経由の要求、または未提示サブプロトコルの指定。 |
| `socket_closed` | WebSocket | すでに終端状態となったソケットへの `send` / `close` / `setAttachment`。 |
| `attachment_too_large` | WebSocket | 2,048 bytes を超える attachment の設定。 |
| `message_too_large` | WebSocket | 1,048,576 bytes（1 MiB）を超えるフレームの送信。 |
| `transport_overloaded` | WebSocket | 1,048,576 bytes（1 MiB）の outbound queue 満杯または総量バックプレッシャによる送信拒否。 |
| `invalid_close` | WebSocket | 許可範囲外の close code、または 123 UTF-8 bytes を超える close reason。 |

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、参照オブジェクト、`observed`、`output`、および各オプションオブジェクトは閉じた形であり、未知のフィールドを拒否しなければならない（無視・保存・転送してはならない）。本 Form URL に未知の入力を暗黙に追加してはならず、ABI、永続化、または削除意味を変更する拡張には新しい Form URL を発行する。

本バージョン（`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/ActorNamespace/0.3.0/` から完全に独立した契約である。旧バージョン URL との同一視、リダイレクト、暗黙の読み替え、および自動移行を行ってはならない。本バージョンと旧バージョンの Resource は別個の Resource UID、別個の Actor ID 空間、ならびに別個の private SQL・alarm・WebSocket 空間を持つ。

本仕様の公開は、いかなる Host または Provider による対応、実装、容量、性能、可用性、料金、またはアプリケーション稼働も保証しない。
