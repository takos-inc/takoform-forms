---
title: WorkerCronTrigger 1.0.0
description: 5 フィールドの UTC cron スケジュールを ModuleWorker の scheduled handler へ接続する Attachment の規範仕様。
formUrl: https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/
hostApi: takoform.com/v1
---

# WorkerCronTrigger 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、1 つの [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`）の `scheduled` handler へ 5 フィールドの UTC cron スケジュールを結び付ける Attachment を定める。[ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime)（`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/#runtime`）が規定する `scheduled` handler ABI だけを対象とし、独自の実行コードや特定のクラウド基盤設定を含まない。

この Resource の CRUD、認可、世代管理、Problem Details、Operation 状態遷移、および管理操作の冪等再送は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) に従う。特定の Host 実装やスケジューラ基盤を前提としない。

このバージョンの正規 Form URL は `https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/` である。末尾スラッシュを含む完全一致の文字列を識別子とし、URL の正規化、リダイレクト、または別名による置換を行ってはならない。本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。Host は本仕様の全規範要件（厳密な 5 フィールド UTC cron 文法、重複 `(worker, cron)` 禁止、事前 `scheduled` 整合性検証、原子的切替・確実な drain 境界、および回復・所有境界）を実装し適合する場合に限り、`GET {root}/forms` の `FormSupport` にこの Form URL（`form: "https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/"`、`update: true`、`privateInputs: false`、`interfaces: []`）を掲載しなければならない。

本仕様において「〜しなければならない」「〜してはならない」「〜してよい」等の表現は規範要件を表す。「例（非規範）」または「注記（非規範）」と明示した記述および JSON 例は理解を助ける情報提供であり、規範ではない。

## 2. 入力と既定値 {#input}

公開 `spec` は次の 2 フィールドだけを受け付ける閉じた JSON オブジェクトである。Form 由来の既定値はない。

| フィールド | 要件、既定値、範囲 | 作成後の変更 |
| --- | --- | --- |
| `worker` | 必須の `{ "resourceUid": "<uid>" }`。同一 Host・同一 Principal 名前空間の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）Resource を参照する。`resourceUid` は Takoform v1 の `Identifier` でなければならない。既定値なし。 | Attachment UID の存続中不変。変更するには既存 Resource を削除し、新しい Resource を作成しなければならない。 |
| `cron` | 必須の ASCII 文字列。単一 ASCII 空白（`0x20`）で区切られた 5 フィールドからなり、1〜64 文字。詳細文法は §2.1 に従う。既定値なし。 | 変更可能。更新確定後に評価される将来の UTC 一致にだけ適用し、更新確定前に記録済みの一致を取り消さない（§5 参照）。 |

`spec` に未知のフィールド、`null`、配列、プリミティブ値、または不正な参照オブジェクトが含まれる場合、Host は副作用を起こす前に `400 invalid-request`（HTTP / JSON 構文・エンベロープ違反）または `422 invalid-spec`（スキーマ・型・値違反）で拒否しなければならない。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。同一 `spec` の比較（no-op `PUT` 判定を含む）は `worker.resourceUid` および `cron` 文字列の厳密一致で行う。Host が Settlement Profile を有効化して Offering を提供する場合も、それは Takoform v1 Settlement Profile 共通の選択であり `spec` の一部ではない。

例（非規範）:

```json
{
  "worker": {
    "resourceUid": "worker-uid"
  },
  "cron": "*/5 * * * *"
}
```

### 2.1 UTC cron 文法と一致規則 {#cron-grammar}

`spec.cron` は以下の厳密な 5 フィールド UTC 文法をすべて満たさなければならない。違反する式は副作用前に `422 invalid-spec` で拒否しなければならない。

1. **全体構造:** ASCII 文字のみからなり、長さは 1〜64 文字とする。先頭・末尾の空白、タブ、改行、および連続空白を禁止し、5 つのフィールドは**正確に 1 つの ASCII スペース（`0x20`）**で区切らなければならない。タイムゾーン欄はなく、時刻基準は常に UTC である。
2. **5 フィールドの順序と値域:** 順に `<minute> <hour> <day-of-month> <month> <day-of-week>` とする。

