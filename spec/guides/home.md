---
title: Edge Forms
description: Takoform v1（takoform.com/v1）向けEdge Forms 1.0.0（18種）・Edge Meters 1.0.0（23種）とOpenTofu / Terraform Providerへの入口。
---

# Edge Forms

[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/) 向けに定義された、JavaScript Edge アプリケーションの資源仕様（**Edge Forms `1.0.0`**・全 18 種類）と利用量計測仕様（**Edge Meters `1.0.0`**・全 23 種類）です。
入力の形状だけでなく、実行時の Binding・接続方法、更新できる範囲、削除と失敗時の挙動、および中立な利用量計測単位まで版固定の URL で定めます。

利用先の Host が対象 Form に対応しているかを `GET /.well-known/takoform` と `GET {baseUrl}/forms` で確認し、Host の提供条件（Settlement Profile 有効時は `Offerings`）に従って資源を操作します。

## 何を作りますか（Edge Forms 1.0.0・全 18 種類） {#forms}

- **Worker を動かす** — [ModuleWorker 1.0.0](/forms/ModuleWorker/1.0.0/)（アプリ識別）、[WorkerBundle 1.0.0](/forms/WorkerBundle/1.0.0/)（コード）、[StaticAssetBundle 1.0.0](/forms/StaticAssetBundle/1.0.0/)（静的ファイル）、[WorkerVersion 1.0.0](/forms/WorkerVersion/1.0.0/)（実行バージョン）、[WorkerDeployment 1.0.0](/forms/WorkerDeployment/1.0.0/)（配信切替）、[WorkerEndpoint 1.0.0](/forms/WorkerEndpoint/1.0.0/)（Host 割当 HTTPS 入口）、[WorkerCustomDomain 1.0.0](/forms/WorkerCustomDomain/1.0.0/)（独自ドメイン HTTPS 入口）。
- **データを保存する** — [EdgeKVNamespace 1.0.0](/forms/EdgeKVNamespace/1.0.0/)（結果整合 KV）、[ObjectBucket 1.0.0](/forms/ObjectBucket/1.0.0/)（強整合オブジェクト・長さ未申告 stream 対応）、[SQLiteDatabase 1.0.0](/forms/SQLiteDatabase/1.0.0/)（組込み SQLite）、[SQLiteMigrationSet 1.0.0](/forms/SQLiteMigrationSet/1.0.0/)（順序付き SQL 集合）、[SQLiteMigrationApplication 1.0.0](/forms/SQLiteMigrationApplication/1.0.0/)（マイグレーション適用）。
- **イベント・状態・定期実行・コンテナ** — [AtLeastOnceQueue 1.0.0](/forms/AtLeastOnceQueue/1.0.0/)（非同期キュー）、[QueueConsumer 1.0.0](/forms/QueueConsumer/1.0.0/)（キュー消費）、[WorkerCronTrigger 1.0.0](/forms/WorkerCronTrigger/1.0.0/)（UTC 定期実行）、[ActorNamespace 1.0.0](/forms/ActorNamespace/1.0.0/)（ID ごとの状態を持つ Actor）、[DurableWorkflow 1.0.0](/forms/DurableWorkflow/1.0.0/)（中断・再開可能な Workflow）、[Container 1.0.0](/forms/Container/1.0.0/)（private HTTP コンテナ）。
- **利用量を計測する（Settlement Profile）** — [Edge Meters 1.0.0](/meters/1.0.0/)（Worker / ストレージ / Queue / Actor / Workflow / Container の正規 Meter `ExactUrl` 全 23 種類）。

[全 18 Edge Forms 1.0.0 と全 23 Edge Meters 1.0.0 の目的別ガイドを見る →](/v2/)

## 使い始める（2 つの入口） {#start}

- **OpenTofu / Terraform で使う** — [OpenTofu / Terraform で使う](/v2/providers/)で、Terraform Registry と OpenTofu Registry の両方で公開中の **`takos-inc/edge` (`v1.0.0`)**（全 18 Edge Forms `1.0.0` の型付き Provider）および **`takos-inc/takoform` (`v1.0.0`)**（任意の Takoform v1 Form 向け汎用 Provider＋Data Sources）、共通環境変数 `TAKOFORM_ENDPOINT` / `TAKOFORM_TOKEN` / `TAKOFORM_ALLOWANCE_ID`、および HCL 設定例を確認できます。
- **HTTP で直接使う（`curl`・独自クライアント）** — [Host で資源を作る](/v2/use-host/)で、`GET /.well-known/takoform` による Discovery、`GET {baseUrl}/forms` による対応確認、資源の作成・観測・更新・削除、および Settlement Profile の流れを確認できます。プロトコル本文と通信例は [Takoform v1 仕様](https://takoform.com/spec/v1/)・[Worked Examples](https://takoform.com/spec/v1/examples)を参照してください。

## 公開元と過去資料 {#publisher}

各資源と Meter の意味はこのサイト、共通の HTTP プロトコルと Settlement Profile は [Takoform v1](https://takoform.com/spec/v1/) で確認できます。
実行先、認証、対応状況、料金・利用条件は各 Host が独立して定めます。このサイトとリポジトリ（[takos-inc/takoform-forms](https://github.com/takos-inc/takoform-forms)）は **Takos Inc.** が公開しています。他の公開元の Form・Meter・Provider と同じ中立なルールで組み合わせて使えます。仕様の公開自体は特定の Host や Provider の対応・稼働を保証しません。

過去の `0.x` 仕様（旧 `forms.takoform.com/v2`）および旧 Host API v1 パッケージは、既存識別子とバイト列を保持した参照資料として残しています。詳細は[移行と過去の仕様](/v2/migration/)と[旧 Host API v1 パッケージ一覧](/v1/)を参照してください。
