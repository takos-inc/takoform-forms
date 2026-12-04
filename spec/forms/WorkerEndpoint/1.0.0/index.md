---
title: WorkerEndpoint 1.0.0
description: 利用者 DNS を用いずに Host 割当ての HTTPS endpoint を ModuleWorker へ接続する Attachment の規範仕様。
formUrl: https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/
hostApi: takoform.com/v1
---

# WorkerEndpoint 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、Host が割り当てる一つの HTTPS アドレスから、[ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）へ HTTP 要求を到達させる Attachment を定める。利用者所有のドメイン名や利用者側の DNS 設定を要求しない。

この Resource の CRUD、認可、世代管理、Problem Details、Operation 状態遷移、および管理操作の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。特定の Host 実装、DNS 事業者、証明書発行機関、またはクラウド基盤を前提としない。

このバージョンの正規 Form URL は `https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/` である。末尾スラッシュを含む完全一致の文字列を識別子とし、URL の正規化、リダイレクト、または別名による置換を行ってはならない。Host は本仕様の全規範要件（create、read（`?refresh=true` を含む）、update、delete、単一占有、不変出力、回復および所有境界）を実装し適合する場合に限り、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない（`update: true` は `force: true` による明示的再照合および `phase: "error"` からの収束 `PUT` に対応することを示す）。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。

本仕様において「〜しなければならない」「〜してはならない」「〜してよい」等の表現は規範要件を表す。「例（非規範）」または「注記（非規範）」と明示した記述および JSON 例は理解を助ける情報提供であり、規範ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は次のフィールドだけを受け付ける閉じた JSON オブジェクトである。Form 由来の既定値はない。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `worker` | 必須の `{ "resourceUid": "<uid>" }`。同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）Resource を参照する。`resourceUid` は Takoform v1 の非空 `Identifier`（UID 文字列）でなければならない。既定値なし。 | Attachment UID の存続中不変。変更するには既存 Resource を削除し、新しい Resource を作成しなければならない。 |

`spec` に未知のフィールド、`null`、配列、プリミティブ値、または不正な参照オブジェクトが含まれる場合、Host は副作用を起こす前に `400 invalid-request`（HTTP / JSON 構文・エンベロープ違反）または `422 invalid-spec`（スキーマ・型・値違反）で拒否しなければならない。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。同一 `spec` の比較（不変性判定および no-op `PUT` 判定）は `worker.resourceUid` の厳密一致で行う。Host が Settlement Profile の Offering を提供する場合も、それは Takoform v1 共通の選択（`settlement`）であり `spec` の一部ではない。

例（非規範）:

```json
{
  "worker": {
    "resourceUid": "worker-uid"
  }
}
```

参照先 `ModuleWorker` には、有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が、宣言・export 済みの `fetch` handler または検証済みの `assets` によって HTTP 要求へ応答できなければならない。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form に対する `FormSupport` で `privateInputs: false` を広告しなければならない。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合（空オブジェクト `{}` を含む）、Host は副作用を起こす前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、HTTP / JSON エンベロープ違反、`privateInputs` 自体がオブジェクトでない値、または `privateInputs` 内の非文字列値は `400 invalid-request` で拒否し、本 Form が `privateInputs` に対応しないこと（`FormSupport.privateInputs: false` または `GET /.well-known/takoform` の `Discovery.privateInputs: false`）および Form 固有の秘密入力制約違反は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

### 4.1 出力と割当て境界 {#output-boundary}

CREATE が受理前に拒否された場合（`400`、`403`、`409`、`422` 等）、Host はアドレスを割り当ててはならず、Resource UID も作成してはならない。

CREATE が受理された（`200` または `202`）後、Host は次の 2 フィールドからなる `output` を当該 Resource UID に永続的に結び付ける。初回の永続割当てが確定する前にクライアントが `GET` でポーリングした場合、Takoform v1 の規則に従い `output` は `{}` または確定済みの `{ "hostname": ..., "url": ... }` を返してよい。ただし一度永続割当てが確定した後は、`output` は常に `hostname` と `url` の両方を含み、Resource の `phase` が `pending`、`idle`、`error`、`deleting` のいずれにある間も（Operation が `reconciling: true` で照合中である間を含む）、DELETE が完了するまで不変でなければならない。

