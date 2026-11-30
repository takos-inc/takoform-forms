# Edge Forms `1.0.0` 仕様レビューおよび参照 Host・Provider 対応情報

> **位置づけ**: 非規範の対応情報・レビュー記録（2026-11-30 観測）
>
> 本書は規範的な Form 契約書ではない。`takoform-forms`（`tako0614`）は多数あり得る Form 公開者の 1 つであり、仕様レビューおよび `1.0.0` 仕様書候補の策定は、いかなる Host のサポート、Terraform/OpenTofu Provider との互換性、URL 公開・凍結、または稼働配備を主張しない。また、本書は参照 Host や Provider の実装・設定を変更しない。

## 1. 文書の位置づけと範囲（2026-11-30 時点）

本書は、Edge 全 18 Kind について個別 `1.0.0` 仕様書（`https://edge.forms.takoform.com/forms/<Kind>/1.0.0/`）を策定するにあたり実施した 6 観点の規範レビュー結果と、2026-11-30 時点のクロスリポジトリ読取監査で確認された以下の実装・検証状況との対応差をまとめた非規範メモである。

- **検証済み参照 Host の一実装**: Takoserver（Host API v2 実装および staging 実証記録）
- **独立 Terraform/OpenTofu Provider**: `tako0614/takoform`（Provider 5.0.0 候補 PR #214）

本ブランチでの作業および本書の範囲は次の不変条件を守る。

1. **既存 `0.x` 凍結原本の完全不変**: [`spec/forms.freeze.json`](../spec/forms.freeze.json) に記録された全 18 Kind / 30 URL の `0.x` 凍結原本（`spec/forms/<Kind>/0.*/index.md`）は一切編集しない。
2. **非自動移行**: `1.0.0` は各 Kind における独立した完全 URL であり、`0.x` からの自動移行・暗黙昇格・URL 置換は存在しない。利用者と Provider と Host は常に完全 URL 一致で契約を選ぶ。
3. **仕様策定と配備・公開・採用の分離**: 本書および `1.0.0` 仕様書候補の追加は、Host や Provider の実装・設定変更、ドキュメントサイト配備、URL 公開・freeze、または再 tag を伴わない。

---

## 2. 横断設計方針（Clean `1.0.0` Cohort と 6 観点の共通規範統一）

### 2.1 Clean `1.0.0` Cohort

`0.x` 系では段階的な機能追加と後方保持の過程で、参照先バージョンの複線分岐が累積した（例: `ObjectBucket 0.2.0 | 0.3.0`、`Container 0.1.0 | 0.2.0`、`WorkerVersion 0.5.0..0.8.0`、`WorkerDeployment 0.4.0..0.7.0`、`SQLiteMigrationSet 0.2.0..0.4.0`）。`1.0.0` 群ではこれら過渡的な複線分岐を持ち込まず、**Clean `1.0.0` Cohort** として整理する。

- **相互参照の `1.0.0/` 一本化**: `1.0.0` の各 Form は、他 Form を参照するとき `https://edge.forms.takoform.com/forms/<Kind>/1.0.0/` の完全 URL のみを対象とする。
  - `WorkerVersion/1.0.0/` は `ObjectBucket/1.0.0/` および `Container/1.0.0/` を含む全 10 種の参照先を `1.0.0/` に一本化する。
  - `WorkerDeployment/1.0.0/` は `WorkerVersion/1.0.0/` のみを選択対象とする。
- **将来 `1.x` 拡張向け不変原則の維持**: `1.0.0` 時点の参照先を単一化しつつも、「参照対象 UID と exact Form URL の封じ込みおよび不変 snapshot 保持」と「同一 `ModuleWorker` 上の single-active fence」の原則自体は規範として維持し、将来の `1.x` 拡張時に不要な連鎖バンプや参照破壊を起こさない設計とする。

### 2.2 6 観点の統一レビュー基準

全 18 Kind の `1.0.0` 仕様書は、以下の 6 観点で欠落と不整合を点検・統一する。

