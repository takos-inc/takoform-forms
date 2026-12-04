---
title: WorkerDeployment 1.0.0
description: 一つのModuleWorkerに対する稼働WorkerVersion集合とトラフィック重み配分の固定契約
formUrl: https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/
hostApi: takoform.com/v1
---

# WorkerDeployment 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）に対して有効化する [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の集合と、そのトラフィック重み配分を定める。本 Resource は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) の管理 Resource であり、公開 HTTP endpoint、custom domain、cron trigger、または queue consumer そのものは作成しない。複数 Version への重み配分は**新たなイベント・呼出しの選択規則**であり、進行中の実行、Actor の永続 store、または Workflow の履歴を移行しない。

このバージョンの正規識別子は末尾スラッシュを含む完全な Form URL 文字列 `https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/` である。

本仕様において、「〜しなければならない」「〜してはならない」「〜してよい」は規範要件（normative requirement）を表す。「例（非規範）」および「注記（非規範）」と明示した箇所は理解を補助するための非規範情報（informative）であり、適合要件を追加または変更しない。

Host は、本仕様の create、read（`?refresh=true` を含む）、update、delete の全操作、単一有効制約（single-active fence）、全 weighted Version 整合性検証、原子的な切替、および安全な退役確認のすべてを実装し適合する場合にのみ、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない（`update: true` は `versions` の可変更新、`force: true` による明示的再照合、および `phase: "error"` からの収束 `PUT` に対応することを示す）。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。特定の Host または Provider の対応・稼働・公開を主張しない。

## 2. 入力と正規化比較 {#input}

公開 `spec` は `worker` と `versions` の 2 キーだけを必須とする閉じた JSON オブジェクトでなければならない。既定値はない。`spec` およびすべての入れ子オブジェクトにおいて、未知のキー、`null`、小数、負数、範囲外の値、および重複する Version UID は、副作用前に `400 invalid-request` または `422 invalid-spec` で拒否しなければならない。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。

| フィールド | 必須 | 型・制約 |
| --- | --- | --- |
| `worker` | 必須 | [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`、または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指す `{"resourceUid": string}` の閉じたオブジェクト。作成後は不変。 |
| `versions` | 必須 | 1〜8 件の配列。各要素は `{"workerVersion": {"resourceUid": string}, "weight": integer}` の閉じたオブジェクト。 |

`versions` の各要素は次のすべてを満たさなければならない。

1. `workerVersion` は正確な正規 Form URL `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`（または `WorkerVersion/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `WorkerVersion` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を持つ `WorkerVersion` の非空 UID 参照であること。
2. `weight` は `1..10000` の整数（basis point）であり、全要素の `weight` の総和が**正確に `10000`** であること。`0` の weight は禁止し、除外する Version は配列から省略して表す。
3. 同一の `workerVersion.resourceUid` を配列内に重複して含めないこと。
4. 各参照先 `WorkerVersion` の `spec.worker.resourceUid` が、この Deployment の `spec.worker.resourceUid` と厳密に一致すること。

Host は各参照先が同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）に存在すること、要求者がその利用を認可されていること、および Form URL が上記正規 `1.0.0/` URL（または明示宣言済みの後方互換 `1.x` 後継 URL であって Host が双方を実装するもの）に完全一致することを副作用前に検証し、受理時はその exact Form URL を封入・固定しなければならない。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility) および [§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・または呼出 Principal が読取・参照できない Resource を参照した場合は `422 reference-not-found`、読取・参照可能であっても必要な操作権限を欠く場合は `403 forbidden`、Form URL 不一致または参照グラフ循環は `422 invalid-spec`、参照先が未確定（`confirmed: null`）・削除中（`phase: "deleting"`）または整合性・単一有効制約違反の場合は `409 dependency-conflict`（進行中 Operation によるロック時は `409 resource-busy`）で副作用前に拒否する。名前解決、kind 推測、別バージョンへの自動変換・再解釈、または「最新」バージョンへの再解決を行ってはならない。配列の順序は選択確率に影響しない。

### 2.1 正規化 `spec` 比較と冪等再送比較の区別

同一 `spec` の判定（[Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) の safe no-op `204 No Content` 判定を含む）では、`versions` を `workerVersion.resourceUid` 昇順の集合として比較し、配列順と JSON オブジェクトのキー順を無視する。`worker` UID と `(workerVersion.resourceUid, weight)` の全組が一致すれば同一 `spec` であり、いずれかの `weight` や Version UID の変更は更新である。

一方、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) の `Idempotency-Key` 冪等再送比較は元の要求本文と一致する必要があり、同一の `Idempotency-Key` で `versions` の配列順だけを変えた要求を同一再送とみなしてはならない（`409 idempotency-conflict`）。