| フィールド | 要件・形式 |
| --- | --- |
| `hostname` | Host が割り当てた小文字の ASCII 絶対 DNS FQDN。末尾の root dot（`.`）を含んではならない。**ドットで区切られた 2 つ以上のラベル**を持たなければならず、全体の長さは 253 ASCII 文字以下でなければならない。各ラベルは 1〜63 ASCII 文字であり、先頭と末尾は英小文字または数字（`[a-z0-9]`）、内部は英小文字、数字、またはハイフン（`[a-z0-9-]`）に限る。 |
| `url` | `https://` + `hostname` + `/` に完全一致する絶対 HTTPS URL。全体の長さは 262 ASCII 文字以下でなければならない。TLS を必須とし、`http://` スキームを用いてはならない。 |

例（非規範）:

```json
{
  "hostname": "assigned.example.net",
  "url": "https://assigned.example.net/"
}
```

ホスト名のサフィックス、DNS 事業者、内部配置、および IP アドレスはポータブルな契約値ではなく、クライアントが依存してはならない。`hostname` と `url` は Resource UID の存続中不変であり、[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) のバージョン切替、Host の内部移動、または基盤移行によって変化してはならない。Host が同一 UID に対して割当て済みアドレスを維持できない場合、アドレスを暗黙に差し替えてはならず、既存 Attachment を削除した上で利用者が新しい Resource UID として作り直す手順を取らなければならない。

### 4.2 観測状態と利用可能状態 {#readiness}

初回の確定観測前における `observed` は `{}`、`observedAt` は `null` である。確定観測後の `observed` は、次の 2 フィールドのうち Host が真偽値を確認できた項目だけを含む閉じたオブジェクトでなければならない。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `tlsReady` | `boolean` | 当該 `hostname` に対する HTTPS / TLS 終端が有効化されていることの確認結果。 |
| `activeDeploymentRouteReady` | `boolean` | 当該 `hostname` から参照先 `ModuleWorker` の現在有効な `WorkerDeployment` への経路が準備済みであることの確認結果。 |