| 観点 | `1.0.0` での統一基準 |
| --- | --- |
| 1. 入力（`spec` / `privateInputs`） | 8 章構成を統一し、型・文字種・上限・正規化・相互排他・不変フィールドを明示する。`privateInputs` 不使用 Form は Host API v2 §7 に従い `privateInputs: false` を広告し、`privateInputs` の省略を必須とし、`{}` を含む存在を副作用前に `422 capability_required` で拒否する。 |
| 2. 出力（`output` / `observed`） | 初期値・更新境界・確定時点・不変 snapshot の一致範囲を明記する。未設定や未確定と空値の区別を曖昧にしない。 |
| 3. ライフサイクル（CREATE / PUT / DELETE） | 不変フィールド変更時の副作用前拒否と置換（Replace）手順を明記する。同一 `spec` PUT の冪等・非再取得再照合、削除保護（依存先存在時の `409 dependency_conflict`）、削除後の再登録境界を対称化する。 |
| 4. 失敗と応答喪失回復 | 管理面 lost-ACK、`reconciling` 状態遷移、`effect` の厳密定義、受理後 Operation の `error.code` 閉集合、および副作用前拒否と受理後失敗の切り分けを完備する。 |
| 5. Interface / Binding | TypeScript 型定義、ランタイム引数検証エラー（`TypeError` とドメインエラーの分離）、空入力・上限超過境界、退役・ドレイン時の隔離（例: `ctx.waitUntil` 隔離、in-flight batch 世代分離、物理退役ソケット終端）を明記する。 |
| 6. `0.x` 境界 | `0.x` の誤記（旧 `v1` 記法・他 Form コピペ等）を修正し、`0.x` との非自動移行および完全 URL 独立性を明記する。Host 固有語彙を排除し Host 中立な表現に整える。 |

---

## 3. 全 18 Kind 総括マトリクス

2026-11-30 時点における全 18 Kind の `0.x` 凍結版、Wave 区分、独立 Provider（`tako0614/takoform`、Provider 5.0.0 候補 PR #214）の固定 URL、参照 Host（Takoserver）の実装・staging 証跡、および `1.0.0` 規範レビュー上の主な差分は以下のとおり。

### 3.1 Wave 1（先行 `1.0.0` 仕様書候補 6 種 — 現在 unfrozen pending）

| # | Kind | `0.x` 凍結版 | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | `1.0.0` 仕様レビュー上の主な補完・差分 |
| --- | --- | --- | --- | --- | --- |
| 1 | `ModuleWorker` | `0.3.0` | `0.3.0` | `0.3.0` 実装・staging `033d141c` 実証済 | 応答喪失回復章を新設、`observed` 初期値/更新境界、`ExecutionContext`/`ScheduledEvent` 型定義、`ctx.waitUntil` 退役隔離を補完 |
| 2 | `WorkerBundle` | `0.2.0` | `0.2.0`（`RequiresReplace` 対応済） | `0.2.0` 実装・staging 実証済 | `ModuleWorker/1.0.0/#modules` へ参照更新、旧 `v1` 誤記修正、同一 `spec` PUT の非再取得再照合、閉集合 `error.code` を補完 |
| 3 | `StaticAssetBundle` | `0.2.0` | `0.2.0`（`RequiresReplace` + 旧 UID DELETE テスト済） | `0.2.0` 実装・staging ライブ未検証 | 旧 `v1` 誤記修正、`mediaType` 上限・大文字小文字保持、`observed.files` 完全一致および置換手順を明記 |
| 4 | `EdgeKVNamespace` | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging ライブ未検証 | L10 の SQLite コピペ誤記を削除、`expirationTtlSeconds`/`limit`/`prefix`/`metadata` エラー表の穴埋め、`effect` と不在観測 PUT 規則を補完 |
| 5 | `SQLiteDatabase` | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging ライブ未検証 | 重複カラム名の `sql_error` 拒否、`TypeError` vs `numeric_out_of_range` vs `sql_error` 分離、位置 placeholder 規則、`sqlite_master`/`sqlite_temp_*` 禁止、`SQLiteMigrationApplication` 削除保護を補完 |
| 6 | `AtLeastOnceQueue` | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging 実証済（不正 `spec` で HTTP 500 欠陥あり） | Binding 章を独立化し重複削除記述を統合、`QueueProducer` TS 型定義、`delaySeconds`/空 body/空 batch エラー境界、`409 dependency_conflict` を明示 |