例（非規範）: 全トラフィックを単一の Version へ割り当てる `spec`（UID は説明用であり、実在や Host 対応を示さない）:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "versions": [
    { "workerVersion": { "resourceUid": "version-uid-a" }, "weight": 10000 }
  ]
}
```

例（非規範）: 2 つの Version へ 90% / 10% で配分する `spec`（UID は説明用）:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "versions": [
    { "workerVersion": { "resourceUid": "version-uid-a" }, "weight": 9000 },
    { "workerVersion": { "resourceUid": "version-uid-b" }, "weight": 1000 }
  ]
}
```

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form に対する `FormSupport` で `privateInputs: false` を広告しなければならない。

クライアントは CREATE および PUT 要求で `privateInputs` を省略しなければならない。要求に `privateInputs` が存在する場合（空オブジェクト `{}` を含む）、Host は副作用を起こす前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、HTTP/JSON エンベロープ違反、`privateInputs` 自体がオブジェクトでない値、または `privateInputs` 内の非文字列値は `400 invalid-request` で拒否し、本 Form が `privateInputs` に対応しないこと（`FormSupport.privateInputs: false` または `GET /.well-known/takoform` の `Discovery.privateInputs: false`）および Form 固有の秘密入力制約違反は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 選択規則、整合性条件、および単一有効制約 {#selection}

### 4.1 単一有効制約と削除済み履歴・未成立失敗 Resource の非干渉

一つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) に対して同時に存在・有効化できる `WorkerDeployment` は**高々一つ**である（ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ公開済み配分・外部経路・実行トラフィックが一切生じていないことが証明済みの未成立 `error` Resource は単一有効枠を占有しない。当該未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に単一有効制約を改めて検証しなければならない）。Host はこの単一有効制約（single-active fence）を、本 Form URL `https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/` の間だけでなく、同じ `ModuleWorker` を対象とする過去または将来の別バージョンの `WorkerDeployment` Form URL を跨いでも一貫して強制しなければならない。別 Form URL であることを理由に複数の Deployment を同時有効化したり、既存の Deployment を暗黙に置換・自動移行したりしてはならない。別 Form への置換は、既存の Deployment を明示的に DELETE した後に新しい Deployment を CREATE して行う。

一方、同じ `ModuleWorker` 上で**すでに削除が完了している（権威ある確認により不在となった）** 過去の `WorkerVersion` または過去の `WorkerDeployment` の履歴・sibling 記録が、後続の `WorkerDeployment` の CREATE、PUT、または DELETE を妨げてはならない。

### 4.2 呼出しごとの Version 選択

Host は、新たな HTTP 要求、`scheduled`、`queue`、Actor event、または Workflow の新しい実行 context を受理する時点の有効配分から重み比率に従って Version を 1 つ選択し、その選択を当該 invocation の終了まで固定しなければならない。

- `weight` は basis point の確率比率であり、個別要求に対する決定的なハッシュ結果や短期件数の厳密一致を保証しない。
- 有効な Version を選択できない場合、別の Version へ黙ってフォールバックしてはならない。呼出元へ見える失敗は該当する handler または Binding の契約に従う。
- 配分の更新は切替後に新規受理する実行にのみ適用し、進行中の HTTP stream、Actor event、または Workflow 実行 context を途中で別 Version へ切り替えてはならない。Actor の次の event および Workflow の次の retry / wake は、その時点の有効配分から再選択してよい。

### 4.3 有効化前の全 weighted Version 整合性検証

`ready: true` として有効化する前（CREATE および PUT の双方）に、Host は `versions` に含まれる**すべての weighted Version** について、指定済み bundle、handler、asset、Binding（[ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) および [Container 1.0.0](../../Container/1.0.0/) の正確な UID・認可・route を含む）、および必要な秘密が解決・準備済みであることを検証しなければならない。

