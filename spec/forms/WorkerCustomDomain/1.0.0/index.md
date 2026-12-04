---
title: WorkerCustomDomain 1.0.0
description: 利用者が制御する DNS 名を HTTPS で ModuleWorker へ接続する Attachment の規範仕様。
formUrl: https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/
hostApi: takoform.com/v1
---

# WorkerCustomDomain 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、利用者が制御する 1 つの DNS 名を HTTPS で [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）へ接続する Attachment を定める。ドメイン所有権および DNS 管理権限を前提とする。

この Resource の CRUD、認可、世代管理、Problem Details、Operation 状態遷移、および管理操作の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。特定の DNS 事業者、TLS 証明書発行機関、検証用レコード方式、ゾーン構成、またはクラウド基盤を前提としない。

このバージョンの正規 Form URL は `https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/` である。末尾スラッシュを含む完全一致の文字列を識別子とし、URL の正規化、リダイレクト、または別名による置換を行ってはならない。Host は本仕様の全規範要件（正規化、DNS 制御検証、Host 全体の排他占有、不透明なテナント間衝突拒否、create、read（`?refresh=true` を含む）、update、delete、回復および所有境界）を実装し適合する場合に限り、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない（`update: true` は `force: true` による DNS 検証・TLS・経路の明示的再照合および `phase: "error"` からの収束 `PUT` に対応することを示す）。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。

本仕様において「〜しなければならない」「〜してはならない」「〜してよい」等の表現は規範要件を表す。「例（非規範）」または「注記（非規範）」と明示した記述および JSON 例は理解を助ける情報提供であり、規範ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は次の 2 フィールドだけを受け付ける閉じた JSON オブジェクトである。いずれも Attachment UID の存続中不変であり、変更には既存 Resource の削除と新規作成が必要である。Form 由来の既定値はない。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `hostname` | 必須の ASCII ドット区切り DNS 名文字列。文法および正規化規則は §2.1 に従う。既定値なし。 | 正規化後の値が不変。 |
| `worker` | 必須の `{ "resourceUid": "<uid>" }`。同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）Resource を参照する。`resourceUid` は Takoform v1 の非空 `Identifier`（UID 文字列）でなければならない。既定値なし。 | 不変。 |

`spec` に未知のフィールド、`null`、配列、プリミティブ値、または不正な参照オブジェクトが含まれる場合、Host は副作用を起こす前に `400 invalid-request`（HTTP / JSON 構文・エンベロープ違反）または `422 invalid-spec`（スキーマ・型・値違反）で拒否しなければならない。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。Host が Settlement Profile の Offering を提供する場合も、それは Takoform v1 共通の選択（`settlement`）であり `spec` の一部ではない。

### 2.1 `hostname` の文法と正規化 {#hostname-normalization}

入力 `spec.hostname` は次の規則をすべて満たさなければならない。違反する入力は副作用前に `422 invalid-spec` で拒否しなければならない。

1. 許容文字は ASCII に限る。非 ASCII の U-label 国際化ドメインは拒否し、国際化ドメインは Punycode の A-label（例: `xn--...`）として与えなければならない。
2. ワイルドカード（`*`）、IPv4 / IPv6 リテラル、空ラベル（先頭 `.` や連続 `..`）、スキーム（`https://` 等）、ポート番号、パス、クエリ、フラグメント、および空白文字を含んではならない。
3. 末尾に任意の単一 root dot（`.`）を許容し、正規化時にその 1 文字を除去する（末尾の連続ドットは空ラベルとして拒否する）。
4. 末尾 root dot 除去後の文字列は、**ドットで区切られた 2 つ以上のラベル**を持たなければならず（単一ラベル名は不可）、全体の長さは 253 ASCII 文字以下でなければならない。
5. 各ラベルは 1〜63 ASCII 文字であり、先頭と末尾は ASCII 英数字（`[A-Za-z0-9]`）、内部は ASCII 英数字またはハイフン（`[A-Za-z0-9-]`）に限る。
6. 正規化時にすべての ASCII 英大文字を小文字（`[a-z]`）へ変換する。