### 3.2 Wave 2（優先差分 7 種 — `1.0.0` 候補次期策定対象）

| # | Kind | `0.x` 凍結版 | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | `1.0.0` 規範方針および主な差分 |
| --- | --- | --- | --- | --- | --- |
| 7 | `ObjectBucket` | `0.2.0`, `0.3.0` | **`0.2.0` 固定**（`0.3.0` 長さ未申告 stream 未対応） | `0.2.0` 実証済、`0.3.0` は未登録かつ `unknown` を返す seam のみ | `0.3.0` ベースで策定（長さ未申告 stream を `1.0.0` 標準契約へ統合） |
| 8 | `SQLiteMigrationSet` | `0.2.0`, `0.3.0`, `0.4.0` | **`0.2.0` 固定** | `0.4.0` を公開 `forms` とし `0.2.0`/`0.3.0` は `retainedForms` 降格済（現行 Provider 5 候補から新規 CREATE 不可） | `0.4.0` ベース + 閉集合 `error.code` + 将来の不要連鎖バンプ防止を明記 |
| 9 | `SQLiteMigrationApplication` | `0.2.0`, `0.3.0`, `0.4.0` | **`0.2.0` 固定**（`defer_foreign_keys`・4 種 introspection 欠落、`database`/`migration_set` に `RequiresReplace` なし） | `0.4.0` 公開・`0.2.0`/`0.3.0` は `retainedForms` のみ、Core テスト済・staging 10-form 外 | `0.4.0` ベース + `SQLiteDatabase` 削除保護対称化 + 0-statement 挙動を明確化 |
| 10 | `WorkerVersion` | `0.5.0`, `0.6.0`, `0.7.0`, `0.8.0` | **`0.5.0` 固定**（`containerBindings`・`ObjectBucket/0.3.0` 非対応） | `0.5.0` staging 実証済、`0.6.0` 未登録、`0.7.0`/`0.8.0` は `forwardFamily` 限定かつ `0.8.0` は秘密拒否・materializer 未接続 | `0.8.0` ベース + 全 10 参照先を `1.0.0/` に一本化 + 秘密値制約・閉集合 `error.code` を補完 |
| 11 | `WorkerDeployment` | `0.4.0`, `0.5.0`, `0.6.0`, `0.7.0` | **`0.4.0` 固定**（`WorkerVersion/0.5.0` のみ、`worker` に `RequiresReplace` なし） | `0.4.0` staging 実証済、`0.5.0` 未登録、`0.6.0`/`0.7.0` は `forwardFamily` 限定かつ `WorkerVersion/0.6.0` 選択脱落バグあり、staging 継続欠陥 #6（2 件目 Deployment 削除滞留）および #5（並行 `QueueConsumer` CREATE 競合）あり | `0.7.0` ベース + `WorkerVersion/1.0.0/` 一本化 + 過去削除済 sibling による阻害禁止・並行競合収束を明記 |
| 12 | `Container` | `0.1.0`, `0.2.0` | `0.2.0` 単体対応済だが `WorkerVersion/0.5.0` 固定のため Worker Binding 経路未結線 | Hosted Worker 経路は `0.1.0`/`0.2.0` とも `retainedForms` 限定・WfP staging 未配備；個別 backend として CF Containers R10・Self-Host Docker 11/11・Native Linux OCI 実機 KVM `pve2` 再受入 PASS | `0.2.0` ベース + Host 中立化・registry/OCI `mediaType` 厳密化・物理退役ソケット終端を明記 |
| 13 | `ActorNamespace` | `0.3.0` | `0.3.0`（`worker`/`class_name` に `RequiresReplace` なし） | `0.3.0` staging `033d141c` 実証済（DO SQLite + WSS Hibernation 3 連続コールド起床 PASS）、ただし admission が `Deployment/0.4.0`・`Version/0.5.0` 固定 | `0.3.0` ベース + `1.0.0/` 参照更新 + 管理面 lost-ACK/Operation `error.code` 補強 + Hibernation コールド起床 ABI を明確化 |

### 3.3 Wave 3（残り依存・接続 5 種 — Wave 2 後の策定対象）

