---
title: WorkerCustomDomain 1.0.0
description: 利用者が制御する DNS 名を HTTPS で ModuleWorker へ接続する Attachment の規範仕様。
formUrl: https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/
hostApi: forms.takoform.com/v2
---

# WorkerCustomDomain 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、利用者が制御する 1 つの DNS 名を HTTPS で [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の現在有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`）へ接続する Attachment を定める。ドメイン所有権および DNS 管理権限を前提とする。

この Resource の CRUD、認可、世代管理、Problem Details、Operation 状態遷移、および管理操作の冪等再送は [Takoform Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。特定の DNS 事業者、TLS 証明書発行機関、検証用レコード方式、ゾーン構成、またはクラウド基盤を前提としない。

このバージョンの正規 Form URL は `https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/` である。末尾スラッシュを含む完全一致の文字列を識別子とし、URL の正規化、リダイレクト、または別名による置換を行ってはならない。Host は本仕様の全規範要件（正規化、DNS 制御検証、Host 全体の排他占有、不透明なテナント間衝突拒否、回復および所有境界）を実装し適合する場合に限り、この Form URL に対する `GET /support` で `supported: true` を宣言しなければならない。

本仕様において「〜しなければならない」「〜してはならない」「〜してよい」等の表現は規範要件を表す。「例（非規範）」または「注記（非規範）」と明示した記述および JSON 例は理解を助ける情報提供であり、規範ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は次の 2 フィールドだけを受け付ける閉じた JSON オブジェクトである。いずれも Attachment UID の存続中不変であり、変更には既存 Resource の削除と新規作成が必要である。Form 由来の既定値はない。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `hostname` | 必須の ASCII ドット区切り DNS 名文字列。文法および正規化規則は §2.1 に従う。既定値なし。 | 正規化後の値が不変。 |
| `worker` | 必須の `{ "resourceUid": "<uid>" }`。同一 Host・同一 Space の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）Resource を参照する。`resourceUid` は Host API v2 の非空 UID 文字列でなければならない。既定値なし。 | 不変。 |

`spec` に未知のフィールド、重複キー、`null`、配列、プリミティブ値、または不正な参照オブジェクトが含まれる場合、Host は副作用を起こす前に `400 invalid_request`（HTTP / JSON 構文・エンベロープ違反）または `422 invalid_spec`（スキーマ・型・値違反）で拒否しなければならない。Host が Offering を提供する場合も、それは Host API v2 共通の選択であり `spec` の一部ではない。

### 2.1 `hostname` の文法と正規化 {#hostname-normalization}

入力 `spec.hostname` は次の規則をすべて満たさなければならない。違反する入力は副作用前に `422 invalid_spec` で拒否しなければならない。

1. 許容文字は ASCII に限る。非 ASCII の U-label 国際化ドメインは拒否し、国際化ドメインは Punycode の A-label（例: `xn--...`）として与えなければならない。
2. ワイルドカード（`*`）、IPv4 / IPv6 リテラル、空ラベル（先頭 `.` や連続 `..`）、スキーム（`https://` 等）、ポート番号、パス、クエリ、フラグメント、および空白文字を含んではならない。
3. 末尾に任意の単一 root dot（`.`）を許容し、正規化時にその 1 文字を除去する（末尾の連続ドットは空ラベルとして拒否する）。
4. 末尾 root dot 除去後の文字列は、**ドットで区切られた 2 つ以上のラベル**を持たなければならず（単一ラベル名は不可）、全体の長さは 253 ASCII 文字以下でなければならない。
5. 各ラベルは 1〜63 ASCII 文字であり、先頭と末尾は ASCII 英数字（`[A-Za-z0-9]`）、内部は ASCII 英数字またはハイフン（`[A-Za-z0-9-]`）に限る。
6. 正規化時にすべての ASCII 英大文字を小文字（`[a-z]`）へ変換する。

Host は正規化後の小文字・末尾ドットなし文字列を正準 `hostname` として保存し、Resource 応答の `spec.hostname`、`output.hostname`、および `output.url`（`https://<hostname>/`）に常にその正規化済みの値を返さなければならない。同一 `spec` の比較および不変性判定は、この正規化済み `hostname` と `worker.resourceUid` に対して行う。したがって、既存 Resource への新しい `Idempotency-Key` による `PUT` において `hostname` が ASCII の大文字小文字または末尾の単一 root dot の有無だけ異なる場合は、同一の正規化 `spec.hostname` として解釈され、不変性違反（`422 invalid_spec`）ではなく同一 `spec` による冪等な再収束要求として扱わなければならない。なお、Host API v2 の `Idempotency-Key` による冪等再送の要求同一性比較は生の要求本文（JSON 文字列値）に対して行われるため、同一の `Idempotency-Key` で大文字小文字や末尾ドットを変えた再送は `409 idempotency_conflict` となる。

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
   - **同期拒否方式:** 副作用および Resource UID 作成の前に DNS 制御権を確認し、確認できない場合は `403 forbidden` または `409 dependency_conflict` で受理前に拒否する。
   - **非同期検証方式:** 排他占有および入力・Deployment 整合性の検証後に CREATE を `202` で受理し、非同期に DNS 制御権を検証する。ただしこの方式を採る場合、`observed.dnsControlVerified` は検証完了まで `false`（または初回観測前の未確認）でなければならず（未検証のまま `true` にしてはならない）、`dnsControlVerified: true` が確立するまで外部経路変更や TLS 証明書の発行・バインドを行ってはならない。呼出側による DNS レコード設定が必要な場合、Host は第 4 節の `observed.requiredDnsRecords` に必要な `TXT` / `CNAME` レコードを報告しなければならない。検証を確立できない場合、Host は Operation を `failed`（`error.code: "dns_verification_failed"`、外部経路・TLS を未変更であれば `effect: "none"`）で終了しなければならない。
3. **作成後の失効と再収束:** 作成完了後に DNS 制御権または TLS 証明書が失効・喪失した場合、Host は確認した喪失を `observed.dnsControlVerified: false` または `observed.tlsReady: false` として観測状態に反映しなければならず、再検証や経路復帰に必要な DNS レコードがある場合は `observed.requiredDnsRecords` に報告しなければならない。この場合、クライアントは同一の正規化 `spec` による明示的な `PUT` で同一 UID 上の検証・TLS・経路を再収束させることができ、Host は `hostname` や UID を別値へ付け替えてはならない。

検証に用いる具体的な確認手法（DNS TXT レコード、CNAME 委任、HTTP チャレンジ等）、DNS / TLS 事業者、および内部認証フローは Host 実装の詳細であり、本仕様は特定事業者の API や独自の管理画面を要求しない。`observed.requiredDnsRecords` により、API・CLI・OpenTofu 等の自動クライアントは事業者非依存の形で必要な DNS レコード設定を取得できる。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host はこの Form URL に対する `GET /support` 応答で `privateInputs: false` を広告しなければならない。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前にまず構文と型を検証し（HTTP / JSON エンベロープ違反やオブジェクト以外の値は `400 invalid_request`、非文字列値など入力値型の不正は `422 invalid_spec`）、形式妥当な `privateInputs`（空オブジェクト `{}` を含む）の存在を `422 capability_required` で拒否しなければならない。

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

`false` は確認済みの未成立を表し、項目の省略は未確認・結果不明、または `requiredDnsRecords` における追加設定不要を表す。一時的な障害やタイムアウトにより確認できない項目を `false` と捏造してはならず、当該項目を省略するか最後に確定した観測値と `observedAt` を保持しなければならない。`observedAt` および `observedGeneration` は Host API v2 共通の観測時点を表す。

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
- **Host 全体の `hostname` 排他占有:** 同一 Host 上のすべての Space およびすべてのテナントを横断して、ある正規化 `hostname` を占有できる削除未完了の `WorkerCustomDomain`（`pending`、`idle`、`reconciling`、`error`、`deleting` のすべての非削除フェーズ、および受理済み未完了の CREATE Operation を含む。ただし §5.2 に従い初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`observedGeneration === 0`、非終端 Operation なし、かつ外部経路・TLS の副作用が一切生じていないことが証明済みで `hostname` 予約が解放された未成立 `error` フェーズの Resource を除く）は最大 1 つでなければならない。
- **不透明なテナント間衝突拒否:** 別のテナント・主体または別 Space の未削除 Resource が当該正規化 `hostname` を既に占有している場合、Host は副作用前に `409 dependency_conflict` で CREATE を拒否し、先行 Attachment を変更してはならない。この拒否応答のメッセージおよび詳細には、先行所有者のテナント、主体、Space、または Resource UID を特定・推測させる情報を含めてはならず、不透明な衝突メッセージだけを返さなければならない。

### 5.2 CRUD 操作と Deployment 結合 {#crud}

- **CREATE（作成）:** Host API v2 の認可および入力検証に加え、Host は副作用前に次を検証しなければならない。
  1. §2.1 に従う `hostname` 文法と正規化。
  2. §5.1 に従う Host 全体の `hostname` 排他占有（衝突時は不透明な `409 dependency_conflict`）。
  3. `spec.worker.resourceUid` が同一 Host・同一 Space の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指し、呼出主体が利用権限を持つこと（受理時は exact Form URL を封入・固定する）。
  4. 参照先 `ModuleWorker` に有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が宣言・export 済み `fetch` または検証済み `assets` で HTTP 要求に応答できること（不在または非 HTTP 構成は `409 dependency_conflict`、Deployment が非終端の変更中であれば `409 resource_busy`）。
  5. §2.2 に従う DNS 制御権の同期検証（同期拒否方式の場合）または非同期検証の開始条件。
  初回 CREATE Operation（および `observedGeneration === 0` の未成立 `error` Resource に対する後続の回復 PUT Operation）が `effect: "none"` で `failed` となった場合（例: 外部経路・TLS を一切変更せずに `dns_verification_failed` となった場合）、Host は当該 UID による `hostname` 予約を解放しなければならない。一方、`effect: "partial"` または `effect: "unknown"` の場合は、同一 UID に対する明示的な `PUT`（収束）または `DELETE`（後始末）が完了するまで `hostname` 予約を当該 UID 上に維持しなければならない。
- **READ（取得）:** Attachment の管理記録、正規化済み `spec`、最後に確定した `observed`、および `output` を返す。`GET` は DNS 検証、TLS 発行、または経路変更を新たに開始してはならない。管理記録が存在する間、バックエンド側の一時的な不在や障害を `404` に置き換えてはならない。
- **UPDATE（更新）:** `spec` の全体置換を行う。正規化後の `hostname` または `worker.resourceUid` を変更しようとする要求は副作用前に `422 invalid_spec` で拒否しなければならない（大文字小文字や末尾単一 root dot のみ異なる `hostname` は §2.1 に従い同一 `spec` とみなす）。同一の正規化 `spec` かつ新しい `Idempotency-Key` による `PUT` は、有効な `WorkerDeployment` の全 weighted Version の HTTP 応答条件を再確認した上で、DNS 検証・TLS・経路状態を収束させる。対象 Resource がすでに `hostname` 占有を保持している場合はその占有を維持し、初回 CREATE または先の回復 PUT が `effect: "none"` で失敗して `hostname` 予約を解放済みの未成立 `error` フェーズ Resource（`observedGeneration === 0`）に対する `PUT` である場合は、副作用前に §5.1 の Host 全体 `hostname` 排他占有を再検証し、他 Resource が既に占有中であれば不透明な `409 dependency_conflict` で拒否しなければならない（その回復 PUT 自体が再び `effect: "none"` で失敗した場合も、`hostname` 予約を解放しなければならない）。別 `hostname` へ切り替えるには既存 Attachment を削除し新しい Resource を作成する。
- **DELETE（削除）:** この Attachment が所有する `hostname` 占有記録、外部経路、および当該 `hostname` 用の TLS 設定・バインディングを解除する。参照先 `ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、他の Attachment、および利用者の DNS ゾーン全体を削除・変更してはならない。Host は外部経路および TLS バインディングの解除を確実に確認するまで `hostname` 占有を保持しなければならず、解除確認後に DELETE を完了して占有を解放する。削除完了後に同じ `hostname` を再び利用する場合は、新規 CREATE と必要な DNS 制御権検証を行わなければならない。

**Deployment 変更・削除との結合:** 削除未完了の `WorkerCustomDomain`（ただし、初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`observedGeneration === 0`、非終端 Operation なし、かつ外部経路・TLS・`hostname` 占有の副作用が一切生じていないことが証明済みの未成立 `error` フェーズ Resource を除く）が存在する間、参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（および受理済み `spec.worker` の Form URL を明示的対象とする将来の有効な `WorkerDeployment` Form URL）を HTTP 応答能力のない Version 構成へ更新する要求、および当該有効 `WorkerDeployment` 自体を削除する要求は、いずれも副作用前に `409 dependency_conflict` で拒否しなければならない。上記例外に該当する未成立・無効果の `error` フェーズ Resource へ後から `PUT` で再収束する場合は、副作用前に有効な `WorkerDeployment` および `hostname` 排他占有を改めて検証しなければならない。

## 6. 応答喪失時の回復、並行制御、エラーコード {#recovery}

この Resource に対して非終端（nonterminal）の Operation が進行中である間、同一 Resource への別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource_busy` で拒否しなければならない（同一認証主体・同一経路・同一本文・同一 `Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは Host が広告する `replayWindowSeconds` の範囲内で同一の認証主体、HTTP 経路、要求本文、および `Idempotency-Key` を再送して元の Operation を取得する。保持期間を過ぎた場合は、`GET` で Resource と Operation の状態を確認してから次の操作を判断しなければならない。タイムアウトや接続断だけを理由に成功・失敗・無効果・解放済みを推定してはならない。

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、正規化済み `hostname` の占有記録、DNS 検証状態、TLS・経路状態、および所有対応記録を永続化し、再起動後も所有者と途中状態を復元しなければならない。DNS 検証、TLS 発行、または経路変更の応答を失い結果が不明な場合、Host は Operation を `reconciling` かつ `effect: "unknown"` に保ち、別占有・別 UID・別実行を作成してはならない。タイムアウトや再起動だけを理由に `effect: "none"` または解放済みと断定してはならず、外部状態の照合や制御権確認が完了していない間に `hostname` 占有を勝手に解放して重複利用を許してはならない。一部設定が残存する場合は `effect: "partial"` を返し、同一 UID への最新 `generation` 指定の明示的な `PUT`（収束）または `DELETE`（解除）で回復できなければならない。

受理前の拒否は Host API v2 共通の HTTP ステータスと問題コード（`400 invalid_request`、`403 forbidden`、`409 dependency_conflict`、`409 resource_busy`、`409 idempotency_conflict`、`422 invalid_spec`、`422 capability_required` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、本 Form が用いる `error.code` は以下の閉じた集合に限る。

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

`spec.worker` は `{ "resourceUid": "<uid>" }` の閉じた参照オブジェクトであり、同一 Host・同一 Space に存在し Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）と完全一致する Resource だけを指す（受理時は exact Form URL を封入・固定する）。名前、Host 内部識別子、または DNS 値から参照先を再解決してはならない。Resource 参照の存在自体は、DNS 所有権の証明にも Host 管理操作の認可にもならない。

削除の影響範囲は、この Attachment が管理する `hostname` 占有、外部経路、および TLS 設定の解除だけに及ぶ。`ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、他の Attachment、および利用者 DNS ゾーン全体を削除してはならない。逆に、削除未完了の `WorkerCustomDomain` が存在する間、参照先 `ModuleWorker` の削除は副作用前に `409 dependency_conflict` で拒否されなければならず、有効 `WorkerDeployment` の削除も §5.2 の未成立・無効果の `error` フェーズ例外を除き `409 dependency_conflict` で拒否されなければならない。利用者が自身で DNS レコードを管理する場合であっても、Host はゾーン全体の削除を要求してはならない。

## 8. Interface、Binding、未知のフィールド {#interface}

この Form 独自の JavaScript Interface または Binding はない。外部からの HTTPS 要求は、選択された [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の静的 asset 配信規則または宣言済み `fetch` handler へ到達する。

`spec`、参照オブジェクト（唯一の許容キーは `resourceUid`）、`observed`、`observed.requiredDnsRecords` の各要素（`type`、`name`、`value` のみ）、および `output` はすべて閉じたスキーマである。未知のフィールドは拒否しなければならず、無視・保存・転送してはならない。

## 9. 旧バージョンとの境界および非保証 {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/` はバージョン固定の独立した規範仕様であり、旧バージョン `https://edge.forms.takoform.com/forms/WorkerCustomDomain/0.3.0/` や v1 系カスタムドメイン Form のバイト列・意味を変更しない。旧バージョン Resource の本バージョンへの自動移行、読み替え、または旧バージョン `ModuleWorker` 参照の暗黙受入れを行ってはならない。

ただし、§5.1 に定める **Host 全体の正規化 `hostname` 排他占有は Form のバージョンを跨いで適用される**。同一 Host 上に `0.3.0` や v1 系を含む旧バージョンの削除未完了カスタムドメイン Resource が同じ正規化 `hostname` を占有している場合、Host は本バージョン `1.0.0` での CREATE を不透明な `409 dependency_conflict` で拒否しなければならず、逆方向でも重複占有を許してはならない。

将来の入力、検証要件、`observed`、`output`、または動作意味の変更には新しい Form URL を発行する。本文書の存在・公開は、いかなる Host または Provider の対応、稼働、容量、SLA、または外部ネットワークからの到達性も保証しない。
