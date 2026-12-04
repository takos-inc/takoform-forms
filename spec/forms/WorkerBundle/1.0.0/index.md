---
title: WorkerBundle 1.0.0
description: Module Worker の実行に使う、検証済みの不変ファイル集合
formUrl: https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/
hostApi: takoform.com/v1
---

# WorkerBundle 1.0.0

## 1. 目的と範囲 {#conformance}

この Form は、一つの Module Worker Version が参照する、検証済みの不変なファイル集合を表す。Host は manifest と各ファイルを取得・検証・永続保持するが、Worker の作成、公開、実行、経路設定、稼働判定は行わない。Form 識別子は上記の完全な URL 文字列 `https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/` であり、[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) を使う。旧バージョン `https://edge.forms.takoform.com/forms/WorkerBundle/0.2.0/` とは独立した Form URL であり、既存 Resource の自動移行や読み替えは行わない。

Host は create、read（`?refresh=true` を含む）、update、delete の全操作を実装し、この契約全体に適合するときだけ `GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない（`update: true` は `force: true` による保管領域の明示的再照合および `phase: "error"` からの収束 `PUT` に対応することを示す）。`GET {root}/forms` への掲載は技術的対応を表すだけであり、取得元へのアクセス許可や容量予約ではない。Host は個別の取得をネットワーク・origin・資源ポリシーにより副作用前に拒否できる。Offering を公開する場合、その件数・サイズ・取得範囲は Host の実際の上限を超えて約束してはならない。本文書は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）の下で公開される規範仕様である。特定の Host や Provider の対応・稼働・公開を主張しない。

module specifier 解決、Worker 実行 ABI、および `mediaType` の実行時意味は [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#modules) が所有する。この Form は manifest が宣言するバイト列と `mediaType` の目録だけを定め、module 解決方法を重複定義しない。manifest は Worker payload の目録であり、Form 仕様の配布物ではない。Host が Form 仕様文書を取得・実行する必要はなく、package、署名、Core を利用要件としない。

本仕様の「〜しなければならない」「〜してはならない」は適合性判定の規範要件であり、「例（非規範）」または「注記（非規範）」と明示した記述・サンプル JSON は参考情報である。

## 2. 入力と既定値 {#input}

公開 `spec` は次のキーだけを持つ。`spec` に未知のキー、`null`、配列、またはプリミティブ値が含まれる場合、Host は副作用を起こす前に `400 invalid-request` または `422 invalid-spec` で拒否する。クライアントは Core API 要求の JSON オブジェクト内に重複キーを含めてはならない。Host は [Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing) に従い、Core API 要求 JSON の重複キーを `400 invalid-request` で拒否するか最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてでその単一のパース済みオブジェクトを使用しなければならない。正規化 `spec` 比較（不変性判定および no-op `PUT` 判定）は、オブジェクトのキー順を無視して `artifact.url` と `artifact.sha256` の完全一致で行う。

例（非規範）:

```json
{
  "artifact": {
    "url": "https://artifacts.example.invalid/build/manifest.json",
    "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  }
}
```

`artifact` は必須で既定値がなく、作成後は変更できない。`artifact.url` または `artifact.sha256` を変える場合は、新しい WorkerBundle Resource を作成し、参照元を切り替えてから旧 Resource を削除する。`url` は manifest の絶対 HTTPS URL で、ASCII 8192 文字以下とする。userinfo、query、fragment を含めてはならない。公開者は URL のどの部分にも認証情報などの秘密を置いてはならない。Host は userinfo、query、fragment のある URL を拒否し、呼出者の credential を転送せず、URL を通常ログへ出力しない。Host が任意の opaque path から秘密を確実に判定できるとは限らないため、Host は明示ポート、IP リテラル、予約ドメイン、非正規化 URL の拒否を含む追加の origin / network / path admission policy を副作用前に適用してよい。`sha256` は接頭辞のない小文字 16 進 64 桁で、manifest の HTTP 応答本文の厳密なバイト列に対する SHA-256 である。

manifest は UTF-8 の JSON object であり、先頭の UTF-8 BOM（`0xEF 0xBB 0xBF`）、未知のフィールド、および重複キーを拒否し、次のフィールドだけを持つ。

例（非規範）:

```json
{
  "entrypoint": "src/index.mjs",
  "files": [
    {
      "path": "src/index.mjs",
      "url": "https://artifacts.example.invalid/build/index.mjs",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/javascript+module"
    }
  ]
}
```

manifest の最大長は 1 MiB（`1,048,576` bytes）とする。`entrypoint` は必須で、`files` のいずれか一要素の `path` と完全一致し、その要素の `mediaType` は `application/javascript+module` でなければならない。`files` は必須の順序付き配列で、要素数は `1..512` とする。各要素は正確に `path`、`url`、`sha256`、`mediaType` を持ち、全フィールドが必須で既定値はない。各ファイルのバイト長は `0..16,777,216` bytes（最大 16 MiB）、全ファイル合計のバイト長は `0..134,217,728` bytes（最大 128 MiB）とする。各ファイルの `sha256` も接頭辞のない小文字 16 進 64 桁で、応答本文の厳密なバイト列を検証する。

manifest JSON に加えて、`mediaType` が `application/javascript+module` または `text/plain` のファイルは妥当な UTF-8 バイト列でなければならず、先頭の UTF-8 BOM（`0xEF 0xBB 0xBF`）を含めてはならない。UTF-8 BOM を含む manifest JSON および `text/plain`・`application/javascript+module` ファイルは検証失敗として拒否する。

`path` は空でない相対 POSIX path で、UTF-8 表現が 1024 bytes 以下とする。先頭・末尾の `/`、backslash（U+005C）、`?`、`#`、制御文字（U+0000..U+001F、U+007F）、空 segment、`.` または `..` segment を含めてはならない。比較は Unicode スカラー列の完全一致（大文字小文字を区別し Unicode 正規化しない）とし、重複 `path` を拒否する。ファイルごとの `url` も ASCII 8192 文字以下の絶対 HTTPS URL で、userinfo、query、fragment を含めてはならない。

`mediaType` は [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#modules) が定める閉じた 4 種類の集合（`application/javascript+module`、`text/plain`、`application/octet-stream`、`application/wasm`）から選ぶ。この契約に Host 既定値はない。取得元の HTTP `Content-Type` は判定に使わず、manifest の `mediaType` を唯一の値とする。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form に対する `FormSupport` で `privateInputs: false` を広告する。

クライアントは CREATE および PUT 要求で `privateInputs` を省略する。要求に `privateInputs` が存在する場合（空オブジェクト `{}` を含む）、Host は副作用を起こす前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、HTTP/JSON エンベロープ違反、`privateInputs` 自体がオブジェクトでない値、または `privateInputs` 内の非文字列値は `400 invalid-request` で拒否し、本 Form が `privateInputs` に対応しないこと（`FormSupport.privateInputs: false` または `GET /.well-known/takoform` の `Discovery.privateInputs: false`）および Form 固有の秘密入力制約違反は `422 invalid-spec` で拒否する。複数の独立したクライアント前提条件違反が同時に存在する場合、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、読取不能な対象を露出しない範囲で該当するいずれかの `4xx` Problem を返してよい。

公開者は `spec`、manifest、URL に credential、access token、署名付き URL などの秘密値を含めてはならない。Host は userinfo、query、fragment を含む URL を拒否し、呼出者の credential を転送せず、URL を通常ログへ出力しない。Host が任意の opaque path に秘密があるかを完全判定できるとは限らないため、必要に応じて追加の取得元ポリシーを適用する。

## 4. 観測状態、出力、利用可能状態 {#observed}

未検証の `observed` は `{}` である。検証・永続保持が完了した後の `observed` は正確に次の 5 フィールドのみを持ち、未知のフィールドを含めてはならない。

- `manifestSha256`: 小文字 16 進 64 桁の文字列。
- `fileCount`: `1..512` の整数（`files` 配列長と一致）。
- `totalBytes`: `0..134217728` の整数（全要素の `byteSize` 合計と一致）。
- `entrypoint`: manifest の `entrypoint` 文字列と完全一致する文字列。
- `files`: manifest と同じ順序の配列。各要素は正確に `path`（文字列）、`sha256`（接頭辞のない小文字 16 進 64 桁）、`mediaType`（文字列）、`byteSize`（`0..16777216` の整数）の 4 フィールドだけを持つ。各 `path` と `mediaType` は manifest 値と完全一致する。取得 URL は含めない。

例（非規範）: 検証済み `observed`:

```json
{
  "manifestSha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "fileCount": 1,
  "totalBytes": 128,
  "entrypoint": "src/index.mjs",
  "files": [
    {
      "path": "src/index.mjs",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/javascript+module",
      "byteSize": 128
    }
  ]
}
```

全バイト列の digest 照合、manifest 検証・UTF-8/BOM 検証、および永続保持が完了するまで、検証済みとして観測を報告してはならない。取得途中の部分一覧を検証済みとして返さず、失敗・中断時も Resource と Operation を Takoform v1 の規則に従って保持する。`observedAt` および `confirmed`（未確定時は `confirmed: null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 共通の観測時点および確定状態を表す。`GET {root}/resources/{uid}?refresh=true` において Host 保管領域から対象保持物が権威ある確認により不在である場合、Host は外部 URL を再取得せず、HTTP `404` にもせず、不在を反映した `observed`（`{}`）を含む `200` を返す。`output` は常に `{}` である。

管理操作の成功が意味するのは、宣言された manifest とバイト列を検証し Host が永続保持したことだけである。WorkerVersion がこの Bundle を使うこと、Worker が実行中であること、または外部通信可能であることを保証しない。

## 5. 操作、失敗、応答喪失時の回復 {#lifecycle}

- **CREATE（作成）:** `Idempotency-Key` を必須とし、`spec`、URL 構文、および Host のネットワーク / origin admission policy を検査し、manifest と全ファイルを取得・検証・digest 照合する。manifest と厳密に一致したバイト列を Host 管理の不変な content-addressed 保持領域へ永続保存してから成功させる。digest を保持物の識別子に使い、応答不明や再起動後も同じ識別子へ別内容を割り当てない。
- **READ（取得）:** `GET {root}/resources/{uid}`（`refresh` 省略または `refresh=false`）は Resource の管理記録、`spec`、および最後に完了した観測を返し、取得元から再取得したり新しい検証 Operation を始めたりしない。`GET {root}/resources/{uid}?refresh=true` は外部 URL を再取得せず・対象を変更せず・Operation を作成せず・`generation` / `confirmed` / `phase` を変えずに Host 永続保管領域上の最新存在・整合状態を読み取る。保管領域上で対象が権威ある確認により不在であれば `observed: {}` を含む `200` を返し（管理記録がある間 `404` にしない）、保管領域へ到達不能な場合は `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。`phase` が `"pending"` または `"deleting"` の間の `?refresh=true` は `409 resource-busy`（`operationId` 付き）で拒否する。
- **UPDATE（更新）と不変性:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とする。`artifact.url` または `artifact.sha256` を変更する `PUT` は副作用前に `422 invalid-spec` で拒否する（JSON object のキー順は比較に影響しない）。内容を変えるには置換（新しい WorkerBundle Resource を作成 -> 参照元を切り替え -> 旧 Resource を削除）を用いる。すでに検証・保持済みの Resource（`phase: "idle"` かつ `confirmed !== null`）に対する同一正規化 `spec` の `PUT` において `privateInputs` が省略され `force` が `true` でない場合、Host は [Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update) に従い新しい `generation` や Operation を作成せず `204 No Content` を返さなければならない（同じ `Idempotency-Key` の再送も `204` を再生する）。検証・保持済みの Resource に対して明示的に保管整合性を再照合したい場合、クライアントは `force: true` を付与して `PUT` する。この `force: true` の `PUT` は新しい `generation` と Operation を作成し、**外部 URL を再取得せず**、Host が保持する content-addressed 保管領域上の manifest と全ファイルバイト列が永続存在し整合することを再照合する（内容や識別子は変更しない）。一方、初回 CREATE が未検証または失敗状態（`phase: "error"` または `confirmed: null`）にある Resource への同一 `spec` `PUT` は、同一 UID 上で取得・検証・永続保持を再実行して収束させる回復操作として扱う。
- **DELETE（削除）:** `Idempotency-Key` と `Expected-Generation`（不一致は `412 generation-mismatch`）を必須とする。削除が完了していない任意の参照元 Resource（WorkerVersion 等）がこの WorkerBundle UID を参照している間は、副作用前に `409 dependency-conflict` で拒否し、Resource や保持物を変更しない。参照がすべて解消された後、この Resource だけが所有する保持物を解放する（保管領域上に対象保持物が既に不在である場合も、参照が残っていなければ後始末完了として成功させる）。取得元や他 Resource と共有する blob を削除せず、WorkerVersion や WorkerDeployment を変更・ロールバックしない。

Host は入力 URL だけを根拠に取得権限を得ない。バイト列の解決方法は、(1) 呼出者が利用を認可された Host 内の検証済み永続保持物、(2) 公開 HTTPS からの取得、(3) Host 運用者が事前設定した正確な private origin / network allowlist と Host 保持認証、のいずれかとする。Host は明示ポート、IP リテラル、予約ドメイン、非正規化 URL の拒否を含む origin / network admission policy を副作用前に適用してよい。接続時は選択ポリシーの許可先を確認し、実接続 IP をその許可範囲に固定または照合する。HTTPS hostname と TLS 証明書検証は維持する。許可されない private、loopback、link-local、shared（CGNAT 等）、multicast、reserved、metadata-service、および実行先内部アドレス（IPv4-mapped IPv6 表記を含む）への接続を拒否する。入力 `spec.artifact.url` および manifest 内 `files[].url` では userinfo、query、fragment を認めず、呼出者の認証情報を送らず、Host 保持認証を別 origin へ転送してはならない。
公開 HTTPS からの取得（GitHub Releases 等の CDN 配信を含む）において、Host は次の全条件を毎ホップ強制する場合に限り、HTTP `301`・`302`・`303`・`307`・`308` リダイレクトを追従してよい（かつ公開 HTTPS では追従を推奨する）：(a) 最大 5 ホップ以内、(b) すべての遷移先が `https:` スキームかつ userinfo なし（`http:` へのダウングレード禁止）、(c) 毎ホップで DNS 解決・admission policy・TLS 検証・上記禁止 IP 範囲拒否を再実施、(d) 呼出者認証および Host 保持認証をリダイレクト先へ一切転送しない（Host 保持認証を用いる private allowlist origin からの別 origin リダイレクトは拒否）、(e) 遷移先 URL に含まれ得る一時的な CDN クエリ文字列を `spec`・`observed`・通常ログへ露出せず、最終 HTTP `200` 応答本文を厳密な `sha256` と照合する。条件を満たさないリダイレクトまたは HTTP `200` 以外の最終応答は `artifact_unavailable` とする。取得時は `Accept-Encoding: identity` 相当を要求し、`identity` 以外の `Content-Encoding` を拒否する。SHA-256 対象は HTTP transfer framing 除去後、文字デコード前の応答本文バイト列である。取得には有限の Host timeout を設定し、manifest 1 MiB、各ファイル 16 MiB、全ファイル合計 128 MiB の上限を超える前に読み取りを止める。Host は到達不能またはポリシー不適合の取得元を拒否できるが、別内容で代替しない。digest 不一致、不正 JSON、重複キー、UTF-8 BOM、不正 UTF-8、未知フィールド、不正 `path`、重複 `path`、`entrypoint` 不整合、未対応 `mediaType` も検証失敗である。この Form は artifact 転送 endpoint や credential API を定義しない。

Host は Resource または参照先が必要とする限り、検証済み manifest とファイル、または同等の content-addressed 永続保持を維持する。再起動、応答喪失、取得元消失後も同じ識別子と検証状態を回復できなければならない。digest 一致 blob の存在だけで利用を認可せず、保持物を再利用する前に当該 Resource の所有権・認可を確認する。他所有者が参照する共有 blob を GC してはならない。

### 応答喪失時の回復と並行制御 {#recovery}

この Resource に対して未終了（nonterminal）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求は副作用前に `409 resource-busy` で拒否する（同一の `Idempotency-Key` と同一要求による冪等再送を除く）。応答を失った場合、クライアントは `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` 内で、[Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency) に従い同じ認証主体・経路・本文・`Idempotency-Key` を再送して元の Operation（または no-op `PUT` の `204`）を取得する。`replayWindowSeconds` 経過後は `GET {root}/resources/{uid}` と `GET {root}/operations` で対象 Resource と Operation を照合してから判断し、タイムアウトから無効果や失敗を推定して別 UID を盲目的に作らない。Takoform v1 の Operation `status` は `"pending" | "succeeded" | "failed"` の 3 値と真偽値 `reconciling` で表される。不完全な保持や中断により結果が確定できない間、Host は Operation を非終端の `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に保ち、同じ識別子へ別バイト列を割り当てない。タイムアウトだけを理由に `effect: "none"` と判定してはならず、当該 Operation の全実行試行を恒久的に停止・フェンスした場合（`Discovery.limits.operationTimeoutSeconds` 超過時を含む）にのみ `status: "failed"`・`effect: "unknown"` で終了してよい。無効果が確定した場合のみ `effect: "none"`、一部変更や部分保持が残った場合に `effect: "partial"` を返す。終端失敗（`failed`）により `phase: "error"` になった Resource は、`phase: "error"` の間 `Resource.lastError` を保持し（Operation 保持期間経過後も残り、`phase: "idle"` 復帰時に `null` となる）、同じ UID の最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって収束・後始末できなければならない。

受理前の拒否は Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`：`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`429 rate-limited`、`503 temporarily-unavailable` 等）を使う。受理後の Operation が終端失敗（`failed`）となる場合、Core 定義の `execution_failed` に加え、本 Form が用いる `error.code` は以下の閉じた集合に限る。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元 Resource が残存していることが確定した。 |
| `artifact_unavailable` | ネットワーク障害、タイムアウト、最終 HTTP 200 以外の応答、許容されない redirect（ホップ上限超過・HTTPS ダウングレード・認証転送・ポリシー違反等）、ポリシー拒否、または取得元到達不能により manifest もしくはファイルを取得できない。 |
| `artifact_invalid` | digest 不一致、不正 JSON、重複キー、UTF-8 BOM、不正 UTF-8、未知フィールド、不正 `path`、重複 `path`、`entrypoint` 不整合、未対応 `mediaType`、または `identity` 以外の `Content-Encoding`。 |
| `artifact_too_large` | manifest が 1 MiB、個別ファイルが 16 MiB、または全ファイル合計が 128 MiB（あるいは Host の公開上限）を超過した。 |
| `backend_unavailable` | Host の保管領域障害または内部基盤障害により、永続保持・再照合・解放を完了できなかった。 |

## 6. 参照、所有、削除 {#ownership}

この Form が所有するのは、この Resource とそれが作成した artifact の永続保持物（および共有 content-addressed 保管領域におけるこの Resource 分の所有参照）だけである。[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）等の参照元は正確な Host Resource UID（`{"resourceUid": "..."}`）でこの Bundle を参照する。参照は取得元 URL や他 Resource のバイト列への権限を付与しない。

削除が完了していない任意の Resource（非稼働・未選択の WorkerVersion や作成処理中の参照元を含む）がこの WorkerBundle UID を参照している間、Host は副作用前に `409 dependency-conflict` で削除を拒否する。参照解消後も、この Resource 専用の保持物だけを解放し、他の所有者が参照する共有バイト列は残す。取得元、データベース状態、WorkerVersion、WorkerDeployment を削除・変更・ロールバックしない。

**Settlement 終了猶予（exit grace）と一時停止:** 本 Form は外部取得済みの不変コード bundle のみを保持し、独立した永続利用者データを所有しない（クライアントは元の artifact と digest を保持し、`GET` / `?refresh=true` で `observed` の目録を確認できる）。Settlement Profile 対応 Host が終了猶予期間（`Resource.settlement.exitDeadline`）中に実行・利用を一時停止（`Resource.settlement.paused: true`）する場合、新規利用や関連実行を停止してよいが、連携する状態保持 Resource の削除や、`GET` / `?refresh=true` / `POST {root}/resources/{uid}/billing` / 明示的な無料 `DELETE` の妨害を行ってはならず、課金状態が再び有効化された時点で一時停止を解除（`paused: false`）する。

## 7. Interface と Binding {#interface}

この Form が必要または提供する実行時 Interface や Binding はない。Host の artifact 取得能力は実装側の責任であり、この Resource が portable な外向き通信権限を与えるわけではない。検証時に Worker コードを評価・実行してはならない。

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、`artifact`、manifest、manifest 内の各 file オブジェクト、`observed`、および `output` は閉じた形である。未知のフィールドがあれば拒否し、無視・保存・転送してはならない。`files` の順序は manifest と `observed` で保持するが、Worker の module 解決順序は定めない。拡張用フィールドはない。

構造、サイズ上限、`mediaType` 集合、またはライフサイクルの意味を変える場合は新しい Form URL を発行する。既存のバージョン固定 Form URL（`https://edge.forms.takoform.com/forms/WorkerBundle/0.2.0/` 等）のバイト列や意味を変更せず、旧バージョンからの自動移行や読み替えは行わない。本文書の存在・公開は、いかなる Host や Provider の対応、稼働、容量、または取得元へのアクセス許可も保証しない。
