---
title: Container 1.0.0
description: digest固定OCI imageによるprivate HTTPサービス、秘密入力、外向き通信境界、およびWorker Container Binding
formUrl: https://edge.forms.takoform.com/forms/Container/1.0.0/
hostApi: takoform.com/v1
---

# Container 1.0.0

## 1. 目的、範囲、適合性 {#conformance}

この Form は、digest で固定された `linux/amd64` OCI image によって提供される、一つの論理的な private HTTP サービスを管理する。この Resource の UID は論理サービスの管理同一性であり、個別の実行プロセス ID、コンテナランタイム ID、または基盤内部の実行オブジェクト ID ではない。本仕様は、[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http) の管理契約に加えて、データ面契約 **`container.http`**（第 4 節）および Worker Binding **`module-worker.container`**（第 5 節）をこの正規 Form URL `https://edge.forms.takoform.com/forms/Container/1.0.0/` のバージョン固定本文として直接定義する。`container.http` は本 Form が直接所有するランタイム Binding 契約名であり、`FormSupport.interfaces` に掲載する独立した `ExactUrl` ではない（したがって `FormSupport.interfaces` は `[]` である）。本仕様は未凍結の候補仕様（Draft candidate）であり、MIT License（`LICENSE`）のもとで提供される。

本仕様において、「〜しなければならない」「〜してはならない」「〜してよい」は規範要件（normative requirement）を表す。「例（非規範）」および「注記（非規範）」と明示した箇所は理解を補助するための非規範情報（informative）であり、適合要件を追加または変更しない。

### 1.1 適合要件と基盤中立性

Host が `GET {root}/forms` の `FormSupport` に本 Form URL（`form: "https://edge.forms.takoform.com/forms/Container/1.0.0/"`、`update: true`、`privateInputs: true` または `false`、`interfaces: []`）を掲載するには、使用する実行基盤の種類にかかわらず、次のすべてを満たさなければならない。