Host は正規化後の小文字・末尾ドットなし文字列を正準 `hostname` として保存し、Resource 応答の `spec.hostname`、`output.hostname`、および `output.url`（`https://<hostname>/`）に常にその正規化済みの値を返さなければならない。同一 `spec` の比較、不変性判定、および [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) の safe no-op `204 No Content` 判定は、この正規化済み `hostname` と `worker.resourceUid` に対して行う。したがって、既存 Resource への新しい `Idempotency-Key` による `PUT` において `hostname` が ASCII の大文字小文字または末尾の単一 root dot の有無だけ異なる場合は、同一の正規化 `spec.hostname` として解釈され、不変性違反（`422 invalid-spec`）にはならず、`phase: "idle"`・`confirmed !== null`・`privateInputs` 省略・`force` 非 `true` の場合は `204 No Content` となり、`force: true` または `phase: "error"` / `confirmed: null` の場合は明示的な再照合・回復要求として扱わなければならない。なお、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) の `Idempotency-Key` による冪等再送の要求同一性比較はパース済みの生の JSON 文字列値に対して行われるため、同一の `Idempotency-Key` で大文字小文字や末尾ドットを変えた再送は `409 idempotency-conflict` となる。

例（非規範） — 入力例（`API.Example.Net.` は正規化されて `api.example.net` として保存・返却される）:

```json
{
  "hostname": "API.Example.Net.",
  "worker": {
    "resourceUid": "worker-uid"
  }
}
```

### 2.2 ドメイン管理の証明と TLS {#dns-tls}

1. **検証先行の原則:** Host は、正規化後の `hostname` に対して呼出主体・テナントが DNS 制御権を持つことを確認するまで、当該 `hostname` に関する外部経路の追加・変更および TLS 証明書の発行・バインドを開始してはならない。既存の有効な検証記録を再利用してよいのは、同一の管理主体・テナントかつ同一の正規化 `hostname` に対する記録に限る。
2. **受理時の同期検証と非同期検証:** 未検証の `hostname` に対する CREATE 要求について、Host は次のいずれかの適合動作を採用してよい。
   - **同期拒否方式:** 副作用および Resource UID 作成の前に DNS 制御権を確認し、確認できない場合は `403 forbidden` または `409 dependency-conflict` で受理前に拒否する。
   - **非同期検証方式:** 排他占有および入力・Deployment 整合性の検証後に CREATE を `202`（`Retry-After` 付き）で受理し、非同期に DNS 制御権を検証する（または外部 DNS 設定待機が `Discovery.limits.operationTimeoutSeconds` を超えないよう CREATE を `phase: "idle"` へ早期完了し `observed.requiredDnsRecords` で手順を提示して `GET ?refresh=true` / `PUT force: true` で収束させてもよい）。いずれの場合も、`observed.dnsControlVerified` は検証完了まで `false`（または初回観測前の未確認）でなければならず（未検証のまま `true` にしてはならない）、`dnsControlVerified: true` が確立するまで外部経路変更や TLS 証明書の発行・バインドを行ってはならない。呼出側による DNS レコード設定が必要な場合、Host は第 4 節の `observed.requiredDnsRecords` に必要な `TXT` / `CNAME` レコードを報告しなければならない。非同期検証 Operation で検証を確立できない場合、Host は Operation を `failed`（`error.code: "dns_verification_failed"`、外部経路・TLS を未変更であれば `effect: "none"`）で終了し `Resource.lastError` を記録しなければならない。
