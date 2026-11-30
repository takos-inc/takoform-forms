---
title: WorkerEndpoint 1.0.0
description: 利用者 DNS を用いずに Host 割当ての HTTPS endpoint を ModuleWorker へ接続する Attachment の規範仕様。
formUrl: https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/
hostApi: forms.takoform.com/v2
---

# WorkerEndpoint 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、Host が割り当てる一つの HTTPS アドレスから、[ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）へ HTTP 要求を到達させる Attachment を定める。利用者所有のドメイン名や利用者側の DNS 設定を要求しない。

この Resource の CRUD、認可、世代管理、Problem Details、Operation 状態遷移、および管理操作の冪等再送は [Takoform Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。特定の Host 実装、DNS 事業者、証明書発行機関、またはクラウド基盤を前提としない。

このバージョンの正規 Form URL は `https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/` である。末尾スラッシュを含む完全一致の文字列を識別子とし、URL の正規化、リダイレクト、または別名による置換を行ってはならない。Host は本仕様の全規範要件（create、read、update、delete、単一占有、不変出力、回復および所有境界）を実装し適合する場合に限り、この Form URL に対する `GET /support` で `supported: true` を宣言しなければならない。

本仕様において「〜しなければならない」「〜してはならない」「〜してよい」等の表現は規範要件を表す。「例（非規範）」または「注記（非規範）」と明示した記述および JSON 例は理解を助ける情報提供であり、規範ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は次のフィールドだけを受け付ける閉じた JSON オブジェクトである。Form 由来の既定値はない。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `worker` | 必須の `{ "resourceUid": "<uid>" }`。同一 Host・同一 Space の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）Resource を参照する。`resourceUid` は Host API v2 の非空 UID 文字列でなければならない。既定値なし。 | Attachment UID の存続中不変。変更するには既存 Resource を削除し、新しい Resource を作成しなければならない。 |

`spec` に未知のフィールド、重複キー、`null`、配列、プリミティブ値、または不正な参照オブジェクトが含まれる場合、Host は副作用を起こす前に `400 invalid_request`（HTTP / JSON 構文・エンベロープ違反）または `422 invalid_spec`（スキーマ・型・値違反）で拒否しなければならない。同一 `spec` の比較は `worker.resourceUid` の厳密一致で行う。Host が Offering を提供する場合も、それは Host API v2 共通の選択であり `spec` の一部ではない。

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

この Form は秘密入力を持たない。Host はこの Form URL に対する `GET /support` 応答で `privateInputs: false` を広告しなければならない。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前にまず構文と型を検証し（HTTP / JSON エンベロープ違反やオブジェクト以外の値は `400 invalid_request`、非文字列値など入力値型の不正は `422 invalid_spec`）、形式妥当な `privateInputs`（空オブジェクト `{}` を含む）の存在を `422 capability_required` で拒否しなければならない。

## 4. 観測状態、出力、利用可能状態 {#observed}

### 4.1 出力と割当て境界 {#output-boundary}

CREATE が受理前に拒否された場合（`400`、`403`、`409`、`422` 等）、Host はアドレスを割り当ててはならず、Resource UID も作成してはならない。

CREATE が受理された（`202`）後、Host は次の 2 フィールドからなる `output` を当該 Resource UID に永続的に結び付ける。初回の永続割当てが確定する前にクライアントが `GET` でポーリングした場合、Host API v2 の規則に従い `output` は `{}` または確定済みの `{ "hostname": ..., "url": ... }` を返してよい。ただし一度永続割当てが確定した後は、`output` は常に `hostname` と `url` の両方を含み、Resource の `phase` が `pending`、`reconciling`、`error`、`idle` のいずれにある間も、DELETE が完了するまで不変でなければならない。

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

`false` は確認済みの未準備を表し、項目の省略は未確認または結果不明を表す。一時的な障害やタイムアウトにより確認できない項目を `false` と捏造してはならず、当該項目を省略するか最後に確定した観測値と `observedAt` を保持しなければならない。`observedAt` および `observedGeneration` は Host API v2 共通の観測時点を表す。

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

- **CREATE（作成）:** Host API v2 の認可および入力検証に加え、Host は副作用を起こす前に次をすべて検証しなければならない。
  1. `spec.worker.resourceUid` が同一 Host・同一 Space の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指し、呼出主体が利用権限を持つこと（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。
  2. **単一 Endpoint 占有:** 参照先 `ModuleWorker` に対して削除未完了の `WorkerEndpoint`（`pending`、`idle`、`reconciling`、`error`、`deleting` のすべての非削除フェーズ、および受理済み未完了の CREATE Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`observedGeneration === 0`、非終端 Operation なし、かつホスト名予約・外部経路・TLS の副作用が一切生じていないことが証明済みの未成立 `error` Resource を除く）が他に存在しないこと。上記例外を除き、1 つの `ModuleWorker` に存在できる未削除の `WorkerEndpoint` は最大 1 つであり、枠が占有されている間の 2 つ目の CREATE は副作用前に `409 dependency_conflict` で拒否し、既存 Endpoint を変更してはならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に単一 Endpoint 占有と有効 Deployment 整合性を改めて検証しなければならない。
  3. **Deployment 整合性:** 参照先 `ModuleWorker` に有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が宣言・export 済み `fetch` または検証済み `assets` で HTTP 要求に応答できること。有効な Deployment が存在しない場合、または HTTP 応答能力を欠く weighted Version が含まれる場合は、副作用前に `409 dependency_conflict` で拒否しなければならない。対象 Deployment が非終端の更新・削除 Operation を進行中で整合性を確定できない場合は、副作用前に `409 resource_busy` で拒否しなければならない。
  受理後、Host は一意な `hostname` と `url` を永続的に割り当て、TLS および active Deployment への経路を収束させる。
- **READ（取得）:** Attachment の管理記録、`spec`、最後に確定した `observed`、および割当て済みの `output` を返す。`GET` は経路や TLS の変更、新規割当て、または強制的なバックエンド変更を起こしてはならない。管理記録が存在する間、経路側の一時的な不在や障害を `404` に置き換えてはならない。
- **UPDATE（更新）:** `spec` の全体置換を行う。`worker.resourceUid` の変更は副作用前に `422 invalid_spec` で拒否しなければならない。同一 `worker.resourceUid` かつ新しい `Idempotency-Key` による `PUT` は、Host API v2 に従い新しい generation と Operation を作成し、有効な `WorkerDeployment` の全 weighted Version の HTTP 応答条件を再確認した上で、既存の `hostname` と `url` を保ったまま TLS と経路状態を収束させる。UPDATE によって `hostname` やスキームを変更してはならない。
- **DELETE（削除）:** この Attachment が管理する Worker 固有の経路、ホスト名バインディング、およびホスト名予約を解除する。参照先 `ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、および他の Attachment を削除・変更してはならない。
  - **削除完了と共有ワイルドカード TLS の境界:** Host は Worker 固有の経路およびホスト名予約の不在を確実に確認するまで DELETE を `succeeded` にしてはならず、確認できない間（`deleting` / `reconciling` / `effect: "unknown"`）は単一 Endpoint 占有を当該 UID 上に維持しなければならない。一方で、Host が複数 Endpoint 間で共有するワイルドカード TLS 証明書自体は、当該 Worker 固有の経路・バインディング・ホスト名予約が完全に解除された後も Host 上に残存してよい。DELETE が完了して初めて単一 Endpoint 占有が解放され、利用者は必要に応じて新しい UID と新しい割当てアドレスで `WorkerEndpoint` を再作成できる。

**Deployment 変更・削除との結合:** 削除未完了の `WorkerEndpoint`（ただし上記 CREATE 第 2 項の未成立・無効果の `error` フェーズ例外に該当する Resource を除く）が存在する間、参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（および受理済み `spec.worker` の Form URL を明示的対象とする将来の有効な `WorkerDeployment` Form URL）を HTTP 応答能力のない Version 構成へ更新する要求、および当該有効 `WorkerDeployment` 自体を削除する要求は、いずれも副作用前に `409 dependency_conflict` で拒否しなければならない。これにより、公開中の固定経路が宛先のない孤児経路になることを防ぎ、入口（Endpoint）を先に削除してから Deployment を削除する安全な後始末順序を保証する。

## 6. 応答喪失時の回復、並行制御、エラーコード {#recovery}

この Resource に対して非終端（nonterminal）の Operation が進行中である間、同一 Resource への別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource_busy` で拒否しなければならない（同一認証主体・同一経路・同一本文・同一 `Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは Host が広告する `replayWindowSeconds` の範囲内で同一の認証主体、HTTP 経路、要求本文、および `Idempotency-Key` を再送して元の Operation を取得する。保持期間を過ぎた場合は、`GET` で Resource と Operation の状態を確認してから次の操作を判断しなければならない。タイムアウトや接続断だけを理由に成功・失敗・無効果を推定してはならず、別の名前や別 UID で盲目的に再作成してはならない。

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、割当て済み `hostname` / `url`、TLS 構成、経路対象、および所有対応記録を永続化し、プロセス再起動後も同じ UID と同じアドレスを復元しなければならない。外部経路や TLS の操作中に応答を失い結果が不明になった場合、Host は Operation を `reconciling` かつ `effect: "unknown"` に保ち、所有記録と外部状態を照合し続けなければならない。タイムアウトや再起動だけを理由に `effect: "none"` または `failed` と判定してはならず、別のアドレスや別 UID を同じ `ModuleWorker` に対して発行してはならない。一部だけ設定が残存していると確定した場合は `effect: "partial"` を返し、副作用が無いことを証明できた場合に限り `effect: "none"` を返す。既知の孤児経路や部分状態は利用者に隠さず、同一 UID に対する最新 `generation` 指定の明示的な `PUT`（収束）または `DELETE`（後始末）で回復できなければならない。

受理前の拒否は Host API v2 共通の HTTP ステータスと問題コード（`400 invalid_request`、`403 forbidden`、`409 dependency_conflict`、`409 resource_busy`、`409 idempotency_conflict`、`422 invalid_spec`、`422 capability_required` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、本 Form が用いる `error.code` は以下の閉じた集合に限る。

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

`spec.worker` は `{ "resourceUid": "<uid>" }` の閉じた参照オブジェクトであり、同一 Host・同一 Space に存在し Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）と完全一致する Resource だけを指す（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。Host は参照先を名前や内部 ID から再解決してはならない。参照の存在自体は Host 管理操作やデータ面の認可を付与しない。

削除の影響範囲はこの Endpoint Attachment とそれが管理する経路・ホスト名予約の解除だけに限定される。`ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、および他の Attachment を連鎖削除・変更してはならない。逆に、削除未完了の `WorkerEndpoint` が存在する間、参照先 `ModuleWorker` の削除は副作用前に `409 dependency_conflict` で拒否されなければならず、有効 `WorkerDeployment` の削除も第 5 節の未成立・無効果の `error` フェーズ例外を除き `409 dependency_conflict` で拒否されなければならない。

## 8. Interface、Binding、未知のフィールド {#interface}

この Form 独自の JavaScript Interface または Binding はない。外部からの HTTPS 要求は、選択された [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の静的 asset 配信規則または宣言済み `fetch` handler へ到達する。

`spec`、参照オブジェクト（唯一の許容キーは `resourceUid`）、`observed`、および `output` はすべて閉じたスキーマである。未知のフィールドは拒否しなければならず、無視・保存・転送してはならない。

## 9. 旧バージョンとの境界および非保証 {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/` はバージョン固定の独立した規範仕様であり、旧バージョン `https://edge.forms.takoform.com/forms/WorkerEndpoint/0.3.0/` のバイト列や意味を変更しない。旧バージョン Resource の本バージョンへの自動移行、読み替え、または旧バージョン `ModuleWorker` 参照の暗黙受入れを行ってはならない。将来の入力、`observed`、`output`、または動作意味の変更には新しい Form URL を発行する。

本文書の存在・公開は、いかなる Host または Provider の対応、稼働、容量、SLA、または外部ネットワークからの到達性も保証しない。
