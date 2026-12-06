# Edge Forms `1.0.0` 仕様レビューおよび参照 Host・Provider 対応情報

> **位置づけ**: 非規範の対応情報・レビュー記録（2026-11-30 観測）
>
> 本書は規範的な Form 契約書ではない。`takoform-forms`（`tako0614`）は多数あり得る Form 公開者の 1 つであり、仕様レビューおよび `1.0.0` 仕様書候補の策定は、いかなる Host のサポート、Terraform/OpenTofu Provider との互換性、URL 公開・凍結、または稼働配備を主張しない。また、本書は参照 Host や Provider の実装・設定を変更しない。

## 1. 文書の位置づけと現在地（2026-11-30 時点）

本書は、Edge 全 18 Kind について個別 `1.0.0` 仕様書（`https://edge.forms.takoform.com/forms/<Kind>/1.0.0/`）を策定するにあたり実施した 6 観点の規範レビュー結果と、2026-11-30 時点のクロスリポジトリ読取監査で確認された以下の実装・検証状況との対応差をまとめた非規範メモである。

- **検証済み参照 Host の一実装**: Takoserver（Host API v2 実装および staging 実証記録）
- **独立 Terraform/OpenTofu Provider**: `tako0614/takoform`（Provider 5.0.0 候補 PR #214）

**本ブランチの現在地**:

- **全 18 種すべての個別 `1.0.0` 仕様書候補を本ブランチに作成完了**（Wave 1 の 6 種、Wave 2 の 7 種、Wave 3 の 5 種すべてが `spec/forms/<Kind>/1.0.0/index.md` として配置済み）。
- **凍結状態**: [`spec/forms.freeze.json`](../spec/forms.freeze.json) は既存の `0.x` 凍結原本 **30 件のまま不変**であり、`bun run check:edge-form-freeze` の検証結果は **`30 frozen, 18 pending`** である。
- **別トラック分離**: `1.0.0` 仕様書候補の独立レビュー後の明示的 freeze、`edge-v2-forms` 公開、ならびに参照 Host・Provider 側の `1.0.0/` 採用および実装変更はいずれも未実施であり、別トラックの独立判断として扱う。

本ブランチでの作業および本書の範囲は次の不変条件を守る。

1. **既存 `0.x` 凍結原本の完全不変**: [`spec/forms.freeze.json`](../spec/forms.freeze.json) に記録された全 18 Kind / 30 URL の `0.x` 凍結原本（`spec/forms/<Kind>/0.*/index.md`）は一切編集しない。
2. **非自動移行**: `1.0.0` は各 Kind における独立した完全 URL であり、`0.x` からの自動移行・暗黙昇格・URL 置換は存在しない。利用者と Provider と Host は常に完全 URL 一致で契約を選ぶ。
3. **仕様策定と配備・公開・採用の分離**: 本書および `1.0.0` 仕様書候補の追加は、Host や Provider の実装・設定変更、ドキュメントサイト配備、URL 公開・freeze、または再 tag を伴わない。

---

## 2. 横断設計方針（Clean `1.0.0` Cohort・6 観点統一・引用可能仕様規約）

### 2.1 Clean `1.0.0` Cohort

`0.x` 系では段階的な機能追加と後方保持の過程で、参照先バージョンの複線分岐が累積した（例: `ObjectBucket 0.2.0 | 0.3.0`、`Container 0.1.0 | 0.2.0`、`WorkerVersion 0.5.0..0.8.0`、`WorkerDeployment 0.4.0..0.7.0`、`SQLiteMigrationSet 0.2.0..0.4.0`）。全 18 種の `1.0.0` 仕様書候補ではこれら過渡的な複線分岐を持ち込まず、**Clean `1.0.0` Cohort** として整理した。

- **相互参照の `1.0.0/` 既定一本化**: `1.0.0` の各 Form は、他 Form を参照するときの既定対象を `https://edge.forms.takoform.com/forms/<Kind>/1.0.0/` の完全 URL に一本化し、`0.x` の複線分岐を持ち込まない。
  - [`WorkerVersion 1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md) は [`ObjectBucket 1.0.0`](../spec/forms/ObjectBucket/1.0.0/index.md) および [`Container 1.0.0`](../spec/forms/Container/1.0.0/index.md) を含む全 10 種の既定参照先を `1.0.0/` に一本化した。
  - [`WorkerDeployment 1.0.0`](../spec/forms/WorkerDeployment/1.0.0/index.md) は [`WorkerVersion 1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md) を既定の選択対象とする。
- **将来 `1.x` 拡張向け不変原則と明示的後方互換ルール**: `1.0.0` 時点の既定参照先を `1.0.0/` に一本化しつつ、「参照対象 UID と受理済み exact Form URL の封じ込みおよび不変 snapshot 保持」「同一 `ModuleWorker` 上の single-active fence」「`SQLiteMigrationSet` の custody 専用境界」に加え、将来の `1.x` Form が自身の規範仕様で `1.0.0/` 対象契約に対する後方互換な追加的後継であることを明示宣言し、Host が双方の正規 Form URL を明示的に実装する場合に exact URL 一致で受理・封入する規則を統一し、将来の `1.x` 拡張時の連鎖バージョン更新爆発を防止した。

### 2.2 6 観点の統一レビュー基準

全 18 Kind の `1.0.0` 仕様書候補は、以下の 6 観点で欠落と不整合を点検・統一した。

| 観点 | `1.0.0` での統一基準 |
| --- | --- |
| 1. 入力（`spec` / `privateInputs`） | 閉じた JSON オブジェクトとして型・文字種・上限・正規化・相互排他・不変フィールドを明示する。`privateInputs` 不使用 Form は Host API v2 §7 に従い `privateInputs: false` を広告し、`privateInputs` の省略を必須とし、`{}` を含む存在を副作用前に `422 capability_required` で拒否する。 |
| 2. 出力（`output` / `observed`） | 初期値・更新境界・確定時点・不変 snapshot の一致範囲を明記する。未設定や未確定と空値の区別を曖昧にしない。 |
| 3. ライフサイクル（CREATE / PUT / DELETE） | 不変フィールド変更時の副作用前拒否と置換（Replace）手順を明記する。同一 `spec` PUT の冪等・非再取得再照合、削除保護（依存先存在時の `409 dependency_conflict`）、削除後の再登録境界を対称化する。 |
| 4. 失敗と応答喪失回復 | 管理面 lost-ACK、`reconciling` 状態遷移、`effect` の厳密定義、受理後 Operation の `error.code` 閉集合、および副作用前拒否と受理後失敗の切り分けを完備する。 |
| 5. Interface / Binding | TypeScript 型定義、ランタイム引数検証エラー（`TypeError` とドメインエラーの分離）、空入力・上限超過境界、退役・ドレイン時の隔離（例: `ctx.waitUntil` 隔離、in-flight batch 世代分離、安全な退役・強制フェンス付きリース境界、Container ソケット物理終端）を明記する。 |
| 6. `0.x` 境界 | `0.x` の誤記（旧 `v1` 記法・他 Form コピペ等）を修正し、`0.x` との非自動移行および完全 URL 独立性を明記する。Host 固有語彙を排除し Host 中立な表現に整える。 |