| フィールド | 値域（`min..max`） | フィールド幅（許容 `step` 範囲） | 備考 |
| --- | --- | --- | --- |
| `minute`（分） | `0..59` | `60`（`1..60`） | |
| `hour`（時） | `0..23` | `24`（`1..24`） | |
| `day-of-month`（日） | `1..31` | `31`（`1..31`） | |
| `month`（月） | `1..12` | `12`（`1..12`） | 英語月名不可。 |
| `day-of-week`（曜日） | `0..6` | `7`（`1..7`） | `0` が日曜日、`6` が土曜日。**`7` は禁止**。英語曜日名不可。 |

3. **禁止される拡張記法:** 月名・曜日名（`JAN`〜`DEC`、`SUN`〜`SAT`）、マクロ（`@hourly`、`@daily`、`@weekly`、`@monthly`、`@yearly`、`@annually`、`@reboot` 等）、非標準記号（`L`、`W`、`#`、`?`）、および 6 フィールド以上（秒欄・年欄）をすべて禁止する。
4. **フィールド内の要素形式:** 各フィールドはカンマ（`,`）で区切られた 1 つ以上の要素とする。空要素、先頭・末尾のカンマ、重複カンマを禁止する。各要素は次の 5 形式に限る。
   - `*`（そのフィールドの全値 `min..max` に一致）
   - `<int>`（値域内の単一整数）
   - `<low>-<high>`（`min <= low <= high <= max` の連続範囲。`low > high` の逆転範囲を禁止）
   - `*/<step>`（`min` から `step` 刻みで `max` 以下の整数に一致）
   - `<low>-<high>/<step>`（`min <= low <= high <= max` の範囲で `low` から `step` 刻みで `high` 以下の整数に一致）
   裸の整数に対する `/<step>`（例: `5/10`）は禁止する。`step` は `1` 以上かつそのフィールドの幅以下の整数でなければならない。
5. **先頭ゼロの禁止:** `<int>`、`<low>`、`<high>`、および `<step>` のすべての整数表記は、値が `0` の場合（`0` が値域に含まれるフィールドに限る）は `"0"`、それ以外は `[1-9][0-9]*` でなければならない。先頭ゼロを含む表記（例: `00`、`01`、`05`）は `422 invalid-spec` で拒否しなければならない。
6. **重複要素・重複値の禁止:** 同一フィールド内のカンマ区切りリストにおいて、各要素が展開する整数集合の間に重複（空でない積集合）があってはならない。重複要素や値域が重なる指定（例: `1,1`、`1-5,3`、`*,1`、`*/2,4`）はすべて `422 invalid-spec` で拒否しなければならない。
7. **日（`day-of-month`）と曜日（`day-of-week`）の一致規則（Vixie 規則）:**
   - `day-of-month` と `day-of-week` の**双方**が `*` 以外の制限式である場合、ある UTC 暦日は `day-of-month` が一致する**または（OR）** `day-of-week` が一致する場合に発火対象となる。
   - `day-of-month` と `day-of-week` の**いずれか一方または双方**が単一の `*` である場合、ある UTC 暦日は両フィールドがともに一致する場合（AND、すなわち制限された側の条件のみを適用、両方 `*` なら毎日）に発火対象となる。
8. **暦日とタイムゾーン不変性:** 実在しない暦日（例: 2 月 31 日、4 月 31 日）は一致する暦日が存在しないため発火しない（文法自体は妥当であり、翌月等へ繰り越してはならない）。時刻基準は UTC のみであるため夏時間切替による重複や欠落はなく、同一の `cron` 式に対する UTC 一致時刻列はすべての適合 Host 間で同一でなければならない。

### 2.2 実行モデルと配送保証 {#execution}

- **通常運用時の 1 分粒度:** 適合 Host は通常運用中、毎分の UTC 境界でスケジュールを評価しなければならず、通常運用中に通常の 1 分刻みスケジュールティックを意図的にスキップ、間引き、または統合してはならない。
- **障害・重複時の未記録一致:** スケジュール予定時刻に Host が障害・再起動等により利用不能であった場合、または前回実行との重複によりその一致を一度も記録できなかった場合に限り、Host はその未記録一致をスキップし、遅れて補填したり未実行分を蓄積したりしない。
- **記録済み一致の at-least-once 配送:** Host が一度スケジュール一致を永続的に記録した後は、その一致に対する `scheduled` handler を少なくとも 1 回（at-least-once）呼び出す義務を負う。再配信により同じ一致で複数回呼び出され得るため、handler は冪等に実装しなければならない。
- **一致の同一性とイベント形:** `(cron, scheduledTime)` の組が一つの一致を識別し、同じ組を伴う複数回の呼出しは同一一致の再配信である。[ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) に従い、`scheduled(event, env, ctx)` に渡される `event` は一致した分境界の UTC Unix エポックミリ秒 `scheduledTime`（60000 の倍数である有限非負整数）と、一致した 5 フィールド文字列 `cron` を持つ。
- **handler 失敗の扱い:** `scheduled` handler の同期 throw または Promise rejection は失敗した実行として Host 診断情報へ記録し、HTTP 応答へ変換してはならない。handler の失敗だけを理由に同じ一致分の中で自動再試行してはならない。`ctx.waitUntil()` に登録された後続処理の失敗も診断対象であり、既に完了した外部副作用を巻き戻さない。