3. **作成後の失効と再収束:** 作成完了後に DNS 制御権または TLS 証明書が失効・喪失した場合、Host は確認した喪失を `observed.dnsControlVerified: false` または `observed.tlsReady: false` として観測状態に反映しなければならず、再検証や経路復帰に必要な DNS レコードがある場合は `observed.requiredDnsRecords` に報告しなければならない。この場合、クライアントは同一の正規化 `spec` による明示的な `PUT`（`phase: "idle"` の場合は `force: true` を付与、`phase: "error"` の場合は回復 `PUT`）で同一 UID 上の検証・TLS・経路を再収束させることができ、Host は `hostname` や UID を別値へ付け替えてはならない。

検証に用いる具体的な確認手法（DNS TXT レコード、CNAME 委任、HTTP チャレンジ等）、DNS / TLS 事業者、および内部認証フローは Host 実装の詳細であり、本仕様は特定事業者の API や独自の管理画面を要求しない。`observed.requiredDnsRecords` により、API・CLI・OpenTofu 等の自動クライアントは事業者非依存の形で必要な DNS レコード設定を取得できる。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form に対する `FormSupport` で `privateInputs: false` を広告しなければならない。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合（空オブジェクト `{}` を含む）、Host は副作用を起こす前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、HTTP / JSON エンベロープ違反、`privateInputs` 自体がオブジェクトでない値、または `privateInputs` 内の非文字列値は `400 invalid-request` で拒否し、本 Form が `privateInputs` に対応しないこと（`FormSupport.privateInputs: false` または `GET /.well-known/takoform` の `Discovery.privateInputs: false`）および Form 固有の秘密入力制約違反は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に存在する場合、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

CREATE が受理前に拒否された場合、Host は Resource UID や `output` を作成してはならない。CREATE 受理後の `output` は正規化済みの `hostname` と `url` の 2 フィールドだけを含む閉じたオブジェクトであり、UID の存続中不変である。

| フィールド | 要件・形式 |
| --- | --- |
| `hostname` | §2.1 に従って正規化された小文字・末尾ドットなしの ASCII FQDN（2 ラベル以上、253 ASCII 文字以下）。`spec.hostname` と完全一致する。 |
| `url` | `https://` + `hostname` + `/` に完全一致する絶対 HTTPS URL（262 ASCII 文字以下）。TLS を必須とする。 |

例（非規範）:

```json
{
  "hostname": "api.example.net",
  "url": "https://api.example.net/"
}
```

初回の確定観測前における `observed` は `{}`、`observedAt` は `null` である。確定観測後の `observed` は、次の 4 フィールドのうち Host が確認できた項目だけを含む閉じたオブジェクトでなければならない。

| フィールド | 型 | 意味 |
| --- | --- | --- |
| `dnsControlVerified` | `boolean` | 当該テナント・主体による正規化 `hostname` の DNS 制御権が確認されているか。 |
| `tlsReady` | `boolean` | 当該 `hostname` に対する TLS 証明書が有効化され、HTTPS 終端が準備済みか。 |
| `activeDeploymentRouteReady` | `boolean` | 当該 `hostname` から参照先 `ModuleWorker` の現在有効な `WorkerDeployment` への経路が準備済みか。 |
| `requiredDnsRecords` | 任意、配列（`1..16` 要素） | DNS 制御権の確立・再検証または経路設定のために、利用者が DNS へ設定すべき未充足レコードの一覧。追加の DNS 設定が不要である場合または未確定である場合は**必ず省略しなければならない**（空配列 `[]` は返さない）。 |

`requiredDnsRecords` の各要素は正確に `type`、`name`、`value` の 3 フィールドだけを持つ閉じたオブジェクトであり、重複を禁止し、`(type, name, value)` の Unicode スカラー値辞書順昇順で整列されていなければならない。