### 2.3 W3C TR / ActivityPub 水準の引用可能仕様規約

全 18 種の `1.0.0` 仕様書候補では、実装者・試験スイート・独立監査が条項単位で一意に引用できる仕様構造として次の規約を適用している。

- **正確な正規識別子と API 宣言**: 全 18 種の YAML frontmatter に、末尾スラッシュを含む正規 `formUrl: https://edge.forms.takoform.com/forms/<Kind>/1.0.0/` と `hostApi: forms.takoform.com/v2` を明記し、URL 正規化・リダイレクト・別名読み替えを禁止する。
- **安定した引用可能 ASCII セクションアンカー**: 全 18 種に `#conformance`、`#input`、`#private-inputs`、`#observed`、`#lifecycle`、`#recovery`、`#ownership`、`#interface` / `#runtime` / `#bindings` / `#selection`、`#compatibility` 等の安定 ASCII セクションアンカーを付与し、外部仕様・試験ケース・実装コードからの恒久的な条項引用を可能にする。
- **規範記述と非規範記述の明示分離**: 「〜しなければならない」（MUST）、「〜してはならない」（MUST NOT）、「〜してよい」（MAY）の規範語と、理解補助の `例（非規範）`・`注記（非規範）`（または `注（非規範）`）を明示的に分離し、非規範記述が適合要件を追加・緩和・変更しないことを明記する。
- **Clean `1.0.0` Cohort 相対クロスリンク**: 全 18 種を通じて他 Form へのアクティブな参照リンクはすべてクリック可能な相対リンク（`../../<Kind>/1.0.0/` および節アンカー）で統一されており、`0.x` へのアクティブな相対リンク依存は **0 件** である。

### 2.4 凍結前フィードバック反映（実装・実運用に基づく 7 項目の改善）

参照 Host（Takoserver WfP）・実アプリ（Yurucommu v2）・Provider 5 の実装および実機検証から得た 7 件の設計フィードバックを、凍結前の全該当 `1.0.0` 仕様書候補へ反映した。

| # | 改善内容 | 反映先 `1.0.0` 仕様書候補 |
| --- | --- | --- |
| 1 | **`observed.requiredDnsRecords` の導入**: 未検証または失効したカスタムドメインで必要な `TXT`/`CNAME` レコードを事業者中立な閉じた配列として返せるようにし、API / CLI / OpenTofu だけで DNS 設定を完結可能にした。 | `WorkerCustomDomain` |
| 2 | **強制フェンス付きリース境界と配備時検証／実行時ホットパスの分離**: サーバレス／isolate 基盤における安全な退役証明として「ランタイムによる物理的終了確認」に加え「単調 epoch／fencing token の同期強制遮断＋有界リース満了／権威ある失効」を明示し（`QueueConsumer` のバッチ lease 期限切れ回収を含む）、不変スナップショット検証は配備時義務・ホットパスは配備証明書＋epoch 照合（および Binding 遅延検証）で適合することを明確化した。 | `ModuleWorker`, `WorkerVersion`, `WorkerDeployment`, `ActorNamespace`, `DurableWorkflow`, `QueueConsumer`, `WorkerCronTrigger` |
| 3 | **ポータブルデータ面上限の現実化**: 主要クラウド／エッジ基盤と整合するポータブル上限として、`AtLeastOnceQueue.sendBatch` 合計上限を `256,000` bytes（`batch_too_large`）、`ActorNamespace` WebSocket の attachment 上限を `2,048` bytes・最大フレーム／outbound queue を `1,048,576` bytes（1 MiB）・同時接続下限を `1,000`（上限 `10,000`）へ整理した。 | `AtLeastOnceQueue`, `ActorNamespace` |
| 4 | **Artifact 取得時の安全な HTTPS→HTTPS リダイレクト許容**: GitHub Releases 等の CDN 配信を直接参照できるよう、最大 5 ホップ・HTTPS 限定・毎ホップ SSRF/TLS/admission 再検証・認証非転送・最終 `200` 本文の厳密 `sha256` 検証を条件に公開 HTTPS リダイレクト追従を許容した（Canonical Form URL のリダイレクト禁止は不変）。 | `WorkerBundle`, `StaticAssetBundle`, `SQLiteMigrationSet` |
| 5 | **将来 `1.x` 後方互換後継の明示受理ルール**: 参照先 Form URL の既定を `1.0.0/` に保ちつつ、将来の `1.x` 仕様が自身の規範仕様で `1.0.0/` 対象契約に対する後方互換な追加的後継を明示宣言し、Host が双方の正規 Form URL を明示的に実装する場合に exact URL 一致で受理・スナップショット封入する規則を統一した。 | `WorkerVersion`, `WorkerDeployment`, `SQLiteMigrationApplication`, `ActorNamespace`, `DurableWorkflow`, `QueueConsumer`, `WorkerEndpoint`, `WorkerCustomDomain`, `WorkerCronTrigger` |
| 6 | **未成立・無効果の失敗初期 Resource（`phase: "error"`, `observedGeneration: 0`, `effect: "none"`）の例外統一**: 初回 CREATE および後続の回復 PUT を通じて副作用・占有・custody が一切生じていないことが証明済みの未成立 `error` Attachment / Deployment / Namespace / Workflow は占有枠や親 `WorkerDeployment` の更新・削除を塞がない規則を全該当 Form に統一し、後続の回復 `PUT` 時の再検証（`ActorNamespace`/`DurableWorkflow` の ABI 再検査を含む）を義務付けた。 | `WorkerDeployment`, `QueueConsumer`, `WorkerEndpoint`, `WorkerCustomDomain`, `WorkerCronTrigger`, `ActorNamespace`, `DurableWorkflow` |
| 7 | **`ActorNamespace` Private SQL の安全なスキーマ進化 PRAGMA / Introspection 統一**: DDL を許可する Actor private SQL でも `SQLiteMigrationApplication/1.0.0` と同じ厳格境界（`PRAGMA defer_foreign_keys` 代入・4 種読取り専用 introspection・`main.sqlite_master`/`sqlite_schema` 読取り専用 `SELECT`）を許可した。 | `ActorNamespace` |

---

## 3. 全 18 Kind 総括マトリクス（全 18 種 `1.0.0` 仕様書候補作成完了・unfrozen pending）

2026-11-30 時点における全 18 Kind の `0.x` 凍結バージョン、独立 Provider（`tako0614/takoform`、Provider 5.0.0 候補 PR #214）の固定 URL、参照 Host（Takoserver）の実装・staging 証跡、および本ブランチに作成済みの各 `1.0.0` 仕様書候補における主な規範改善は以下のとおり。

### 3.1 Wave 1（被参照基盤 6 種 — `1.0.0` 仕様書候補作成済・unfrozen pending）

