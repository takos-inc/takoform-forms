---
title: Edge Formsを使う
description: Host API v2向けFormを目的と組み合わせから選び、Host対応を確認するガイド。
---

# Edge Formsを使う

Edge Formsは、Workerアプリケーション、データ保存、イベント処理に使う資源の仕様です。
たとえばWorkerのコードを更新する場合、コードの集合を作り、そのコードと設定を一つのバージョンにまとめ、
トラフィックの行き先を切り替えます。それぞれの資源が何を受け取り、何を変更するかをFormで定めます。

このサイトは`tako0614`が定義するFormを掲載します。他の作者のFormやProviderと組み合わせて使えます。
共通の通信方法は[Takoform Host API v2](https://takoform.com/spec/host-api/v2/http)、
各資源の意味は以下の個別仕様、実行先と提供条件は利用するHostが定めます。

## 目的から選ぶ（公開済み18種類）

### Workerの構築と公開

- **アプリの識別を作る** — [ModuleWorker 0.3.0](/forms/ModuleWorker/0.3.0/)がWorkerの同一性と実行モデルを定めます。
- **コード・静的ファイルを登録する** — [WorkerBundle 0.2.0](/forms/WorkerBundle/0.2.0/)がコード、 [StaticAssetBundle 0.2.0](/forms/StaticAssetBundle/0.2.0/)が静的ファイルの配布物を定めます。
- **コードと設定をバージョンに固定する** — [WorkerVersion 0.5.0](/forms/WorkerVersion/0.5.0/)がbundle、ハンドラー、環境変数、Bindingをまとめます（長さ未申告`ObjectBucket 0.3.0`向けは[0.7.0](/forms/WorkerVersion/0.7.0/)、Container接続向けは[0.6.0](/forms/WorkerVersion/0.6.0/)・[0.8.0](/forms/WorkerVersion/0.8.0/)）。
- **稼働するバージョンを切り替える** — [WorkerDeployment 0.4.0](/forms/WorkerDeployment/0.4.0/)が`WorkerVersion`へのトラフィック配分を選びます（[0.5.0](/forms/WorkerDeployment/0.5.0/)・[0.6.0](/forms/WorkerDeployment/0.6.0/)・[0.7.0](/forms/WorkerDeployment/0.7.0/)は各後継`WorkerVersion`に対応）。
- **HTTPSで公開する** — Hostが割り当てる[WorkerEndpoint 0.3.0](/forms/WorkerEndpoint/0.3.0/)、または所有する名前の[WorkerCustomDomain 0.3.0](/forms/WorkerCustomDomain/0.3.0/)を使います。

### データを保存する

- **key/valueを保存する** — [EdgeKVNamespace 0.2.0](/forms/EdgeKVNamespace/0.2.0/)は結果整合のバイト列ストアです。即時に同じ値が読める保証とは異なります。
- **ファイルを保存する** — [ObjectBucket 0.2.0](/forms/ObjectBucket/0.2.0/)はstreamの正確なbyte長を要求します。[0.3.0](/forms/ObjectBucket/0.3.0/)は長さ未申告のstreamも受け付けます。[バージョンとBindingの選び方](/v2/use-host/#長さが分からないobject-streamを保存する)を確認してください。
- **SQLでデータを扱う** — [SQLiteDatabase 0.2.0](/forms/SQLiteDatabase/0.2.0/)がデータベース、[SQLiteMigrationSet 0.2.0](/forms/SQLiteMigrationSet/0.2.0/)（後継[0.3.0](/forms/SQLiteMigrationSet/0.3.0/)・[0.4.0](/forms/SQLiteMigrationSet/0.4.0/)）が変更履歴、[SQLiteMigrationApplication 0.2.0](/forms/SQLiteMigrationApplication/0.2.0/)（後継[0.3.0](/forms/SQLiteMigrationApplication/0.3.0/)・[0.4.0](/forms/SQLiteMigrationApplication/0.4.0/)）がその適用です。

### イベント処理・状態・定期実行・コンテナ

- **非同期にメッセージを処理する** — [AtLeastOnceQueue 0.2.0](/forms/AtLeastOnceQueue/0.2.0/)へ送り、[QueueConsumer 0.3.0](/forms/QueueConsumer/0.3.0/)でWorkerへ届けます。重複配信を前提にします。
- **定期処理を実行する** — [WorkerCronTrigger 0.3.0](/forms/WorkerCronTrigger/0.3.0/)がUTCのスケジュールでWorkerを呼び出します。
- **IDごとの状態を持つ処理を動かす** — [ActorNamespace 0.3.0](/forms/ActorNamespace/0.3.0/)がActorのID空間と実行を定めます。
- **中断から続行する処理を動かす** — [DurableWorkflow 0.3.0](/forms/DurableWorkflow/0.3.0/)がステップの保存、再実行、完了結果を定めます。
- **コンテナを実行する** — [Container 0.1.0](/forms/Container/0.1.0/)・[0.2.0](/forms/Container/0.2.0/)がWorkerから接続するコンテナの仕様を定めます。実行対応はHostによって異なります。

### Queue、Actor、Workflowの違い

Queueは処理したいメッセージを配送します。Actorは同じIDへの呼び出しと状態を扱います。
Workflowは一つの実行の進み具合を保存し、中断後に続けます。どれか一つが他の代替になるわけではありません。
アプリの必要な性質に合わせて選び、配信の重複や外部への副作用も各仕様に沿って扱います。

## 最初に読むもの

1. **HTTPで直接試す場合**: [Hostで資源を作る](/v2/use-host/)で対応確認から作成・更新・削除・`ObjectBucket 0.3.0`利用までの流れを確認します（実行可能な`curl`手順は[TakoformのUsing v2](https://takoform.com/use/)にあります）。
2. 個別Formの入力、出力、削除範囲を読みます。入力例のUIDやartifact URLは説明用です。
3. **OpenTofu / Terraformで導入する場合**: [OpenTofu / Terraformで使う](/v2/providers/)でProvider 5が対応する18 exact Form URL、Hostの`support`確認、Registryの公開状況、およびv4 stateが自動移行されない境界を確認します。
4. 既存v1の資源がある場合だけ、[移行と既存資料](/v2/migration/)を読みます。

## 仕様と利用できる状態

ここにあるForm本文はHost API v2向けの仕様です。各バージョンの日本語原文は、canonical URLと本文のSHA-256で
同一性を固定しています。本文が固定されていても、そのURLから取得できることやHost・Providerの対応は示しません。
利用前に公開ページで正確なForm URLと仕様を確認し、Hostの`support`で同じURLへの対応を確かめてください。
Offeringがある場合は容量・料金・制限も確認します。

VectorIndexなどの未固定提案は、この18種類に含めていません。別の検討を、URLや実装が存在するだけで
利用できるFormとして紹介しません。各Formのバージョンは独立しており、この一覧全体のリリースバージョンはありません。
