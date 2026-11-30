---
title: Edge Forms
description: Edge Formsの概要と、Host API v2・公開済みv1資料への入口。
---

# Edge Forms

Worker、ストレージ、イベント処理に使う資源の仕様です。
入力だけでなく、接続方法、更新できる範囲、削除と失敗時の挙動まで定めます。
利用するHostがこのFormに対応するかを確認し、Hostの案内に従って資源を操作します。

## 何を作りますか

- **Workerを動かす** — [アプリの識別](/forms/ModuleWorker/0.3.0/)、[コード](/forms/WorkerBundle/0.2.0/)、[静的ファイル](/forms/StaticAssetBundle/0.2.0/)、[実行バージョン](/forms/WorkerVersion/0.5.0/)、[配信切替](/forms/WorkerDeployment/0.4.0/)、[公開先](/forms/WorkerEndpoint/0.3.0/)。
- **データを保存する** — [KV](/forms/EdgeKVNamespace/0.2.0/)、[オブジェクト](/forms/ObjectBucket/0.2.0/)（長さ未申告stream対応は[0.3.0](/forms/ObjectBucket/0.3.0/)）、[SQLite](/forms/SQLiteDatabase/0.2.0/)。
- **イベントと定期処理を動かす** — [Queue](/forms/AtLeastOnceQueue/0.2.0/)、[Cron](/forms/WorkerCronTrigger/0.3.0/)、[Actor](/forms/ActorNamespace/0.3.0/)、[Workflow](/forms/DurableWorkflow/0.3.0/)。
- **コンテナを動かす** — [Container 0.2.0](/forms/Container/0.2.0/)（実行対応はHost依存）。

[全18種類の目的別ガイドと組み合わせを見る →](/v2/)

## 使い始める（2つの入口）

- **HTTPで直接使う（`curl`・独自クライアント）** — [Hostで資源を作る](/v2/use-host/)（`Discovery`・`support`確認、作成〜削除、長さ未申告の`ObjectBucket 0.3.0`利用まで）と、実行可能な`curl`手順の[Takoform Using v2](https://takoform.com/use/)を参照してください。
- **OpenTofu / Terraformで使う** — [OpenTofu / Terraformで使う](/v2/providers/)で、Provider 5が扱う18 exact Form URL、Hostの`support`確認、およびv4 stateが自動移行されない境界を確認してください。

資源の意味はこのサイト、共通の通信方法は[Takoform](https://takoform.com/)で確認できます。
Host API v2の実行先、認証、対応状況、料金・利用条件は各Hostが定めます。このサイトの作者は`tako0614`です。
他の作者のFormやProviderと組み合わせて使えます。

既存v1の資料は[以前のForm一覧](/v1/)と[移行と既存資料](/v2/migration/)に分けています。