- `type`: `"TXT"` または `"CNAME"`（大文字 ASCII の厳密一致）。
- `name`: 末尾の root dot（`.`）を含まない小文字の ASCII FQDN（2 ラベル以上、全体 253 ASCII 文字以下、各ラベル 1〜63 ASCII 文字）。各ラベルの許可文字は `[a-z0-9_-]` とし、先頭は `[a-z0-9_]`（DNS 検証用レコードのため先頭および内部のアンダースコア `_` を許容）、末尾は `[a-z0-9]` でなければならない（先頭・末尾のハイフン `-` および末尾の `_` を禁止）。
- `value`: 空でない文字列（1〜1,024 Unicode スカラー値、制御文字 `U+0000..U+001F` および `U+007F` を禁止。`CNAME` の場合は上記 `name` と同一のラベル規則に従う末尾ドットなしの小文字正規化 ASCII FQDN、`TXT` の場合は設定すべきテキスト値そのもの）。Host 認証情報や他テナントの秘密値を含めてはならない。

`false` は確認済みの未成立を表し、項目の省略は未確認・結果不明、または `requiredDnsRecords` における追加設定不要を表す。一時的な障害やタイムアウトにより確認できない項目を `false` と捏造してはならず、当該項目を省略するか最後に確定した観測値と `observedAt` を保持しなければならない。`observedAt` および `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 共通の観測時点および確定状態を表す。`GET {root}/resources/{uid}?refresh=true` において実行先で管理対象カスタムドメイン設定または経路が権威ある確認により不在である場合、Host は HTTP `404` にせず、不在・未成立を反映した `observed`（例: `{"dnsControlVerified": false, "tlsReady": false, "activeDeploymentRouteReady": false}`、未確定時は `{}`）を含む `200` を返す。

例（非規範） — DNS 制御権の検証待ちで必要レコードを提示している `observed`:

```json
{
  "dnsControlVerified": false,
  "tlsReady": false,
  "activeDeploymentRouteReady": false,
  "requiredDnsRecords": [
    {
      "type": "CNAME",
      "name": "api.example.net",
      "value": "ingress.host.example.invalid"
    },
    {
      "type": "TXT",
      "name": "_takoform-verify.api.example.net",
      "value": "takoform-verify=example-token"
    }
  ]
}
```

例（非規範） — 検証・TLS・経路がすべて成立した `observed`（`requiredDnsRecords` は省略される）:

```json
{
  "dnsControlVerified": true,
  "tlsReady": true,
  "activeDeploymentRouteReady": true
}
```

`output` の存在、`phase: "idle"`、または Operation の成功は、アプリケーションが HTTP 200 を返すことや業務上健全であることを証明しない。本 Attachment の利用可能状態は `dnsControlVerified: true`、`tlsReady: true`、かつ `activeDeploymentRouteReady: true` がすべて確認された状態に限られ、アプリケーション応答の健全性検査を Operation の成功条件にしてはならない。

外部 HTTP 要求の配信は、選択された [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の静的 asset 配信規則および `fetch` handler 規則に従う。配信可否は有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) が `active: true` かつ `ready: true` であることに依存し、`ModuleWorker` 自体へ追加の `PUT` が実行されたことには依存しない。有効 Deployment の切替は同じ `hostname` で応答する内容を切り替える。

## 5. 操作とライフサイクル {#lifecycle}

### 5.1 多重度、共存、Host 全体の排他占有 {#exclusivity}

- **複数ドメインと Endpoint との共存:** 1 つの `ModuleWorker` は、異なる正規化 `hostname` を持つ複数の `WorkerCustomDomain` Resource を同時に接続してよく、また 1 つの [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/`）と共存してもよい。
- **Host 全体の `hostname` 排他占有:** 同一 Host 上のすべての Principal（テナント・主体）を横断して、ある正規化 `hostname` を占有できる削除未完了の `WorkerCustomDomain`（`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズ、および受理済み未完了の CREATE Operation を含む。ただし §5.2 に従い初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部経路・TLS の副作用が一切生じていないことが証明済みで `hostname` 予約が解放された未成立 `error` フェーズの Resource を除く）は最大 1 つでなければならない。
- **不透明なテナント間衝突拒否:** 別の Principal（別テナント・別主体）の未削除 Resource が当該正規化 `hostname` を既に占有している場合、Host は副作用前に `409 dependency-conflict` で CREATE を拒否し、先行 Attachment を変更してはならない。この拒否応答のメッセージおよび詳細には、先行所有者の Principal、テナント、主体、または Resource UID を特定・推測させる情報を含めてはならず、不透明な衝突メッセージだけを返さなければならない。

### 5.2 CRUD 操作と Deployment 結合 {#crud}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、Takoform v1 の認可および入力検証に加え、Host は副作用前に次を検証しなければならない。
  1. §2.1 に従う `hostname` 文法と正規化。
  2. §5.1 に従う Host 全体の `hostname` 排他占有（衝突時は不透明な `409 dependency-conflict`）。
  3. `spec.worker.resourceUid` が同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指し、呼出主体が利用権限を持つこと（受理時は exact Form URL を封入・固定する）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility) および [§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・読取不能な参照先は `422 reference-not-found`、読取可能であっても必要な操作権限を欠く場合は `403 forbidden`、Form URL 不一致または参照グラフ循環は `422 invalid-spec`、参照先が未確定（`confirmed: null`）または削除中（`phase: "deleting"`）の場合は `409 dependency-conflict` で拒否する。
  4. 参照先 `ModuleWorker` に有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が宣言・export 済み `fetch` または検証済み `assets` で HTTP 要求に応答できること（不在または非 HTTP 構成は `409 dependency-conflict`、Deployment が非終端の変更中であれば `409 resource-busy`）。
  5. §2.2 に従う DNS 制御権の同期検証（同期拒否方式の場合）または非同期検証の開始条件。
  初回 CREATE Operation（および `confirmed === null` の未成立 `error` Resource に対する後続の回復 PUT Operation）が `effect: "none"` で `failed` となった場合（例: 外部経路・TLS を一切変更せずに `dns_verification_failed` となった場合）、Host は当該 UID による `hostname` 予約を解放しなければならない。一方、`effect: "partial"` または `effect: "unknown"` の場合は、同一 UID に対する明示的な `PUT`（収束）または `DELETE`（後始末）が完了するまで `hostname` 予約を当該 UID 上に維持しなければならない。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は Attachment の管理記録、正規化済み `spec`、最後に確定した `observed`、および `output` を返し、DNS 検証、TLS 発行、または経路変更を新たに開始しない。`GET {root}/resources/{uid}?refresh=true` は実行先の最新 DNS 検証・TLS・経路状態を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに読み取り、実行先で対象が権威ある確認により不在である場合は不在・未成立を反映した `observed` を含む `200` を返す（管理記録が存在する間 `404` にしない）。実行先へ到達不能な場合は `observed` / `output` / `observedAt` を上書きせず `503 temporarily-unavailable` を返し、`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、`spec` の全体置換を行う。正規化後の `hostname` または `worker.resourceUid` を変更しようとする要求は副作用前に `422 invalid-spec` で拒否しなければならない（大文字小文字や末尾単一 root dot のみ異なる `hostname` は §2.1 に従い同一 `spec` とみなす）。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化 `spec` が `confirmed.spec` と一致、`privateInputs` が省略、かつ `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・DNS/TLS 再検証を行う場合は `force: true` を付与し、`phase: "error"` または `confirmed: null` からの回復時は通常の `PUT` を送る。これら受理された `PUT` は新しい `generation` と Operation を作成し、有効な `WorkerDeployment` の全 weighted Version の HTTP 応答条件を再確認した上で、DNS 検証・TLS・経路状態を収束させる。対象 Resource がすでに `hostname` 占有を保持している場合はその占有を維持し、初回 CREATE または先の回復 PUT が `effect: "none"` で失敗して `hostname` 予約を解放済みの未成立 `error` フェーズ Resource（`confirmed === null`）に対する `PUT` である場合は、副作用前に §5.1 の Host 全体 `hostname` 排他占有を再検証し、他 Resource が既に占有中であれば不透明な `409 dependency-conflict` で拒否しなければならない（その回復 PUT 自体が再び `effect: "none"` で失敗した場合も、`hostname` 予約を解放しなければならない）。別 `hostname` へ切り替えるには既存 Attachment を削除し新しい Resource を作成する。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とし、この Attachment が所有する `hostname` 占有記録、外部経路、および当該 `hostname` 用の TLS 設定・バインディングを解除する。参照先 `ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、他の Attachment、および利用者の DNS ゾーン全体を削除・変更してはならない。Host は外部経路および TLS バインディングの解除を確実に確認するまで `hostname` 占有を保持しなければならず、解除確認後（実行先に外部経路・TLS バインディング・占有が既に不在であることを確認した場合を含む）に DELETE を完了して占有を解放する。削除完了後に同じ `hostname` を再び利用する場合は、新規 CREATE と必要な DNS 制御権検証を行わなければならない。

