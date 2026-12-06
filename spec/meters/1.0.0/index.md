---
title: Edge Meters 1.0.0
description: Takoform v1 Settlement Profile 向けに Edge Forms 1.0.0 の利用量を計測する中立な Meter ExactUrl 正規仕様。
hostApi: takoform.com/v1
---

# Edge Meters 1.0.0

## 1. 目的、範囲、状態、ライセンス {#conformance}

本書は、[Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement) および [Takoform v1 Authoring Contracts 第 4 節](https://takoform.com/spec/v1/authoring#4-authoring-meters) に準拠し、Edge Forms 1.0.0 が消費する計算・ストレージ・通信・メッセージングの物理的または論理的利用量を計測する正規 Meter `ExactUrl` 群を定める。

- 状態：**版固定の安定仕様（Stable, 2026-12-06 / 凍結済み正規仕様）**。本文書の存在・公開は、特定の Host または Provider の対応・稼働・公開を主張しない。
- ライセンス：MIT License（リポジトリ直下の `LICENSE` に従う）。
- 本仕様は「何を・どのように非負整数として計測するか」のみを定義し、通貨、単価、課金精度、税、無料枠、または支払い手段は一切定義しない（それらは各 Host の `Offering` が独立して宣言する）。
- 本仕様において「〜しなければならない」「〜してはならない」「〜してよい」は規範要件を表す。

## 2. 共通の集約区間と境界分割規則 {#aggregation}

本書のすべての Meter `ExactUrl` は、次の共通集約・境界分割規則に従わなければならない。

1. **非負整数数量:** 各使用量レコード（`UsageRecord`）の `quantity` は [Takoform v1 Settlement Profile §6](https://takoform.com/spec/v1/settlement#6-usage-ledger) に従い、正規表現 `^(0|[1-9][0-9]{0,17})$` に一致する 10 進の非負整数文字列（先頭ゼロ・負値・小数不可、最大 18 桁）でなければならない。
2. **固定集約区間と UTC 整列:** 通常の標準集約区間 `[periodStart, periodEnd)` は、UTC の毎分 00 秒に整列した**固定 60 秒（`60s`）**の半開区間とする（例: `2026-12-04T00:00:00Z` 〜 `2026-12-04T00:01:00Z`）。同一 `(Resource UID, Meter URL)` に対する集約区間は重複してはならず、任意の区間分割によって数量（`quantity`）の合計が変わってはならない。金額の切り上げ丸めは [Takoform v1 Settlement Profile §2](https://takoform.com/spec/v1/settlement#2-money-tax-and-rounding) に従いアクティブ区間単位で行う。
3. **`/billing` 切替および `stoppedAt` 境界での分割:** `POST {root}/resources/{uid}/billing` による Allowance / Offering 切替時刻または `Allowance.stoppedAt`（もしくは `DELETE` カットオフ時刻）が標準 60 秒区間の内部に落ちた場合、Host はその境界時刻で区間を重複しない連続した部分区間（`[periodStart, boundary)` と `[boundary, periodEnd)` 等）へ分割して記録しなければならない。
   - **イベント計数型 Meter（リクエスト数、操作数、行数、ステップ数、CPU ミリ秒、転送バイト数等）:** 実際に各部分区間内で発生・完了した正確な非負整数イベント数量を該当部分区間へ帰属させなければならない。
   - **時間積算型 Meter（`*-byte-seconds`、`*-mib-seconds`、`*-duration-ms` 等）:** 各部分区間 `[t0, t1)` における実測時間積算値（`ceil(実測サイズ × 区間秒数)` または正確サンプリング積算）を直接帰属させるか、単一の連続区間計測値 `Q > 0` を時間比で整数配分（各有効部分区間へ切り捨て配分した上で、元の `Q` との差額を非ゼロ実効時間を持つ先頭または最大割合の有効部分区間へ 1 単位ずつ配分し、総和が `Q` と一致し、かつアクティブな使用が存在した有効部分区間が丸めによって 0 へ消失しない整数配分）しなければならない。
4. **重複排除と停止後無課金:** 同一の `(Resource UID, Meter URL, periodStart, periodEnd)` に対する再送・再照合によって数量を二重計上してはならない。`Allowance.stoppedAt` および `Resource` の最早 `DELETE` 受理時刻より後の区間を当該 Allowance へ帰属させてはならない。

## 3. Edge Meter `ExactUrl` 一覧（1.0.0） {#meters}

すべての識別子は末尾スラッシュを含まない完全一致の `ExactUrl` 文字列である。Host は対応する Offering の `components[].meter`（`kind: "metered"`）に使用する Meter のみを実装すればよい。

### 3.1 Worker 実行・Ingress（`ModuleWorker` / `WorkerDeployment` / `WorkerEndpoint` / `WorkerCustomDomain` / `WorkerCronTrigger`）

| 正規 Meter `ExactUrl` | 計測単位 | 計測定義 |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/worker-requests/1.0.0` | 呼出し件数（`request`） | 対象 `ModuleWorker` に対して受理・実行された HTTP `fetch`（静的 asset 配信を含む）、`scheduled`、`queue` バッチ、および他 Worker からの `serviceBindings` 呼出しの合計件数。 |
| `https://edge.forms.takoform.com/meters/worker-cpu-ms/1.0.0` | CPU ミリ秒（`cpu-ms`） | 対象 `ModuleWorker` の実行コンテキストが消費した実 CPU 時間（ミリ秒単位で切り上げた非負整数）。待機・I/O ブロック時間は含めない。 |
| `https://edge.forms.takoform.com/meters/egress-bytes/1.0.0` | バイト（`byte`） | 対象 Resource から外部公開ネットワークへ送出された応答または外向き転送ペイロードの総バイト数。 |

### 3.2 永続ストレージ（`EdgeKVNamespace` / `ObjectBucket` / `SQLiteDatabase`）

| 正規 Meter `ExactUrl` | 計測単位 | 計測定義 |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/kv-reads/1.0.0` | キー読取件数（`read`） | `EdgeKVNamespace` Binding に対する `get` 呼出し件数（値不在の読取を含む）。 |
| `https://edge.forms.takoform.com/meters/kv-writes/1.0.0` | キー書込件数（`write`） | `EdgeKVNamespace` Binding に対する `put` 呼出し件数。 |
| `https://edge.forms.takoform.com/meters/kv-deletes/1.0.0` | キー削除件数（`delete`） | `EdgeKVNamespace` Binding に対する `delete` 呼出し件数。 |
| `https://edge.forms.takoform.com/meters/kv-lists/1.0.0` | 一覧呼出件数（`list`） | `EdgeKVNamespace` Binding に対する `list` 呼出し件数。 |
| `https://edge.forms.takoform.com/meters/kv-storage-byte-seconds/1.0.0` | バイト秒（`byte-second`） | 区間内の `EdgeKVNamespace` 保存済みキーおよび値バイト長の時間積算（`ceil(平均保存バイト数 × 区間秒数)`）。 |
| `https://edge.forms.takoform.com/meters/bucket-class-a-ops/1.0.0` | Class A 操作件数（`operation`） | `ObjectBucket` の状態変更または一覧操作（`put`、`createMultipartUpload`、`uploadPart`、`completeMultipartUpload`、`abortMultipartUpload`、`list`、`delete`）の合計件数。 |
| `https://edge.forms.takoform.com/meters/bucket-class-b-ops/1.0.0` | Class B 操作件数（`operation`） | `ObjectBucket` の読取・メタデータ照会操作（`get`、`head`）の合計件数。 |
| `https://edge.forms.takoform.com/meters/bucket-storage-byte-seconds/1.0.0` | バイト秒（`byte-second`） | 区間内の `ObjectBucket` 保存済み確定オブジェクト総バイト長の時間積算（`ceil(平均保存バイト数 × 区間秒数)`）。 |
| `https://edge.forms.takoform.com/meters/sqlite-rows-read/1.0.0` | 読取行数（`row`） | `SQLiteDatabase` 上の `query`・`execute`・`transaction`（および migration 適用）で走査・読取された SQLite 行数。 |
| `https://edge.forms.takoform.com/meters/sqlite-rows-written/1.0.0` | 書込行数（`row`） | `SQLiteDatabase` 上の `execute`・`transaction`（および migration 適用）で挿入・更新・削除された SQLite 行数。 |
| `https://edge.forms.takoform.com/meters/sqlite-storage-byte-seconds/1.0.0` | バイト秒（`byte-second`） | 区間内の `SQLiteDatabase` 永続ページ総バイト長の時間積算（`ceil(平均保存バイト数 × 区間秒数)`）。 |

### 3.3 イベント・Actor・Workflow・Container（`AtLeastOnceQueue` / `QueueConsumer` / `ActorNamespace` / `DurableWorkflow` / `Container`）

| 正規 Meter `ExactUrl` | 計測単位 | 計測定義 |
| --- | --- | --- |
| `https://edge.forms.takoform.com/meters/queue-operations/1.0.0` | キュー操作件数（`operation`） | `AtLeastOnceQueue` / `QueueConsumer` に対するメッセージ投入（`send` / `sendBatch` 各メッセージ）、配送試行、明示 `acknowledge` / `retry`、および dead-letter 転送の操作件数。 |
| `https://edge.forms.takoform.com/meters/actor-requests/1.0.0` | Actor 呼出件数（`request`） | `ActorNamespace` に対する HTTP `fetch`、WebSocket 接続・フレーム配送、および `alarm` 起動の合計件数。 |
| `https://edge.forms.takoform.com/meters/actor-duration-ms/1.0.0` | アクティブ持続時間ミリ秒（`ms`） | `ActorNamespace` 内の Actor インスタンスがアクティブにイベントまたは接続を処理した壁時計持続時間（ミリ秒単位の非負整数）。 |
| `https://edge.forms.takoform.com/meters/actor-storage-byte-seconds/1.0.0` | バイト秒（`byte-second`） | 区間内の `ActorNamespace` 永続ストレージ総バイト長の時間積算（`ceil(平均保存バイト数 × 区間秒数)`）。 |
| `https://edge.forms.takoform.com/meters/workflow-steps/1.0.0` | Workflow ステップ件数（`step`） | `DurableWorkflow` におけるインスタンス起動および永続チェックポイント付きステップ実行（`step.do` / `step.sleep` / `step.waitForEvent` 等）の合計件数。 |
| `https://edge.forms.takoform.com/meters/container-vcpu-ms/1.0.0` | vCPU ミリ秒（`vcpu-ms`） | `Container` の稼働インスタンスへ割当て・消費された vCPU 時間（ミリ秒単位の非負整数、`1000` で `1 vCPU-second`）。 |
| `https://edge.forms.takoform.com/meters/container-memory-mib-seconds/1.0.0` | MiB 秒（`mib-second`） | `Container` の稼働インスタンスへ割当てられたメモリ容量と稼働秒数の積（`ceil(割当 MiB × 稼働秒数)`、`1024` で `1 GiB-second`）。 |
| `https://edge.forms.takoform.com/meters/container-egress-bytes/1.0.0` | バイト（`byte`） | `Container` が `outboundInternet: true` 等により外部ネットワークへ送出した総バイト数。 |
| `https://edge.forms.takoform.com/meters/container-image-storage-byte-seconds/1.0.0` | バイト秒（`byte-second`） | 区間内の `Container` 選択済み OCI image（config + layers）保持バイト数の時間積算（`ceil(保持バイト数 × 区間秒数)`）。 |

## 4. バージョン固定と非保証 {#compatibility}

各 Meter `ExactUrl` はバージョン固定であり、計測単位や標準集約区間を変更する場合は新しいバージョン番号（例: `2.0.0`）を発行しなければならない。Host が Offering に記載した Meter は、本仕様の単位・区間・境界分割規則に従って正確に計測・報告されなければならない。