## 3. 秘密入力 {#private-inputs}

この Form は秘密入力を持たない。Host は `GET {root}/forms` の本 Form URL に対する `FormSupport` において `privateInputs: false` を広告しなければならない（`GET /.well-known/takoform` の `Discovery.privateInputs` の値にかかわらない）。

クライアントは CREATE および PUT 要求から `privateInputs` フィールドを省略しなければならない。要求に `privateInputs` が存在する場合、Host は副作用を起こす前に、HTTP / JSON エンベロープ違反、`privateInputs` がオブジェクト以外の値、または `privateInputs` 内の非文字列メンバー値を `400 invalid-request` で拒否し、文字列マップ（空オブジェクト `{}` を含む）の `privateInputs` の存在を `422 invalid-spec` で拒否しなければならない（[Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs)）。複数の独立したクライアント前提条件違反が同時に存在する場合は、[Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

## 4. 観測状態、出力、利用可能状態 {#observed}

初回の確定観測前における `confirmed` は `null`、`observed` は `{}`、`observedAt` は `null` である。確定観測後の `observed` は、次のフィールドのうち Host が確定・算出できた項目だけを含む閉じたオブジェクトでなければならない。

| フィールド | 要件・型 | 意味 |
| --- | --- | --- |
| `cron` | `string` | Host が有効な登録として確認した 5 フィールドの cron 式。 |
| `timezone` | `"UTC"` | タイムゾーン。常に固定文字列 `"UTC"`。 |
| `scheduleReady` | `boolean` | 有効なスケジュールの登録が確認されているか。`false` は確認済みの未準備または不在だけを表す。 |
| `nextMatchAt` | 任意、`string` | 次回の UTC 一致時刻を表す RFC 3339 文字列。厳密に秒が `00` の `YYYY-MM-DDTHH:MM:00Z` 形式（大文字 `T` と `Z`、小数秒・数値オフセット不可）でなければならない。 |

`nextMatchAt` は、次のいずれかに該当する場合に**必ず省略しなければならない**。

1. `scheduleReady` が `false` または未確認である場合。
2. 式が実在するどの暦日にも一致しない場合（例: `0 0 31 2 *`）。
3. Host の有界先読みウィンドウ内に一致が存在しない場合。適合 Host の先読みウィンドウは、うるう日（2 月 29 日）を確実に網羅するため**少なくとも 4 年以上**でなければならない。

未確認または算出不能な項目は省略し、一時的な障害やタイムアウトを `scheduleReady: false` として捏造してはならない。`observedAt` および `confirmed`（未確定時は `null`、確定後は `confirmed.generation`・`confirmed.spec`）は Takoform v1 共通の確認時点と確認済み構成を表す。

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host はスケジューラ状態を変更せず、管理 Operation を作らず、`generation`・`confirmed`・`phase` を変えずにライブ状態を照会して `observed` と `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。スケジュール登録が実行先で権威ある形で不在と確認された場合は HTTP `404` ではなく `200` で `scheduleReady: false`（`nextMatchAt` 省略）を含む `observed` を返さなければならない。

例（非規範）:

```json
{
  "cron": "*/5 * * * *",
  "timezone": "UTC",
  "scheduleReady": true,
  "nextMatchAt": "2026-10-05T12:05:00Z"
}
```

この Form の `output` は常に `{}` である。`phase: "idle"`、Operation の成功、`scheduleReady: true`、または `nextMatchAt` の存在は、将来の Host 稼働、handler 実行成功、外部サービスの健全性、またはアプリケーションの利用可能状態のいずれも保証しない。発火した一致の実行可否は参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) が `active: true` かつ `ready: true` であることに依存し、`ModuleWorker` 自体へ追加の `PUT` が実行されたことには依存しない。

## 5. 操作とライフサイクル {#lifecycle}

- **複数 Trigger と重複 `(worker, cron)` の禁止:** 1 つの `ModuleWorker` は複数の `WorkerCronTrigger` Resource を接続してよい。ただし、同一の `ModuleWorker` を参照する削除未完了の `WorkerCronTrigger`（`pending`、`idle`、`error`、`deleting` のすべての生存（live）フェーズ、および受理済み未完了の CREATE / UPDATE Operation を含む。ただし初回 CREATE および後続の回復 PUT があればそのすべてが `effect: "none"` で終端失敗し、`confirmed === null`、非終端 Operation なし、かつスケジュール登録・一致記録・custody が一切生じていないことが証明済みの未成立 `error` Resource を除く）の間で、同一の `cron` 式を重複して登録してはならない。既存の未削除 Trigger と同一の `(worker, cron)` となる CREATE または UPDATE は、`(cron, scheduledTime)` の一致同一性を保つため副作用前に `409 dependency-conflict` で拒否しなければならない。上記例外に該当する未成立 `error` Resource へ後から `PUT` で再収束する場合は、副作用前に重複 `(worker, cron)` および有効 Deployment 整合性を改めて検証しなければならない。
- **CREATE（作成）:** `POST {root}/resources` は `Idempotency-Key` を必須とする。Takoform v1 の認可および入力検証に加え、Host は副作用を起こす前に次をすべて検証しなければならない（複数の独立したクライアント前提条件違反が同時に存在する場合は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従う）。
  1. `spec.worker.resourceUid` が同一 Host・同一 Principal 名前空間の生存中かつ確認済み（`confirmed !== null`、`phase !== "deleting"`）の [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/)（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）を指し、呼出主体が読取り・参照および接続（対象への変更）権限を持つこと（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・削除済み・参照不能な参照先は `422 reference-not-found`、参照可能だが必要な接続・変更権限を欠く場合は `403 forbidden`、Form URL 不一致は `422 invalid-spec`、参照先が `confirmed: null` または `deleting` の場合は `409 dependency-conflict` で拒否する。
  2. §2.1 に従う `spec.cron` の厳密文法と値域・非重複条件。
  3. 上記例外に該当する未成立・無効果の `error` Resource を除き、同一 `ModuleWorker` 上で同じ `cron` 式を持つ他の未削除 `WorkerCronTrigger` が存在しないこと（重複時は `409 dependency-conflict`）。
  4. **事前の `scheduled` handler 整合性検証:** 参照先 `ModuleWorker` に有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`、または受理済み `spec.worker` の Form URL を明示的対象とする将来の `WorkerDeployment` Form URL）が存在し、その全 weighted [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（およびその Deployment が対応するバージョン）が `scheduled` handler を宣言かつ export していること。有効な Deployment が存在しない場合、または `scheduled` を欠く weighted Version が含まれる場合は、副作用前に `409 dependency-conflict` で拒否しなければならず、非同期失敗する孤児 UID を暗黙に作成してはならない。対象 Deployment が非終端の更新・削除 Operation を進行中の場合は、副作用前に `409 resource-busy` で拒否しなければならない。
- **READ（取得）:** `GET {root}/resources/{uid}` は Attachment の管理記録、`spec`、および最後に確定した `observed` を返す（`?refresh=true` 指定時は §4 に従う）。`GET` は cron 発火、handler 実行、またはスケジュール変更を起こしてはならない。管理記録が存在する間、スケジューラ側の一時的な不在や障害を `404` に置き換えてはならない。
- **UPDATE（更新）:** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` の全体置換を行う。`worker.resourceUid` の変更は副作用前に `422 invalid-spec` で拒否しなければならない。新しい `cron` 式について §2.1 の文法検証、同一 `ModuleWorker` 上の他 Trigger との重複 `(worker, cron)` 検証（`409 dependency-conflict`）、および有効 `WorkerDeployment` の `scheduled` 整合性検証を行う。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true`:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、正規化後の `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作成せず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・ドリフト修復を行う場合は `force: true` を指定する（また `phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。
  - **原子的切替境界:** UPDATE の確定前に記録済みの一致は、旧 `cron` 式の下で完了する（`ScheduledEvent.cron` にはその旧 `cron` 式が入る）。UPDATE の確定後に評価されるすべてのスケジュール時刻は、**新しい `cron` 式だけ**を用いて評価・記録されなければならない。同一の新規評価分に対して旧式と新式が同時に有効化されてはならない。
- **DELETE（削除）:** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、このスケジュール Attachment だけを解除する。参照先 `ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、および他の Attachment を削除・変更してはならない。実行先でスケジュール登録が既に不在であると権威ある形で確認できた場合は削除を完了とし、削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。
  - **確実な停止・drain 境界:** DELETE を開始した時点で、Host はこの Trigger に対する新たな一致の記録を直ちに停止し、既に記録済みで未配信の一致を決定的に取消しまたは drain しなければならない。Host は、この Trigger に関して新たな `scheduled` handler 呼出しが開始され得ず、かつ開始済みの呼出しについても安全な終了・退役（ランタイムによる物理的終了確認、または単調 epoch／fencing token が全 Binding・外部副作用 capability で同期的に強制遮断され有界実行リース満了もしくは権威ある失効が確認された強制フェンス付きリース境界）を確認するまで、DELETE Operation を `succeeded` にしてはならない。解除前後の一致境界と退役状態は永続化し、再起動後に同一一致を新しい別実行として二重登録したり確定済み実行記録を喪失したりしてはならない。既に完了した過去実行の外部副作用は取り消さない。

**Deployment 変更・削除との結合:** 削除未完了の `WorkerCronTrigger`（ただし上記「複数 Trigger と重複 `(worker, cron)` の禁止」の未成立・無効果の `error` フェーズ例外に該当する Resource を除く）が存在する間、参照先 `ModuleWorker` の有効な [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/)（および受理済み `spec.worker` の Form URL を明示的対象とする将来の有効な `WorkerDeployment` Form URL）を `scheduled` handler を欠く weighted Version 構成へ更新する要求、および当該有効 `WorkerDeployment` 自体を削除する要求は、いずれも副作用前に `409 dependency-conflict` で拒否しなければならない。

## 6. 応答喪失時の回復、並行制御、エラーコード {#recovery}

この Resource に対して非終端（`status: "pending"`）の Operation が進行中である間、同一 Resource への別の新しい `PUT` または `DELETE` 要求（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない（同一認証主体・同一経路・同一本文・同一 `Expected-Generation`・同一 `Idempotency-Key` による冪等再送を除く）。

CREATE / PUT / DELETE の応答を失った場合、クライアントは [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従い、`GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` の範囲内で同一の認証主体、HTTP 経路、要求本文、`Expected-Generation`（必須ルートの場合）、および `Idempotency-Key` を再送して元の結果（Operation または no-op `PUT` の `204`）を取得する。保持期間を過ぎた場合は、`GET` で Resource と Operation の状態を確認してから次の操作を判断しなければならない。タイムアウトや接続断だけを理由に成功・失敗・無効果を推定してはならず、別の名前や別 UID で同じスケジュールの Trigger を盲目的に作り直してはならない。

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、スケジュール登録記録、各一致の安定した識別、および起動記録を永続化しなければならない。クラッシュや再起動後も、既に記録された未配信一致を少なくとも 1 回届ける義務（DELETE により明示的に取消し・退役された場合を除く）を維持する。Host は handler 実行の結果が不明な状態で無効果と断定してはならず、再起動後の重複実行を許容して at-least-once 特性を維持する。アプリケーションの exactly-once 実行は保証しない。

管理 Operation（CREATE / UPDATE / DELETE）の `status` は `"pending" | "succeeded" | "failed"` の 3 状態と真偽値 `reconciling` で表す。結果が応答喪失や再起動により不明な場合、Host は Operation を `status: "pending"`・`reconciling: true`・`effect: "unknown"` に保ち（部分的な反映や解除の進行が確定している間は `status: "pending"`・`reconciling: false`・`effect: "partial"`）、所有記録と実状態を照合し続けなければならない。タイムアウトや再起動だけを理由に `effect: "none"` と断定してはならず、`status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。副作用が無いことを証明できた場合にのみ `effect: "none"`、部分状態が残る場合に `effect: "partial"` を報告する。`phase: "error"` の間、失敗要約は Operation 保持期限経過後も `Resource.lastError` に保持される（`phase: "idle"` 遷移時に `null`）。既知の部分適用・孤児スケジュールは利用者に隠さず、同一 UID に対する最新 `generation` を `Expected-Generation` に指定した明示的な `PUT`（収束）または `DELETE`（後始末）で回復できなければならない。

受理前の拒否は Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、本 Form が用いる Form 定義 `error.code` は以下の閉じた集合に限る（加えて Takoform v1 Core の一般失敗コード `execution_failed` を使用してよい）。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合時に、参照先 `ModuleWorker`、有効な `WorkerDeployment`、または同一 Worker 上の重複 `(worker, cron)` に関する依存・排他競合が確定した。 |
| `handler_mismatch` | 有効な `WorkerDeployment` の weighted `WorkerVersion` のいずれかが `scheduled` handler を宣言または export していないことが確定した。 |
| `retirement_failed` | 削除時に新規一致停止、未配信一致の drain、または進行中 `scheduled` 呼出しの終了・退役を確認できなかった。 |
| `backend_unavailable` | 基盤障害または恒常的な接続不能により、スケジュール登録、切替、照合、または解除を完了できなかった。 |
| `cleanup_failed` | 削除または失敗時の後始末において、残存するスケジュール登録・管理状態の解除を完了できなかった。 |

## 7. 所有、参照、削除の範囲 {#ownership}

この Resource が所有するのは、1 つの cron スケジュール Attachment とそのスケジュール登録・一致追跡状態だけである。

`spec.worker` は `{ "resourceUid": "<uid>" }` の閉じた参照オブジェクトであり、同一 Host・同一 Principal 名前空間に存在し Form URL が `https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`（または `ModuleWorker/1.0.0/` の対象契約に対する後方互換な追加的後継であることを自身の規範仕様で明示宣言した将来の `1.x` `ModuleWorker` Form URL であって、Host が双方の正規 Form URL を明示的に実装するもの）と完全一致する Resource だけを指す（受理時は exact Form URL を封入・固定し、暗黙昇格しない）。名前、`apiVersion`、`kind` 等による曖昧な再解決を行ってはならない。参照の存在自体は Host 管理操作や実行時の認可を付与しない。

削除は当該スケジュール Attachment の解除だけに及び、`ModuleWorker`、`WorkerDeployment`、`WorkerVersion`、他の Attachment、および過去の handler 実行が生んだ外部効果を連鎖削除・取消ししてはならない。逆に、削除未完了の `WorkerCronTrigger` が存在する間、参照先 `ModuleWorker` の削除は副作用前に `409 dependency-conflict` で拒否されなければならず、有効 `WorkerDeployment` の削除も第 5 節の未成立・無効果の `error` フェーズ例外を除き `409 dependency-conflict` で拒否されなければならない。

### データアクセスと離脱猶予（Exit Grace）

本 Form は独立した利用者データを所有しない（スケジュール設定と一致追跡状態のみを所有する）。Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に Host が `Resource.settlement.paused: true` とする場合、新規スケジュール一致の記録および `scheduled` handler への配送のみを一時停止してよい。この一時停止は参照先の `ModuleWorker` や `WorkerDeployment` を削除せず、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を妨げてはならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。課金が再有効化されると `paused: false` へ復帰し、将来の UTC 分境界に対する通常評価を再開する（一時停止中に経過した未記録一致は補填しない）。

## 8. Interface、Binding、未知のフィールド {#interface}

この Form 独自の JavaScript Interface または Binding はない。発火時のイベント形および `scheduled(event, env, ctx)` の戻り値・`ctx.waitUntil()` 契約は [ModuleWorker 1.0.0 §runtime](../../ModuleWorker/1.0.0/#runtime) に従う。

`spec`、Worker 参照オブジェクト（唯一の許容キーは `resourceUid`）、`observed`、および `output` はすべて閉じたスキーマである。未知のフィールドは拒否しなければならず、無視・保存・転送してはならない。

## 9. 旧バージョンとの境界および非保証 {#compatibility}

`https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/` はバージョン固定の独立した規範仕様であり、旧バージョン `https://edge.forms.takoform.com/forms/WorkerCronTrigger/0.3.0/` のバイト列や意味を変更しない。旧バージョン Resource の本バージョンへの自動移行、読み替え、または旧バージョン `ModuleWorker` 参照の暗黙受入れを行ってはならない。将来の入力、cron 文法、`observed`、または動作意味の変更には新しい Form URL を発行する。

本文書の存在・公開は、いかなる Host または Provider の対応、稼働、容量、SLA、exactly-once 実行、または handler 実行の成功も保証しない。