**Deployment 変更・削除との結合:** 削除未完了の `WorkerCustomDomain`（ただし、初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつ外部経路・TLS・`hostname` 占有の副作用が一切生じていないことが証明済みの未成立 `error` フェーズ Resource を除く）が存在する間、参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（および受理済み `spec.worker` の Form URL を明示的対象とする将来の有効な `WorkerDeployment` Form URL）を HTTP 応答能力のない Version 構成へ更新する要求、および当該有効 `WorkerDeployment` 自体を削除する要求は、いずれも副作用前に `409 dependency-conflict` で拒否しなければならない。上記例外に該当する未成立・無効果の `error` フェーズ Resource へ後から `PUT` で再収束する場合は、副作用前に有効な `WorkerDeployment` および `hostname` 排他占有を改めて検証しなければならない。

## 6. 応答喪失時の回復、並行制御、エラーコード {#recovery}

この Resource に対して非終端（nonterminal）の Operation が進行中である間、同一 Resource への別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否しなければならない（同一認証主体・同一経路・同一本文・同一 `Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い同一の認証主体、HTTP 経路、要求本文、および `Idempotency-Key` を再送して元の Operation（または no-op `PUT` の `204`）を取得する。保持期間を過ぎた場合は、`GET {root}/resources/{uid}` と `GET {root}/operations` で Resource と Operation の状態を確認してから次の操作を判断しなければならない。タイムアウトや接続断だけを理由に成功・失敗・無効果・解放済みを推定してはならない。

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、正規化済み `hostname` の占有記録、DNS 検証状態、TLS・経路状態、および所有対応記録を永続化し、再起動後も所有者と途中状態を復元しなければならない。Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。DNS 検証、TLS 発行、または経路変更の応答を失い結果が不明な場合、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に保ち、別占有・別 UID・別実行を作成してはならない。タイムアウトや再起動だけを理由に `effect: "none"` または解放済みと断定してはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよく、外部状態の照合や制御権確認が完了していない間に `hostname` 占有を勝手に解放して重複利用を許してはならない。一部設定が残存する場合は `effect: "partial"` を返し、終端失敗により `phase: "error"` となった場合は `phase: "error"` の間 `Resource.lastError` を保持し（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、同一 UID への最新 `generation` を `Expected-Generation` に指定した明示的な `PUT`（収束）または `DELETE`（解除）で回復できなければならない。

受理前の拒否は Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `execution_failed` に加え、本 Form が用いる `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合時に、参照先 `ModuleWorker`、有効な `WorkerDeployment`、または `hostname` 排他占有に関する依存・排他競合が確定した。 |
| `handler_mismatch` | 有効な `WorkerDeployment` の weighted `WorkerVersion` のいずれかが、`fetch` handler と検証済み `assets` のいずれも提供しないことが確定した。 |
| `dns_verification_failed` | 正規化 `hostname` に対する呼出主体・テナントの DNS 制御権を証明できなかった、または検証が失効した。 |
| `tls_unavailable` | 当該 `hostname` に対する TLS 証明書の発行・更新・バインドを完了できなかった。 |
| `route_unavailable` | 当該 `hostname` から active `WorkerDeployment` への HTTP 経路設定を完了できなかった。 |
| `retirement_failed` | 削除時に外部経路または TLS バインディングの退役・解放を確認できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な接続不能により、検証・TLS・経路・管理状態の照合または変更を完了できなかった。 |
| `cleanup_failed` | 削除または失敗時の後始末において、残存する経路・TLS・占有状態の解除を完了できなかった。 |