さらに、同じ `ModuleWorker` に関連付けられた入口およびクラス提供契約について、次のすべてを満たさなければならない（ただし 1〜3 のいずれにおいても、初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部経路・占有・custody・ID 空間等の副作用が一切生じていないことが証明済みの未成立 `error` Resource は、本検査の拘束対象から除外する）。

1. **HTTP 入口と Service Binding:** [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、またはこの Worker を宛先とする他 Worker の `serviceBindings` が存在する場合、到達し得るすべての weighted Version は、宣言・export 済みの `fetch` handler または検証済み `assets` のいずれかによって HTTP 要求へ応答できなければならない。
2. **Cron / Queue 入口:** [WorkerCronTrigger 1.0.0](../../WorkerCronTrigger/1.0.0/) または [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/) が要求する handler（`scheduled` / `queue`）は、到達し得るすべての weighted Version が宣言・export していなければならない。
3. **Actor / Workflow の `className` ABI:** 同じ `ModuleWorker` を参照する削除未完了の [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) および [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/)（作成 Operation を受理済みで非終端のものを含み、上記未成立・無効果の `error` Resource を除く）が宣言するすべての `className` を、すべての weighted Version の main module が正しい callable prototype ABI で提供しなければならない。

上記の検査は、Attachment / Namespace / Workflow が先に存在する場合の Deployment CREATE・PUT でも、Deployment が先に存在する場合の後続の Attachment / Namespace / Workflow CREATE・PUT でも対称に強制しなければならない。後続の Namespace / Workflow 作成が現在の有効配分を不適合にする場合、Host はその作成を副作用前に `409 dependency-conflict` で拒否しなければならない。並行実行を含め、双方の成功によって不適合な配分が有効化される組合せを許してはならない。作成・更新の受理後に並行変更との衝突が確定した場合は、不適合な配分を有効化せず、受理済み Operation の結果と残存効果を Takoform v1 に従って報告しなければならず、すでに受理した Operation を事後的に HTTP 事前拒否へ置き換えてはならない。

Workflow の step 名・副作用・出力に関する新旧コード間の履歴互換性は作者の責任である。Host は既知の不整合を検出した場合に有効化を拒否しなければならず、検証不能であることを互換性の証明とみなしてはならない。また、暗黙の移行、履歴の書換え、または Actor store の初期化によって不整合を隠蔽してはならない。有効化後に参照先の削除や秘密喪失によって Ready 条件が崩れた場合、Host は新規受理を拒否し、劣化状態を `observed` として観測可能にしなければならない。なお、[WorkerVersion 1.0.0 §4.2](../../WorkerVersion/1.0.0/#bindings) に従い、不変スナップショット属性（bundle digest・handler export・class ABI・closure digest 等）の厳格検証は配備・更新・再照合時に封印完了させる義務であり、データ面の各リクエスト実行時においては封印済みの配備証明書と有効 epoch・失効／fencing 状態・認可境界の高速な照合に依拠してよい。

### 4.4 有効化時の即時配信と並行 Attachment 競合の回避

- **即時配信:** `WorkerDeployment` が `active: true` かつ `ready: true` に到達した時点で、同じ `ModuleWorker` に添付された [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、[WorkerCronTrigger 1.0.0](../../WorkerCronTrigger/1.0.0/)、[QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)、および `serviceBindings` は、追加の `ModuleWorker` への `PUT` を要求することなく直ちにこの Deployment を通じて配送・実行を開始しなければならない。
- **並行 Attachment CREATE と Deployment DELETE:** 同一 `ModuleWorker` に対する Attachment（`QueueConsumer`、`WorkerEndpoint`、`WorkerCustomDomain`、`WorkerCronTrigger`）の CREATE と `WorkerDeployment` の DELETE が並行に要求された場合、Host は双方を相互デッドロックさせてはならない。Host はこれらを直列化して一方の完了後に他方を評価するか、衝突する側を副作用前に `409 dependency-conflict` または `409 resource-busy` で明確に拒否しなければならない。

複数の `WorkerVersion` を一つの配分に含める場合であっても、Host は各 Version UID ごとに封入された Form URL、Binding 参照、実装 identity、closure digest、および実行内容を独立して保持しなければならず、ある Version の構成を別 Version へ読み替えてはならない。

## 5. 観測状態と出力 {#observed}

初回の観測が完了する前の `observed` は `{}` である。観測済みの場合、`observed` は正確に次の 3 フィールドだけを持つ閉じたオブジェクトでなければならず、未知のフィールドを含めてはならない。

| フィールド | 型 | 意味と制約 |
| --- | --- | --- |
| `ready` | `boolean` | 有効化および配送条件を満たしているかの観測結果。個別要求の成功、外部到達性、または SLA の保証ではない。 |
| `active` | `boolean` | `true` のとき、この Deployment が対象 `ModuleWorker` における新規 invocation の現在の選択元であることを表す。 |
| `selectedVersions` | 配列 | `{"resourceUid": string, "weight": integer}`（閉じたオブジェクト）の配列。`active: false` の場合は必ず空配列 `[]` でなければならない。`active: true` で要素を持つ場合は、決定的に `resourceUid` の辞書順昇順（Unicode スカラー値昇順）で整列されていなければならない。 |

`observedAt` および `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 の観測時点および確定状態を表す。`GET {root}/resources/{uid}?refresh=true` において実行先で管理対象配分が権威ある確認により不在である場合、Host は HTTP `404` にせず、不在を反映した `observed`（`{"ready": false, "active": false, "selectedVersions": []}`、未確定時は `{}`）を含む `200` を返す。`output` は常に `{}` である。

例（非規範）: 2 つの Version で稼働中の `observed`（`resourceUid` 昇順。UID は説明用）:

```json
{
  "ready": true,
  "active": true,
  "selectedVersions": [
    { "resourceUid": "version-uid-a", "weight": 9000 },
    { "resourceUid": "version-uid-b", "weight": 1000 }
  ]
}
```

例（非規範）: 未有効化または停止状態の `observed`:

```json
{
  "ready": false,
  "active": false,
  "selectedVersions": []
}
```

## 6. ライフサイクル、切替、退役、および失敗コード {#lifecycle}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、全参照、整合性条件、および単一有効制約を検証し、対象 `ModuleWorker` の唯一の有効配分として原子的に設置する。第 4.1 節の単一有効制約に反する別の Deployment が存在する場合は置換せず拒否する。依存先が準備中である場合、受理した Operation が非終端状態のまま待機することは許すが、Ready でない配分へトラフィックを流してはならない。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は最後に確認した配分と観測状態を返し、新しい管理 Operation を開始しない。`GET {root}/resources/{uid}?refresh=true` は実行先の最新配分・稼働状態を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに読み取り、実行先で対象配分が権威ある確認により不在である場合は不在を反映した `observed`（`{"ready": false, "active": false, "selectedVersions": []}`、未確定時は `{}`）を含む `200` を返す（管理記録が存在する間 `404` にしない）。実行先へ到達不能な場合は `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返し、`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、`spec` 全体を置換する。`worker` は不変であり、変更しようとした `PUT` は副作用前に `422 invalid-spec` で拒否する（別の `ModuleWorker` には別の Deployment を作成する）。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化 `spec` が `confirmed.spec` と一致、`privateInputs` が省略、かつ `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。`versions` を変更する更新、または `force: true` を付与した明示的再照合（もしくは `phase: "error"` / `confirmed: null` からの回復 `PUT`）では、Host は新しい `generation` と Operation を作成し、新しい `versions` 集合全体を検証してから一度に原子的に切り替える（または再照合・収束させる）。途中の部分的な配分を公開してはならない。
  - **外れた Version の退役:** 新しい配分から外れた旧 Version には、切替後の新規 invocation を割り当ててはならない。既存の実行 context は固定された Version で完了してよいが、切替から **15 分（`900,000 ms`）** を超えて残存する context は Host が取り消し、stream を閉じ、子実行の安全な退役（物理的終了確認、または単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界リース経過もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認しなければならない。ただし、参照先 [Container 1.0.0](../../Container/1.0.0/#lifecycle) の新規 call の generation 選択および `30,000 ms` drain 期限は Container 仕様に従い、本節の 15 分の Worker context 退役期限によって延長してはならない。
  - 外れた Version の退役待機は新しい配分の有効化を妨げないが、古い `WorkerVersion` の削除は安全な退役が完了するまで `409 dependency-conflict` で拒否し続けなければならない。Host 障害・再起動時は永続化した所有記録から退役処理を再開し、未確認の退役を完了扱いしてはならない。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とする。
  1. **入口 Attachment 残存時の副作用前拒否:** 同じ `ModuleWorker` を参照する削除未完了の [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、[WorkerCronTrigger 1.0.0](../../WorkerCronTrigger/1.0.0/)、または [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（受理済み未完了の CREATE Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部経路・占有・custody が一切生じていないことが証明済みの未成立 `error` フェーズ Attachment を除く）が 1 件でも存在する間は、副作用を起こす前に `409 dependency-conflict` で `DELETE` を拒否しなければならない（並行する入口 Attachment の CREATE と競合する場合の直列化・`409 resource-busy` 収束は第 4.4 節に従う）。
  2. 上記の入口 Attachment がすべて削除完了していることを確認した上で、この Deployment を通じた新たな HTTP 要求、`scheduled`、`queue`、Actor event、および Workflow context の選択・受理を閉じる。
  3. 進行中の invocation へ取消シグナルを送り、HTTP body・Actor upgrade 予約・Host 所有 stream および残存する Container I/O を停止する。
  4. 子実行の安全な退役（ランタイムによる物理的終了確認、または単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）、参照先 [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) の正常 EOF 後未確定書込の所有規則に従う終結、参照先 [Container 1.0.0](../../Container/1.0.0/) のネイティブ upload 終了、および古い owner の fence を確認してから削除を成功にする（実行先に対象配分が既に不在であり、入口 Attachment や未退役 context も残っていない場合は後始末完了として成功させる）。**単なる Promise rejection や未強制の DB フラグのみを退役の証明としてはならない。** 確認できない間は Operation を非終端（`status: "pending"`、`reconciling: true`、`effect: "unknown"`）のまま照合を続けなければならない。
  5. 削除完了後は、新しい有効 Deployment が設置されるまで Actor の alarm / socket callback や Workflow の wake を新規配送してはならない。Actor の永続 store・alarm・socket identity、および Workflow の instance・履歴はそれぞれの Resource に残し、旧 Version UID への live context 参照は残さない。
  6. **非連鎖削除:** DELETE は `ModuleWorker`、`WorkerVersion`、`Container`、`ActorNamespace`、`DurableWorkflow`、および独立した永続データを連鎖削除してはならない。

この Resource に対して未終了（nonterminal）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否しなければならない（同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。

受理前の拒否には Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `execution_failed` に加え、本 Form が返す `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除・変更を妨げる依存衝突または並行変更との不整合が確定した。 |
| `single_active_conflict` | 対象 `ModuleWorker` に対する別の有効・未削除 `WorkerDeployment` との単一有効制約違反が確定した。 |
| `version_not_ready` | 参照された weighted `WorkerVersion` のいずれかが Ready でないか、必要なコード・asset・秘密を解決できない。 |
| `handler_mismatch` | 添付された入口（Endpoint、CustomDomain、CronTrigger、QueueConsumer、または `serviceBindings`）が要求する handler または静的 asset 応答能力を欠く weighted Version がある。 |
| `class_abi_mismatch` | 同一 `ModuleWorker` を参照する削除未完了の `ActorNamespace` または `DurableWorkflow` の `className` および prototype ABI を提供できない weighted Version がある。 |
| `binding_unavailable` | weighted Version が参照する Binding 先の認可取消・route 解決不能・利用不能により配分を成立させられない。 |
| `retirement_failed` | 削除または切替において、旧実行 context・stream・所有 I/O の安全な退役（物理的終了または強制フェンス付きリース境界）または旧 owner の fence を確認できなかった。 |
| `backend_unavailable` | Host 基盤障害または恒常的な接続不能により、配分の設置・切替・再照合・停止を完了できなかった。 |
| `cleanup_failed` | 削除または失敗後の後始末において、経路設定または配分管理状態の除去を完了できなかった。 |

## 7. 応答喪失時の回復と照合 {#recovery}

Host は副作用を起こす前に、Resource UID、Operation ID、generation、単一有効 fence の所有記録、切替前後の Version 集合、および退役追跡記録を永続化しなければならない。

作成・更新・削除の応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` 内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い元の認証主体、経路、要求本文、および `Idempotency-Key` を再送し、元の Operation（または no-op `PUT` の `204`）と実行先の状態を照合する。保持期間経過後は `GET {root}/resources/{uid}` と `GET {root}/operations` によって対象 Resource と Operation を確認してから次操作を判断しなければならず、タイムアウトから成功・失敗・無効果を推定して別の Deployment を作成してはならない。

Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。結果が確定できない間、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に維持し、所有記録と実状態の照合を継続しなければならない。タイムアウトだけを根拠に `effect: "none"` にしてはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよい。また未確定な `ObjectBucket` 書込などの所有権をタイムアウトから解放済みと推定してはならない。終端失敗後に `phase: "error"` となった場合、`phase: "error"` の間 `Resource.lastError` が保持され（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、クライアントは同一 UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって収束・後始末できなければならない。

## 8. 参照、所有、および後始末順序 {#ownership}

この Resource が所有するのは、対象 `ModuleWorker` に対する有効配分の選択記録と単一有効ルーティング制御だけである。参照先のコード、bundle、Container、および永続データは各参照先 Form と Host が所有する。

削除未完了の `WorkerDeployment`（および切替後の退役未完了の旧 Version 参照）が存在する間、参照先の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) および参照中・退役待ちの [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の削除は副作用前に `409 dependency-conflict` で拒否されなければならない。逆に、同じ `ModuleWorker` を参照する削除未完了の [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、[WorkerCronTrigger 1.0.0](../../WorkerCronTrigger/1.0.0/)、または [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（第 6 節の未成立・無効果の `error` フェーズ Attachment 例外を除く）が存在する間、本 `WorkerDeployment` の削除は副作用前に `409 dependency-conflict` で拒否されなければならない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form は実行配分・ルーティング制御のみを所有し、独立した永続利用者データを所有しない。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に実行・ルーティングを一時停止（`Resource.settlement.paused: true`）する場合、新規 invocation の選択・配送を停止してよいが、連携する状態保持 Resource（KV、SQLite、Bucket、Queue、Actor、Workflow 等）の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

注記（非規範）: 典型的な全体後始末手順としては、まず入口 Resource（Endpoint・CustomDomain・CronTrigger・QueueConsumer）を削除し、次に本 `WorkerDeployment` を削除して実行を安全に退役させ、不要な `WorkerVersion` を削除し、その Binding 参照がすべて消えた後に `ActorNamespace`・`DurableWorkflow`・`Container`・各データ保管 Resource を削除し、最後に `ModuleWorker` を削除する。Namespace や Workflow の休眠データを削除するのは各 Resource 自身の明示的な DELETE であり、Deployment DELETE の連鎖副作用ではない。

## 9. 互換性、旧バージョンとの境界、非保証 {#compatibility}

本仕様は `1.0.0` コホートとして独立しており、既定の参照先を `worker` については `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`、`versions[].workerVersion` については `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/` とする（将来、第 2 節の規則に従い `1.0.0/` 対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した `1.x` Form URL であって Host が双方の正規 Form URL を明示的に実装するものは受理しなければならず、受理時の exact Form URL を封入・固定して暗黙昇格しない）。旧バージョン（`https://edge.forms.takoform.com/forms/WorkerDeployment/0.4.0/`、`0.5.0/`、`0.6.0/`、`0.7.0/` 等）の定義、既存 Operation、および選択済み実行内容を変更せず、既存 UID の自動移行を行わない。ただし、第 4.1 節の単一有効制約は同一 `ModuleWorker` を対象とする全バージョンの `WorkerDeployment` を跨いで適用する。

未知のフィールドを受け入れる拡張や意味変更を行う場合は新しい Form URL を発行しなければならない。本文書の存在・公開は、いかなる Host・Provider の対応、稼働、容量、SLA、または外部到達性も保証しない。