| # | Kind（`1.0.0` 仕様書候補） | `0.x` 凍結バージョン | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | 作成済み `1.0.0` 仕様書候補の主な規範改善 |
| --- | --- | --- | --- | --- | --- |
| 1 | [`ModuleWorker 1.0.0`](../spec/forms/ModuleWorker/1.0.0/index.md) | `0.3.0` | `0.3.0` | `0.3.0` 実装・staging `033d141c` 実証済 | 応答喪失回復章を新設、`observed` 初期値/更新境界、`ExecutionContext`/`ScheduledEvent` 型定義、`#runtime`/`#modules`/`#service-binding` アンカー、`ctx.waitUntil` 退役隔離を完備 |
| 2 | [`WorkerBundle 1.0.0`](../spec/forms/WorkerBundle/1.0.0/index.md) | `0.2.0` | `0.2.0`（`RequiresReplace` 対応済） | `0.2.0` 実装・staging 実証済 | `ModuleWorker/1.0.0/#modules` へ参照更新、旧 `v1` 誤記修正、同一 `spec` PUT の非再取得再照合、閉集合 `error.code` を完備 |
| 3 | [`StaticAssetBundle 1.0.0`](../spec/forms/StaticAssetBundle/1.0.0/index.md) | `0.2.0` | `0.2.0`（`RequiresReplace` + 旧 UID DELETE テスト済） | `0.2.0` 実装・staging ライブ未検証 | 旧 `v1` 誤記修正、`mediaType` 上限・大文字小文字保持、`observed.files` 完全一致および置換手順を明記 |
| 4 | [`EdgeKVNamespace 1.0.0`](../spec/forms/EdgeKVNamespace/1.0.0/index.md) | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging ライブ未検証 | SQLite コピペ誤記を削除、`expirationTtlSeconds`/`limit`/`prefix`/`metadata` エラー表の穴埋め、`effect` と不在観測 PUT 規則を完備 |
| 5 | [`SQLiteDatabase 1.0.0`](../spec/forms/SQLiteDatabase/1.0.0/index.md) | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging ライブ未検証 | 重複カラム名の `sql_error` 拒否、`TypeError` vs `numeric_out_of_range` vs `sql_error` 分離、位置 placeholder 規則、`sqlite_master`/`sqlite_temp_*` 禁止、`SQLiteMigrationApplication` 削除保護を完備 |
| 6 | [`AtLeastOnceQueue 1.0.0`](../spec/forms/AtLeastOnceQueue/1.0.0/index.md) | `0.2.0` | `0.2.0` | `0.2.0` 実装・staging 実証済（不正 `spec` で HTTP 500 欠陥あり） | Binding 章を独立化し重複削除記述を統合、`QueueProducer` TS 型定義、`delaySeconds`/空 body/空 batch エラー境界、`409 dependency_conflict` を明示 |

### 3.2 Wave 2（優先差分 7 種 — `1.0.0` 仕様書候補作成済・unfrozen pending）

