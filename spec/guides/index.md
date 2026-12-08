---
title: Edge Forms 1.0.0・Edge Meters 1.0.0 ガイド
description: Takoform v1（takoform.com/v1）向けの全18 Edge Forms 1.0.0と全23 Edge Meters 1.0.0を目的別に選び、Hostの対応とOfferingを確認するガイド。
---

# Edge Forms 1.0.0・Edge Meters 1.0.0 ガイド

Edge Forms は、JavaScript Edge アプリケーションの実行、永続ストレージ、イベント処理、コンテナに使う資源の正規仕様です。
たとえば Worker のコードを更新する場合、コードの集合を作り、そのコードと設定・Binding・秘密値を不変のバージョンに固定し、トラフィックの行き先を切り替えます。それぞれの資源が何を受け取り、何を変更し、どう失敗・削除するかを版固定の Form URL で定めます。

このサイトは **Takos Inc.**（[takos-inc/takoform-forms](https://github.com/takos-inc/takoform-forms)）が公開する Edge Forms・Edge Meters を掲載します。他の公開元の Form・Meter・Provider と同じ中立ルールで組み合わせて使えます。
共通の通信仕様は [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)（`takoform.com/v1`）、任意の課金・使用量精算仕様は [Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement)、実行先と提供条件は利用する Host が定めます。

## 目的から選ぶ（Edge Forms 1.0.0・全 18 種類） {#edge-forms}

すべての現行 Edge Forms `1.0.0` は `takoform.com/v1` を対象とし、末尾スラッシュを含む正規 URL（`https://edge.forms.takoform.com/forms/<Kind>/1.0.0/`）で識別されます。

### Worker の構築と公開 {#worker-forms}

- **アプリの識別を作る** — [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/) が Worker の永続的な同一性と実行 ABI を定めます。
- **コード・静的ファイルを登録する** — [WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/) がコード配布物、[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/) が静的ファイル配布物の検証・不変保持を定めます。
- **コードと設定をバージョンに固定する** — [WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/) が bundle、handler、環境変数、`privateInputs` 秘密値、型付き Binding（KV / ObjectBucket / SQLite / Queue / Actor / Workflow / Service / Container）、および静的 asset 配信規則を不変スナップショットとしてまとめます。
- **稼働するバージョンを切り替える** — [WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/) が `WorkerVersion 1.0.0` 集合へのトラフィック重み配分（合計 10000 basis point）を原子的に切り替えます。
- **HTTPS で公開する** — Host が割り当てる [WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/)、または利用者が制御する DNS 名を接続する [WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/) を使います。

### データを保存する {#storage-forms}

- **key/value を保存する** — [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/) は結果整合の不透明 byte 列ストアです。直後の読取りが古い値を返す可能性を仕様として固定しています。
- **ファイルを保存する** — [ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/) は強い read-after-write 一貫性を持つオブジェクト保管場所です。事前に長さが分からない `ReadableStream<Uint8Array>` を含む `put` / `uploadPart` と multipart upload を標準で定めます。
- **SQL でデータを扱う** — [SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/) が組込み SQLite データベース、[SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/) が不変かつ順序付きの SQL 変更集合、[SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/) がデータベースへの適用（`defer_foreign_keys` および読取専用メタデータ PRAGMA を含む）を定めます。

### イベント処理・状態・定期実行・コンテナ {#event-and-compute-forms}

- **非同期にメッセージを処理する** — [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/) へ送信し、[QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/) で Worker の `queue` handler へ届けます。順序非保証・重複配信を前提にします。
- **定期処理を実行する** — [WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/) が 5 フィールドの UTC cron スケジュールで Worker の `scheduled` handler を呼び出します。
- **ID ごとの状態を持つ処理を動かす** — [ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/) が単一 writer の Actor ID 空間、private SQLite store、alarm、および Host 所有 WebSocket（Hibernation を含む）を定めます。
- **中断から続行する処理を動かす** — [DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/) が durable step のチェックポイント保存、履歴 replay、およびイベント待機を定めます。
- **コンテナを実行する** — [Container 1.0.0](/forms/Container/1.0.0/) が digest 固定 `linux/amd64` OCI image による private HTTP サービス、秘密入力、外向き通信境界、および `WorkerVersion 1.0.0` からの `containerBindings` を定めます。

### Queue、Actor、Workflow の違い {#queue-actor-workflow}

Queue は独立したメッセージを非同期配送します。Actor は同じ ID への呼び出しを逐次処理し、ID ごとの永続状態を保持します。
Workflow は一つの処理の進み具合をチェックポイント保存し、中断や待機を挟んで再開します。どれか一つが他の代替になるわけではありません。
アプリの性質に合わせて選び、重複配信や記録前の外部副作用も各仕様に沿って扱います。

## 利用量計測（Edge Meters 1.0.0・全 23 種類） {#edge-meters}

[Edge Meters 1.0.0 カタログ](/meters/1.0.0/)は、[Takoform v1 Settlement Profile](https://takoform.com/spec/v1/settlement) 向けに Edge Forms `1.0.0` の計算・ストレージ・通信・メッセージング利用量を計測する 23 個の正規 Meter `ExactUrl` を定めます。

各 Meter `ExactUrl` は**末尾スラッシュを含まない完全一致 URL**（`https://edge.forms.takoform.com/meters/<slug>/1.0.0`）であり、UTC 毎分 00 秒整列の固定 60 秒区間（`/billing` 切替や停止境界では重複なく分割）で非負整数数量を計測します。通貨、単価、課金精度、税、無料枠、支払い手段は一切定義しません（それらは各 Host の `Offering` が独立して宣言します）。

### Worker 実行・Ingress（3 種類） {#meters-worker}

| Meter | 計測単位 | 対象 |
| --- | --- | --- |
| [worker-requests 1.0.0](/meters/worker-requests/1.0.0) | `request` | `ModuleWorker` の `fetch`・`scheduled`・`queue`・`serviceBindings` 呼出し件数 |
| [worker-cpu-ms 1.0.0](/meters/worker-cpu-ms/1.0.0) | `cpu-ms` | `ModuleWorker` の実 CPU 時間（待機・I/O 除く） |
| [egress-bytes 1.0.0](/meters/egress-bytes/1.0.0) | `byte` | 外部公開ネットワークへの応答・外向き転送バイト数 |

### 永続ストレージ（11 種類） {#meters-storage}

| Meter | 計測単位 | 対象 |
| --- | --- | --- |
| [kv-reads 1.0.0](/meters/kv-reads/1.0.0) | `read` | `EdgeKVNamespace` の `get` 呼出し件数 |
| [kv-writes 1.0.0](/meters/kv-writes/1.0.0) | `write` | `EdgeKVNamespace` の `put` 呼出し件数 |
| [kv-deletes 1.0.0](/meters/kv-deletes/1.0.0) | `delete` | `EdgeKVNamespace` の `delete` 呼出し件数 |
| [kv-lists 1.0.0](/meters/kv-lists/1.0.0) | `list` | `EdgeKVNamespace` の `list` 呼出し件数 |
| [kv-storage-byte-seconds 1.0.0](/meters/kv-storage-byte-seconds/1.0.0) | `byte-second` | `EdgeKVNamespace` 保存バイト数の時間積算 |
| [bucket-class-a-ops 1.0.0](/meters/bucket-class-a-ops/1.0.0) | `operation` | `ObjectBucket` の状態変更・一覧操作（`put` / multipart / `list` / `delete`） |
| [bucket-class-b-ops 1.0.0](/meters/bucket-class-b-ops/1.0.0) | `operation` | `ObjectBucket` の読取・照会操作（`get` / `head`） |
| [bucket-storage-byte-seconds 1.0.0](/meters/bucket-storage-byte-seconds/1.0.0) | `byte-second` | `ObjectBucket` 保存オブジェクト総バイト数の時間積算 |
| [sqlite-rows-read 1.0.0](/meters/sqlite-rows-read/1.0.0) | `row` | `SQLiteDatabase` の読取・走査行数 |
| [sqlite-rows-written 1.0.0](/meters/sqlite-rows-written/1.0.0) | `row` | `SQLiteDatabase` の挿入・更新・削除行数 |
| [sqlite-storage-byte-seconds 1.0.0](/meters/sqlite-storage-byte-seconds/1.0.0) | `byte-second` | `SQLiteDatabase` 永続ページ総バイト数の時間積算 |

### イベント・Actor・Workflow・Container（9 種類） {#meters-events}

| Meter | 計測単位 | 対象 |
| --- | --- | --- |
| [queue-operations 1.0.0](/meters/queue-operations/1.0.0) | `operation` | `AtLeastOnceQueue` / `QueueConsumer` の投入・配送・ack/retry・DLQ 操作件数 |
| [actor-requests 1.0.0](/meters/actor-requests/1.0.0) | `request` | `ActorNamespace` の HTTP `fetch`・WebSocket・`alarm` 呼出し件数 |
| [actor-duration-ms 1.0.0](/meters/actor-duration-ms/1.0.0) | `ms` | `ActorNamespace` のアクティブ壁時計持続時間 |
| [actor-storage-byte-seconds 1.0.0](/meters/actor-storage-byte-seconds/1.0.0) | `byte-second` | `ActorNamespace` 永続ストレージ総バイト数の時間積算 |
| [workflow-steps 1.0.0](/meters/workflow-steps/1.0.0) | `step` | `DurableWorkflow` のインスタンス起動・永続ステップ実行件数 |
| [container-vcpu-ms 1.0.0](/meters/container-vcpu-ms/1.0.0) | `vcpu-ms` | `Container` 稼働インスタンスの割当・消費 vCPU 時間 |
| [container-memory-mib-seconds 1.0.0](/meters/container-memory-mib-seconds/1.0.0) | `mib-second` | `Container` 稼働インスタンスの割当メモリ MiB × 稼働秒数 |
| [container-egress-bytes 1.0.0](/meters/container-egress-bytes/1.0.0) | `byte` | `Container` から外部ネットワークへの送出バイト数 |
| [container-image-storage-byte-seconds 1.0.0](/meters/container-image-storage-byte-seconds/1.0.0) | `byte-second` | `Container` 選択済み OCI image 保持バイト数の時間積算 |

## 最初に読むもの {#getting-started}

1. **OpenTofu / Terraform で導入する場合**: [OpenTofu / Terraform で使う](/v2/providers/)で、公開済みの `takos-inc/edge`（`v1.0.0`）と `takos-inc/takoform`（`v1.0.0`）の設定例・共通環境変数・全 18 Form の対応表を確認します。
2. **HTTP で直接試す場合**: [Host で資源を作る](/v2/use-host/)で、`GET /.well-known/takoform` の Discovery から `GET {baseUrl}/forms` の確認、作成・観測・更新・削除、Settlement Profile までの手順を確認します（完全な通信例は [Takoform v1 Examples](https://takoform.com/spec/v1/examples) にあります）。
3. **個別仕様の確認**: 利用したい Form と Meter の規範本文を読み、対象 Host の `GET {baseUrl}/forms`（および Settlement 有効時は `GET {baseUrl}/offerings`）で正確な URL の対応と提供条件を確認します。
4. **過去の `0.x` 仕様や Host API v1 の資産がある場合**: [移行と過去の仕様](/v2/migration/)を確認してください。

## 仕様と利用できる状態 {#spec-status}

各 Form・Meter 本文の日本語原文は、正規 URL と SHA-256 ダイジェストで同一性を凍結しています。本文が凍結・公開されていること自体は、特定の Host や Provider の対応・実装・稼働を主張しません。

各 Form と Meter のバージョンは独立しており、サイト全体を同期する単一のリリースバージョンはありません。過去の `0.x` 仕様（旧 `forms.takoform.com/v2`）と旧 Host API v1 パッケージ（`/v1/`）は、既存参照を壊さないよう変更不可のまま保持しています。
