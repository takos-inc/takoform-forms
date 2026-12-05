---
title: AtLeastOnceQueue 1.0.0
description: 順序を保証しないat-least-onceメッセージキューのEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/
hostApi: takoform.com/v1
---

# AtLeastOnceQueue 1.0.0

このFormは、Hostが所有する一つの永続メッセージキューを表す。配信は少なくとも一度（at-least-once）であり、順序は保証されない。重複配信および送信順と異なる順序での配信があり得るため、利用者の処理は冪等でなければならない。

Resourceの作成・取得・更新・削除と管理OperationのHTTP形式は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。キューを受信するWorkerのイベントおよびバッチsettlement APIは [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime) および [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）に従う。本仕様はForm契約であり、公開だけで特定HostやProviderの対応、容量、可用性、料金、アプリケーション稼働を保証しない。

## 1. 目的と範囲 {#conformance}

`AtLeastOnceQueue` は一つのメッセージキュー本体とその格納メッセージを所有し、既定配信遅延・保持期間の設定およびWorkerからメッセージを投入するproducer Binding契約を定める。

各メッセージは次の属性を持つ。

- `messageId`: 1〜256文字のキュー内で一意な不透明文字列。再配信中も変化しない。
- `timestampMillis`: Hostがメッセージを受理したUTC時刻のUnix epochミリ秒。再配信中も変化しない。
- `attempts`: 1以上の整数。初回配信が `1` で、再配信ごとに1増加する。

キューあたりの [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）は最大1つである。複数Consumerが同一ストリームを異なる再試行・dead-letter方針で分割しないよう、Hostは2つ目の登録を拒否する。

Canonical Form URLは `https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/` である。末尾スラッシュを含む完全な文字列一致を用い、URL正規化、リダイレクト、別名による置換を行ってはならない。

本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。Host が `GET {root}/forms` の `FormSupport` に本 Form URL（`form: "https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載するには、本仕様の CRUD、単一 Consumer 制約、参照・削除保護、回復・照合、データアクセス／離脱猶予、および producer Binding 契約のすべてに適合しなければならない。

本仕様の「〜しなければならない」「〜してはならない」は適合性判定の規範要件であり、「例（非規範）」または「注記（非規範）」と明示した記述・サンプル JSON は参考情報である。

## 2. 入力と既定値 {#input}

`spec` は次の2フィールドだけを受け付ける閉じたJSON objectである。整数は小数、文字列、真偽値から暗黙変換しない。未知のフィールド、`null`、配列は副作用前に `422 invalid-spec`（HTTP/JSON構文違反は `400 invalid-request`）で拒否する。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `deliveryDelaySeconds` | 任意の整数。省略時のForm既定値は `0` 秒（遅延なし）。範囲 `0..43200`。各送信呼出しで `delaySeconds` を指定した場合はその送信値が優先される。 | 変更可能。更新は以後に受理するメッセージの既定遅延のみを変更し、既に受理したメッセージの配信予定時刻を変更しない。 |
| `messageRetentionSeconds` | 必須の整数。Form既定値なし。範囲 `60..1209600` 秒。キューがメッセージを保持する最大期間。 | 変更可能。更新は受理時刻を起点に現在の設定をすべての未確定・未破棄メッセージ（配信待ち・処理中・再試行待ちを含む）の保持判定へ適用する。既に期限切れとして破棄されたメッセージは復元しない。 |

例（非規範）:

```json
{
  "deliveryDelaySeconds": 0,
  "messageRetentionSeconds": 86400
}
```

### 更新時の全体置換と遅延・保持の優先順位

- `PUT` による更新は `spec` 全体置換である。更新時に `deliveryDelaySeconds` を省略した場合、従前の値を維持せずForm既定値の `0` へ戻す。
- `confirmed.spec` との同一 `spec` 比較（no-op `PUT` 判定を含む）では、省略された `deliveryDelaySeconds` を `0` に展開して比較する。
- `deliveryDelaySeconds`（`0..43200`）と `messageRetentionSeconds`（`60..1209600`）は独立した範囲として検証するため、`deliveryDelaySeconds > messageRetentionSeconds` の組合せも有効な `spec` として受理する。ただし保持期間の満了は待機中の遅延より優先されるため、遅延満了により可視化される前に `messageRetentionSeconds` を経過したメッセージ（個別送信の `delaySeconds > messageRetentionSeconds` を含む）は期限切れとして破棄され、配信されない。
- Host が Settlement Profile を有効化して Offering を提供する場合も、それは Takoform v1 Settlement Profile 共通の選択であり `spec` の一部ではない。

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET {root}/forms` の `FormSupport` において本Formの `privateInputs` を `false` として広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` の値にかかわらない）。

クライアントは要求から `privateInputs` フィールドを省略しなければならない。`privateInputs` が存在する場合、Hostは副作用前に、HTTP/JSON エンベロープ違反、`privateInputs` が JSON オブジェクトでない値、または `privateInputs` 内の非文字列メンバー値を `400 invalid-request` で拒否し、文字列マップ（空オブジェクト `{}` を含む）の `privateInputs` の存在を `422 invalid-spec` で拒否しなければならない（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

キューに投入されるメッセージ本文は通常のデータであり、秘密情報を安全に封入・保管する経路ではない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および初回の確定観測前は `confirmed: null`、`observed: {}`、`output: {}`、`observedAt: null` である。外部状態を一時的な障害やタイムアウト等で確認できない間は、未確認を空キュー（`messageCount: 0`）や不在（`queueExists: false`）として扱ってはならず、最後に確実に観測した `observed` と `observedAt` を保持する（初回観測前であれば `observed: {}`、`observedAt: null` を維持する）。確定後は `confirmed.generation` および `confirmed.spec` が最新の確認済み構成を表す。

確定観測後の `observed` は次のフィールドだけを持つ閉じたobjectであり、未知のフィールドを追加してはならない。

| フィールド | 要件・型 | 意味 |
| --- | --- | --- |
| `queueExists` | 必須、`boolean` | 存在確認済みなら `true`、権威ある確認により不在なら `false`。 |
| `messageCount` | 任意、0以上の整数 | 観測時点にHostが把握した未確定メッセージ件数の概数。将来の配信量、厳密な在庫、処理完了の証明として扱ってはならない。`queueExists: false` の場合は必ず省略しなければならない。 |

例（非規範）:

```json
{
  "queueExists": true,
  "messageCount": 12
}
```

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host は実行先のライブ状態を変更せずに読み取り、管理 Operation を生成せず、`generation`・`confirmed`・`phase` を変えずに `observed` および `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。キューが実行先で権威ある形で不在と確認された場合は HTTP `404` ではなく `200` で `observed: {"queueExists": false}`（`messageCount` 省略）を返さなければならない。

`output` は常に `{}` である。本Formは利用可能状態を定義しない。キューResourceの操作が成功しても、Consumerの存在、メッセージ処理の進行、外部サービスの健全性や到達性を保証しない。

## 5. 操作、失敗、応答喪失時の回復 {#lifecycle}

HostはResourceの `create`、`read`（`?refresh=true` を含む）、`update`（`FormSupport.update: true`）、`delete` を実装する。HTTP受付、Problem Details（`https://takoform.com/v1/problems/{name}`）、Operation 3 状態遷移（`"pending" | "succeeded" | "failed"` と `reconciling: boolean`）は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。

- **作成 (`create`):** `POST {root}/resources` は `Idempotency-Key` を必須とする。Takoform v1 の認可、名前、入力（および Settlement Profile 有効時は課金・Offering）の検証後にキューを一つ作成する。同一 Host・同一 Principal 名前空間内の Resource 名衝突（`409 name-conflict`）、無効な値（`422 invalid-spec`）、容量や実行先の拒否は副作用前に返す。既存キューを別Resourceとして引き継いではならず、結果不明のまま別キューを盲目的に作成してはならない。
- **取得 (`read`):** `GET {root}/resources/{uid}` は Resource の管理記録と最後に確定した `observed` 状態を返す（`?refresh=true` 指定時は §4 に従いライブ状態を非破壊取得する）。Resource GETおよびOperation GETは観測のみを行い、作成・更新・削除・配信・再送を開始しない。削除済みResourceのHTTP結果（`404 not-found`）は Takoform v1 に従う。
- **更新 (`update`):** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` 全体置換として設定を更新する（`deliveryDelaySeconds` 省略時は `0` に戻る）。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true`:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、正規化後の `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作らず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト修復を行う場合、クライアントは `force: true` を指定する（また `phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。
  - 既定遅延の変更は既に受理したメッセージを書き換えない。保持期間は受理時刻を起点とし、現在の `messageRetentionSeconds` をすべての未確定・未破棄メッセージ（配信待ち・処理中・再試行待ちを含む）の保持判定へ適用する。既に期限切れとして破棄されたメッセージは復元しない。`update` は既存キューの設定を同一Resource UIDで収束させる操作であり、キューの不在が権威ある形で確認された場合にデータ喪失を隠蔽して新しい空キューを暗黙に再作成してはならない。権威ある不在を確認した場合は `observed` に `{"queueExists": false}`（`messageCount` 省略）を記録し、Operationを `status: "failed"`（`reconciling: false`、`effect: "none"`、`error.code: "backend_unavailable"`）で終了する。
- **削除 (`delete`):** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、キューとその格納メッセージをこのResourceの所有範囲として削除する。未削除の参照元Resourceがある場合は副作用前に `409 dependency-conflict` で拒否する（詳細は §6）。既知の部分削除は保存した進捗から再開し、キューとメッセージが既に不在であると権威ある形で確認できた場合は削除を完了とする。削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。

### 応答喪失時の回復、並行制御、再起動義務 {#recovery}

作成・更新・削除の応答を失った場合の再送は [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従う。`GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` 内の同一要求・同一 `Idempotency-Key` の再送は元の結果（Operation または no-op `PUT` の `204`）を返す。保持期限後はResource GETおよびOperation GETで状態を照合し、結果不明のまま盲目的に再送してはならない。

HostはOperation IDと作成・更新・削除の対象識別子を永続化し、再起動後も同じOperationをバックグラウンドで照合する。作成や変更の結果を安全に判定できない間は `status: "pending"`・`reconciling: true`・`effect: "unknown"` を維持し（部分適用が確定して進行中の場合は `status: "pending"`・`reconciling: false`・`effect: "partial"`）、外部キューの結果を照合できないときは別Operationで同じキューを盲目的に作成しない。Host が `status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは、当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。非終端のOperationが存在する間、同じResourceへの新しい `PUT` / `DELETE`（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない。

元Operationが `failed` で終了した後は、`Resource.phase` が `"error"` となり、Operation 保持期限経過後も失敗要約が `Resource.lastError` に保持される（`phase: "idle"` 遷移時に `null` へ戻す）。クライアントは最新 `generation` を `Expected-Generation` に指定した新しい `PUT` / `DELETE` で同じUIDの状態を収束させる。既知の部分失敗または孤児状態はResourceの管理記録に残し、同じUIDへの明示的な更新または削除で収束・後始末できなければならない。

Host再起動後も、キューの受理記録と配信義務を復元しなければならず、未確定のメッセージを破棄済みまたは未受理と推定してはならない。最大保持期間を経過した未配信メッセージは破棄される。

### Operation の `effect` と閉じた `error.code` 集合

管理Operationの失敗または照合中における `effect` は次の規則に従う。

- `none`: 外部バックエンドに副作用が生じていないと確実に確定した場合のみ使用する。応答待ち時間超過や再起動だけを理由に `none` としてはならない。
- `partial`: キューや設定・メッセージに部分的な変更や残存があると確定した場合に使用する。
- `unknown`: 外部副作用の有無を確定できない場合に使用する。

本Formの管理Operationが失敗時に返す Form 定義の `error.code` は次の閉じた集合に限る（加えて Takoform v1 Core の一般失敗コード `execution_failed` を使用してよい）。

| `error.code` | 意味 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元Resourceが残存していることが確定した場合。 |
| `backend_unavailable` | キュー基盤の障害、到達不能、タイムアウト、配信不能、保存上限到達、または `update` 時の権威あるキュー不在確認により管理操作を完了できない場合。 |
| `cleanup_failed` | 削除または失敗後の後始末において、キューまたは格納メッセージの除去を完了できなかった場合。 |

HTTP受付時の同期拒否コード（`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`429 rate-limited`、`503 temporarily-unavailable` 等）は Takoform v1 の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`）に従う。

Takoform v1 の `Idempotency-Key` はResource管理CRUD Operationの再送を識別するものであり、producer Bindingの `send` / `sendBatch` を一般的なexactly-once送信へ変換しない。送信の結果が不明なWorkerは、Promise結果とアプリケーション固有の重複排除を用いて再試行を判断する。

## 6. 参照、所有、削除 {#ownership}

このFormはキュー本体とその格納メッセージを所有する。

参照元Resource（[QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）および [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `queueProducerBindings` 等）はキューを所有せず、同一 Host・同一 Principal 名前空間上で `{"resourceUid": "..."}` と本Formの正確なForm URL一致によって参照する。名前からUIDを再解決したり、別 Host または別 Principal 名前空間の Resource を参照したりしてはならない。参照先が存在しないか参照不能な場合は `422 reference-not-found`、参照可能でも必要な変更・接続権限を欠く場合は `403 forbidden` を返す（[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references)）。参照自体は利用権限を与えず、Hostは参照元Resourceの作成時およびproducer Bindingの各実行時呼出しにおいて実行主体に対するQueue権限を認可する。

以下のいずれかの未削除ResourceがこのQueueを参照している間、Hostは `DELETE` を副作用前に HTTP **`409 dependency-conflict`** で拒否し、何も削除してはならない。

- このQueueを `queue` または `deadLetterQueue` として参照する未削除の `QueueConsumer`
- このQueueを `queueProducerBindings` から参照する未削除の `WorkerVersion`（未選択・非稼働のVersion、およびまだproducer Bindingを実行していないVersionを含む）
- その他このQueueのUIDを参照する任意の未削除Resource

HostはConsumer、WorkerVersion、他のキュー、アプリケーションデータを暗黙に連鎖削除・強制削除してはならない。すべての参照元を明示的に削除した後にQueueを削除する。削除は対象キューとその格納メッセージのみに及ぶ。

### データアクセスと離脱猶予（Exit Grace）

本 Form は永続的なキューメッセージを所有するため、認可された Principal は明示的な `DELETE` の前および Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に、`PUT {root}/resources/{uid}` を必要とせず（かつ `output` へ秘密値を置くことなく）未確定メッセージの残存状況を確認し、排出・エクスポートできなければならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。

- **確認および排出・移行経路:** 認可された Principal は `GET {root}/resources/{uid}?refresh=true` で `queueExists` と概算件数 `messageCount` を確認し、実行が一時停止されていない間は接続済み `QueueConsumer` によるドレイン、または Host が `Discovery.extensions` で広告する `{root}/ext/...` エクスポート経路もしくはクライアント指定のデータ面認証情報を用いて未処理メッセージを読み取り・排出し、別 Host 上の代替キューへ producer 送信等で移行できる。
- **離脱猶予中の `paused: true` 挙動:** Settlement Profile の離脱猶予中に Host が `Resource.settlement.paused: true` とする場合、Host は新規 producer 投入（`send` / `sendBatch`）を停止してよい（`backend_unavailable`）が、保持済み未確定メッセージを削除・暗黙 ACK してはならず、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、Host 広告のエクスポート経路、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を `exitDeadline` まで利用可能に保たなければならない。課金が再有効化（`/fund` または `/billing`）された場合、`paused: false` に復帰し通常の投入・配信を再開する。

## 7. Worker Binding 契約 {#interface}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `queueProducerBindings`（省略時 `[]`、最大64要素）からこのQueueを参照すると、Worker内の `env[name]` にproducer Bindingオブジェクトが渡される。各要素は `{"name": string, "resource": {"resourceUid": string}}` であり、`name` は1〜64文字のJavaScript識別子（`^[A-Za-z_$][A-Za-z0-9_$]{0,63}$`）で、同一 `WorkerVersion` 内の他Binding名・`vars`・秘密変数名と重複できない。

例（非規範）:

```json
{
  "queueProducerBindings": [
    {
      "name": "TASKS",
      "resource": { "resourceUid": "queue-uid" }
    }
  ]
}
```

このBindingは `send` と `sendBatch` のみを提供し、Queueからの受信、peek、settlement操作は提供しない。受信およびsettlementは [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime) と [QueueConsumer 1.0.0](../../QueueConsumer/1.0.0/)（`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`）が所有する。

```ts
type QueueMessageBody = ArrayBuffer | ArrayBufferView | string;

type QueueSendOptions = {
  delaySeconds?: number;
};

type QueueBatchMessage = {
  body: QueueMessageBody;
  delaySeconds?: number;
};

interface QueueProducer {
  send(body: QueueMessageBody, options?: QueueSendOptions): Promise<string>;
  sendBatch(messages: QueueBatchMessage[]): Promise<string[]>;
}
```

### メソッドの挙動と上限

- **`send(body, options?)`:** 単一メッセージを送信し、受理・永続化に成功するとHost発行の1〜256文字の `messageId`（`string`）で解決する。
  - `body`: `ArrayBuffer`、`ArrayBufferView`（`byteOffset`..`byteOffset + byteLength` のbyte範囲）、またはUTF-8文字列（UTF-8 byte列として保存）。byte長は **`0..127,000` byte** とし、空の0-byte本文（`""` および `new Uint8Array(0)` 等）を許容する。JSONデータを送る場合は呼出側が文字列またはbyte列へ直列化して渡す（任意のJavaScriptオブジェクトの暗黙JSON直列化は行わない）。
  - `options`: 省略可能。`{ delaySeconds?: number }` のみを受け付ける。`delaySeconds` は整数 `0..43,200` 秒で、省略時はResourceの現在の `deliveryDelaySeconds` を適用する。
- **`sendBatch(messages)`:** 1〜100件の `QueueBatchMessage` を順序付きで原子的に受理・永続化し、入力順に対応する1〜100件の `messageId`（各1〜256文字）配列で解決する。
  - 各要素の `body` は `0..127,000` byte、`delaySeconds` は省略可能で整数 `0..43,200` 秒（省略時はResourceの `deliveryDelaySeconds`）。
  - 単一 `sendBatch` 呼出しに含まれる全メッセージ本文の合計byte長上限は **`256,000` byte**（256 KB）とする。合計本文byte長が `256,000` byteを超えるバッチは `batch_too_large` で拒否しなければならない（主要エッジ／クラウドキューおよび分散SQL基盤との高い移植性を保つため、単一メッセージ上限 `127,000` byteとは独立にバッチ合計上限を定める）。
  - いずれか1要素でも検証失敗または上限超過がある場合はバッチ全体を拒否し、1件も受理してはならない（部分受理を禁止する）。

成功した `send` / `sendBatch` はHostによる受理と永続化を意味し、消費済みや処理完了を意味しない。配信は後続し、重複し、送信順と異なる順序になり得る。

### エラー境界の完全対応

JavaScript呼出しの失敗はすべてPromise rejectionで通知する。これは Takoform v1 の Resource 管理 HTTP ステータス、Problem Details、Operation状態とは別のエラー境界である。`Error.message` の文面は固定しない。曖昧な結果で送信を繰り返すと重複配信され得るため、利用者は `messageId` と業務上の重複排除を用いる。

**`TypeError` で拒否する条件（JavaScript引数型・形状・値域の不正）:**

- `sendBatch` の `messages` が配列でない、空配列 `[]` である、または配列要素がplain objectでない。
- `send` の `options` が `undefined` 以外でplain objectでない。
- `send` の `options` または `sendBatch` の各メッセージobjectに未定義の未知キーが含まれる場合。
- 関数の余分な位置引数。
- `delaySeconds` が `undefined` 以外で、有限整数でない値（小数、`NaN`、`Infinity`、`-Infinity`、数値以外の型）または `0..43,200` の範囲外である場合（[ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime) の `QueueBatch` と同一の `TypeError` 境界）。

**`Error`（`Error.name` に以下の閉じたコードを設定）で拒否する条件:**

| `Error.name` | 発生条件 |
| --- | --- |
| `invalid_body` | `body` が欠落している、`string` / `ArrayBuffer` / `ArrayBufferView` 以外の型である、detached（切り離された）`ArrayBuffer` もしくはそれを参照する `ArrayBufferView` である、または孤立サロゲート（unpaired surrogate）を含む文字列である場合。 |
| `message_too_large` | 単一メッセージの本文（`send` の `body`、または `sendBatch` 内のいずれかのメッセージの `body`）が127,000 byteを超える場合。 |
| `batch_too_large` | `sendBatch` の `messages` 配列が100件を超える場合、またはバッチ内の全メッセージ本文の合計byte長が `256,000` byteを超える場合。 |
| `backend_unavailable` | キュー基盤の障害、到達不能、タイムアウト、保存上限到達等により送信を受理・永続化できない場合。 |

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、`observed`、`QueueSendOptions`、`QueueBatchMessage`、および各引数は閉じた形であり、未定義の未知フィールドや未知の引数を拒否する（無視・保持・転送しない）。Takoform v1 Resource/Operation の共通エンベロープ拡張は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。入力や挙動の意味を増やす・変更する場合は新しいForm URLで契約を定義する。

本バージョン（`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/AtLeastOnceQueue/0.2.0/` から独立した契約である。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行わない。

本仕様の公開は、特定Hostまたは特定Providerによる対応・実装、容量、配信遅延、可用性、料金、アプリケーション稼働を保証しない。