## 7. 所有、参照、削除の範囲 {#ownership}

この Resource が所有するのは、当該 `hostname` Attachment、その占有記録、管理対象経路、および当該 `hostname` の TLS 設定・バインディングだけである。

`spec.worker` は `{ "resourceUid": "<uid>" }` の閉じた参照オブジェクトであり、同一 Host・同一 Principal 名前空間（同一 Host 上の同一 Principal が所有・参照可能な live Resource）に存在し Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）と完全一致する Resource だけを指す（受理時は exact Form URL を封入・固定する）。名前、Host 内部識別子、または DNS 値から参照先を再解決してはならない。Resource 参照の存在自体は、DNS 所有権の証明にも Host 管理操作の認可にもならない。

削除の影響範囲は、この Attachment が管理する `hostname` 占有、外部経路、および TLS 設定の解除だけに及ぶ。`ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、他の Attachment、および利用者 DNS ゾーン全体を削除してはならない。逆に、削除未完了の `WorkerCustomDomain` が存在する間、参照先 `ModuleWorker` の削除は副作用前に `409 dependency-conflict` で拒否されなければならず、有効 `WorkerDeployment` の削除も §5.2 の未成立・無効果の `error` フェーズ例外を除き `409 dependency-conflict` で拒否されなければならない。利用者が自身で DNS レコードを管理する場合であっても、Host はゾーン全体の削除を要求してはならない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form はカスタムドメインの HTTPS 入口 Attachment、占有記録、および経路・TLS 設定のみを所有し、独立した永続利用者データを所有しない。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に入口・ルーティングを一時停止（`Resource.settlement.paused: true`）する場合、新規外部 HTTP 要求の配送を停止してよいが、連携する状態保持 Resource の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

## 8. Interface、Binding、未知のフィールド {#interface}

この Form 独自の JavaScript Interface または Binding はない。外部からの HTTPS 要求は、選択された [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の静的 asset 配信規則または宣言済み `fetch` handler へ到達する。

`spec`、参照オブジェクト（唯一の許容キーは `resourceUid`）、`observed`、`observed.requiredDnsRecords` の各要素（`type`、`name`、`value` のみ）、および `output` はすべて閉じたスキーマである。未知のフィールドは拒否しなければならず、無視・保存・転送してはならない。

## 9. 旧バージョンとの境界および非保証 {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/` はバージョン固定の独立した規範仕様であり、旧バージョン `https://edge.forms.takoform.com/forms/WorkerCustomDomain/0.3.0/` や v1 系カスタムドメイン Form のバイト列・意味を変更しない。旧バージョン Resource の本バージョンへの自動移行、読み替え、または旧バージョン `ModuleWorker` 参照の暗黙受入れを行ってはならない。

ただし、§5.1 に定める **Host 全体の正規化 `hostname` 排他占有は Form のバージョンを跨いで適用される**。同一 Host 上に `0.3.0` や v1 系を含む旧バージョンの削除未完了カスタムドメイン Resource が同じ正規化 `hostname` を占有している場合、Host は本バージョン `1.0.0` での CREATE を不透明な `409 dependency-conflict` で拒否しなければならず、逆方向でも重複占有を許してはならない。

将来の入力、検証要件、`observed`、`output`、または動作意味の変更には新しい Form URL を発行する。本文書の存在・公開は、いかなる Host または Provider の対応、稼働、容量、SLA、または外部ネットワークからの到達性も保証しない。