| # | Kind | `0.x` 凍結版 | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | `1.0.0` 規範方針および主な差分 |
| --- | --- | --- | --- | --- | --- |
| 14 | `WorkerEndpoint` | `0.3.0` | `0.3.0`（`hostname` 非公開・`worker` に `RequiresReplace` なし） | `0.3.0` staging 実証済 | `output` 確定時点、2 ラベル以上 FQDN、未削除全フェーズでの枠占有、Deployment 削除結合を明文化 |
| 15 | `WorkerCustomDomain` | `0.3.0` | `0.3.0`（正規化 `RequiresReplaceIf` 実装済） | **Host API v2 未実装・staging 証跡 0 件** | 事前検証と `dnsControlVerified: false` の矛盾解消、正規化済み `spec.hostname` 返却保証、複数 domain 併用・他テナント衝突の不透明拒否を明文化 |
| 16 | `WorkerCronTrigger` | `0.3.0` | `0.3.0`（`worker` に `RequiresReplace` なし） | `0.3.0` 実装済だが `prepareAdmission` 不在・`Version/0.5.0` 固定・単独ライブ発火未検証・`LIMIT 1` + `*/5` 競合あり | cron 文法厳密化、重複 cron 式規約、更新切替境界・DELETE ドレイン境界を明文化 |
| 17 | `QueueConsumer` | `0.3.0` | `0.3.0`（自己 DLQ 未検査・`queue`/`worker` に `RequiresReplace` なし） | `0.3.0` 実装済だが不正 `spec` HTTP 500 欠陥・欠陥 #5 デッドロック・欠陥 #7 APAC 遅延・`0.4.0`/`0.5.0` 固定 | PUT 時の in-flight batch 世代分離、DLQ 転送クラッシュ不消失境界、4 対象削除ガード、JS 引数エラー完備を明文化 |
| 18 | `DurableWorkflow` | `0.3.0` | `0.3.0`（`worker`/`class_name` に `RequiresReplace` なし） | `0.3.0` staging 実証済（複合 binding + `step.sleep` 再開→完了 PASS）、ただし `Deployment/0.4.0`・`Version/0.5.0` 固定 | 同一 `(worker, className)` 多重度、`ready: false` 時の Caller 操作とエラー表、`sendEvent` 再送重複境界、完全 URL 化を明文化 |

---

## 4. 優先 7 種の詳細ギャップ分析

Wave 2 に位置づける 7 種は、`0.x` 最新凍結版・Provider 5.0.0 候補（PR #214）・参照 Host（Takoserver）の間で URL バージョン固定差や実装未結線が集中している。以下では各 Kind について **(a) `0.x` 最新凍結版 vs Provider 5 候補固定 URL の差**、**(b) Takoserver 実装 vs staging 実証の差**、**(c) `1.0.0` で最新 `0.x` セマンティクスを採用する理由と採用境界** を整理する。

### 4.1 `ObjectBucket`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.2.0` と `0.3.0`（長さ未申告 stream 対応）が存在するが、Provider 5 候補は **`0.2.0` 固定**であり `0.3.0` の長さ未申告 stream 経路に未対応である。
- **(b) Takoserver 実装 vs staging 実証**: `0.2.0` は実装・staging 実証済みである一方、`0.3.0` は公開 Form として未登録であり、`unknown` を返す seam のみにとどまる。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は最新 `0.3.0` のセマンティクスをベースとして長さ未申告 stream を単一契約に組み込む。`0.2.0` との互換や Takoserver 側の `0.3.0`/`1.0.0` 実装・Provider 側の URL 対応は各所有リポジトリの独立作業として切り分ける。

