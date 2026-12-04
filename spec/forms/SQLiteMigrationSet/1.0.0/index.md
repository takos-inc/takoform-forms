---
title: SQLiteMigrationSet 1.0.0
description: 明示的なSQLite database適用に用いる、不変かつ順序付きのSQL migration file集合を保持するEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/
hostApi: takoform.com/v1
---

# SQLiteMigrationSet 1.0.0

このFormは、不変かつ順序付きのSQL migration file集合を表す。Hostはmanifestおよび各ファイルバイト列の取得・検証・永続保持のみを行い、SQLの構文解析・妥当性検証・実行、databaseの所有、およびrollbackは一切行わない。databaseへの適用契約は [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）が所有する。この仕様は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) 用の規範契約であり、公開だけで特定HostやProviderの対応・実装・稼働を示すものではない。

## 1. 目的、範囲、適合性 {#conformance}

`SQLiteMigrationSet` は、順序付きSQL migration fileの正確なバイト列をcontent-addressedに検証・保管する不変Resourceである。本Formはバイト列の保管（custody）だけを所有し、SQL文の解析、PRAGMAやschema introspectionの許可判定、および対象database上での実行可否の検査を行わない。そのため、custodyおよび入力の契約に変更がない限り、将来の `SQLiteMigrationApplication/1.x` バージョンが本Form（`SQLiteMigrationSet/1.0.0`）をそのまま参照してよく、SQL実行規則の改定だけで `SQLiteMigrationSet` の不要なバージョン更新を要求しない。

Canonical Form URLは `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/` である。末尾スラッシュまで含む完全な文字列一致を識別子とし、URLの正規化、リダイレクト、または別名による置換を行ってはならない。

本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（リポジトリ直下の `LICENSE`）の下で提供する。Hostが実行時に本仕様URLを取得する必要はない。