`false` は確認済みの未準備を表し、項目の省略は未確認または結果不明を表す。一時的な障害やタイムアウトにより確認できない項目を `false` と捏造してはならず、当該項目を省略するか最後に確定した観測値と `observedAt` を保持しなければならない。`observedAt` および `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 共通の観測時点および確定状態を表す。`GET {root}/resources/{uid}?refresh=true` において実行先で管理対象 endpoint または経路が権威ある確認により不在である場合、Host は HTTP `404` にせず、不在・未準備を反映した `observed`（例: `{"tlsReady": false, "activeDeploymentRouteReady": false}`、未確定時は `{}`）を含む `200` を返す。

例（非規範）:

```json
{
  "tlsReady": true,
  "activeDeploymentRouteReady": true
}
```

`output` の値が判明したこと、`phase: "idle"`、または CREATE / UPDATE Operation の成功は、アプリケーションが HTTP 200 を返すことや業務上健全であることを意味しない。本 Attachment の利用可能状態は `tlsReady: true` かつ `activeDeploymentRouteReady: true` が確認された状態（DNS・TLS・経路設定の完了）に限られ、Host はアプリケーションの health endpoint を呼び出して Operation の成功条件にしてはならない。

外部 HTTP 要求の配信は、参照先 `ModuleWorker` の現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) が選択した [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の静的 asset 配信規則および `fetch` handler 規則に従う。トラフィックの配信可否は有効な `WorkerDeployment` が `active: true` かつ `ready: true` であることに依存し、`ModuleWorker` 自体へ追加の `PUT` が実行されたことには依存しない。有効 Deployment のコード変更や重み切替は、同じ固定 `hostname` / `url` へそのまま反映される。

## 5. 操作とライフサイクル {#lifecycle}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、Takoform v1 の認可および入力検証に加え、Host は副作用を起こす前に次をすべて検証しなければならない。
  1. `spec.worker.resourceUid` が同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指し、呼出主体が利用権限を持つこと（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility) および [§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・読取不能な参照先は `422 reference-not-found`、読取可能であっても必要な操作権限を欠く場合は `403 forbidden`、Form URL 不一致または参照グラフ循環は `422 invalid-spec`、参照先が未確定（`confirmed: null`）または削除中（`phase: "deleting"`）の場合は `409 dependency-conflict` で拒否する。
  2. **単一 Endpoint 占有:** 参照先 `ModuleWorker` に対して削除未完了の `WorkerEndpoint`（`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズ、および受理済み未完了の CREATE Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつホスト名予約・外部経路・TLS の副作用が一切生じていないことが証明済みの未成立 `error` Resource を除く）が他に存在しないこと。上記例外を除き、1 つの `ModuleWorker` に存在できる未削除の `WorkerEndpoint` は最大 1 つであり、枠が占有されている間の 2 つ目の CREATE は副作用前に `409 dependency-conflict` で拒否し、既存 Endpoint を変更してはならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に単一 Endpoint 占有と有効 Deployment 整合性を改めて検証しなければならない。
  3. **Deployment 整合性:** 参照先 `ModuleWorker` に有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が宣言・export 済み `fetch` または検証済み `assets` で HTTP 要求に応答できること。有効な Deployment が存在しない場合、または HTTP 応答能力を欠く weighted Version が含まれる場合は、副作用前に `409 dependency-conflict` で拒否しなければならない。対象 Deployment が非終端の更新・削除 Operation を進行中で整合性を確定できない場合は、副作用前に `409 resource-busy` で拒否しなければならない。
  受理後、Host は一意な `hostname` と `url` を永続的に割り当て、TLS および active Deployment への経路を収束させる。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は Attachment の管理記録、`spec`、最後に確定した `observed`、および割当て済みの `output` を返し、経路や TLS の変更、新規割当て、または強制的なバックエンド変更を起こさない。`GET {root}/resources/{uid}?refresh=true` は実行先の最新 TLS・経路状態を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに読み取り、実行先で対象が権威ある確認により不在である場合は不在・未準備を反映した `observed` を含む `200` を返す（管理記録が存在する間 `404` にしない）。実行先へ到達不能な場合は `observed` / `output` / `observedAt` を上書きせず `503 temporarily-unavailable` を返し、`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、`spec` の全体置換を行う。`worker.resourceUid` の変更は副作用前に `422 invalid-spec` で拒否しなければならない。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化 `spec` が `confirmed.spec` と一致、`privateInputs` が省略、かつ `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト修復を行う場合は `force: true` を付与し、`phase: "error"` または `confirmed: null` からの回復時は通常の `PUT` を送る。これら受理された `PUT` は新しい `generation` と Operation を作成し、有効な `WorkerDeployment` の全 weighted Version の HTTP 応答条件を再確認した上で、既存の `hostname` と `url` を保ったまま TLS と経路状態を収束させる。UPDATE によって `hostname` やスキームを変更してはならない。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、この Attachment が管理する Worker 固有の経路、ホスト名バインディング、およびホスト名予約を解除する。参照先 `ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、および他の Attachment を削除・変更してはならない。
  - **削除完了と共有ワイルドカード TLS の境界:** Host は Worker 固有の経路およびホスト名予約の不在を確実に確認するまで DELETE を `succeeded` にしてはならず、確認できない間（`phase: "deleting"` かつ Operation が `status: "pending"`・`reconciling: true`・`effect: "unknown"`）は単一 Endpoint 占有を当該 UID 上に維持しなければならない（実行先に Worker 固有の経路・ホスト名予約が既に不在であることが確認できた場合は後始末完了として成功させる）。一方で、Host が複数 Endpoint 間で共有するワイルドカード TLS 証明書自体は、当該 Worker 固有の経路・バインディング・ホスト名予約が完全に解除された後も Host 上に残存してよい。DELETE が完了して初めて単一 Endpoint 占有が解放され、利用者は必要に応じて新しい UID と新しい割当てアドレスで `WorkerEndpoint` を再作成できる。

**Deployment 変更・削除との結合:** 削除未完了の `WorkerEndpoint`（ただし上記 CREATE 第 2 項の未成立・無効果の `error` フェーズ例外に該当する Resource を除く）が存在する間、参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（および受理済み `spec.worker` の Form URL を明示的対象とする将来の有効な `WorkerDeployment` Form URL）を HTTP 応答能力のない Version 構成へ更新する要求、および当該有効 `WorkerDeployment` 自体を削除する要求は、いずれも副作用前に `409 dependency-conflict` で拒否しなければならない。これにより、公開中の固定経路が宛先のない孤児経路になることを防ぎ、入口（Endpoint）を先に削除してから Deployment を削除する安全な後始末順序を保証する。

## 6. 応答喪失時の回復、並行制御、エラーコード {#recovery}

この Resource に対して非終端（nonterminal）の Operation が進行中である間、同一 Resource への別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否しなければならない（同一認証主体・同一経路・同一本文・同一 `Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い同一の認証主体、HTTP 経路、要求本文、および `Idempotency-Key` を再送して元の Operation（または no-op `PUT` の `204`）を取得する。保持期間を過ぎた場合は、`GET {root}/resources/{uid}` と `GET {root}/operations` で Resource と Operation の状態を確認してから次の操作を判断しなければならない。タイムアウトや接続断だけを理由に成功・失敗・無効果を推定してはならず、別の名前や別 UID で盲目的に再作成してはならない。

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、割当て済み `hostname` / `url`、TLS 構成、経路対象、および所有対応記録を永続化し、プロセス再起動後も同じ UID と同じアドレスを復元しなければならない。Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。外部経路や TLS の操作中に応答を失い結果が不明になった場合、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に保ち、所有記録と外部状態を照合し続けなければならない。タイムアウトや再起動だけを理由に `effect: "none"` と判定してはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよく、別のアドレスや別 UID を同じ `ModuleWorker` に対して発行してはならない。一部だけ設定が残存していると確定した場合は `effect: "partial"` を返し、副作用が無いことを証明できた場合に限り `effect: "none"` を返す。終端失敗により `phase: "error"` となった場合、`phase: "error"` の間 `Resource.lastError` が保持され（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、既知の孤児経路や部分状態は利用者に隠さず、同一 UID に対する最新 `generation` を `Expected-Generation` に指定した明示的な `PUT`（収束）または `DELETE`（後始末）で回復できなければならない。