### 4.2 `SQLiteMigrationSet`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.2.0` / `0.3.0` / `0.4.0` の 3 版があるが、Provider 5 候補は **`0.2.0` 固定**である。
- **(b) Takoserver 実装 vs staging 実証**: Takoserver は `0.4.0` を公開 `forms` とし、`0.2.0`/`0.3.0` を既存保持専用の `retainedForms` へ降格済みである。この結果、現行 Provider 5 候補と現行 Takoserver の組合せでは新規 CREATE が拒否される不整合が生じている。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.4.0` をベースとしつつ、Operation `error.code` の閉集合を整備し、SQLite 実行側（`SQLiteMigrationApplication`）の拡張だけでバイト列保持専用の `SQLiteMigrationSet` が不要な連鎖バンプを強いられないよう契約境界を明記する。Takoserver 公開登録と Provider の URL 追従は別作業である。

### 4.3 `SQLiteMigrationApplication`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.2.0` / `0.3.0` / `0.4.0` が存在するが、Provider 5 候補は **`0.2.0` 固定**であり、`0.3.0` の `defer_foreign_keys`、`0.4.0` の 4 種 introspection（`table_info`/`foreign_key_list`/`index_list`/`index_info`）、および不変参照フィールド（`database`/`migration_set`）の `RequiresReplace` がいずれも欠落している。
- **(b) Takoserver 実装 vs staging 実証**: Takoserver は `0.4.0` を公開し `0.2.0`/`0.3.0` は `retainedForms` のみとしている。Core テストは通過しているものの staging 10-form 検証セットには含まれておらず、ライブ運用経路の検証は未完である。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.4.0` ベースで最新仕様を取り込み、`SQLiteDatabase/1.0.0/` 側の削除保護と対称になるよう参照保護条件を揃え、0-statement migration の扱いを明確化する。Provider の `RequiresReplace` 追加や Host の staging ライブ検証はそれぞれ独立に実施する。

### 4.4 `WorkerVersion`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.5.0`〜`0.8.0` の 4 版に分岐しているが、Provider 5 候補は **`0.5.0` 固定**であり、`containerBindings` や `ObjectBucket/0.3.0` 参照に対応していない。
- **(b) Takoserver 実装 vs staging 実証**: `0.5.0` は staging 実証済みである。一方 `0.6.0` は未登録であり、`0.7.0`/`0.8.0` は `forwardFamily` 限定の登録にとどまる。さらに `0.8.0` では秘密入力拒否および materializer 未接続の状態が残っている。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.8.0` ベースで機能面を揃えつつ、全 10 参照先を `1.0.0/` の完全 URL に一本化し、複線分岐を解消する。あわせて秘密値制約と Operation `error.code` 閉集合を補完する。Takoserver の materializer 結線・秘密処理対応および Provider の `containerBindings`/URL 更新は仕様策定とは別の実装作業とする。

### 4.5 `WorkerDeployment`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.4.0`〜`0.7.0` の 4 版があるが、Provider 5 候補は **`0.4.0` 固定**（選択対象 `WorkerVersion/0.5.0` のみ）であり、不変参照 `worker` に `RequiresReplace` が設定されていない。
- **(b) Takoserver 実装 vs staging 実証**: `0.4.0` は staging 実証済みだが、`0.5.0` は未登録、`0.6.0`/`0.7.0` は `forwardFamily` 限定であり `WorkerVersion/0.6.0` 選択脱落バグが存在する。さらに staging 継続欠陥として #6（2 件目 Deployment の削除滞留）および #5（並行 `QueueConsumer` CREATE 競合）が確認されている。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.7.0` ベースで参照先を `WorkerVersion/1.0.0/` に一本化し、過去に削除済みの sibling Deployment が新規・現行操作を阻害してはならないこと、および並行競合時の収束条件を規範として明記する。staging 欠陥 #5/#6 の修正と Provider の `RequiresReplace` 修正は各所有側の責任範囲とする。