| # | Kind（`1.0.0` 仕様書候補） | `0.x` 凍結バージョン | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | 作成済み `1.0.0` 仕様書候補の主な規範改善 |
| --- | --- | --- | --- | --- | --- |
| 7 | [`ObjectBucket 1.0.0`](../spec/forms/ObjectBucket/1.0.0/index.md) | `0.2.0`, `0.3.0` | **`0.2.0` 固定**（`0.3.0` 長さ未申告 stream 未対応） | `0.2.0` 実証済、`0.3.0` は未登録かつ `unknown` を返す seam のみ | `0.3.0` 準拠の長さ未申告 `ReadableStream<Uint8Array>` EOF 計数型 `put`/`uploadPart`、正常 EOF 後の応答喪失時確定所有権、9 関数 Binding 契約と閉集合エラー表、安定 ASCII アンカーを完備 |
| 8 | [`SQLiteMigrationSet 1.0.0`](../spec/forms/SQLiteMigrationSet/1.0.0/index.md) | `0.2.0`, `0.3.0`, `0.4.0` | **`0.2.0` 固定** | `0.4.0` を公開 `forms` とし `0.2.0`/`0.3.0` は `retainedForms` 降格済（現行 Provider 5 候補から新規 CREATE 不可） | `0.4.0` ベースで custody 専用境界（SQL 非解析・将来 `SQLiteMigrationApplication/1.x` からの不要連鎖バンプ防止）、BOM/重複キー拒否、取得セキュリティと閉集合 `error.code` を完備 |
| 9 | [`SQLiteMigrationApplication 1.0.0`](../spec/forms/SQLiteMigrationApplication/1.0.0/index.md) | `0.2.0`, `0.3.0`, `0.4.0` | **`0.2.0` 固定**（`defer_foreign_keys`・4 種 introspection 欠落、`database`/`migration_set` に `RequiresReplace` なし） | `0.4.0` 公開・`0.2.0`/`0.3.0` は `retainedForms` のみ、Core テスト済・staging 10-form 外 | `0.4.0` ベースの `PRAGMA defer_foreign_keys` 代入・4 種読取り専用 schema introspection（`table_info`/`foreign_key_list`/`index_list`/`index_info`）、1 ファイル 1 transaction・同一 DB 直列化、`SQLiteDatabase/1.0.0` 削除保護対称化を完備 |
| 10 | [`WorkerVersion 1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md) | `0.5.0`, `0.6.0`, `0.7.0`, `0.8.0` | **`0.5.0` 固定**（`containerBindings`・`ObjectBucket/0.3.0` 非対応） | `0.5.0` staging 実証済、`0.6.0` 未登録、`0.7.0`/`0.8.0` は `forwardFamily` 限定かつ `0.8.0` は秘密拒否・materializer 未接続 | `0.8.0` ベースで全 10 参照先を `1.0.0/` に一本化、不変スナップショット封入と再解釈禁止、Container への秘密/vars 非伝播、`privateInputs` 検証順序・非公開・保持喪失時の扱い、静的 Asset 探索規則と閉集合 `error.code` を完備 |
| 11 | [`WorkerDeployment 1.0.0`](../spec/forms/WorkerDeployment/1.0.0/index.md) | `0.4.0`, `0.5.0`, `0.6.0`, `0.7.0` | **`0.4.0` 固定**（`WorkerVersion/0.5.0` のみ、`worker` に `RequiresReplace` なし） | `0.4.0` staging 実証済、`0.5.0` 未登録、`0.6.0`/`0.7.0` は `forwardFamily` 限定かつ `WorkerVersion/0.6.0` 選択脱落バグあり、staging 継続欠陥 #6（2 件目削除滞留）・#5（並行 `QueueConsumer` 競合）あり | `0.7.0` ベースで `WorkerVersion/1.0.0/` 既定一本化（将来 `1.x` 後方互換後継ルール含む）、全バージョン跨ぎ single-active fence と削除済み履歴・未成立 `error` の非干渉、有効化前の全 weighted Version 整合性検証、即時配信と並行 Attachment 競合回避、原子的切替・安全な退役（強制フェンス付きリース境界含む）を完備 |
| 12 | [`Container 1.0.0`](../spec/forms/Container/1.0.0/index.md) | `0.1.0`, `0.2.0` | `0.2.0` 単体対応済だが `WorkerVersion/0.5.0` 固定のため Worker Binding 経路未結線 | Hosted Worker 経路は `0.1.0`/`0.2.0` とも `retainedForms` 限定・WfP staging 未配備；個別 backend として CF Containers R10・Self-Host Docker 11/11・Native Linux OCI 実機 KVM `pve2` 再受入 PASS | `0.2.0` ベースで基盤中立適合要件を明文化、registry/healthPath 厳密構文と 4 種 OCI/Docker `mediaType` 閉集合、`container.http` / `module-worker.container` 双方向 streaming・無 retry、30 秒 drain とソケット・プロセス物理退役、`outboundInternet` 両モード強制境界を完備 |
| 13 | [`ActorNamespace 1.0.0`](../spec/forms/ActorNamespace/1.0.0/index.md) | `0.3.0` | `0.3.0`（`worker`/`class_name` に `RequiresReplace` なし） | `0.3.0` staging `033d141c` 実証済（DO SQLite + WSS Hibernation 3 連続コールド起床 PASS）、ただし admission が `Deployment/0.4.0`・`Version/0.5.0` 固定 | `1.0.0/` 参照統一、Actor Class ABI・単一 writer 逐次実行・Hibernation コールド起床 ABI、Private SQL・Alarm・Host 所有 WebSocket 契約、データ面閉集合 `Error.name` 一覧と管理面 lost-ACK/並行制御を完備 |

### 3.3 Wave 3（依存・接続 5 種 — `1.0.0` 仕様書候補作成済・unfrozen pending）

| # | Kind（`1.0.0` 仕様書候補） | `0.x` 凍結バージョン | Provider 5 候補固定 URL | Takoserver 実装・staging 証跡 | 作成済み `1.0.0` 仕様書候補の主な規範改善 |
| --- | --- | --- | --- | --- | --- |
| 14 | [`WorkerEndpoint 1.0.0`](../spec/forms/WorkerEndpoint/1.0.0/index.md) | `0.3.0` | `0.3.0`（`hostname` 非公開・`worker` に `RequiresReplace` なし） | `0.3.0` staging 実証済 | `output` 割当て境界（受理前拒否時は未割当て・確定後は UID 存続中不変）、単一占有（未成立・無効果の `error` 例外を除く）、Deployment 削除結合と `409 resource_busy`/lost-ACK 回復を完備 |
| 15 | [`WorkerCustomDomain 1.0.0`](../spec/forms/WorkerCustomDomain/1.0.0/index.md) | `0.3.0` | `0.3.0`（正規化 `RequiresReplaceIf` 実装済） | **Host API v2 未実装・staging 証跡 0 件** | `hostname` 厳密文法・正規化、DNS 制御権の検証先行原則と `observed.requiredDnsRecords`・TLS 結合、Host 全体・全バージョン跨ぎ排他占有と他テナント衝突の不透明な `409 dependency_conflict` 拒否、複数ドメインおよび `WorkerEndpoint` 共存を完備 |
| 16 | [`WorkerCronTrigger 1.0.0`](../spec/forms/WorkerCronTrigger/1.0.0/index.md) | `0.3.0` | `0.3.0`（`worker` に `RequiresReplace` なし） | `0.3.0` 実装済だが `prepareAdmission` 不在・`Version/0.5.0` 固定・単独ライブ発火未検証・`LIMIT 1` + `*/5` 競合あり | 厳密な 5 フィールド UTC cron 文法、通常運用時の 1 分粒度評価（意図的スキップ・間引き禁止）、重複 `(worker, cron)` 禁止、事前 `scheduled` 整合性検証、原子的切替と確実な DELETE drain 境界を完備 |
| 17 | [`QueueConsumer 1.0.0`](../spec/forms/QueueConsumer/1.0.0/index.md) | `0.3.0` | `0.3.0`（自己 DLQ 未検査・`queue`/`worker` に `RequiresReplace` なし） | `0.3.0` 実装済だが不正 `spec` HTTP 500 欠陥・欠陥 #5 デッドロック・欠陥 #7 APAC 遅延・`0.4.0`/`0.5.0` 固定 | 循環 DLQ 検査（`dlq_cycle`）、4 つの削除・変更保護境界（`409 dependency_conflict`）、PUT 時の in-flight batch 世代分離、強制フェンス付きリース回収、`batch` 束縛 settlement メソッドと閉集合エラー（`unknown_batch`/`unknown_message`/`already_settled`）、再試行上限到達時の DLQ 転送障害境界を完備 |
| 18 | [`DurableWorkflow 1.0.0`](../spec/forms/DurableWorkflow/1.0.0/index.md) | `0.3.0` | `0.3.0`（`worker`/`class_name` に `RequiresReplace` なし） | `0.3.0` staging 実証済（複合 binding + `step.sleep` 再開→完了 PASS）、ただし `Deployment/0.4.0`・`Version/0.5.0` 固定 | 同一 `(worker, className)` 一意性、Caller Binding 5 操作と厳密 `DataDocument` 値モデル、`ready: false` 時の `workflow_not_ready` を含む閉集合 `Error.name`、`sendEvent` 境界、決定的 Replay・Step・owner fencing・安全な停止・退役検証を完備 |

---

## 4. Form ごとの実証範囲・契約差・未確定事項（非規範）

本章では、全 18 種 `1.0.0` 仕様書候補が揃った時点（2026-11-30）における参照 Host の実証範囲、独立 Provider 5.0.0 候補の契約差、優先 7 種の詳細ギャップ、および freeze・公開・実装採用前に残る未確定事項を明示的に切り分ける。

### 4.1 参照 Host（Takoserver）の実証範囲マトリクス（2026-11-30 観測）

| 実証区分 | 対象 Form（観測された `0.x` バージョン） | 2026-11-30 時点の確認内容・制約 |
| --- | --- | --- |
| **Live staging (`033d141c`) 実証済み（要注意欠陥あり含む）** | `ModuleWorker/0.3.0`、`WorkerBundle/0.2.0`、`AtLeastOnceQueue/0.2.0`、`ObjectBucket/0.2.0`、`WorkerVersion/0.5.0`、`WorkerDeployment/0.4.0`、`ActorNamespace/0.3.0`、`WorkerEndpoint/0.3.0`、`QueueConsumer/0.3.0`、`DurableWorkflow/0.3.0` | `ModuleWorker`/`WorkerBundle`/`ObjectBucket/0.2.0`/`WorkerEndpoint` は staging 通過。`ActorNamespace`（DO SQLite + WSS Hibernation 3 連続コールド起床 PASS）と `DurableWorkflow`（複合 binding + `step.sleep` 再開→完了 PASS）も実証済だが admission が `Deployment/0.4.0`・`Version/0.5.0` 固定。`AtLeastOnceQueue`/`QueueConsumer` に不正 `spec` HTTP 500 欠陥、`WorkerDeployment`/`QueueConsumer` に欠陥 #5（並行競合）・#6（2 件目削除滞留）・#7（APAC 遅延）あり。 |
| **Live staging 未検証 / Core テスト止まり** | `StaticAssetBundle/0.2.0`、`EdgeKVNamespace/0.2.0`、`SQLiteDatabase/0.2.0`、`SQLiteMigrationSet/0.4.0`、`SQLiteMigrationApplication/0.4.0`、`WorkerCronTrigger/0.3.0` | `StaticAssetBundle`・`EdgeKVNamespace`・`SQLiteDatabase` は実装済みだが staging ライブ未検証。`SQLiteMigrationSet`/`SQLiteMigrationApplication` は `0.4.0` 公開・Core テスト済だが staging 10-form 外。`WorkerCronTrigger` は `prepareAdmission` 不在・`Version/0.5.0` 固定・単独ライブ発火未検証・`LIMIT 1` + `*/5` 競合あり。 |
| **単体 Backend 実証済だが Hosted Worker Binding 未結線** | `Container/0.1.0`, `0.2.0` | 個別 backend（Cloudflare Containers R10・Self-Host Docker 11/11・Native Linux OCI 実機 KVM `pve2` 再受入）は PASS。一方、Hosted Worker 経路では `0.1.0`/`0.2.0` とも `retainedForms` 限定・WfP staging 未配備であり、Worker Binding 経路が未結線。 |
| **最新 `0.x` が Host 上で未登録または未結線** | `ObjectBucket/0.3.0`、`WorkerVersion/0.8.0`（および `0.6.0`/`0.7.0`）、`WorkerDeployment/0.5.0..0.7.0` | `ObjectBucket/0.3.0` は未登録かつ `unknown` を返す seam のみ。`WorkerVersion/0.8.0` は `forwardFamily` 限定かつ秘密拒否・materializer 未接続。`WorkerDeployment/0.6.0`/`0.7.0` も `forwardFamily` 限定で `WorkerVersion/0.6.0` 選択脱落バグあり。 |
| **Host API v2 未実装** | `WorkerCustomDomain` | Takoserver において **Host API v2 未実装・staging 証跡 0 件**。 |

> **注記（非規範）**: 上記はいずれも既存 `0.x` に関する観測結果であり、`1.0.0` URL（全 18 種）はいずれの Host でもまだ登録・実装・検証されていない。

### 4.2 Provider 5.0.0 候補（PR #214）の固定 `0.x` URL ギャップと `RequiresReplace` 欠落

2026-11-30 時点の独立 Provider（`tako0614/takoform`、Provider 5.0.0 候補 PR #214）では、最新 `0.x` および `1.0.0` 規範契約との間に以下の具体的な契約差が確認されている。

1. **旧 `0.x` 固定 URL による機能・受付ギャップ（5 種）**:
   - `ObjectBucket` — **`0.2.0` 固定**（`0.3.0` の長さ未申告 stream 経路に未対応）。
   - `SQLiteMigrationSet` — **`0.2.0` 固定**（Takoserver で `0.2.0`/`0.3.0` は `retainedForms` 降格済みのため、現行 Provider 5 候補と現行 Takoserver の組合せでは新規 CREATE 不可）。
   - `SQLiteMigrationApplication` — **`0.2.0` 固定**（`0.3.0` の `defer_foreign_keys` および `0.4.0` の 4 種 introspection が欠落）。
   - `WorkerVersion` — **`0.5.0` 固定**（`containerBindings` および `ObjectBucket/0.3.0` 参照に非対応。結果として単体対応済みの `Container/0.2.0` も Worker Binding 経路が未結線）。
   - `WorkerDeployment` — **`0.4.0` 固定**（選択対象が `WorkerVersion/0.5.0` のみに固定）。
2. **不変フィールドに対する `RequiresReplace` 欠落および事前検証不足（7 種）**:
   - `SQLiteMigrationApplication`（`database` / `migration_set`）、`WorkerDeployment`（`worker`）、`ActorNamespace`（`worker` / `class_name`）、`WorkerEndpoint`（`worker`、加えて `hostname` 非公開）、`WorkerCronTrigger`（`worker`）、`QueueConsumer`（`queue` / `worker`、加えて自己 DLQ 未検査）、`DurableWorkflow`（`worker` / `class_name`）。

### 4.3 優先 7 種の詳細ギャップ分析（Wave 2）

Wave 2 の 7 種は、`0.x` 最新凍結バージョン・Provider 5.0.0 候補（PR #214）・参照 Host（Takoserver）の間で URL バージョン固定差や実装未結線が集中していた。以下では各 Kind について **(a) `0.x` 最新凍結バージョン vs Provider 5 候補固定 URL の差**、**(b) Takoserver 実装 vs staging 実証の差**、**(c) 作成済み `1.0.0` 仕様書候補の採用内容と分離境界** を整理する。

#### 4.3.1 `ObjectBucket`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.2.0` と `0.3.0`（長さ未申告 stream 対応）が存在するが、Provider 5 候補は **`0.2.0` 固定**であり `0.3.0` の長さ未申告 stream 経路に未対応である。
- **(b) Takoserver 実装 vs staging 実証**: `0.2.0` は実装・staging 実証済みである一方、`0.3.0` は公開 Form として未登録であり、`unknown` を返す seam のみにとどまる。
- **(c) 作成済み `1.0.0` と分離境界**: [`ObjectBucket 1.0.0`](../spec/forms/ObjectBucket/1.0.0/index.md) は `0.3.0` 相当の長さ未申告 `ReadableStream<Uint8Array>` EOF 計数型 `put` / `uploadPart` と正常 EOF 後の応答喪失時所有権を単一契約に統合した。`0.2.0` との互換や Takoserver 側の `0.3.0`/`1.0.0` 実装・Provider 側の URL 対応は各所有リポジトリの独立作業として切り分ける。

#### 4.3.2 `SQLiteMigrationSet`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.2.0` / `0.3.0` / `0.4.0` の 3 バージョンがあるが、Provider 5 候補は **`0.2.0` 固定**である。
- **(b) Takoserver 実装 vs staging 実証**: Takoserver は `0.4.0` を公開 `forms` とし、`0.2.0`/`0.3.0` を既存保持専用の `retainedForms` へ降格済みである。この結果、現行 Provider 5 候補と現行 Takoserver の組合せでは新規 CREATE が拒否される不整合が生じている。
- **(c) 作成済み `1.0.0` と分離境界**: [`SQLiteMigrationSet 1.0.0`](../spec/forms/SQLiteMigrationSet/1.0.0/index.md) は `0.4.0` ベースで Operation `error.code` 閉集合を整備し、SQLite 実行側（`SQLiteMigrationApplication`）の拡張だけでバイト列保管専用の `SQLiteMigrationSet` が不要な連鎖バンプを強いられないよう custody 専用境界を明記した。Takoserver 公開登録と Provider の URL 追従は別作業である。

#### 4.3.3 `SQLiteMigrationApplication`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.2.0` / `0.3.0` / `0.4.0` が存在するが、Provider 5 候補は **`0.2.0` 固定**であり、`0.3.0` の `defer_foreign_keys`、`0.4.0` の 4 種 introspection（`table_info`/`foreign_key_list`/`index_list`/`index_info`）、および不変参照フィールド（`database`/`migration_set`）の `RequiresReplace` がいずれも欠落している。
- **(b) Takoserver 実装 vs staging 実証**: Takoserver は `0.4.0` を公開し `0.2.0`/`0.3.0` は `retainedForms` のみとしている。Core テストは通過しているものの staging 10-form 検証セットには含まれておらず、ライブ運用経路の検証は未完である。
- **(c) 作成済み `1.0.0` と分離境界**: [`SQLiteMigrationApplication 1.0.0`](../spec/forms/SQLiteMigrationApplication/1.0.0/index.md) は `0.4.0` ベースの最新仕様を取り込み、[`SQLiteDatabase 1.0.0`](../spec/forms/SQLiteDatabase/1.0.0/index.md) 側の削除保護と対称になるよう参照保護条件を揃え、1 ファイル 1 transaction 実行と同一 DB 上の直列化・0-statement の扱いを明確化した。Provider の `RequiresReplace` 追加や Host の staging ライブ検証はそれぞれ独立に実施する。

#### 4.3.4 `WorkerVersion`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.5.0`〜`0.8.0` の 4 バージョンに分岐しているが、Provider 5 候補は **`0.5.0` 固定**であり、`containerBindings` や `ObjectBucket/0.3.0` 参照に対応していない。
- **(b) Takoserver 実装 vs staging 実証**: `0.5.0` は staging 実証済みである。一方 `0.6.0` は未登録であり、`0.7.0`/`0.8.0` は `forwardFamily` 限定の登録にとどまる。さらに `0.8.0` では秘密入力拒否および materializer 未接続の状態が残っている。
- **(c) 作成済み `1.0.0` と分離境界**: [`WorkerVersion 1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md) は `0.8.0` ベースで機能面を揃えつつ、全 10 参照先を `1.0.0/` の完全 URL に一本化して複線分岐を解消し、不変スナップショット封入・Container への秘密/vars 非伝播・秘密入力検証順序・閉集合 `error.code` を完備した。Takoserver の materializer 結線・秘密処理対応および Provider の `containerBindings`/URL 更新は仕様策定とは別の実装作業とする。

#### 4.3.5 `WorkerDeployment`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.4.0`〜`0.7.0` の 4 バージョンがあるが、Provider 5 候補は **`0.4.0` 固定**（選択対象 `WorkerVersion/0.5.0` のみ）であり、不変参照 `worker` に `RequiresReplace` が設定されていない。
- **(b) Takoserver 実装 vs staging 実証**: `0.4.0` は staging 実証済みだが、`0.5.0` は未登録、`0.6.0`/`0.7.0` は `forwardFamily` 限定であり `WorkerVersion/0.6.0` 選択脱落バグが存在する。さらに staging 継続欠陥として #6（2 件目 Deployment の削除滞留）および #5（並行 `QueueConsumer` CREATE 競合）が確認されている。
- **(c) 作成済み `1.0.0` と分離境界**: [`WorkerDeployment 1.0.0`](../spec/forms/WorkerDeployment/1.0.0/index.md) は `0.7.0` ベースで参照先を [`WorkerVersion 1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md) に一本化し、全バージョン跨ぎ single-active fence と削除済み履歴の非干渉、有効化前の全 weighted Version 整合性検証、即時配信および並行 Attachment 競合回避を規範として明記した。staging 欠陥 #5/#6 の修正と Provider の `RequiresReplace` 修正は各所有側の責任範囲とする。

#### 4.3.6 `Container`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.1.0` と `0.2.0` がある。Provider 5 候補は `Container/0.2.0` 単体に対応済みだが、`WorkerVersion` が `0.5.0` 固定であるため Worker Binding 経路が結線されていない。
- **(b) Takoserver 実装 vs staging 実証**: Hosted Worker 経路では `0.1.0`/`0.2.0` ともに `retainedForms` 限定で WfP staging には未配備である。他方、個別 backend としては Cloudflare Containers R10、Self-Host Docker 11/11、および Native Linux OCI 実機 KVM `pve2` 再受入がいずれも PASS している。
- **(c) 作成済み `1.0.0` と分離境界**: [`Container 1.0.0`](../spec/forms/Container/1.0.0/index.md) は `0.2.0` ベースで特定 Host に依存する表現を取り除いて基盤中立化を徹底し、registry/healthPath 構文・4 種 OCI/Docker `mediaType` 閉集合、`container.http`/`module-worker.container` 双方向 streaming、30 秒 drain とプロセス・ソケット物理退役、ならびに `outboundInternet` 両モードの強制境界を明記した。Hosted Worker 経路での配備や `WorkerVersion` 結線は Host/Provider 側の独立作業である。

#### 4.3.7 `ActorNamespace`

- **(a) `0.x` 最新 vs Provider 5 候補**: 凍結バージョンは `0.3.0` で Provider 5 候補も `0.3.0` を参照しているが、不変フィールド（`worker`/`class_name`）に `RequiresReplace` が付与されていない。
- **(b) Takoserver 実装 vs staging 実証**: `0.3.0` は staging `033d141c` で実証済み（DO SQLite + WSS Hibernation 3 連続コールド起床 PASS）である一方、Host 側 admission が `WorkerDeployment/0.4.0` および `WorkerVersion/0.5.0` に固定されており、上位 Cohort のバージョン更新に追従できていない。
- **(c) 作成済み `1.0.0` と分離境界**: [`ActorNamespace 1.0.0`](../spec/forms/ActorNamespace/1.0.0/index.md) は `0.3.0` ベースで参照先を `1.0.0/` に更新し、管理面の lost-ACK・並行制御・Operation `error.code` を補強するとともに、単一 writer 逐次実行・Hibernation コールド起床 ABI・Private SQL・Alarm・Host 所有 WebSocket・データ面エラーコード閉集合を明文化した。Host admission のバージョン固定解除と Provider の `RequiresReplace` 整備は各実装側の別作業として扱う。

### 4.4 freeze・公開・実装採用前の未確定事項（Open Items）

全 18 種の `1.0.0` 仕様書候補が本ブランチに揃った段階で、freeze および公開・実装採用へ進む前に解決・判断が必要な未確定事項は次の 4 点である。

1. **全 18 種 `1.0.0` 仕様書候補の独立レビュー**: 全 18 種の規範整合性、6 観点の統一基準、相互参照リンク、安定 ASCII アンカー、閉集合 `error.code` の重複・漏れ、および `bun run check` 通過を独立レビューで確認する。
2. **オペレータ／公開者による明示的な freeze 判断**: 仕様レビュー完了後、[`spec/forms.freeze.json`](../spec/forms.freeze.json) へ `1.0.0` 18 件を append-only で追記してバイト列ハッシュを固定するかは、公開者の明示的判断を待つ（現時点は `30 frozen, 18 pending` のまま維持）。
3. **`edge-v2-forms` 公開（`edge.forms.takoform.com`）**: freeze 確定後に公開者の明示的操作として `edge-v2-forms` へ公開し、公開 URL の readback 検証を行う。ブランチ上のファイル追加や freeze だけでは公開されない。
4. **参照 Host・独立 Provider の別トラック採用（非自動移行）**: Takoserver での `1.0.0/` 登録・実装・staging 実証（未実装の `WorkerCustomDomain` や未結線の `Container`/`ObjectBucket`/`WorkerVersion` を含む）および独立 Provider（`tako0614/takoform`）での `1.0.0/` URL・`RequiresReplace` 対応は、それぞれ所有リポジトリの独立トラックで実施し、既存 `0.x` Resource を自動移行しない。

---

## 5. 全 18 種 `1.0.0` 仕様書候補一覧と今後のマイルストーン

### 5.1 本ブランチに作成済みの全 18 種 `1.0.0` 仕様書候補（`30 frozen, 18 pending`）

全 18 種すべてが `spec/forms/<Kind>/1.0.0/index.md` として作成済みであり、[`spec/forms.freeze.json`](../spec/forms.freeze.json) は既存 `0.x` 30 件のまま不変である。

**Wave 1（被参照基盤 6 種）**:

1. [`ModuleWorker/1.0.0`](../spec/forms/ModuleWorker/1.0.0/index.md)
2. [`WorkerBundle/1.0.0`](../spec/forms/WorkerBundle/1.0.0/index.md)
3. [`StaticAssetBundle/1.0.0`](../spec/forms/StaticAssetBundle/1.0.0/index.md)
4. [`EdgeKVNamespace/1.0.0`](../spec/forms/EdgeKVNamespace/1.0.0/index.md)
5. [`SQLiteDatabase/1.0.0`](../spec/forms/SQLiteDatabase/1.0.0/index.md)
6. [`AtLeastOnceQueue/1.0.0`](../spec/forms/AtLeastOnceQueue/1.0.0/index.md)

**Wave 2（優先差分 7 種）**:

7. [`ObjectBucket/1.0.0`](../spec/forms/ObjectBucket/1.0.0/index.md)
8. [`SQLiteMigrationSet/1.0.0`](../spec/forms/SQLiteMigrationSet/1.0.0/index.md)
9. [`SQLiteMigrationApplication/1.0.0`](../spec/forms/SQLiteMigrationApplication/1.0.0/index.md)
10. [`WorkerVersion/1.0.0`](../spec/forms/WorkerVersion/1.0.0/index.md)
11. [`WorkerDeployment/1.0.0`](../spec/forms/WorkerDeployment/1.0.0/index.md)
12. [`Container/1.0.0`](../spec/forms/Container/1.0.0/index.md)
13. [`ActorNamespace/1.0.0`](../spec/forms/ActorNamespace/1.0.0/index.md)

**Wave 3（依存・接続 5 種）**:

14. [`WorkerEndpoint/1.0.0`](../spec/forms/WorkerEndpoint/1.0.0/index.md)
15. [`WorkerCustomDomain/1.0.0`](../spec/forms/WorkerCustomDomain/1.0.0/index.md)
16. [`WorkerCronTrigger/1.0.0`](../spec/forms/WorkerCronTrigger/1.0.0/index.md)
17. [`QueueConsumer/1.0.0`](../spec/forms/QueueConsumer/1.0.0/index.md)
18. [`DurableWorkflow/1.0.0`](../spec/forms/DurableWorkflow/1.0.0/index.md)

### 5.2 今後のマイルストーン（レビュー・凍結・公開・実装採用の分離手順）

全 18 種の仕様書候補作成が完了した後の各マイルストーンは、それぞれ独立した判断・操作として分離して進める。

1. **独立仕様レビューとソース検証（未実施）**: 全 18 種の 6 観点チェック・相互参照・引用アンカー整合・`bun run check`（`check:boundary`、`check:edge-form-freeze` の `30 frozen, 18 pending`、ページソース検証等を含む）を完了する。
2. **明示的 freeze（別判断・未実施）**: 独立レビュー完了後、オペレータ／公開者の明示的判断により [`spec/forms.freeze.json`](../spec/forms.freeze.json) へ 18 件を append-only で追記し、不変ハッシュを確定する。
3. **`edge-v2-forms` サイト公開（別判断・未実施）**: 公開者の明示的操作として `edge.forms.takoform.com` へ公開し、公開 URL の readback を確認する。
4. **Host / Provider の独立採用（各所有側・別トラック）**: 参照 Host（Takoserver）での `1.0.0/` 登録・実装・staging 実証、および独立 Terraform/OpenTofu Provider（`tako0614/takoform`）での `1.0.0/` 対応は、既存 `0.x` Resource を自動移行しない原則のもと、各所有リポジトリで独立に進める。

---

## 6. Takoform v1（`takoform.com/v1`）適合整理（2026-12-04 更新）

2026-12-04 に、未凍結の Edge Forms `1.0.0` 仕様書候補全 18 種、Edge Meters `1.0.0` 仕様書候補（[`spec/meters/1.0.0/index.md`](../spec/meters/1.0.0/index.md)）、および文書検証・凍結スクリプト（[`scripts/edge-v2-docs.mjs`](../scripts/edge-v2-docs.mjs)・[`scripts/edge-form-freeze.mjs`](../scripts/edge-form-freeze.mjs)）を、旧 Host API v2（`forms.takoform.com/v2`）から **Takoform v1 Core Protocol / Authoring Contracts / Settlement Profile（`takoform.com/v1`）** へ全面整合させた。既存の `0.x` 凍結原本 30 件は一切変更せず、[`spec/forms.freeze.json`](../spec/forms.freeze.json) も引き続き意図的に未凍結（**`30 frozen, 19 pending`** — Edge Forms `1.0.0` 18 件 + Edge Meters `1.0.0` 1 件）のまま維持している。

| 項目 | 旧 `0.x` / Host API v2 記述 | `1.0.0` 仕様書候補（`takoform.com/v1` 適合後） |
| --- | --- | --- |
| Frontmatter `hostApi`・検証規則 | 全バージョン一律 `forms.takoform.com/v2` | `0.x` Form は `forms.takoform.com/v2` を厳格保持し、`>= 1.0.0` Form は **`hostApi: takoform.com/v1`** を必須化（`scripts/edge-v2-docs.mjs` およびテストで双方を強制）。 |
| プロトコル参照・ライセンス・成熟度 | `Takoform Host API v2`（`/spec/host-api/v2/http`、`#retry`、`#private-inputs`） | **[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)**（`#7-idempotency`、`#8-private-inputs`）へ更新。各 `1.0.0` 仕様書 §1 に未凍結の候補仕様（Draft candidate）および MIT License（`LICENSE`）を明記（`authoring.md §1`）。 |
| Discovery・Form カタログ | `GET /support`（`supported: true`、`privateInputs`） | **`GET {root}/forms`** の `FormSupport`（`form`、`update: true`、`privateInputs`、`interfaces`）および **`GET /.well-known/takoform`**（`Discovery.privateInputs`、`Discovery.limits.replayWindowSeconds`）へ統一。 |
| 隔離境界と参照エラー | `同一 Host・同一 Space` | **`同一 Host・同一 Principal 名前空間`** へ統一。参照先不存在・参照不能は `422 reference-not-found`、参照可能だが必要な変更・接続権限欠如は `403 forbidden`（`http.md §3.1`・`§5.6`）。 |
| Resource・Operation 状態モデル | `observedGeneration`、`status: "reconciling"`、一部 Form で `waiting_input` | **`confirmed`**（未確定時 `confirmed: null`、確定後 `confirmed.generation`・`confirmed.spec`）、**`Resource.lastError`**（`phase: "error"` 中に保持）、および **3 状態 Operation（`status: "pending" \| "succeeded" \| "failed"`）＋真偽値 `reconciling`**（結果不明時は `status: "pending"`・`reconciling: true`・`effect: "unknown"`、部分進捗中は `reconciling: false`・`effect: "partial"`）へ統一。`Container 1.0.0`（および関連 Form）の `waiting_input` を廃止し、一時 `privateInputs` 失効時は Core `error.code: "private_inputs_expired"`（保持秘密喪失時は Form `secret_unavailable`）で `failed` 終了し明示的 `PUT` で再提出する方式へ統一。 |
| `PUT` 冪等 no-op・`Expected-Generation`・`?refresh=true` | 同一 `spec` `PUT` でも毎回新 Operation を作成 | `PUT` / `DELETE` で **`Idempotency-Key`** と **`Expected-Generation`**（不一致時 `412 generation-mismatch`）を必須化。`phase: "idle"`・`confirmed !== null`・正規化 `spec === confirmed.spec`・`privateInputs` 省略・`force !== true` では新 generation / Operation を作らず **`204 No Content`**（`Idempotency-Key` 再送も `204`）を返し、明示的再照合は **`force: true`**（または `phase: "error"` / `confirmed: null` からの回復 `PUT`）を用いる。**`GET {root}/resources/{uid}?refresh=true`** は非破壊ライブ照会とし、`pending`/`deleting` は `409 resource-busy`、到達不能は既存 `observed`/`observedAt` 非上書きで `503 temporarily-unavailable`、権威ある不在は HTTP `404` ではなく `200` の `observed` で表現する。 |
| RFC 9457 Problem 種別と `privateInputs`・重複キー | `snake_case` Problem 名、`422 capability_required`、非文字列 `privateInputs` を `422`、重複キー一律拒否 | **`https://takoform.com/v1/problems/{name}`** のハイフン区切りスラッグ（`400 invalid-request`、`401 unauthenticated`、`403 forbidden`、`404 not-found`、`409 name-conflict`、`409 resource-busy`、`409 dependency-conflict`、`409 idempotency-conflict`、`412 generation-mismatch`、`422 invalid-spec`、`422 reference-not-found`、`429 rate-limited`、`503 temporarily-unavailable`）へ統一。`422 capability_required` を **`422 invalid-spec`** へ置換し、`privateInputs` 内の非文字列メンバー値は **`400 invalid-request`** とした（`http.md §8`）。複数前提条件の同時違反は `http.md §10.2` に従い任意の該当 `4xx` を許容し、重複 JSON キーは `http.md §1.3`（クライアント送信禁止、Host は単一パース結果に基づき `400 invalid-request` 拒否または最後値採用）へ整合させた。Form 定義 `Operation.error.code` およびデータ面エラーコードは引き続き `snake_case` を維持する。 |
| SSRF 保護・データアクセスと離脱猶予 | 未明文化または個別記述 | 外部コード・アーティファクト・公開 OCI レジストリ取得に対し **`authoring.md §2.6`**（userinfo なし HTTPS、DNS 解決・全リダイレクトでの実効 IP 検証による SSRF 遮断、環境由来認証情報の非転送）を明記。全 18 種に **`authoring.md §2.7`**（ステートフル Form の `PUT` 不要なデータ読取／エクスポート・移行経路と Settlement 離脱猶予 `Resource.settlement.exitDeadline` 中の `paused: true` 挙動、ならびに無データ Attachment / 一時実行 Form における `paused: true` の非破壊停止と無償明示的 `DELETE` 保証）を整備した。 |
| 凍結状態 | `30 frozen, 18 pending`（2026-11-30 時点） | [`spec/forms.freeze.json`](../spec/forms.freeze.json) は既存の `0.x` 30 件のまま不変とし、全 18 種の Edge Forms `1.0.0` 候補および Edge Meters `1.0.0` 候補（[`spec/meters/1.0.0/index.md`](../spec/meters/1.0.0/index.md)）の計 19 件は独立レビューおよび明示的 freeze 判断まで未凍結（`30 frozen, 19 pending`）として保持していた。 |

---

## 7. Stage 1: Draft Settlement 分離と Edge Forms `1.0.0` 全 18 種凍結（2026-12-05 更新）

2026-12-05 に、Stage 1（Option A）として全 18 種の Edge Forms `1.0.0` 仕様書から Draft 状態の Settlement Profile 固有のフィールド名・経路リテラル（`Resource.settlement.exitDeadline`、`Resource.settlement.paused: true`、`paused: false`、`Allowance.stoppedAt`、`POST {root}/resources/{uid}/billing`、`/fund`・`/billing`）を振る舞いベースの表現へ分離し、規範要件（退出猶予中の `PUT` 不要・`output` への秘密非露出・`GET`/`?refresh=true`/課金先切替/無償 `DELETE` の維持・一時停止による永続データ非破壊と課金再有効化時の復帰）を完全に保持したまま、各仕様書の成熟度表記を `版固定の安定仕様（Stable 1.0.0）` へ更新した。

- **凍結結果（`48 frozen, 1 pending`）:** [`spec/forms.freeze.json`](../spec/forms.freeze.json) の既存 `0.x` 凍結原本 30 件は一切変更せず、全 18 種の Edge Forms `1.0.0`（`spec/forms/*/1.0.0/index.md`）を append-only で追記し、計 **48 件を凍結**した。
- **Edge Meters `1.0.0` の未凍結維持:** [`spec/meters/1.0.0/index.md`](../spec/meters/1.0.0/index.md) は Takoform の Draft `settlement.md` と歩調を合わせるため意図的に未凍結（Draft / pending 1 件）のまま維持している。
- **非公開・非配備の区別:** ローカルの凍結マニフェスト更新は `edge.forms.takoform.com` への公開配備や Host / Provider 対応の主張ではない。

---

## 8. Stage 2: Edge Meters `1.0.0` 安定化・凍結および個別 Meter `ExactUrl` ページ生成（2026-12-06 更新）

2026-12-06 に、[`spec/meters/1.0.0/index.md`](../spec/meters/1.0.0/index.md) の成熟度表記を `版固定の安定仕様（Stable, 2026-12-06 / 凍結済み正規仕様）` へ昇格させ、全 23 種の正規 Meter `ExactUrl`（`https://edge.forms.takoform.com/meters/<slug>/1.0.0`、末尾スラッシュなし）を一切変更せず [`spec/forms.freeze.json`](../spec/forms.freeze.json) へ append-only で追記した。

- **凍結結果（`49 frozen, 0 pending`）:** 既存凍結原本 48 件（`0.x` 30 件 + `1.0.0` Forms 18 件）は一切変更せず、`https://edge.forms.takoform.com/meters/1.0.0/`（`spec/meters/1.0.0/index.md`）を 49 件目として凍結した。
- **個別 Meter URL の直接 HTTP 200 解決:** サイト生成器（[`scripts/edge-v2-docs.mjs`](../scripts/edge-v2-docs.mjs)・[`scripts/edge-form-pages-vitepress.mjs`](../scripts/edge-form-pages-vitepress.mjs)）および配備後 readback（[`scripts/deploy.mjs`](../scripts/deploy.mjs)）を拡張し、`/meters/1.0.0/` 全文仕様ページに加え、全 23 種の個別 Meter ページを末尾スラッシュなしの正規 `ExactUrl`（`/meters/<slug>/1.0.0` → `meters/<slug>/1.0.0.html`）および末尾スラッシュ付き（`/meters/<slug>/1.0.0/` → `meters/<slug>/1.0.0/index.html`）の双方で Cloudflare Static Assets（`html_handling: "auto-trailing-slash"`）から直接 HTTP 200 配信できるようにした。
- **非公開・非配備の区別:** ローカルの凍結およびページ生成確認は `edge.forms.takoform.com` への公開配備や Host / Provider 対応の主張ではなく、本番公開は独立した `edge-v2-forms` 配備手順で実施する。
