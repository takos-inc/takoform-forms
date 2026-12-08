---
title: Host で資源を作る
description: Takoform v1（takoform.com/v1）のDiscovery（/.well-known/takoform）、Forms一覧確認、資源の作成・観測・更新・削除とSettlementの基本手順。
---

# Host で資源を作る

以下は、`EdgeKVNamespace 1.0.0` を一つ作成・観測・更新・削除する [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)（`takoform.com/v1`）の通信例です。説明用の架空 Host（`host.example`）を使っており、実環境での成功記録ではありません。
Host が対象 Form を実装し、利用者に操作権限があることを前提にします。認証方式、API の接続先、料金・利用条件は利用する Host の案内と Discovery / Offerings で確認します。

- Core Protocol および Settlement Profile の完全な通信例は [Takoform v1 Examples](https://takoform.com/spec/v1/examples) にあります。
- OpenTofu / Terraform で宣言的に管理する場合は [OpenTofu / Terraform で使う](/v2/providers/)（`takos-inc/edge` `v1.0.0`・`takos-inc/takoform` `v1.0.0`）を確認してください。

## 1. 接続先と対応する Form を確認する {#discovery-and-forms}

最初に認証なしで `GET https://host.example/.well-known/takoform` を取得し、`"api": "takoform.com/v1"`、`baseUrl`（例: `https://host.example/v1`）、`authentication.schemes`、`publicForms`、`login`、`privateInputs`、任意の `settlement`、および `limits` を確認します。
以後の API 呼出しはすべてこの `baseUrl` を起点にします。クライアントはリダイレクト（`3xx`）を自動追従せず、認証情報を `baseUrl` のオリジン外へ送ってはなりません。

使う Form URL は次の文字列です。末尾の `/` まで含めて完全一致の識別子であり、転送先や別バージョン（過去の `0.x` 等）とは同一視しません。

```text
https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/
```

```http
GET /.well-known/takoform HTTP/1.1
Host: host.example

GET /v1/forms?form=https%3A%2F%2Fedge.forms.takoform.com%2Fforms%2FEdgeKVNamespace%2F1.0.0%2F HTTP/1.1
Host: host.example
```

`Discovery.publicForms` が `true` の場合、`GET {baseUrl}/forms` は認証なしで取得できます（`false` の場合は認証ヘッダーを付けます）。応答の `items` に正確な Form URL が含まれていることと、`update`・`privateInputs` フラグを確認します。
API が `takoform.com/v1` であっても、すべての Host がすべての Edge Forms を実装するわけではありません。

`Discovery.login` が `true` の Host では、`POST {baseUrl}/login` と `POST {baseUrl}/login/{id}/poll` による直接ログインで Bearer トークンを取得できます。操作前に `GET {baseUrl}/me` を呼ぶと、現在の認証先アカウント・組織（`principal`）を確認できます。

`Discovery.settlement` が存在する Host（[Settlement Profile](https://takoform.com/spec/v1/settlement) 有効）では、`GET {baseUrl}/offerings?form=...` で利用可能な `Offering`（`id`・`revision`・料金モデル・`components[].meter`）を確認します。従量コンポーネントが Edge Meters を参照している場合、[Edge Meters 1.0.0](/meters/1.0.0/) で正確な計測単位と 60 秒集約規則を確認できます。有料の Offering を使う場合は、事前に `POST {baseUrl}/allowances` で有効な `Allowance` を用意し、作成時に `settlement` ブロックで指定します。以下の最小例では Settlement なしの Host を使います。

## 2. 作成する {#create}

```http
POST /v1/resources HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000001

{
  "form": "https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/",
  "name": "page-cache",
  "spec": {}
}
```

Takoform v1 では Resource の `name` は認証済み Principal の名前空間内で一意です（旧 `space` フィールドはありません）。必要に応じて最大 128 文字の任意の不変タグ `clientReference` を付けられます。`spec: {}` は、[EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/) が調整可能な設定を持たないためです。結果整合性などの性質は、空の `spec` であっても個別仕様が定めます。

Settlement 有効 Host で有料 Offering を選ぶ場合は、同じ JSON に次のような `settlement` メンバーを添えます（`id`・`revision`・`allowanceId` は例です）。

```json
{
  "form": "https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/",
  "name": "page-cache",
  "spec": {},
  "settlement": {
    "offering": { "id": "kv-standard", "revision": "r1" },
    "allowanceId": "alw_01"
  }
}
```

Host は Operation を返します。同期完了時は `200 OK`、非同期処理中は `202 Accepted`（`Retry-After` 付き）です。`202` の場合は `GET {baseUrl}/operations/{id}` をポーリングし、`status: "succeeded"` を確認してから `resourceUid` で Resource を取得します。`status: "failed"` ならエラーと `effect`（`"none" | "partial" | "unknown"`）を確認します。`status: "pending"` かつ `reconciling: true` は結果照合中であり、別の作成を始める理由にはなりません。

## 3. 状態を確認する {#read}

`GET {baseUrl}/resources/{uid}`（実行先から最新の生状態を読み出す場合は `GET {baseUrl}/resources/{uid}?refresh=true`）で、`generation`、`confirmed`、`observedAt`、`phase`（`"pending" | "idle" | "deleting" | "error"`）、`observed`、`output`、`lastError` を確認します。
`phase: "idle"` は最後の管理操作が成功したことを示しますが、実行時の準備完了は各 Form の `observed` で確認します。また、`EdgeKVNamespace` の作成が成功しても Worker へ接続済みとは限らず、利用するには [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) の `kvBindings` が必要です。

## 4. 更新する {#update}

```http
PUT /v1/resources/res_kv_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Content-Type: application/json
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000002
Expected-Generation: 1

{ "spec": {} }
```

更新と削除の楽観ロックヘッダーは `Expected-Generation` です。`phase: "idle"` かつ確定済みの Resource に対して、正規化後 `spec` が変わらない `PUT`（`privateInputs` なし・`force` なし）を送ると、Host は新しい `generation` や課金を作らず `204 No Content`（安全 no-op）を返します。明示的に実行先と再照合したい場合は `{ "spec": {}, "force": true }` を指定します。

可変 Form（[WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/)、[WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/)、[AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/)、[QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/)、[Container 1.0.0](/forms/Container/1.0.0/) 等）では `PUT` が `spec` 全体を置換します。一方、不変リビジョン（[WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/)、[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/)、[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) 等）の内容や秘密値を変更する場合は、新しい Resource を作成し、[WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) で参照先を明示的に切り替えます。

## 5. 削除する {#delete}

最新の `generation` を取得し、新しい `Idempotency-Key` と `Expected-Generation` を付けた `DELETE {baseUrl}/resources/{uid}`（本文なし）を送ります。

```http
DELETE /v1/resources/res_kv_01 HTTP/1.1
Host: host.example
Authorization: Bearer <host-token>
Idempotency-Key: 0194b1a0-7f01-7000-8000-000000000003
Expected-Generation: 1
```

参照している未削除の `WorkerVersion` 等が残っていれば、副作用前に `409 dependency-conflict` で拒否されます。Host は暗黙にアプリ全体を削除しません。Operation の成功が確認できるまで削除完了として扱わず、KV やデータベース・バケット内の必要なデータは削除前に退避してください。Settlement 有効 Host でも削除自体は無料です。

## 応答が消えた場合（冪等再送と秘密入力） {#idempotency}

同じ操作の応答を受け取れなかった場合は、`Discovery.limits.replayWindowSeconds` の範囲内で、同じ認証主体・経路・本文・`Idempotency-Key` のまま再送します。
タイムアウトだけでキーや Resource 名を変えると重複作成になります。保持期間を過ぎた場合は `GET {baseUrl}/resources/{uid}` と `GET {baseUrl}/operations` で現状を照合してから次の操作を決めます。

秘密入力が必要な Form（[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) や [Container 1.0.0](/forms/Container/1.0.0/)）では、秘密値を `spec` ではなく `privateInputs` で渡します（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。秘密値を URL、公開 `spec`、ソース管理、確認用ログへ書きません。

## コードとファイルを渡す {#artifacts}

[WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/)、[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/)、[SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/) では、manifest の HTTPS URL と SHA-256 を指定します。
Form の仕様 URL とは別の、アプリの実データです。Host は manifest と各ファイルを検証して永続保持するため、後から配布元に接続できなくなっても保持済み資源を復旧できる必要があります。

非公開コードを公開サイトへ置くことは必須ではありません。利用者に権限のある Host 管理の保管領域や、運用者が接続を許可した配布元も使えます。URL を書くだけで内部ネットワークや他利用者のファイルへアクセスできるわけではありません。

## 長さが分からない object stream を保存する {#object-stream}

[ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/) は、長さを事前に知らない `ReadableStream<Uint8Array>` を含む EOF 計数型の `put` / `uploadPart` を標準で定めています。`contentLength` を明示する場合は実 byte 数と完全一致させます。省略と `contentLength: 0` は同じ意味ではありません。

次の 3 つの Form URL について `GET {baseUrl}/forms` で Host の対応を確認し（OpenTofu / Terraform の `takos-inc/edge` `v1.0.0` でもそのまま利用できます）、`ObjectBucket 1.0.0` を作成して [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) の `bucketBindings` へ接続します。UID と Binding 名は説明用です。

- Bucket: `https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`
- Version: `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`
- Deployment: `https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`

```json
{
  "worker": { "resourceUid": "res_worker_01" },
  "bundle": { "resourceUid": "res_bundle_01" },
  "handlers": ["fetch"],
  "bucketBindings": [
    { "name": "OBJECTS", "resource": { "resourceUid": "res_bucket_01" } }
  ]
}
```

[WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) でこの Version を選びます。Worker の `fetch` handler 内で長さ未申告の `request.body` を保存する呼出し例です（`request.body` がない要求はアプリ側で先に処理します）。

```js
const { etag, size } = await env.OBJECTS.put(key, request.body, {
  ifNoneMatch: "*",
});
```

成功時の `etag` と `size` は保存した object の実測結果です。正常 EOF や上限の検証に失敗した場合、旧 object が保持されます。`put` は非冪等であり、確定後に応答だけを失った場合は保存済みか不明なため、Promise 拒否や切断を未保存の証拠にせず自動再送しません。

## 静的ファイルだけを公開する場合 {#static-assets}

[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/) と [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/) を作成し、[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) を次の `spec` で作成します。コード用 `WorkerBundle` やダミーの `fetch` handler は不要です（UID は説明用）。

```json
{
  "worker": { "resourceUid": "res_worker_01" },
  "handlers": [],
  "assets": {
    "bundle": { "resourceUid": "res_assets_01" },
    "runWorkerFirst": false,
    "notFoundHandling": "none"
  }
}
```

この Version を 10000 basis point で選ぶ [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) を作り、[WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/) または [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/) を Worker へ接続します。`notFoundHandling: "single_page_application"` を選ぶ場合は asset bundle root に `index.html` が必要です。

## Actor と Workflow の class を追加・撤去する {#actor-workflow-lifecycle}

新しい Worker なら、空の [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/) を作り、[ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/) または [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/) を先に作成できます。有効な Deployment がない間はまだ Ready ではありません。必要な class と Binding を含む `WorkerVersion 1.0.0` を作り、全 weighted Version が class ABI を満たす `WorkerDeployment 1.0.0` を有効化すると新しいイベントを受け付けられます。

すでに稼働中の Worker へ class を追加する場合は、先に全 weighted Version をその class を提供するバージョンへ切り替え、切替 Operation の成功を確認してから Namespace / Workflow を作ります。class のないバージョンが配分に残っていれば、作成は `409 dependency-conflict` で拒否され既存配分が維持されます。

稼働を続けながら class と Binding を外す場合は、まず class を残して Binding だけを外した中間 `WorkerVersion 1.0.0` へ切り替え、旧 Version をすべて削除してから Namespace / Workflow を削除します。その後に class も外した Version へ切り替えられます。Actor の永続データや Workflow 履歴は各 Form の `DELETE` 条件に従い、Deployment 切替では暗黙に消えません。