Hostは `create`、`read`（`?refresh=true` を含む）、`update`、`delete` の全操作を実装し、本書に定めるすべての規範要件に適合する場合に限り、`GET {root}/forms` の `FormSupport` に本Form（`form: "https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載してよい。`FormSupport` への掲載は技術的対応を表すだけであり、取得元へのアクセス許可や容量予約ではない。Hostは個別の取得をネットワーク・origin・資源ポリシーにより副作用前に拒否してよい。Settlement Profileに基づきOfferingを公開する場合、その件数・サイズ・取得範囲はHostの実際の上限を超えて約束してはならない。

manifestはmigration payloadの目録であり、Form仕様の配布物ではない。HostがForm仕様文書を取得・実行する必要はなく、package、署名、またはCoreを利用要件としない。

本書において、「〜しなければならない」は必須要件（MUST）、「〜してはならない」は禁止要件（MUST NOT）、「〜してよい」は許容要件（MAY）を表す。本文中で「非規範」と明示した例（`例（非規範）:`）および注記（`注（非規範）:`）は参考情報であり、適合性判定の規範要件ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は `artifact` のみを持つ閉じたJSON objectでなければならない。既定値はなく、作成後に変更できない。

例（非規範）:

```json
{
  "artifact": {
    "url": "https://artifacts.example.invalid/migrations/manifest.json",
    "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  }
}
```

- `artifact`: 必須。`url` と `sha256` の2フィールドのみを持つ閉じたJSON objectでなければならない。
- `artifact.url`: manifestの絶対HTTPS URLで、ASCII `8,192` 文字以下でなければならない。userinfo、query、fragmentを含めてはならない。公開者はURLのどの部分にも認証情報などの秘密を置いてはならない。Hostはuserinfo、query、fragmentを含むURLを拒否し、呼出者の認証情報を転送せず、URLを通常ログへ出力してはならない。Hostは明示ポート、IPリテラル、予約ドメイン、非正規化URLの拒否を含む追加のorigin・network・path admission policyを副作用前に適用してよい。
- `artifact.sha256`: 接頭辞のない小文字16進64桁の文字列で、manifestのHTTP応答本文（HTTP transfer framing除去後、文字デコード前）の厳密なバイト列に対するSHA-256でなければならない。

`spec` の型・値・未知フィールド違反および不変メンバーの変更は `422 invalid-spec`（Coreエンベロープの構文・型違反やHTTP/JSONリクエスト構文違反は `400 invalid-request`）で拒否しなければならない。Core API要求JSON（`spec` を含む）において、Clientは同一JSON object内に重複キーを送ってはならない。Hostは重複キーを `400 invalid-request` で拒否するか、最後にデコードされた値を採用してよく、検証・認可・実行・冪等性判定のすべてはその単一のパース済みobjectを消費しなければならない（[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#13-json-and-framing)）。no-op `PUT` 判定における正規化後 `spec`（`confirmed.spec` との比較）では、`artifact.url` 文字列と `artifact.sha256` 文字列の双方の完全一致をもって等価と判定する（JSON objectのキー順は比較に影響しない）。

`artifact.url` または `artifact.sha256` を変更する場合は、既存Resourceを更新するのではなく新しい `SQLiteMigrationSet` Resourceを作成しなければならない。

### manifest と個別ファイルの契約

manifestはUTF-8のJSON objectであり、先頭のUTF-8 BOM（`0xEF 0xBB 0xBF`）、未知のフィールド、および重複キーを拒否しなければならず、`files` フィールドのみを持たなければならない。

例（非規範）:

```json
{
  "files": [
    {
      "path": "migrations/0001-create.sql",
      "url": "https://artifacts.example.invalid/migrations/0001-create.sql",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/sql"
    }
  ]
}
```

manifestおよび各ファイルは次のすべてを満たさなければならない。

- **manifest最大長:** `1,048,576` bytes（1 MiB）以下。
- **`files` 配列:** 必須の順序付き配列で、要素数は `1..512` とする。配列順そのものがmigrationの適用順序である。
- **各file object:** 正確に `path`、`url`、`sha256`、`mediaType` の4フィールドのみを持ち、すべて必須で既定値はない。
- **サイズ上限と0バイトファイル:** 各ファイルのバイト長は `0..16,777,216` bytes（最大16 MiB）、全ファイル合計のバイト長は `0..134,217,728` bytes（最大128 MiB）とする。`byteSize: 0` の空SQLファイルは本Formの保管契約上有効である。空ファイルや0文ファイルのSQL実行時の意味は [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) が所有する。
- **`mediaType`:** 正確に `"application/sql"` と完全一致しなければならない。取得元のHTTP `Content-Type` を値や代替判定に使ってはならない。
- **文字符号化:** 各migration fileは厳密なUTF-8としてデコードできなければならず、先頭にUTF-8 BOM（`0xEF 0xBB 0xBF`）を含めてはならない。
- **`path`:** 空でない相対POSIX pathで、UTF-8表現が `1,024` bytes以下でなければならない。先頭または末尾の `/`、backslash（`U+005C`）、`?`、`#`、制御文字（`U+0000..U+001F`、`U+007F`）、空segment、`.` segment、または `..` segmentを含めてはならない。比較はUnicodeスカラー列の完全一致（大文字・小文字を区別し、Unicode正規化を行わない）とし、重複する `path` を拒否しなければならない。
- **ファイル `url` と `sha256`:** ファイルごとの `url` もASCII `8,192` 文字以下の絶対HTTPS URLとし、userinfo、query、fragmentを含めてはならない。`sha256` は接頭辞のない小文字16進64桁とし、HTTP応答本文の厳密なバイト列に対するSHA-256と一致しなければならない。

このFormに既定値は一切存在しない。

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET {root}/forms` の `FormSupport` において本Formの `privateInputs` を `false` として広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` が `true` であるHostであっても同様）。

クライアントは作成・更新要求から `privateInputs` フィールドを省略しなければならない（[Takoform v1 Core Protocol の privateInputs](https://takoform.com/spec/v1/http#8-private-inputs)）。要求に `privateInputs` が存在する場合、Hostは副作用を起こす前に拒否しなければならない。`privateInputs` がJSON objectでない場合やその値に文字列以外を含む場合は `400 invalid-request`、形式上妥当な `privateInputs`（空object `{}` を含む）の存在は `422 invalid-spec` で拒否しなければならない。複数の独立したクライアント前提条件違反が同時に生じた場合、Hostは [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い、非公開対象の存在を漏らさない任意の該当 `4xx` Problemを返してよい。

公開者は `spec`、manifest、およびURLにcredential、access token、署名付きURLなどの秘密値を含めてはならない。Hostはuserinfo、query、fragmentを含むURLを拒否し、呼出者の認証情報を転送せず、URLを通常ログへ出力してはならない。Hostが任意のopaque pathから秘密の有無を完全判定できるとは限らないため、必要に応じて取得元ポリシーを適用してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および全ファイルの検証・永続保持が完了する前は、`confirmed: null`、`observed: {}`、`output: {}`、`observedAt: null` でなければならない。初回の作成（または失敗からの回復 `update`）が成功して確定すると、`confirmed` に `{ generation, spec }`（`confirmed.generation`、`confirmed.spec`）が記録される。

全ファイルの検証および永続保持が完了した後の `observed` は、次の4フィールドのみを持つ閉じたJSON objectでなければならず、未知のフィールドを追加してはならない。

| フィールド | 型・制約 | 意味 |
| --- | --- | --- |
| `manifestSha256` | 小文字16進64桁の文字列 | 検証済みmanifest本文のSHA-256。 |
| `fileCount` | `1..512` の整数 | 保持しているファイル数（`files.length` と一致）。 |
| `totalBytes` | `0..134217728` の整数 | 全ファイルの `byteSize` 合計。 |
| `files` | 順序付き配列（1〜512要素） | manifestと同順の検証済みファイル目録。各要素は `path`（文字列）、`sha256`（小文字16進64桁）、`mediaType`（`"application/sql"`）、`byteSize`（`0..16777216` の整数）の4フィールドのみを持つ。取得URLを含めてはならない。 |

例（非規範）:

```json
{
  "manifestSha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "fileCount": 2,
  "totalBytes": 128,
  "files": [
    {
      "path": "migrations/0001-create.sql",
      "sha256": "1111111111111111111111111111111111111111111111111111111111111111",
      "mediaType": "application/sql",
      "byteSize": 128
    },
    {
      "path": "migrations/0002-noop.sql",
      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "mediaType": "application/sql",
      "byteSize": 0
    }
  ]
}
```

全ファイルのdigest照合、UTF-8/非BOM検証、`path`/`mediaType`/サイズ検証、および永続保持が完了するまで、`observed` を検証済みとして報告してはならない。部分取得一覧を完了済み観測としてはならない。一時的な障害等により照合できない場合は最後に確定した `observed` と `observedAt` を保持しなければならない。`GET {root}/resources/{uid}?refresh=true` は外部URLから再取得せずHostの永続保管領域上の整合性を読み取り、到達不能時は古いキャッシュを返さず `observed`・`output`・`observedAt` を上書きせずに `503 temporarily-unavailable` を返さなければならない。`output` は常に `{}` でなければならない。

管理操作の成功は、Hostが順序付きmigration fileのバイト列を検証・永続保持したことだけを示す。databaseへmigrationが適用されたこと、対象databaseでSQLが有効であること、またはアプリケーションが稼働していることを保証しない。

## 5. 操作と失敗 {#lifecycle}

HostはResourceの `create`、`read`（`?refresh=true` を含む）、`update`、`delete` を実装しなければならない。HTTP受付、RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`）、およびOperation状態遷移は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。`PUT` および `DELETE` は `Idempotency-Key` と `Expected-Generation` を必須とする（欠落・不正形式は `400 invalid-request`、現在世代との不一致は `412 generation-mismatch`）。

- **作成 (`create`):** `spec`、URL構文、およびHostのネットワーク・origin admission policyを検査し、manifestと全ファイルを取得・検証・digest照合する。manifestと厳密に一致したバイト列をHost管理の不変なcontent-addressed永続保持領域へ保存してから成功させなければならない。取得・検証中にSQLを実行してはならず、SQL文の構文や適用可否も検証しない。digestを保持物の識別子に用い、応答不明や再起動後も同じ識別子へ別バイト列を割り当ててはならない。作成成功時は `confirmed`（`confirmed.generation`、`confirmed.spec`）・`observed`・`output`・`observedAt`・`phase: "idle"`・`lastError: null` を原子的に確定し、失敗時は `confirmed: null` のまま `phase: "error"` と `Resource.lastError` を記録する。
- **取得 (`read` / `?refresh=true`):** `GET {root}/resources/{uid}`（`refresh` 省略または `"false"`）はResourceの管理記録、`spec`、および最後に確定した `observed` 状態を返さなければならない。`GET {root}/resources/{uid}?refresh=true` は外部URLから再取得せずHostの永続保管領域上の実状態を変更なしで読み取り、Operationを作成せず、`generation`・`confirmed`・`phase`・Settlement hold・課金使用量を変更してはならない。保管領域が一時到達不能な場合は `observed`・`output`・`observedAt` を上書きせず `503 temporarily-unavailable` を返し、`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）、`refresh` に `"true"` / `"false"` 以外を指定した場合は `400 invalid-request` を返す。取得元から再取得したり、databaseに対するSQL検証や新しい検証Operationを開始したりしてはならない。
- **更新 (`update`) と不変性・置換:** `PUT {root}/resources/{uid}` は `Idempotency-Key` と `Expected-Generation` を必須とする。更新後の `spec.artifact` は、`url` 文字列と `sha256` 文字列がそれぞれ作成時と完全一致しなければならない（JSON objectのキー順は比較に影響しない）。`artifact.url` または `artifact.sha256` を変更する `PUT` は副作用前に `422 invalid-spec` で拒否しなければならない。内容を変更するには置換（新しいUIDで `SQLiteMigrationSet` を作成し、新しい [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) を適用した後、参照のなくなった旧UIDを削除する）を用いる。`FormSupport.update: true`、`phase: "idle"`、`confirmed !== null`、正規化後 `spec` が `confirmed.spec` と一致、`privateInputs` が省略され、`force` が `true` でない場合（かつ拡張変更がなく `Expected-Generation` 等の前提条件を満たす場合）、Hostは安全no-opとして新しい `generation` およびOperationを作らず `204 No Content` を返さなければならない（当該 `Idempotency-Key` の再送も `204` を再生する）。すでに検証・保持済み（`confirmed !== null`、`phase: "idle"`）のResourceについて保管領域の整合性を明示的に再照合したい場合、Clientは `force: true` を指定して `PUT` する。この `update` Operationは新しい `generation`・Operationを作成し、**外部URLから再取得せず**、Hostが保持するcontent-addressed保管領域上のmanifestと全ファイルバイト列が永続存在し整合することを再照合しなければならない（新しい識別子や別バイト列を作ってはならない）。一方、初回 `CREATE` が未確定（`confirmed: null`）または失敗状態（`phase: "error"`）にあるResourceへの同一 `spec` `PUT`（最新 `Expected-Generation` を指定）は安全no-opにならず、同一UID上で取得・検証・永続保持を再実行して収束させる回復操作として扱わなければならない。
- **削除 (`delete`):** `DELETE {root}/resources/{uid}` は `Idempotency-Key` と `Expected-Generation` を必須とし、要求本文を受け付けない。生きた [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) がこのResourceを参照している間は、副作用前に `409 dependency-conflict` で拒否し、何も変更してはならない（§6）。参照がすべて解消された後、このResourceだけが所有する保持物を解放する（既に保持物が存在しないことが権威ある形で確認できれば対象クリーンアップ済みとして削除を成功完了させ、成功時に `name` を解放する）。取得元や他所有者の共有blobを削除してはならず、database、migration ledger、schemaを変更したり、down migrationや補償SQLを実行したりしてはならない。

### 取得セキュリティと永続保管（Custody）

Hostは入力URLだけを根拠に取得権限を得てはならない。バイト列の解決経路は、(1) 呼出者が利用を認可されたHost内の検証済み永続保持物、(2) 公開HTTPSからの取得、(3) Host運用者が事前設定した正確なprivate origin / network allowlistとHost保持認証、のいずれかに限らなければならない。

外部取得を行う場合、Hostは次のすべてを強制しなければならない。

- 選択ポリシーの許可先を確認し、実接続IPを許可範囲内へ固定または照合すること。
- HTTPS hostname検証およびTLS証明書検証を維持すること。
- 許可されないprivate、loopback、link-local、multicast、reserved、およびmetadata-service address（IPv4-mapped IPv6表記を含む）への接続を拒否すること。
- 入力 `spec.artifact.url` および manifest 内 `files[].url` で userinfo、query、fragment を拒否し、呼出者の認証情報を送信せず、Host 保持認証を別 origin へ転送しないこと。
- 公開 HTTPS からの取得（GitHub Releases 等の CDN 配信を含む）において、次の全条件を毎ホップ強制する場合に限り、HTTP `301`・`302`・`303`・`307`・`308` リダイレクトを追従してよい（かつ公開 HTTPS では追従を推奨する）：(a) 最大 5 ホップ以内、(b) すべての遷移先が `https:` スキームかつ userinfo なし（`http:` へのダウングレード禁止）、(c) 毎ホップで DNS 解決・admission policy・TLS 検証・上記禁止 IP 範囲拒否を再実施、(d) 呼出者認証および Host 保持認証をリダイレクト先へ一切転送しない（Host 保持認証を用いる private allowlist origin からの別 origin リダイレクトは拒否）、(e) 遷移先 URL に含まれ得る一時的な CDN クエリ文字列を `spec`・`observed`・通常ログへ露出せず、最終 HTTP `200` 応答本文を厳密な `sha256` と照合すること。条件を満たさないリダイレクトは失敗（`artifact_unavailable`）とすること。
- `Accept-Encoding: identity` 相当を要求し、`identity` 以外の `Content-Encoding` を拒否すること。
- 最終 HTTP `200` 以外を失敗とすること。
- SHA-256計算はHTTP transfer framing除去後、文字デコード前の厳密な応答本文バイト列に対して行うこと。
- 有限のHostタイムアウトを設け、manifest `1 MiB`、各ファイル `16 MiB`、全ファイル合計 `128 MiB` の上限を超過する前に読取りを停止すること。
- 到達不能またはポリシー不適合の取得元を拒否してよいが、別内容で代替してはならない。

本Formはartifact転送endpointやcredential APIを定義しない。

HostはResourceまたは未削除のApplication参照が必要とする限り、検証済みmanifestおよび全migration file（または同等のcontent-addressed永続保持物）を保持し続けなければならず、再起動、応答喪失、および取得元消失後も同じ識別子と検証状態を回復できなければならない。digest一致blobの存在だけで利用を認可してはならず、再利用前に当該Resourceの所有権と認可を確認しなければならない。他所有者が参照する共有blobをGCしてはならない。

### 応答喪失時の回復と並行制御 {#recovery}

このResourceに対して非終端（`status: "pending"`）のOperationが進行中である間、Hostは別の新しい `PUT`、`DELETE`、および `GET ?refresh=true` 要求を副作用前に `409 resource-busy`（`operationId` 付き）で拒否しなければならない（`GET /.well-known/takoform` の `Discovery.limits.replayWindowSeconds` 内の同一 `Idempotency-Key` かつ同一要求による冪等再送を除く）。

応答を失った場合、クライアントは [Takoform v1 Core Protocol の冪等性](https://takoform.com/spec/v1/http#7-idempotency) に従い、`Discovery.limits.replayWindowSeconds` 内で同一要求・同一 `Idempotency-Key` を再送して現在の結果（元のOperation、または安全no-op `PUT` であれば `204`）を取得する。保持期限後は `GET {root}/resources/{uid}` および `GET {root}/operations` / `GET {root}/operations/{id}` で状態を照合しなければならず、タイムアウトから無効果や失敗を推測して別UIDを盲目的に作成してはならない。

Operationの `status` は `"pending" | "succeeded" | "failed"` の3状態であり、boolean の `reconciling` と組み合わせて表現する。不完全な保持や中断により結果が確定できない間、HostはOperationを `status: "pending"` かつ `reconciling: true` かつ `effect: "unknown"` に維持し、同じ識別子へ別バイト列を割り当ててはならない。無効果が確実に確定した場合のみ `effect: "none"`、部分保持や部分解放が残存する場合に `effect: "partial"` を報告しなければならない。終端失敗（`status: "failed"`）により `phase: "error"` となったResourceは `Resource.lastError` を保持し（Operation保持期限経過後も `phase: "error"` の間維持、`phase: "idle"` 遷移時に `null`）、同一UIDの最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` または `DELETE` によって収束・後始末できなければならない。

HTTP受付時の同期拒否は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#10-errors) のRFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後のOperationが終端失敗（`status: "failed"`）となる場合、本Formが返すForm固有の `error.code`（`snake_case`）は次の閉じた集合に限らなければならない。

| `error.code` | 発生条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元Resource（`SQLiteMigrationApplication` 等）が残存していることが確定した場合。 |
| `artifact_unavailable` | ネットワーク障害、タイムアウト、最終 HTTP `200` 以外の応答、許容されない redirect（ホップ上限超過・HTTPS ダウングレード・認証転送・ポリシー違反等）、ポリシー拒否、または取得元到達不能によりmanifestもしくはファイルを取得できない場合。 |
| `artifact_invalid` | digest不一致、不正JSON、重複キー、manifestまたはファイルのUTF-8 BOM・不正UTF-8、未知フィールド、不正 `path`、重複 `path`、`"application/sql"` 以外の `mediaType`、空 `files` 配列、または `identity` 以外の `Content-Encoding`。 |
| `artifact_too_large` | manifestが `1 MiB`、個別ファイルが `16 MiB`、全ファイル合計が `128 MiB`、または `files` 要素数が `512`（あるいはHostの公開上限）を超過した場合。 |
| `backend_unavailable` | Hostの永続保管領域障害または内部基盤障害により、永続保持・再照合を完了できなかった場合。 |
| `cleanup_failed` | 削除または失敗後の後始末において、このResource専用の保持物の解放を完了できなかった場合。 |

## 6. 参照、所有、削除 {#ownership}

このFormは、このResource本体とそれが作成したartifactの永続保持物（および共有content-addressed保管領域におけるこのResource分の所有参照）だけを所有する。`SQLiteMigrationSet` は [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) や [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) を所有しない。

[SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/)（`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`）は、同一Host・同一Principal名前空間（同一Host上の同一Principalが所有・参照可能なResource）においてHost Resource UIDを固定して本Resourceを参照できる。参照自体は取得元URLや別Resourceの保持物を読む権限を与えない。参照先が存在しない・削除済み・読取または参照権限がない場合は `422 reference-not-found`、読取可能でも要求される変更権限が不足する場合は `403 forbidden`、参照先が未確定（`confirmed: null`）または削除中（`phase: "deleting"`）の場合は `409 dependency-conflict` で拒否される（[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http#56-references)）。

ここで「生きたApplication」とは、操作の成功・失敗や実行中であるか否かにかかわらず、Takoform v1 Core Protocol §5.6 の生きた参照集合を通じて本Resourceを参照する未削除の `SQLiteMigrationApplication` Resourceを指す。生きたApplicationがこの `SQLiteMigrationSet` を参照している間、Hostは `DELETE` を副作用前に **`409 dependency-conflict`** で拒否し、何も削除してはならない。参照がすべて解消された後の `DELETE` は、このResource専用の保持物だけを解放し、取得元や他所有者が参照する共有blobを残さなければならない。削除によってmigration ledgerを除去したり、schemaを巻き戻したり、databaseを削除したり、補償SQLを実行したりしてはならない。

### データアクセスと退出猶予（Exit Grace）

本Formは検証済みmanifestおよびSQL migration fileバイト列の永続保管（custody）以外に独立した利用者データを所有しない。Settlement Profile有効Hostの退出猶予期間中（`Resource.settlement.exitDeadline` まで）も、`PUT {root}/resources/{uid}` を要求されることなく、かつ `output` へ秘密情報を露出することなく、`GET {root}/resources/{uid}`（`?refresh=true` による保管目録の確認を含む）、`POST {root}/resources/{uid}/billing`、および無償 `DELETE {root}/resources/{uid}` が引き続き利用可能でなければならない。

## 7. Interface と Binding {#interface}

本Formが必要とする、または提供する実行時InterfaceおよびWorker JavaScript Bindingは存在しない（`FormSupport.interfaces: []`）。Hostのartifact取得能力はHost実装側の責任であり、このResourceがportableな通信権限や実行権限を付与するものではない。利用者は明示的な [SQLiteMigrationApplication 1.0.0](../../SQLiteMigrationApplication/1.0.0/) の管理操作を通じてのみ、保持されたSQLファイルをdatabaseへ適用する。

## 8. 未知フィールド、旧バージョンとの境界、拡張 {#compatibility}

`spec`、`artifact`、manifest、manifest内の各file object、`observed`、および `output` は閉じた形であり、未知のフィールドがあれば拒否しなければならない（無視・保存・転送してはならない）。Takoform v1のResourceおよびOperation共通エンベロープおよび `extensions` は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。`files` 配列の順序はmigration順として意味を持ち、厳密に保持しなければならない。拡張用フィールドは存在しない。

本バージョン（`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`）は、旧バージョン `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.2.0/`、`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.3.0/`、および `https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.4.0/` とは独立したバージョン固定Form URLである。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行ってはならない。

本FormはSQL文を解析しないため、将来の `SQLiteMigrationApplication/1.x` バージョンが保管契約を変えずに本バージョンを参照してよい。一方、構造、サイズ上限、`path` 規則、またはcustodyのライフサイクル意味を変更する場合は新しいForm URLを発行しなければならず、既存のバージョン固定Form URLのバイト列および意味を変更してはならない。本仕様の公開は、いかなるHostまたはProviderによる対応・実装、容量、可用性、または取得元へのアクセス許可も保証しない。