### 4.6 `Container`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.1.0` と `0.2.0` がある。Provider 5 候補は `Container/0.2.0` 単体に対応済みだが、`WorkerVersion` が `0.5.0` 固定であるため Worker Binding 経路が結線されていない。
- **(b) Takoserver 実装 vs staging 実証**: Hosted Worker 経路では `0.1.0`/`0.2.0` ともに `retainedForms` 限定で WfP staging には未配備である。他方、個別 backend としては Cloudflare Containers R10、Self-Host Docker 11/11、および Native Linux OCI 実機 KVM `pve2` 再受入がいずれも PASS している。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.2.0` ベースとし、特定 Host に依存する表現を取り除いて Host 中立化を徹底し、registry/OCI `mediaType` の厳密化と物理退役時のソケット終端条件を明記する。Hosted Worker 経路での配備や `WorkerVersion` 結線は Host/Provider 側の独立作業である。

### 4.7 `ActorNamespace`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結版は `0.3.0` で Provider 5 候補も `0.3.0` を参照しているが、不変フィールド（`worker`/`class_name`）に `RequiresReplace` が付与されていない。
- **(b) Takoserver 実装 vs staging 実証**: `0.3.0` は staging `033d141c` で実証済み（DO SQLite + WSS Hibernation 3 連続コールド起床 PASS）である一方、Host 側 admission が `WorkerDeployment/0.4.0` および `WorkerVersion/0.5.0` に固定されており、上位 Cohort のバージョン更新に追従できていない。
- **(c) `1.0.0` 方針と分離境界**: `1.0.0` は `0.3.0` ベースで参照先を `1.0.0/` に更新し、管理面の lost-ACK・Operation `error.code` を補強するとともに、Hibernation コールド起床 ABI を明確化する。Host admission のバージョン固定解除と Provider の `RequiresReplace` 整備は各実装側の別作業として扱う。

---

## 5. Wave 1 完了範囲と Wave 2 / Wave 3 仕様策定ロードマップ

### 5.1 Wave 1（先行策定済み 6 種 — unfrozen pending）

Wave 1 では、他 Form からの被参照基盤となる 6 種の `1.0.0` 仕様書候補を先行策定対象とした。これらは [`spec/forms.freeze.json`](../spec/forms.freeze.json) へは追加しない（既存 `0.x` 凍結エントリは **30 件のまま不変**、Wave 1 完了後の未凍結候補は **6 pending**）。

1. [`ModuleWorker/1.0.0`](../spec/forms/ModuleWorker/1.0.0/index.md)
2. [`WorkerBundle/1.0.0`](../spec/forms/WorkerBundle/1.0.0/index.md)
3. [`StaticAssetBundle/1.0.0`](../spec/forms/StaticAssetBundle/1.0.0/index.md)
4. [`EdgeKVNamespace/1.0.0`](../spec/forms/EdgeKVNamespace/1.0.0/index.md)
5. [`SQLiteDatabase/1.0.0`](../spec/forms/SQLiteDatabase/1.0.0/index.md)
6. [`AtLeastOnceQueue/1.0.0`](../spec/forms/AtLeastOnceQueue/1.0.0/index.md)

### 5.2 Wave 2（優先差分 7 種の `1.0.0` 仕様策定）

Wave 1 の 6 種を土台として、バージョン分岐と実装差が大きい 7 種を依存順に策定する。

1. ストレージ・マイグレーション・実行資源基盤: `ObjectBucket` → `SQLiteMigrationSet` → `SQLiteMigrationApplication` → `Container`
2. Worker 構成・配備・ステートフル実行基盤: `ActorNamespace` → `WorkerVersion`（全 10 参照先を `1.0.0/` 一本化） → `WorkerDeployment`（`WorkerVersion/1.0.0/` 一本化）

### 5.3 Wave 3（残り依存・接続 5 種の `1.0.0` 仕様策定）

Wave 2 で `WorkerVersion/1.0.0/` および `WorkerDeployment/1.0.0/` の参照軸が確定した後、接続・トリガー・ワークフロー系の 5 種を策定する。

1. 公開経路: `WorkerEndpoint`、`WorkerCustomDomain`
2. 非同期起動・実行制御: `WorkerCronTrigger`、`QueueConsumer`、`DurableWorkflow`

### 5.4 凍結・公開・実装採用の分離手順

全 18 Kind の `1.0.0` 仕様書候補が揃った後も、次の段階はそれぞれ独立した判断・操作として分離する。

1. **仕様レビュー完了（ソース段階）**: 全 18 Kind の相互参照・6 観点チェック・`bun run check`（`check:edge-form-freeze` の `30 frozen / N pending` 状態を含む）を確認する。
2. **明示的 freeze（別判断）**: 公開準備が整った時点で初めて [`spec/forms.freeze.json`](../spec/forms.freeze.json) へ append-only で追記し、固定ハッシュを確定する。
3. **サイト公開（別判断）**: 公開者の明示操作として `edge.forms.takoform.com` へ反映し公開 readback を確認する。
4. **Host / Provider の独立採用（各所有側）**: 参照 Host（Takoserver）での `1.0.0/` 登録・実装・staging 検証、および Terraform/OpenTofu Provider での対応は、仕様公開とは独立にそれぞれのリポジトリで進める。