受理前の拒否は Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `execution_failed` に加え、本 Form が用いる `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合時に、参照先 `ModuleWorker`、有効な `WorkerDeployment`、または単一 Endpoint 占有に関する依存・排他競合が確定した。 |
| `handler_mismatch` | 有効な `WorkerDeployment` の weighted `WorkerVersion` のいずれかが、`fetch` handler と検証済み `assets` のいずれも提供しないことが確定した。 |
| `tls_unavailable` | 当該 `hostname` に対する HTTPS / TLS 終端の準備・有効化を完了できなかった。 |
| `route_unavailable` | 当該 `hostname` のアドレス確保または active `WorkerDeployment` への HTTP 経路設定を完了できなかった。 |
| `retirement_failed` | 削除時に Worker 固有の経路またはホスト名バインディングの退役・解放を確認できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な接続不能により、経路・TLS・管理状態の照合または変更を完了できなかった。 |
| `cleanup_failed` | 削除または失敗時の後始末において、残存する経路・予約状態の解除を完了できなかった。 |

## 7. 所有、参照、削除の範囲 {#ownership}

この Resource が所有するのは、Host が割り当てた 1 つの HTTPS endpoint、そのホスト名予約、および当該 Attachment が管理する経路バインディングだけである。

`spec.worker` は `{ "resourceUid": "<uid>" }` の閉じた参照オブジェクトであり、同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）に存在し Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）と完全一致する Resource だけを指す（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。Host は参照先を名前や内部 ID から再解決してはならない。参照の存在自体は Host 管理操作やデータ面の認可を付与しない。

削除の影響範囲はこの Endpoint Attachment とそれが管理する経路・ホスト名予約の解除だけに限定される。`ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、および他の Attachment を連鎖削除・変更してはならない。逆に、削除未完了の `WorkerEndpoint` が存在する間、参照先 `ModuleWorker` の削除は副作用前に `409 dependency-conflict` で拒否されなければならず、有効 `WorkerDeployment` の削除も第 5 節の未成立・無効果の `error` フェーズ例外を除き `409 dependency-conflict` で拒否されなければならない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form は HTTPS 入口 Attachment と経路バインディングのみを所有し、独立した永続利用者データを所有しない。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に入口・ルーティングを一時停止（`Resource.settlement.paused: true`）する場合、新規外部 HTTP 要求の配送を停止してよいが、連携する状態保持 Resource の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

## 8. Interface、Binding、未知のフィールド {#interface}

この Form 独自の JavaScript Interface または Binding はない。外部からの HTTPS 要求は、選択された [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の静的 asset 配信規則または宣言済み `fetch` handler へ到達する。

`spec`、参照オブジェクト（唯一の許容キーは `resourceUid`）、`observed`、および `output` はすべて閉じたスキーマである。未知のフィールドは拒否しなければならず、無視・保存・転送してはならない。

## 9. 旧バージョンとの境界および非保証 {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/` はバージョン固定の独立した規範仕様であり、旧バージョン `https://edge.forms.takoform.com/forms/WorkerEndpoint/0.3.0/` のバイト列や意味を変更しない。旧バージョン Resource の本バージョンへの自動移行、読み替え、または旧バージョン `ModuleWorker` 参照の暗黙受入れを行ってはならない。将来の入力、`observed`、`output`、または動作意味の変更には新しい Form URL を発行する。

本文書の存在・公開は、いかなる Host または Provider の対応、稼働、容量、SLA、または外部ネットワークからの到達性も保証しない。