1. 裸のホストプロセスを OCI image として扱わず、`linux/amd64` OCI image の digest・構成・レイヤ検証を行うこと。
2. 厳格なテナント隔離、所有ネットワークおよび所有プロセス管理、ならびに [第 9 節](#egress) に定める `outboundInternet: false` と `outboundInternet: true` の**双方**の完全な強制境界を実装すること。
3. 本仕様に定める health probe、原子的切替、`30,000 ms` drain、プロセスおよびソケットの物理退役、双方向 streaming・backpressure・取消・早期応答時の upload 取消、無 retry、および Takoform v1 の CRUD・復旧・照合・離脱猶予のすべてを満たすこと。
4. 実行基盤に固有の image カタログ上限、実行スロット上限、または配置制約が存在する場合、Host は staging、現在および旧 serving、drain、および復旧に必要なスロットを含めて Offering または容量 admission として公開し、上限超過時は外部副作用を起こす前に拒否しなければならない。image を基盤内のレジストリやキャッシュへ事前コピーする実装であっても、元の manifest および layer の digest を検証・保持しなければならず、image マッピングの更新だけを根拠に稼働インスタンスが新 image へ切り替わったと判定してはならない。基盤固有のスケジューリング方針、内部オブジェクト名前空間、または Host アカウントの認証情報をアプリケーションへ渡してはならない。

適合性は、仕様の構文検査だけでなく、実バックエンド上で次の挙動を実証して確認する: 正常な CREATE、失敗した PUT での旧 serving 保持、正常な切替、30 秒 drain とソケット・プロセス物理退役、lost ACK と実 Host プロセス再起動後の照合、同一 UID 上の forward repair、参照中 DELETE の拒否、テナント認可および実行中認可取消、streaming・backpressure・取消、応答完了時の upload 取消、head 前後エラー境界、framing 検証、無 retry、秘密の配送・置換・保持喪失・非公開、image index の選択と永続保持、選択 image bytes 上限、ならびに全プロトコルでの `outboundInternet` `false` / `true` 強制境界。ローカル fixture や仕様公開だけを Host 対応の証拠としてはならない。本文書の存在・公開は、特定の Host または Provider の対応・稼働・公開を主張しない。

注記（非規範）: 本仕様は特定の実行基盤に依存しない。マルチテナントのマネージド実行基盤であっても、自己ホスト型の OCI コンテナランタイムであっても、同一の `spec`、UID、および Worker Binding 契約を実装できる。基盤ごとに異なる image カタログ上限や同時実行スロット上限は、Form 仕様の入力フィールドを増やさず、Host の Offering および容量 admission によって表現する。

## 2. 入力とOCI image検証 {#input}

公開 `spec` は下表のキーだけを持つ閉じた JSON オブジェクトでなければならない。未知のキー、`null`、暗黙の型変換、および不正な Unicode 文字列は、副作用前に `400 invalid-request` または `422 invalid-spec` で拒否しなければならない。クライアントは要求 JSON オブジェクト内に重複キーを送ってはならない。Host は認証後に UTF-8 JSON 本文を一度だけ解析し、重複キーを `400 invalid-request` で拒否してよいか、あるいは最後にデコードされた値を採用してよく、検証・認可・実行・冪等比較のすべてがその単一の解析済みオブジェクトを消費しなければならない（[Takoform v1 Core Protocol §1.3](https://takoform.com/spec/v1/http#13-json-and-framing)）。UTF-8 バイト長と明記する場合を除き、文字列長は Unicode スカラー値数で数える。

| フィールド | 必須・既定 | 意味と上限 |
| --- | --- | --- |
| `image` | 必須 | 明示的な registry と repository に `@sha256:` と 64 桁の小文字 16 進 digest を付けた OCI image 参照。最大 512 文字。スキーム、userinfo、query、fragment、および tag のみの参照を拒否する。任意 tag は `@sha256:` より前にのみ置ける。 |
| `httpPort` | 必須 | image 内の HTTP リスナーポート。整数 `1..65535`。公開ポートの割当ではない。 |
| `healthPath` | 必須 | readiness GET probe の絶対パス。`1..2048` 文字。`/` または空でない segment 列。 |
| `workloadRevision` | 必須 | 利用者が宣言する実行構成の revision。`^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`。Host UID や generation の代わりにはならない。 |
| `environment` | 任意（既定 `{}`） | 非秘密の文字列マップ。最大 64 キー。キーは `^[A-Za-z_][A-Za-z0-9_]{0,63}$`、各値は 4,096 文字以下かつ NUL（`U+0000`）不可。`CLOUDFLARE_` または `TAKOFORM_` で始まる名前は予約済みとし、全バックエンドで拒否する。 |
| `requiredSensitiveVars` | 任意（既定 `[]`） | 秘密変数の**名前のみ**を宣言する配列。最大 64 件。名前文法は `^[A-Z][A-Z0-9_]{0,63}$`。重複、`environment` との衝突、および `CLOUDFLARE_`・`TAKOFORM_` で始まる名前を拒否する。順序に意味はなく集合として扱う。値は [第 3 節](#private-inputs) の `privateInputs` で渡す。 |
| `outboundInternet` | 任意（既定 `false`） | `true` を明示した場合のみ、実行プロセスが公開インターネットへ接続を開始することを許可する。[第 9 節](#egress) の Host 強制境界に従い、課金・容量・全宛先への到達性は保証しない。 |

### 2.1 `image` と `healthPath` の厳密構文

- **registry 構文:** `image` の registry 部は、**ドット区切りで 2 ラベル以上を持つ小文字の DNS ホスト名**（各ラベルは 1〜63 文字の小文字英数字 `[a-z0-9]` で始まり終わり、内部にハイフン `-` を許す）またはリテラル `localhost` とし、末尾に任意の `:port`（`1..65535` の 10 進整数、先頭ゼロ不可）を付けてよい。`localhost` 以外の単一ラベルホスト名は拒否しなければならない。
- **repository および任意 tag 構文:** repository は `/` で区切られた 1 つ以上の空でない segment 列とし、各 segment は `^[a-z0-9]+(?:[._-][a-z0-9]+)*$` に一致しなければならない。任意 tag を付ける場合は `^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$` に一致し、`@sha256:` の直前に置かなければならない。
- **`healthPath` 構文:** `/` または先頭 `/` に続く空でない raw segment 列とする。各 raw segment は `[A-Za-z0-9._~!$&'()*+,;=:@-]` または `%HH` の列とし、query（`?`）、fragment（`#`）、backslash（`\`）、制御文字（`U+0000..U+001F` および `U+007F`）、および空 segment を拒否する。percent-escape は有効な UTF-8 であり、1 回 decode した segment に `/`、backslash、制御文字、`.`、または `..` を含めてはならない。非 ASCII 文字は UTF-8 を percent-encode しなければならない。

### 2.2 OCI / Docker マニフェストおよびインデックスの選択と固定

`image` の digest が指す文書は、次の閉じた 4 種類の `mediaType` のいずれかでなければならず、それ以外の `mediaType` は拒否しなければならない。

- 単一 image manifest:
  1. `application/vnd.oci.image.manifest.v1+json`
  2. `application/vnd.docker.distribution.manifest.v2+json`
- image index / manifest list:
  3. `application/vnd.oci.image.index.v1+json`
  4. `application/vnd.docker.distribution.manifest.list.v2+json`

image index または manifest list を指す場合、Host は `manifests` 配列から `platform.os` が `"linux"` かつ `platform.architecture` が `"amd64"` である descriptor を選択しなければならない。`platform.variant` は選択条件に用いてはならず、一致する descriptor が**ちょうど 1 件**でない場合（0 件または 2 件以上）は拒否しなければならない。複数の `amd64` variant を含む image を利用する場合は、実行したい単一 manifest の digest を直接指定する。選択された descriptor の `mediaType` が上記 2 種類の単一 image manifest のいずれでもない場合（入れ子の index 等）も拒否しなければならない。他プラットフォームおよび `unknown/unknown` の attestation descriptor は選択対象にしない。

最終的なプラットフォーム検証は、直接指定または index から選択した単一 manifest の config 文書内の `os` と `architecture` で行い、それぞれ `"linux"` と `"amd64"` でなければ拒否しなければならない。

index 内の**すべての descriptor**（選択されないものを含む）および実行 manifest の config・layers の descriptor digest は、正規の小文字 `sha256:` + 64 桁小文字 16 進文字列のみを受け付け、表記を正規化してはならない。他のアルゴリズムの digest を 1 つでも含む index は拒否しなければならない。index 文書および manifest 文書の最大長はそれぞれ `4,194,304` バイト（4 MiB）とする。取得した各文書および blob の実際のバイト列は digest と完全一致し、blob のバイト長は descriptor の `size` と完全一致しなければならない。

`spec.image` に書かれた digest を **source digest**、実際に実行する単一 manifest の digest を **executable digest** と呼ぶ（単一 manifest の直接指定時は両者が等しい）。Host は generation の外部効果を起こす前に、source digest から解決した executable digest をその generation の永続記録へ保存しなければならず、replay、再起動、drain、または復旧の際に選び直してはならない。source index、実行 manifest、config、および layers は、その generation の物理退役を確認するまで保持しなければならない。

実行 manifest の config と layers の descriptor `size` の合計（**選択 image bytes**）が Host の公開上限を超える場合、Host は layers を転送する前に拒否しなければならない（index・manifest 文書、他プラットフォーム、および attestation のサイズは加算しない）。上限は Host が Offering 等で公開する。レジストリ認可、manifest/layer 検証、および保持は Host の責任であり、URL や digest を知っているだけで取得権限を得ない。レジストリ認証情報は Host が所有し、`spec` や `privateInputs` では受け取らない。公開 OCI レジストリからの取得は [Authoring Contracts §2.6](https://takoform.com/spec/v1/authoring#26-interfaces-and-references) に従い、userinfo のない `https` のみを用い、接続時およびすべてのリダイレクト先で DNS 解決後の実効 IP アドレスを検証して loopback・link-local・private・shared・multicast・実行基盤内部アドレスへの SSRF を遮断し、環境由来の Principal または Operator 認証情報を転送してはならない。これらの image 検証は取得後に確定するため、受理前の拒否ではなく受理後の Operation 失敗（[第 7 節](#lifecycle)）として報告する。

### 2.3 正規化 `spec` 比較と冪等再送比較の区別

同一 `spec` の比較（[第 7 節](#lifecycle) の安全な no-op `PUT` 判定を含む）では、省略可能な既定値（`environment: {}`、`requiredSensitiveVars: []`、`outboundInternet: false`）を展開し、JSON オブジェクトのキー順と `requiredSensitiveVars` の配列順を無視する。秘密値は `spec` 比較に含めない（なお `privateInputs` を明示的に含む `PUT` は no-op `204` の対象外とする）。文字列は Unicode 正規化を行わず同じスカラー列で比較する。`workloadRevision` も比較対象であり、同一の `workloadRevision` でも他フィールドが変われば変更である。

Form の正規化比較は Takoform v1 の `Idempotency-Key` 冪等再送比較とは別である。同一の `Idempotency-Key` で `requiredSensitiveVars` の順序や省略・明示の有無だけを変えた要求は別の要求（`409 idempotency-conflict`）として拒否しなければならない。

例（非規範）: `spec` の例（image や revision は説明用であり、実在や Host 対応を示さない）:

```json
{
  "image": "registry.example.invalid/app/service@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "httpPort": 8080,
  "healthPath": "/health",
  "workloadRevision": "revision-1",
  "environment": { "APP_MODE": "production" },
  "outboundInternet": false,
  "requiredSensitiveVars": ["API_TOKEN"]
}
```

`environment` は公開 `spec` として保存・readback されるため秘密値を置いてはならない。値から秘密を自動検出する契約はない。

## 3. 秘密入力 {#private-inputs}

秘密値は Takoform v1 の [`privateInputs`](https://takoform.com/spec/v1/http#8-private-inputs) で渡す。名前は `requiredSensitiveVars` が宣言する。各秘密値は `1..16,384` Unicode スカラー値の有効な UTF-8 文字列であり、NUL（`U+0000`）を含んではならない。要求内の全秘密値を通じた UTF-8 バイト長の合計は `65,536` バイト以下でなければならない。

### 3.1 検証規則と能力要件

Host は副作用前に [Takoform v1 Core Protocol §8](https://takoform.com/spec/v1/http#8-private-inputs) および [§10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い `privateInputs` を検証しなければならない。

- **構文・エンベロープ・値型検証（`400 invalid-request`）:** 不正な JSON、HTTP エンベロープ違反、`privateInputs` 自体が JSON オブジェクトでない値（`null`、配列、プリミティブ等）、および **`privateInputs` 内の非文字列メンバー値**は `400 invalid-request` で拒否する。
- **能力検証（`422 invalid-spec`）:** `privateInputs` フィールドが要求に存在する（空オブジェクト `{}` を含む）場合、または `requiredSensitiveVars` が非空である場合、`GET /.well-known/takoform` の `Discovery.privateInputs` と `GET {root}/forms` の本 Form URL に対する `FormSupport.privateInputs` の**双方**が `true` でなければ `422 invalid-spec` で拒否する。一方、`requiredSensitiveVars` が空（`[]`）かつ `privateInputs` が**省略**されている場合、`privateInputs: false` を広告する Host でも成功しなければならない。
- **文字列制約・名前集合検証（`422 invalid-spec`）:** 空文字列、NUL（`U+0000`）を含む値、`16,384` Unicode スカラー値を超える値、全値の合計 UTF-8 バイト長が `65,536` バイトを超える入力、および下表の基準秘密マップとの過不足・未知キー・部分マップ違反は `422 invalid-spec` で拒否する。
- 複数の独立したクライアント前提条件違反が同時に存在する場合（例: `privateInputs` 内の非文字列値と不正な `spec`、または古い `Expected-Generation` と不正な `privateInputs`）、Host は [Takoform v1 Core Protocol §10.2](https://takoform.com/spec/v1/http#102-order-of-evaluation) に従い非公開対象を漏洩しない範囲で該当するいずれかの `4xx` Problem を返してよい。

[Takoform v1 Core Protocol §5.4](https://takoform.com/spec/v1/http#54-update)・[§8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、**基準秘密マップ**とは、`confirmed !== null` の間は最新の成功済み CREATE または PUT（`confirmed.generation`）で確定コミットされた名前と値の組を指し、`confirmed === null` の間は最新の受理済み未確定 CREATE または PUT がステージした名前と値の組を指す。`PUT` で `privateInputs` を送信した場合、その全値置換（`{}` は全秘密のクリア）は Operation が `succeeded` で確定した時点で初めて確定コミットされるため、health 失敗等で失敗した `PUT` が確定済み秘密マップを破壊してはならない。失敗した `DELETE` も確定済み秘密マップを変更しない。

| 要求 | `requiredSensitiveVars` | `privateInputs` | 結果 |
| --- | --- | --- | --- |
| CREATE | 任意（空を含む） | オブジェクト以外、または非文字列メンバー値を含む | `400 invalid-request` |
| CREATE | 任意（空を含む） | 文字列値だが空・NUL・上限超過 | `422 invalid-spec` |
| CREATE | 空（`[]`） | 省略 | 秘密なし（`privateInputs: false` の Host でも成功） |
| CREATE | 空（`[]`） | `{}` | 秘密なし（`Discovery.privateInputs` と `FormSupport.privateInputs` の双方が `true` の場合のみ成功。そうでなければ `422 invalid-spec`） |
| CREATE | 空（`[]`） | 文字列のみの非空マップ（余分なキー） | `422 invalid-spec`（能力不在・未知キーのいずれでも `422 invalid-spec`） |
| CREATE | 非空 | 宣言名集合と完全一致する形式妥当な全値 | その全値を新 generation 用にステージし、Operation 成功時に確定コミット（双方 `privateInputs: true` 必須。そうでなければ `422 invalid-spec`） |
| CREATE | 非空 | 省略、または宣言名集合と過不足・不一致 | `422 invalid-spec` |
| PUT | 任意（空を含む） | オブジェクト以外、または非文字列メンバー値を含む | `400 invalid-request` |
| PUT | 任意（空を含む） | 文字列値だが空・NUL・上限超過 | `422 invalid-spec` |
| PUT | 基準秘密マップの名前集合と一致 | 省略 | 基準秘密マップの全値を新 generation へ引き継ぐ（空集合なら `privateInputs: false` の Host でも成功、非空集合なら双方 `privateInputs: true` 必須。そうでなければ `422 invalid-spec`） |
| PUT | 基準秘密マップの名前集合の真部分集合 | 省略 | 残す名前の値を新 generation へ引き継ぎ、外した名前の値を渡さない（残す名前が非空なら双方 `privateInputs: true` 必須。そうでなければ `422 invalid-spec`） |
| PUT | 基準秘密マップにない名前を 1 つでも追加 | 省略 | `422 invalid-spec` |
| PUT | 任意（空を含む） | 新しい名前集合と完全一致する形式妥当な全値 | 全値置換をステージし Operation 成功時に確定コミット（rotation。`{}` を含め双方 `privateInputs: true` 必須。そうでなければ `422 invalid-spec`） |
| PUT | 任意（空を含む） | 新しい名前集合と不足・余分・不一致 | `422 invalid-spec` |

部分マップをマージとして扱ってはならず、名前単位の部分更新はない。省略は保持・部分集合引継ぎであり、秘密の削除は `requiredSensitiveVars` から名前を外して表す。マップを送った PUT は、値が以前と同一であっても全値置換（no-op `204` の対象外）として扱う。値が以前と同じかを Host が内部判定しても、Resource・Operation・応答の差異として表してはならない。

### 3.2 注入範囲、世代保持、および喪失時の扱い

秘密値は宣言名のまま、その generation のネイティブプロセス起動環境変数にのみ注入する。health probe、Binding 要求、Resource、Operation、`observed`、`output`、診断情報、および通常ログへ秘密値や値由来の比較材料を出力してはならない。[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) 側の秘密値や `vars` を対象 Container へ渡してはならない。

秘密値は generation に属する。値を置換または削除する PUT では、新しい値で起動した新 generation が health 確認を通過した後にのみルートを切り替え、Operation 成功時に確定秘密マップをコミットする。失敗時は旧 serving とその確定済み秘密マップを保ち、失敗した desired generation を実現済みにしてはならない。各 generation の値は、その generation の物理退役を確認するまでコールドスタートおよび再起動のために保持する。確定済み秘密マップ（および未確定時の直近ステージ済み秘密）の値は、後の成功した PUT による確定更新または DELETE の完了まで保持する。どちらの保持条件にも該当しなくなった値は破棄する。成功した DELETE は、物理退役と所有物 cleanup の確認後に確定済み・ステージ済みおよび全 generation の値を破棄しなければならない。

lost ACK 後の再送と要求同一性検証は [Takoform v1 Core Protocol §7](https://takoform.com/spec/v1/http#7-idempotency)・[§8](https://takoform.com/spec/v1/http#8-private-inputs) に従い、Host は省略と `{}` を区別したうえで秘密値を公開せず keyed comparison digest（idempotency テーブル外に保持する鍵による `HMAC-SHA-256`）のみで比較する。受理済み Operation で送られた一時 `privateInputs` が反映前に失効した場合は、当該 Operation を `status: "failed"`（`reconciling: false`）かつ Takoform v1 Core の `error.code: "private_inputs_expired"` で終了させ（`Resource.phase: "error"`、`Resource.lastError` へ記録）、クライアントが最新 `generation` を `Expected-Generation` に指定した明示的な `PUT` で全 `privateInputs` を再提出して修復する。

Host が保持秘密を喪失し起動に必要な全値を復元できない場合、値を欠いた環境変数や空値でプロセスを起動してはならない。稼働中の実行は退役まで配送を継続してよいが、停止後に再起動できない場合は `observed.ready: false` とし、呼出しは `backend_unavailable` とする。Operation が必要とする保持秘密をルート切替前に復元できない場合、その Operation は一時 `privateInputs` の失効であれば Core コード `private_inputs_expired`、それ以外の保持秘密喪失であれば Form コード `secret_unavailable` で `status: "failed"`（`reconciling: false`、`effect` は `"none"` または `"partial"`）として終了させる。ルート切替後の喪失だけを理由にその Operation を失敗させてはならず、すでに完了済みなら結果を変更しない。未完了であれば旧 generation の drain と物理退役など残る完了条件を引き続き確認し、切替だけで退役や cleanup を成功扱いしない。切替後の喪失は、再起動が必要になった時点の `ready: false` と `backend_unavailable` として現れる。効果が不明な場合は Takoform v1 に従い `status: "pending"`・`reconciling: true`・`effect: "unknown"` を維持し、成功した復旧を報告しない。修復はクライアントが全値を送る明示的な `PUT`（最新 `Expected-Generation` 付き）で行う。

`requiredSensitiveVars` が空の利用は本 Form の正当かつ完全な利用である。秘密入力を扱えない Host も、他の全規範要件を満たす限り `GET {root}/forms` の `FormSupport` で `privateInputs: false`（`update: true`）を広告してよく、非空の `requiredSensitiveVars` または文字列マップの `privateInputs`（`{}` を含む）を含む要求を §3.1 に従い `422 invalid-spec` で拒否する（`privateInputs` がオブジェクト以外または非文字列メンバー値を含む場合は `400 invalid-request`）。

## 4. Interface: container.http {#interface}

`container.http` は、一つの選択済み serving execution へ private HTTP 要求を送るデータ面 Interface である。呼出元は個別インスタンスや基盤内部の URL を選択しない。Host は新規呼出しのルート選択を切替と直列化し、呼出し開始時に一つの healthy な serving generation へ固定する。

同一の Container UID であっても、リクエスト間のプロセス親和性（process affinity）やアプリケーションデータの永続性・整合性は保証しない。ランタイムのファイルシステム、メモリ、およびプロセス同一性は一時的（ephemeral）であり、再作成や scale-to-zero を跨ぐ永続性はない。永続データは別サービスが所有する。

起動には image の `ENTRYPOINT` / `CMD` を用いる。任意の `exec`、シェル起動、明示的な start/stop、ポート選択、または基盤固有の内部ストレージ操作はこの Interface に含めない。scale-to-zero 後の呼出しは同じ保持済み構成を起動し、health 確認後に配送する。準備できない場合は `backend_unavailable` とし、別の image へフォールバックしてはならない。

## 5. Worker Binding: module-worker.container {#worker-binding}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の `containerBindings`（`[{"name": string, "resource": {"resourceUid": string}}]`、省略時 `[]`、最大 64 件）で宣言する。`name` は JavaScript 識別子文法 `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$` に従い、WorkerVersion の `vars`・秘密名・他 Binding を含む `env` 全体で重複を禁止する。この Form URL を参照できるのは、`https://edge.forms.takoform.com/forms/Container/1.0.0/` を参照先として明記する WorkerVersion 仕様（[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) 等）だけである。

`resource` 参照は非空 UID 文字列だけを持つ閉じたオブジェクトとし、同一 Host・同一 Principal 名前空間、正確な本 Form URL、および呼出者の参照・接続権限を副作用前に検証する（[Takoform v1 Core Protocol §3.1](https://takoform.com/spec/v1/http#31-authorization-and-visibility)・[§5.6](https://takoform.com/spec/v1/http#56-references) に従い、存在しない・参照不能な Container は `422 reference-not-found`、参照可能だが必要な利用権限を欠く場合は `403 forbidden`、Form URL 不一致は `422 invalid-spec`、未確定 `confirmed: null` または `deleting` は `409 dependency-conflict` とする）。名前や最新 URL で再解決せず、削除・再作成後の別 UID へ付け替えてはならない。この能力は `(WorkerVersion UID, target Container UID)` に限定され、UID 文字列自体は認可を与えない。実行中の認可取消が発生した場合、Host は新規呼出しを拒否し、既存の進行中呼出しも取り消して隔離しなければならない。Binding は呼出元 WorkerVersion の秘密値、`vars`、および認証情報を対象 Container へ渡してはならない。

アプリケーションへ公開される唯一のメソッドは `env.<NAME>.fetch(request: Request): Promise<Response>` である。

例（非規範）: Worker の `fetch` ハンドラから `APP` Binding へ転送する例:

```javascript
export default {
  async fetch(request, env) {
    return env.APP.fetch(request);
  }
};
```

Binding へ渡す `Request` は `http:` または `https:` の URL を持ち、メソッドは `GET`、`HEAD`、`POST`、`PUT`、`PATCH`、`DELETE`、`OPTIONS` のいずれかでなければならない。URL の authority は配送先を選択せず、pathname と query をそのまま対象 `httpPort` へ渡す。userinfo、fragment、backslash、path/query 内の制御文字、および `8,192` 文字を超える path+query は拒否する。WebSocket および HTTP Upgrade は提供せず、Upgrade 要求は `invalid_request` で拒否する。`GET` および `HEAD` に要求本文はない。入力は未消費の `Request` に限り、すでに abort 済みの `AbortSignal` は配送前に拒否する。呼出元アプリケーションが `Response` を見て新しい要求を作る判断と、Host による透過的再試行は別である。

### 5.1 ストリーミング、ヘッダ、フレーミング、およびエラー境界

- **双方向ストリーミングと応答解決:** Request / Response の本文は双方ストリームとして扱い、backpressure を伝播し、全量を先読みバッファリングしてはならない。Promise は最終応答ヘッダ（status 200〜599）を受信した時点で resolve し、アプリケーションの 4xx / 5xx も通常の `Response` として返す。3xx もそのまま返し、`Location` へ自動追従してはならない。101、Upgrade、または不正な応答ヘッダは head 前の失敗とする。
- **本文サイズ上限:** 各方向の本文上限は `104,857,600` バイト（100 MiB）とする。既知の過大な要求は配送前、既知の過大な応答は head 公開前に拒否する。未知長の超過は部分配送後であってもストリームを abort し、再試行を許可してはならない。
- **ヘッダ制約:** 各方向のヘッダは Fetch `Headers` により正規化されたエントリが最大 64 件、各エントリの名前と値の単一バイト長に `: ` および CRLF（4 バイト）を加えた和が最大 `16,384` バイトとする。名前は ASCII token、値は HTAB および `U+0020..007E` / `U+0080..00FF` のみを許し、CR・LF・NUL を拒否する。`Set-Cookie` は `getSetCookie()` により個別エントリを保持する。他の重複ヘッダのケース・順序・raw wire 表現は Fetch の正規化に従う。
- **hop-by-hop 除去:** ヘッダ上限の検査は transport ヘッダ除去前に行う。`Host`、`Connection`、`Keep-Alive`、`Proxy-Authenticate`、`Proxy-Authorization`、`TE`、`Trailer`、`Transfer-Encoding`、`Upgrade`、および `Connection` が指名するヘッダは転送前に除去し、ネイティブ宛先用の `Host` は Host が生成する。アプリケーションの `Authorization` は保持する。`Connection` が `Content-Length` を指名する要求は `invalid_request` で拒否する。
- **`Content-Length` とフレーミング:** `Content-Length` はアプリケーションヘッダとして転送せず、単一の正規非負 10 進 safe integer として検証し、transport framing にのみ使用する。重複、カンマ区切り、不正値、または実バイト数との矛盾を拒否・abort する。未知長を調べる目的で本文をバッファリングしてはならない。ネイティブ応答の不正なフレーミングは head 前の `backend_unavailable` とする。
- **bodyless 応答:** 応答ステータスは `200..599` とする。`HEAD`、`204`、`205`、`304` は本文を持たず、これらの `Content-Length` は表現長を示し得るため実ペイロード数と比較せず、呼出元へ投影しない。その他の応答は 0 バイトであってもストリームを持ち、既知長 0 と未知長を混同してはならない。
- **早期応答と upload ストリーミングの規則:** 呼出元 `AbortSignal` の abort は upload とバックエンド I/O を取り消す。`Response.body` の cancel もバックエンドストリームを取り消す。いずれの場合も、未完の upload を停止して呼出元の要求本文ストリームを取り消す。一方、応答ヘッダの受信だけでは upload を終了せず、バックエンドが要求本文を読み続ける間は head 後も upload を配送しなければならない。Host が応答本文の終端（EOF）を観測した時点、または本文のない応答を配送した時点で upload が未完であれば、Host は未送信バイトを破棄し、呼出元の要求本文ストリームを取り消す。呼出元が応答本文を読まないまま Host がまだ応答 EOF を観測していない間は、upload を継続してよい。この応答完了に伴う upload 取消はエラーではなく、配送済みの status、headers、および body を置き換えない。ただし、それより前に Host が観測した upload 失敗を成功に置き換えてはならず、そのエラーを公開しなければならない。**呼出元の要求本文ストリームの取消は、ネイティブ側の upload 処理の物理的な終了を示さない。** Host はネイティブ側の物理終了を確認するまで、drain や退役の確認においてその呼出しを完了済みとしてはならない。要求失敗または取消時にまだ開いている応答本文ストリームもエラーにする。ストリーム本文の `Request` に必要な `duplex: "half"` は `Request` 構築時の指定にすぎず、本 Binding の配送順序は本節が定める。
- **無自動再試行:** 配送結果が不明なアプリケーション要求を、**いかなる HTTP メソッドであっても**別の実行インスタンスへ自動再試行してはならない。head 公開後の接続リセット、上限超過、またはバイト数不一致は公開済み本文ストリームのエラーとして報告し、HTTP ステータスの置換や成功した空応答にしてはならない。管理 Operation の再送規則をデータ面 I/O へ流用してはならない。

reject および本文ストリームエラーは `Error.name === "ContainerError"` かつ `code` が以下の閉じた 6 語彙のいずれかであるエラーオブジェクトとする。`message` と `code` に入力値、ネイティブ診断詳細、または認証情報を含めてはならない。head 公開後は既に解決した Promise を reject できないため、応答本文ストリームの読取りが同じエラーで失敗する。

| `code` | 条件 |
| --- | --- |
| `invalid_request` | 入力形、メソッド、URL、ヘッダ、フレーミング、または Upgrade 違反。head 前に reject。 |
| `backend_unavailable` | 認可取消、healthy ルート不在、起動不能、または接続・応答 head 不正。head 前に reject。 |
| `request_aborted` | 呼出元取消、upload バイト数不一致、または要求ストリーム失敗。head 前は reject、head 後は残存本文ストリームエラー。 |
| `request_too_large` | 要求本文サイズ上限（100 MiB）超過。head 前は reject、head 後は残存本文ストリームエラー。 |
| `response_aborted` | head 後の接続リセット、応答バイト数不一致、応答ストリーム失敗、または drain による取消。 |
| `response_too_large` | 応答本文サイズ上限（100 MiB）超過。既知長は head 前に reject、未知長は head 後に本文ストリームエラー。 |

## 6. 観測状態と出力 {#observed}

初回の確定観測が完了する前の `confirmed` は `null`、`observed` は `{}`、`observedAt` は `null` である。確定後は `confirmed.generation` および `confirmed.spec` が最新の確認済み構成を表す。観測済みの場合、`observed` は次のフィールドだけを持つ閉じたオブジェクトでなければならず、未知のフィールドを含めてはならない。

| フィールド | 存在条件 | 型・制約 | 意味 |
| --- | --- | --- | --- |
| `ready` | 観測済み時は必須 | `boolean` | 当該観測時点で選択先の health GET が 2xx を返し、配送経路が確認できたことを表す。 |
| `servingGeneration` | serving execution 確立後のみ必須（`imageDigest` と同時必須） | 整数 `1..9007199254740991` | 現在 serving 中の generation 番号。 |
| `imageDigest` | serving execution 確立後のみ必須（`servingGeneration` と同時必須） | `sha256:` + 64 桁小文字 16 進文字列 | 現在 serving 中の generation の **executable digest**。 |

初回の起動・health 確認に失敗し serving execution が一度も確立していない場合の `observed` は `{"ready": false}` のみとなる。image index を指定した場合、`imageDigest` は `spec.image` の source digest と異なり得る。`servingGeneration` が現在の `generation` と等しい場合に限り、現在の `spec.image` から source digest を対応付けられる。それ以外はクライアントが自身の記録で対応付け、`observed` へ source digest を複製してはならない。

未知またはタイムアウトを新鮮な `ready: true` として報告してはならず、`ready: false` または最後に確認した時点付き観測を保持する。scale-to-zero による cold idle 状態では、保持済み構成が存在しても再起動後の health 確認を終えるまで `ready: false` を記録する。更新失敗時に旧 serving execution が引き続き healthy であれば、`ready: true` と旧 `servingGeneration` / `imageDigest` を保持してよい。共通の `confirmed`（`confirmed.generation`・`confirmed.spec`）は新しい desired generation の Operation が成功・確定するまで進めてはならない。`observedAt` は実際に確認した時刻であり、`GET` 要求の時刻ではない。`output` は常に `{}` である。ネイティブ IP・ポート・内部 ID、認証情報、秘密値、および公開 URL を返してはならない。管理上の `phase: "idle"` や Operation 成功は SLA を意味しない。

`GET {root}/resources/{uid}?refresh=true`（[Takoform v1 Core Protocol §5.3](https://takoform.com/spec/v1/http#53-read-and-refresh)）では、Host は実行先を変更せず、管理 Operation を作らず、`generation`・`confirmed`・`phase` を変えずにライブ状態を照会して `observed` と `observedAt` を更新する。`phase` が `"pending"` または `"deleting"` の間は `409 resource-busy`（`operationId` 付き）を返し、実行先が到達不能な場合は既存の `observed` / `observedAt` を上書きせず `503 temporarily-unavailable` を返す。実行先で serving execution が権威ある形で不在と確認された場合は HTTP `404` ではなく `200` で `{"ready": false}`（`servingGeneration`・`imageDigest` 省略）を返さなければならない。

例（非規範）: 稼働中の `observed`:

```json
{
  "ready": true,
  "servingGeneration": 2,
  "imageDigest": "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
}
```

## 7. ライフサイクル、切替、退役、および失敗コード {#lifecycle}

Host は Takoform v1 共通の `create`、`read`（`?refresh=true` を含む）、`update`（`FormSupport.update: true`）、`delete` をすべて実装しなければならない。Settlement Profile を有効化して Offering を提供する Host は選択と revision を明示的に確認し、容量・配置・インスタンス規模・料金をそこで定義する。Form URL、Principal 名前空間、name、または UID を通常の `PUT` で移行してはならない（Settlement Profile 有効時の Offering・Allowance 切替は `POST {root}/resources/{uid}/billing` に従う）。

- **CREATE（作成）:** `POST {root}/resources` は `Idempotency-Key` を必須とし、正確な image（index 指定時は source index と選択済み単一 manifest）、構成、および秘密を取得・検証・永続保持し、所有実行を起動する。`httpPort` の `healthPath` へ HTTP GET を送り、2xx 応答を確認してから serving へ選択する。probe はリダイレクトを追従せず、応答本文は破棄する。ポートの listen 開始やコンテナプロセスの起動・running 状態だけを health 成功としてはならない。起動・probe の期限と容量は Host が Offering 等で公開し、期限切れから無効果を推定してはならない。
- **READ（取得）:** `GET {root}/resources/{uid}` は同一 UID の管理記録、`spec`、および最後の観測状態を返す（`?refresh=true` 指定時は §6 に従う）。実行プロセスの消失を `404` に置き換えてはならず、`GET` から新しい管理 Operation を作成してはならない。バックグラウンド復旧は永続化した元の所有記録を使用する。
- **UPDATE（更新）:** `PUT {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とし、`spec` 全体を置換する。すべての `spec` フィールドを変更でき、`workloadRevision` のみの変更も新しい実行構成として扱う。
  - **安全な no-op `PUT`（`204 No Content`）と `force: true`:** `FormSupport.update: true`、`phase: "idle"`、`confirmed !== null` であり、§2.3 の規則で正規化した `spec` が `confirmed.spec` と一致し、`privateInputs` が省略され、`force` が `true` でなく、拡張変更要求もない場合、すべての前提条件が満たされれば Host は新しい `generation` および `Operation` を作成せず **`204 No Content`** を返さなければならない（`Idempotency-Key` の再送も `204` を再生する）。明示的な再照合・再配備を行う場合は `force: true` を指定する（また `privateInputs` を明示的に含む `PUT`、および `phase: "error"` または `confirmed: null` からの回復 `PUT` も新しい `generation` と `Operation` を作成する）。
  - **原子的切替と 30 秒 drain:** 旧 execution を破壊する前に新構成を起動して health GET の 2xx を確認し、確認後にルートを一度に原子的に切り替える。health 失敗時は旧 serving と確定済み秘密マップを維持し、失敗した desired generation を実現済みにしてはならない。切替後の新規呼出しは新 execution へ、既存の進行中呼出しは開始時に固定した旧 execution へ継続する。切替から **`30,000 ms` 以内**に旧呼出しを完了または取り消し、残存するすべての I/O（ネイティブ側の upload 処理を含む）、所有プロセス、および**退役インスタンスに属するすべての内向き・外向きネットワーク接続およびソケットの確定的な終了**（退役後に孤立したカーネル・ホストソケットが残存しないこと）を確認して物理退役を完了しなければならない。部分的なルートや別 image へのフォールバックを公開してはならない。秘密の置換・削除も同じ切替に従い、[第 3 節](#private-inputs) の generation 規則で旧値を扱う。
- **DELETE（削除）:** `DELETE {root}/resources/{uid}` は `Idempotency-Key` および `Expected-Generation`（不一致時は `412 generation-mismatch`）を必須とする。削除未完了の [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) の `containerBindings`（未選択 Version や作成処理中（pending）の Version を含む）がこの UID を参照している間、Host は外部副作用を起こす前に `409 dependency-conflict` で拒否しなければならない。参照がすべて解消された後、新規配送を閉じ、既存 I/O を取り消して 30 秒以内の物理退役（所有プロセスおよび内向き・外向きソケットの確定的終了を含む）を実行し、所有実行、private ルート、および Host 保持 image におけるこの Resource 分の参照を除去する。他 Resource が参照中の共有 image を削除してはならず、独立データや参照元 WorkerVersion を連鎖削除してはならない。実行先で所有実行が既に不在であると権威ある形で確認できた場合は削除を完了としてよいが、それ以外は物理退役と所有物 cleanup を確認する前に DELETE を成功にしてはならない。秘密値の破棄は [第 3 節](#private-inputs) の DELETE 規則に従う。削除済み Resource への新しい `Idempotency-Key` による `DELETE` は `404 not-found` とする。

この Resource に対して非終端（`status: "pending"`）の Operation が進行中である間、別の新しい `PUT` または `DELETE` 要求（および `GET ?refresh=true`）は副作用前に `409 resource-busy` で拒否しなければならない（同一 `Idempotency-Key`・`Expected-Generation`・要求による冪等再送を除く）。

受理前の拒否には Takoform v1 共通の RFC 9457 Problem Details（`https://takoform.com/v1/problems/{name}`: `400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 dependency-conflict`、`409 resource-busy`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`429 rate-limited`、`503 temporarily-unavailable` 等）を用いる。受理後の Operation が終端失敗（`failed`）となる場合、本 Form が返す Form 定義 `error.code` は以下の閉じた集合に限る（加えて Takoform v1 Core の `private_inputs_expired` および `execution_failed` を使用する）。

| `error.code` | 条件 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の `WorkerVersion` による参照が残存していることが確定した。 |
| `image_unavailable` | Host の認可でレジストリから image 文書または blob を取得できない。 |
| `image_invalid` | digest・size・文書上限（4 MiB）の不一致、許容されない `mediaType`、index 選択失敗（0 件・複数件・入れ子 index）、非正規の descriptor digest、または `linux/amd64` プラットフォーム不一致。 |
| `image_too_large` | 選択 image bytes が Host の公開上限を超過した。 |
| `secret_unavailable` | 保持済みまたは引継ぎ対象の秘密値をルート切替前に復元できない（一時 `privateInputs` の失効は Core コード `private_inputs_expired` を用いる）。 |
| `startup_failed` | 保持済み構成で実行プロセスを起動できない。 |
| `health_failed` | 期限内に `httpPort` の `healthPath` に対する health GET の 2xx を確認できない。 |
| `cleanup_failed` | 物理退役（プロセス・ソケット終了を含む）または所有物 cleanup を確認できない。 |

## 8. 応答喪失時の回復と照合 {#recovery}

Host は外部副作用を起こす前に、Resource UID、Operation ID、generation、`workloadRevision`、source digest と executable digest、秘密の保持参照、およびバックエンド所有記録を永続化しなければならない。

CREATE / PUT / DELETE の応答を失った場合、クライアントは [Takoform v1 Core Protocol §7（冪等性）](https://takoform.com/spec/v1/http#7-idempotency) に従い `GET /.well-known/takoform` が広告する `Discovery.limits.replayWindowSeconds` 内で同一要求・同一 `Idempotency-Key` を再送して元の結果を取得する。lost ACK、プロセス再起動、またはタイムアウトの後は、永続化した所有記録と実行先を照合し、結果が確定できない間は `status: "pending"`・`reconciling: true`・`effect: "unknown"` を維持しなければならない（部分的な反映や退役進捗が確定して進行中の間は `status: "pending"`・`reconciling: false`・`effect: "partial"`）。タイムアウトだけを根拠に未知効果を `effect: "none"` にしてはならず、`status: "failed"`・`reconciling: false`・`effect: "unknown"` で終了してよいのは当該 Operation のすべての実行試行を恒久的に停止・フェンスした後（`Discovery.limits.operationTimeoutSeconds` 満了時を含む）に限る。別名や別 UID へ作り直して不明な効果を隠蔽してはならない。`phase: "error"` の間、失敗要約は Operation 保持期限経過後も `Resource.lastError` に保持される（`phase: "idle"` 遷移時に `null`）。部分的な副作用や孤児状態は同一 UID の管理記録に残し、終端失敗後の明示的な `PUT` または `DELETE`（最新 `Expected-Generation` 付き）によって同一 UID 上で forward repair できなければならない。

所有実行の不在を権威ある形で確認できた DELETE は成功してよいが、タイムアウトは不在の証拠ではない。診断情報はペイロードを含まない形（payload-free）とし、生のネイティブ応答を公開してはならない。実行データの逆方向マイグレーションは存在せず、失敗した更新は旧 serving の保持または新しい PUT によって修復する。管理復旧はデータ面のアプリケーション要求の再実行を許可してはならない。

## 9. 外向き通信の強制境界 {#egress}

### 9.1 `outboundInternet: false`（および省略時）

`outboundInternet` が省略または `false` の場合、実行プロセスは外向きネットワーク接続を一切開始できてはならない。Host のリゾルバへの DNS 問合せも外向き通信として拒否しなければならない。Host が許可するのは、health probe と Binding 配送のための内向き経路のみである。

### 9.2 `outboundInternet: true`

`outboundInternet: true` は、公開インターネット宛ての接続開始の**許可**であり、個別宛先への到達保証ではない。Host は次のすべての宛先への接続を拒否しなければならない。

- Host またはノードの loopback アドレス
- プライベートアドレス空間（RFC 1918 / RFC 4193 等）
- リンクローカルアドレスおよびクラウド・基盤メタデータ宛先（これらの IPv4-mapped IPv6 表記を含む）
- Host または実行基盤の管理プレーンへのプライベート経路
- 他テナントの実行インスタンスおよびそのプライベート経路

公開インターネット上に公開されている宛先は、他テナントが運用する公開サービスや公開 API であっても通常の公開宛先として扱う。

この拒否境界は**すべてのプロトコルおよびすべてのポート**に適用しなければならない。HTTP(S) のみを選別して他のプロトコル・ポートを素通しする構成は、`outboundInternet: true` の適合実装ではない。DNS 解決の方式は Host が選択してよい。`true` の場合、Host が指定するリゾルバへの DNS 問合せのみを拒否の対象外とし、そのリゾルバアドレスへの他のプロトコル・ポート通信は許可してはならない。

### 9.3 名前空間内 loopback、実効宛先検証、および濫用防止ポリシー

実行プロセス自身のネットワーク名前空間内で完結する loopback 通信は外向き通信ではなく、`outboundInternet: false` であっても妨げてはならない。ただし、名前空間内のアドレスを経由して Host のリゾルバやホスト側サービスへ転送される通信（コンテナ内蔵 DNS フォワーダや DNAT 等）は、この例外に含めてはならない。

`false` と `true` のいずれにおいても、拒否境界は接続ごとの**実効的な接続先**に対して強制しなければならず、IP リテラル、IPv4-mapped IPv6 その他の代替表記、DNS 応答の変化や再解決（DNS rebinding）、リダイレクト、プロキシ、または経路変換を通じて拒否対象へ到達させてはならない。

Host は公開ポリシーとして、濫用防止のための特定宛先ポート（例: TCP 25）の拒否、接続数および外向き転送バイト数の制限・計測、ならびに濫用検出時の既存接続遮断を定めてよい。ただし、これらは公開インターネットへの一般的な到達性を特定プロトコル・ポートのみに置き換えるものであってはならず、HTTP(S) のみを中継して他の全プロトコル・ポートを拒否する構成も `outboundInternet: true` の適合実装ではない。Host はポリシー適合のために image の entrypoint 変更や Host 認証局（CA）証明書の信頼を要求してはならない。これらの上限値、計測、遮断操作、および料金は Offering または Host の運用インターフェースが所有し、`spec` や Binding のフィールドとしてはならない。ポリシーによる拒否や遮断はアプリケーションへ通常のネットワークエラーとして見え、Resource の desired state を変更しない。

`outboundInternet: true` を本節の完全な強制境界付きで実現できない Host は、`GET {root}/forms` の `FormSupport` に本 Form URL を掲載してはならない。`outboundInternet` の値ごとの個別 support や capability 分割は存在せず、`false` のみを満たす実装は本 Form に適合しない。

## 10. 参照、所有、および依存関係 {#ownership}

この Resource が所有するのは、この論理 Container サービスの管理記録、所有実行プロセスおよびネットワーク隔離資源、private ルート、Host 保持 image におけるこの Resource 分の参照、およびこの Resource に紐づく確定済み／ステージ済み秘密マップと各 generation の秘密値保管のみである。本 Form の `spec` は他の Takoform Resource を参照しない。

削除未完了の [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（未選択および作成処理中を含む）が `containerBindings` からこの UID を参照している間、本 Resource の DELETE は副作用前に `409 dependency-conflict` で拒否される。参照解消後の DELETE は本 Resource の所有物のみを削除し、他 Resource が参照中の共有 image、参照元 WorkerVersion、および外部の永続データを連鎖削除してはならない。

### データアクセスと離脱猶予（Exit Grace）

第 4 節のとおり、本 Form のファイルシステム、メモリ、およびプロセス同一性は一時的（ephemeral）であり、本 Form 自体は永続的な利用者データを所有しない（永続データは別個のステートフル Resource が所有する）。Settlement Profile の離脱猶予期間（`Resource.settlement.exitDeadline`）中に Host が `Resource.settlement.paused: true` とする場合、Host は新規 `container.http` / `module-worker.container` 呼出しを一時停止し（`backend_unavailable`）稼働計算を停止してよいが、本 Resource・参照関係にあるステートフル Resource・参照元 `WorkerVersion` を削除してはならず、`GET {root}/resources/{uid}`（`?refresh=true` を含む）、`POST {root}/resources/{uid}/billing`、および無償の明示的 `DELETE {root}/resources/{uid}` を `exitDeadline` まで利用可能に保たなければならない（[Authoring Contracts §2.7](https://takoform.com/spec/v1/authoring#27-data-access-and-exit)）。課金が再有効化（`/fund` または `/billing`）されると `paused: false` へ復帰し、保持済みの構成と秘密から配送を再開する。

## 11. 互換性、旧バージョンとの境界、非保証 {#compatibility}

本仕様は正規 Form URL `https://edge.forms.takoform.com/forms/Container/1.0.0/` として独立しており、旧バージョン（`https://edge.forms.takoform.com/forms/Container/0.1.0/` および `https://edge.forms.takoform.com/forms/Container/0.2.0/`）の URL、本文、既存 Resource、および状態を変更せず、旧バージョンからの自動移行や暗黙の読み替えを行わない。

本 Form を Worker から利用する場合は、`https://edge.forms.takoform.com/forms/Container/1.0.0/` を参照先として明記する WorkerVersion 仕様（[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)）を用いる。`spec`、`observed`、`output`、およびエラー語彙は閉じた構造であり、未知のフィールドを受け入れる拡張や外向き通信・Binding・観測の意味変更には新しい Form URL を発行しなければならない。本文書の存在・公開は、いかなる Host・Provider の対応、稼働、容量、SLA、永続性、または外部到達性も保証しない。
