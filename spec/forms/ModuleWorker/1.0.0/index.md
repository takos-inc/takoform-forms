---
title: ModuleWorker 1.0.0
description: JavaScript module Worker の永続的な同一性と実行 ABI
formUrl: https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/
hostApi: takoform.com/v1
---

# ModuleWorker 1.0.0

## 1. 目的と範囲 {#conformance}

この Form は、一つの JavaScript module Worker の永続的な同一性と実行 ABI を定める。実行コード、変数、型付き Binding、静的 asset の構成は [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）が所有し、稼働中のバージョン選択とトラフィック配分は [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）が所有する。ModuleWorker を作成しただけでは、実行コード、公開 URL、HTTP 経路、cron 実行、queue 消費のいずれも生じない。公開 HTTP endpoint、custom domain、cron trigger、queue consumer はそれぞれ別の Form による添付である。

この Resource の CRUD、認可、世代管理、管理 Operation の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。実行時の `fetch`、`scheduled`、`queue`、service Binding、Actor、Workflow の各呼出しはデータ面の通信・実行であり、管理用の `Idempotency-Key` や Operation ID を引数に取らない。各実行操作の失敗境界と再試行規則は本 Form の第 7 節および参照先 Form の Interface / Binding 節が定める。

このバージョンの識別子は上記の完全な Form URL 文字列 `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/` である。旧バージョン `https://edge.forms.takoform.com/forms/ModuleWorker/0.3.0/` とは独立した Form URL であり、既存 Resource の自動移行や読み替えは行わない。Host は create、read（`?refresh=true` を含む）、update、delete の全操作と第 7 節の実行 ABI 全体を実装し適合するときにだけ、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない（`update: true` は `force: true` による明示的再照合および `phase: "error"` からの収束 `PUT` に対応することを示す）。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。特定の Host や Provider の対応・稼働・公開を主張しない。

本仕様の「〜しなければならない」「〜してはならない」は適合性判定の規範要件であり、「例（非規範）」または「注記（非規範）」と明示した記述・サンプル JSON は参考情報である。

## 2. 入力と既定値 {#input}

公開 `spec` は必須の空オブジェクト `{}` のみを受け付ける。既定値はない。

例（非規範）:

```json
{}
```

`spec` に未知のキー、`null`、配列、またはプリミティブ値が含まれる場合、Host は副作用を起こす前に `400 invalid-request` または `422 invalid-spec` で拒否する。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。`GET` が返す正規化 `spec` も常に `{}` であり、no-op `PUT` 判定における正規化 `spec` 比較は空オブジェクト `{}` との一致で行う。実行コードや構成の変更はこの Resource の `spec` 更新ではなく、別の WorkerVersion と WorkerDeployment によって行う。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form に対する `FormSupport` で `privateInputs: false` を広告する。

クライアントは CREATE および PUT 要求で `privateInputs` を省略する。要求に `privateInputs` が存在する場合（空オブジェクト `{}` を含む）、Host は副作用を起こす前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、HTTP/JSON エンベロープ違反、`privateInputs` 自体がオブジェクトでない値、または `privateInputs` 内の非文字列値は `400 invalid-request` で拒否し、本 Form が `privateInputs` に対応しないこと（`FormSupport.privateInputs: false` または `GET /.well-known/takoform` の `Discovery.privateInputs: false`）および Form 固有の秘密入力制約違反は `422 invalid-spec` で拒否する。複数の独立したクライアント前提条件違反が同時に存在する場合、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。Worker が実行時に必要とする秘密変数は本 Form ではなく、WorkerVersion 側の `requiredSensitiveVars` と `privateInputs` によって管理する。

## 4. 観測状態、出力、利用可能状態 {#observed}

初回の観測が完了する前の `observed` は `{}` である。観測済みの場合、`observed` は正確に次の 2 フィールドのみを持ち、未知のフィールドを含めてはならない。

- `activeDeploymentUid`: 現在この Worker に対して有効（active）な WorkerDeployment の Resource UID（非空文字列）。有効な Deployment がない場合は `null`。
- `ready`: 真偽値（`boolean`）。選ばれた有効 Deployment とその weighted Version 集合が配信・実行条件を満たし、Host が新しいイベントを受け付けられる状態であることを表す。

例（非規範）: 有効な Deployment が稼働している場合の `observed`（UID は説明用）:

```json
{
  "activeDeploymentUid": "deployment-uid",
  "ready": true
}
```

例（非規範）: 有効な Deployment が存在しない場合の `observed`:

```json
{
  "activeDeploymentUid": null,
  "ready": false
}
```

`activeDeploymentUid` が `null` のとき、`ready` は必ず `false` でなければならない。`ready: true` は、選ばれた Deployment とそのバージョンがこの Form の配信・実行条件を満たし、Host が新しいイベントを受け付けられる状態にあることだけを意味し、特定の HTTP 要求の成功、外部ネットワークからの到達性、または SLA を保証しない。

`ModuleWorker.observed` は `observedAt` と `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）が示す時点での観測値（point-in-time observation）である。有効な WorkerDeployment が `active: true` かつ `ready: true` になった時点で配信・実行は有効になっており、トラフィックやイベントの受理を開始するために `ModuleWorker` へ追加の `PUT` を行う必要はない。`GET {root}/resources/{uid}?refresh=true` において実行先で管理対象 Worker 同一性が権威ある確認により不在である場合、Host は HTTP `404` にせず、不在を反映した `observed`（例: `{"activeDeploymentUid": null, "ready": false}`、未確定時は `{}`）を含む `200` を返す。

`output` は常に `{}` である。内部の実行基盤 ID、秘密値、未宣言の公開 URL を `observed` や `output` に含めない。

## 5. 操作、失敗、応答喪失時の回復 {#lifecycle}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、空の Worker 同一性を確保する。作成成功はコードの評価、Deployment の設置、公開 URL の割当、Actor / Workflow 能力の付与を意味しない。認可違反、名前衝突、入力不正、Offering や容量制約の不適合は副作用前に拒否する。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は Resource の管理記録、`spec`（`{}`）、および最後に確定した `observed` を返し、実行先へ強制再照会したり新しい管理 Operation を開始したりしない。`GET {root}/resources/{uid}?refresh=true` は実行先の最新状態を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに読み取り、実行先で対象が権威ある確認により不在である場合は不在を反映した `observed` を含む `200` を返す（管理記録がある間 `404` にしない）。実行先へ到達不能な場合はキャッシュ値を最新として返さず、`observed` / `output` / `observedAt` を上書きせずに `503 temporarily-unavailable` を返す。`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、同じ空オブジェクト `{}` による `spec` 全体置換だけを受け付ける。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化 `spec` が `confirmed.spec`（`{}`）と一致、`privateInputs` が省略、かつ `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。明示的な再照合やドリフト確認を行う場合は `force: true` を付与し、`phase: "error"` または `confirmed: null` からの回復時は通常の `PUT` を送る。これら受理された `PUT` は新しい `generation` と Operation を作成し、Worker 同一性と最新の観測状態を再照合する。実行コードや稼働バージョンは変更しない。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とする。第 6 節に定める参照が残っている間は、副作用前に `409 dependency-conflict` で拒否する。参照がない場合でも、この Worker に属するすべての未完了実行・stream・upgrade・`ctx.waitUntil()` context が安全に退役・隔離されたこと（ランタイムによる物理的終了確認、または単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認するまで完了にしてはならない。実行先に対象が既に不在であり参照・未退役 context も残っていない場合、DELETE は対象後始末が完了したものとして成功させる。削除成功はこの Worker の同一性だけを解放する。

### 応答喪失時の回復と並行制御 {#recovery}

この Resource に対して未終了（nonterminal）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否する（同一の `Idempotency-Key` と同一要求による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い同じ認証主体、同じ HTTP 経路、同じ要求本文、同じ `Idempotency-Key` を再送して元の Operation（または no-op `PUT` の `204`）を取得する。`replayWindowSeconds` を過ぎた場合、または Operation の保持期間外になった場合は、`GET {root}/resources/{uid}` と `GET {root}/operations` で対象 Resource と既存 Operation の状態を照合してから次の操作を判断する。タイムアウトや切断だけを根拠に成功・失敗・無効果を推定してはならず、別の名前や新しい UID で盲目的に Worker を作り直してはならない。

Host は副作用を起こす前に、Resource UID、Operation ID、generation、および実行基盤との所有対応記録を永続化する。Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。処理の中断、Host 再起動、またはタイムアウトにより外部効果が確定できない場合、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に保ち、所有記録と実状態を照合し続ける。タイムアウトだけを理由に `effect: "none"` と判定してはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよい。副作用が無いことを証明できた場合にだけ `effect: "none"`、部分変更が残った場合に `effect: "partial"` を報告する。終端失敗により Resource が `phase: "error"` になった場合、`Resource.lastError` は `phase: "error"` の間保持され（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、クライアントは同じ UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって、その同一 UID 上で状態を収束・後始末できる必要がある。

受理前の拒否は Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `execution_failed` に加え、本 Form が用いる `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照 Resource が残存していることが確定した。 |
| `retirement_failed` | 削除時に未完了の実行、stream、upgrade、または `ctx.waitUntil()` context の安全な退役・隔離（物理的終了または強制フェンス付きリース境界）を確認できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な接続不能により、Worker 同一性の確保、再照合、または解放を完了できなかった。 |

## 6. 参照、所有、削除 {#ownership}

この Form の入力に参照や Binding はない。この Resource が所有するのは、一つの ModuleWorker の論理的同一性と管理記録だけである。[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)、[WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)、[WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)、[WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/)、[WorkerCronTrigger 1.0.0](../../WorkerCronTrigger/1.0.0/)、[QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)、[ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/)、[DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/)、および他 Worker の `serviceBindings` は、この Resource の正確な Host Resource UID（`{"resourceUid": "..."}`）を参照する。UID が異なる同名の Worker は別の同一性であり、名前による再解決や削除・再作成後の自動付け替えは行わない。参照の存在自体は Host 管理操作やデータ面の認可を与えない。

削除が完了していない任意の Resource（WorkerDeployment、WorkerVersion、WorkerEndpoint、WorkerCustomDomain、WorkerCronTrigger、QueueConsumer、ActorNamespace、DurableWorkflow、他 Worker の `serviceBindings` 等であり、作成・更新の受理済み Operation を含む）がこの ModuleWorker UID を参照している間、Host は副作用前に `409 dependency-conflict` で削除を拒否し、状態を変更しない。

参照がすべて解消された後であっても、この Worker に属するすべての進行中 invocation、HTTP / service Binding の stream、WebSocket upgrade、および `ctx.waitUntil()` に登録された後続処理を含む全実行実体・context が安全に終了・退役し、隔離されたこと（ランタイムによる物理的終了確認、または単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認するまで DELETE を完了にしてはならない。単なる Promise rejection や未強制の DB フラグだけを退役完了の証拠としてはならない。削除成功はこの Worker の同一性だけを解放し、Binding 先 Resource、外部サービス、他 Worker、WorkerBundle、StaticAssetBundle、独立した永続データを連鎖削除しない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form は計算実行の論理同一性のみを所有し、独立した永続利用者データを所有しない。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に実行を一時停止（`Resource.settlement.paused: true`）する場合、新規 invocation の受付を停止してよいが、連携する状態保持 Resource（KV、SQLite、Bucket、Queue、Actor、Workflow 等）の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

## 7. 実行モデル、モジュール解決、Service Binding {#runtime}

Host がこの Form を対応表に載せるには、以下の実行 ABI と [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の静的 asset 配信規則を一体として実装しなければならない。

コードを持つ WorkerVersion では、`bundle` が指す [WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/) の main ES module（`entrypoint`）を読み込む。その `default` export は plain object であり、`fetch`、`scheduled`、`queue` のうち Version が宣言したものだけが callable な own property でなければならない。Version が宣言していない handler や未 export の handler を推測して呼んではならない。`bundle` のない静的専用 Version では module を読み込まず、handler や named class export を実行しない。

### 7.1 モジュール解決とメディアタイプ {#modules}

[WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/) の manifest エントリおよび本 ABI が受理・import 可能な `mediaType` は、次の閉じた 4 種類に限る。

1. `application/javascript+module`: ECMAScript module として構文解析・評価する。
2. `text/plain`: 正しい UTF-8 としてデコードした文字列を **default export のみ**の module として投影する。
3. `application/octet-stream`: 厳密なバイト列を持つ `ArrayBuffer` を **default export のみ**の module として投影する。
4. `application/wasm`: コンパイル済みの `WebAssembly.Module` を **default export のみ**の module として投影する。`WebAssembly.instantiate` や import object の構成はアプリが選び、Host は自動実行しない。

上記 4 種類以外の media type（JSON module や source map 等を含む）は本 ABI の import 対象ではなく、[WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/) の manifest 検証でも受理されない。本 ABI の閉じた 4 種類に含まれない media type が解決対象となった場合は `unsupported_media_type` として拒否し、別 media type へフォールバックしない。

WorkerBundle の manifest は bundle root からの正規化済み POSIX 相対 path を列挙し、`entrypoint` はそのうち `application/javascript+module` の一要素を正確に指す。Host は import 先を **manifest 内の完全な path 一致**だけで探す。`./` と `../` で始まる specifier は import 元の directory から POSIX segment として解決し、先頭 `/` は bundle root から解決する。`..` で bundle root 外へ出るもの、空 segment、backslash（`\`）、query `?`、fragment `#`、bare specifier（`node:` を含む）、HTTP(S) / `data:` URL、import map は認めない。percent escape を URL として decode せず、文字列をそのまま path と比較する。`.js` の補完、directory の `index` 推測、大文字小文字の正規化、Unicode 正規化、外部取得は行わない。正規化した結果が manifest 内の import 可能な entry に一致しない場合は `module_not_found` とする。

static `import` / `export ... from` と dynamic `import(specifier)` は同じ解決規則を使う。static な不一致や構文エラーは WorkerVersion を Ready にする前に拒否する。dynamic `import(specifier)` の引数は実行時に検証し、一致しなければ返却 Promise を `Error.name` が `module_not_found` または `unsupported_media_type` のエラーで reject する。循環する ES module graph は ECMAScript の live binding と評価順に従い、循環だけを理由に拒否しない。Host は bundle 外の module を暗黙に補わない。不正な UTF-8、不正な WebAssembly バイナリ、JavaScript の構文・評価失敗は Ready 検証失敗または実行失敗として明示し、別 media type へフォールバックしない。

### 7.2 ハンドラ ABI、実行環境、グローバル API

ハンドラの呼出し形は `fetch(request: Request, env, ctx): Response | Promise<Response>`、`scheduled(event: ScheduledEvent, env, ctx): void | Promise<void>`、`queue(batch: QueueBatch, env, ctx): void | Promise<void>` である。

`ctx` と `event` は次の TypeScript 形を持つ。

```typescript
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface ScheduledEvent {
  readonly scheduledTime: number;
  readonly cron: string;
}
```

- `ScheduledEvent`: `scheduledTime` は予定実行時刻を表す UTC の Unix エポックミリ秒（有限非負整数）、`cron` は一致した 5-field cron 式文字列である。
- `ExecutionContext.waitUntil(promise)`: 同じ invocation の後続作業を登録し、登録されたすべての Promise が settle するまで（または Host の実行期限・退役上限に達するまで）isolate / 実行 context を回収しない。登録された Promise の結果は既に確定した応答を書き換えず、rejection は診断情報へ記録する。すでに終了・失効した `ctx` に対して `ctx.waitUntil(...)` を呼び出した場合、Host は `Error.name === "context_expired"` の `Error` を同期的に throw する。`promise` 引数が Promise / thenable でない不正な型の場合は `TypeError` を同期的に throw する。
- `fetch`: `request` と `response` の body は stream として扱い、Host は handler 呼出し前に全文を文字列化または全量バッファリングしない。`Response` でない不正な戻り値、または未捕捉例外（同期 throw / rejected Promise）は、機密を含まない Host 生成の HTTP 500 応答となる。
- `scheduled` / `queue`: 未捕捉例外（同期 throw / rejected Promise）は実行失敗として観測・記録し、HTTP 応答へ変換しない。

`queue` handler が受け取る `batch` は次の JavaScript 形を持つ。`batchId` は 1〜256 文字、`queue` は対象 Queue Resource の `name` そのまま（Takoform v1 の Resource 名 `Identifier` 文法 `[A-Za-z0-9][A-Za-z0-9._-]{0,127}` に従う 1〜128 文字）、`messages` は 1〜100 件の順序付き message 列である。各 message は安定した `id`（1〜256 文字）、受理時の非負整数 `timestampMillis`（UTC Unix ミリ秒）、元の message bytes をコピーした `Uint8Array` である `body`（JSON や文字列へ暗黙変換しない）、1 から始まる整数 `attempts` を含む。settlement はこの `batch` だけで行い、`env` の queue producer Binding にはこれら settlement メソッドを出さない。queue の明示的な ack / retry と未 settle 時の扱いは [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) と [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）に従う。

```typescript
interface QueueBatch {
  readonly batchId: string;
  readonly queue: string;
  readonly messages: readonly {
    readonly id: string;
    readonly timestampMillis: number;
    readonly body: Uint8Array;
    readonly attempts: number;
  }[];
  acknowledge(messageId: string): Promise<void>;
  retry(messageId: string, delaySeconds?: number): Promise<void>;
  acknowledgeAll(): Promise<void>;
  retryAll(delaySeconds?: number): Promise<void>;
}
```

`messageId` はこの `batch` 内の ID、`delaySeconds` は省略（`undefined`）または `0..43200` の整数であり、省略時は QueueConsumer の `retryDelaySeconds` を使う。`messageId` が文字列でない場合、`delaySeconds` が `undefined` 以外で有限整数でない（小数、`NaN`、文字列、`null`、無限大等）もしくは `0..43200` の範囲外である場合、または余分な位置引数が渡された場合、Host は settlement を実行せず返却 Promise を `TypeError` で reject する。引数の型と値域が妥当で settlement が失敗した場合、返却 Promise は `Error.name` が `unknown_batch`、`unknown_message`、`already_settled`、`backend_unavailable` のいずれかである `Error` で reject する。成功は durable な settlement 確定を意味する。`acknowledgeAll` / `retryAll` は `batch` 内の未 settled 分だけを対象とし、既 settled の結果を反転しない。handler の通常 return / resolve では残る未 settled 分を acknowledge し、throw / reject では残る未 settled 分を retry する。重複配送があり得るため、handler の外部効果は冪等に設計する。

実行環境 `env` の own enumerable key 集合は、WorkerVersion に宣言した非秘密 `vars`、Host が別経路で注入した `requiredSensitiveVars`、および型付き Binding 名の和集合に正確に一致する。重複名は WorkerVersion 保存前に拒否される。Host は invocation ごとに独立した `env` を提供し、`env` 自身のプロパティ追加・削除・再代入を禁止（凍結相当）するとともに、非秘密 `vars` のオブジェクト・配列値への変更やプロトタイプ操作が他 invocation や他 tenant へ漏れないよう隔離する。

Host 固有の追加グローバルや未宣言 Binding は portable な契約にならない。最低限提供しなければならないグローバル API は、`Request`、`Response`、`Headers`、`URL`、`URLSearchParams`、`ReadableStream`、`TextEncoder`、`TextDecoder`、`AbortController`、`AbortSignal`、`crypto`、`fetch`、`console`、および標準タイマー API（`setTimeout`、`clearTimeout`、`setInterval`、`clearInterval`、`queueMicrotask`）である。外向き `fetch` は Host が持つ外部通信権限とネットワーク制限に従い、Binding や Form URL から外部通信権限を得ない。

[ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/)（`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`）と [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/)（`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`）の named class は `default` handler とは別の named export である。その constructor、turn、永続状態、step / replay は各 Form が定める。同じ Worker のすべての weighted Version は、参照中のすべての `className` を提供しなければ Ready にならない。単に ModuleWorker を作成しただけで Actor / Workflow の能力があると表示してはならない。

### 7.3 Worker への Service Binding {#service-binding}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `serviceBindings[].resource` がこの ModuleWorker UID を参照すると、呼出し元の `env[NAME]` は次のオブジェクトを提供する。

```typescript
interface WorkerService {
  fetch(request: Request): Promise<Response>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}
```

この `fetch` は Host 内の**論理的な Worker UID** に届き、宛先 Worker の現在有効な Deployment が選ぶ Version の HTTP 経路（静的 asset 探索または宣言済み `fetch` handler）を、公開 endpoint と同じ WorkerVersion の配信規則で実行する。public endpoint、DNS 名、公開 HTTP route は不要であり、URL の host 名は配送先の選択に使わない。

`fetch(url, init)` に相対 URL 文字列（スキームと authority を欠く文字列）、不正な URL 文字列、または `http:` / `https:` 以外のスキーム（`data:`、`ftp:` 等）が渡された場合、本 ABI には暗黙のベースオリジンや非 HTTP 配送経路が存在しないため、Host はベース URL を推測・補完せず返却 Promise を `TypeError` で reject する。呼出し元は絶対 HTTP(S) URL 文字列または構築済み `Request` を渡す。

service Binding 経由の自己呼出しや複数 Worker 間の循環呼出しによる無限再帰・資源枯渇を防ぐため、Host は呼出しチェーンの最大深度または再入循環を検知・制限しなければならない。再入上限を超過した場合または禁止された循環を検出した場合、Host は新たな配送を開始せず `Error.name === "backend_unavailable"` の `Error` で返却 Promise を reject する。

`Request` と `Response` の body は双方 stream し、配送前に全文バッファリングしない。宛先 handler の未捕捉例外は宛先側の Host 生成 HTTP 500 `Response` として Promise が resolve する。配送を開始できない場合（有効 Deployment 不在、未 Ready、認可取消、再入上限超過、内部障害等）に限り `Error.name === "backend_unavailable"` で reject する。宛先が応答までに完了した副作用はその応答に先行する。service Binding は宛先の `env`、Host credential、認可済み利用者 identity、他 Binding を呼出し元へ渡さない。Resource 参照があること自体は Host 管理操作の認可を与えない。WebSocket upgrade 予約は Host が元のクライアント要求に結び付けるため、この service call で転送・作成できない。

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、`observed`、`output` は閉じた形である。未知のフィールドは拒否し、無視・保存・転送してはならない。将来の入力、実行 ABI、または `observed` の意味変更には新しい Form URL を発行する。

この `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/` はバージョン固定の独立した規範仕様であり、既存のバージョン固定 Form URL（`https://edge.forms.takoform.com/forms/ModuleWorker/0.3.0/` 等）のバイト列や意味を変更せず、旧バージョンからの自動移行や読み替えを行わない。本文書の存在・公開は、いかなる Host や Provider の対応、稼働、容量、SLA、または外部到達性も保証しない。
