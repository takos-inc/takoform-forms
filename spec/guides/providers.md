---
title: OpenTofu / Terraformで使う
description: HTTP直利用とProvider導入の使い分け、Provider 5の18 exact Form URL、Hostのsupport確認、v4 stateの非自動移行を確認する。
---

# OpenTofu / Terraformで使う

OpenTofu / Terraformでは、ProviderがHCLの入力をHost APIへ変換し、Resource UIDと状態を管理します。
Formは資源の意味を定めますが、HCLのresource名、引数名、import形式を定めません。
同じFormに対して別のProviderを作ることもできます。

## HTTP直利用とProvider導入の使い分け

- **HTTPで直接使う（`curl`・独自クライアント）** — 最小構成で試す場合や、Providerがまだマップしていない後継バージョンのForm（たとえば長さ未申告stream対応の[ObjectBucket 0.3.0](/forms/ObjectBucket/0.3.0/)・[WorkerVersion 0.7.0](/forms/WorkerVersion/0.7.0/)・[WorkerDeployment 0.6.0](/forms/WorkerDeployment/0.6.0/)）を使う場合は、[TakoformのUsing v2（curl手順）](https://takoform.com/use/)と[Hostで資源を作る](/v2/use-host/)に沿ってHTTP APIから操作します。
- **OpenTofu / Terraform Providerで使う** — 宣言的なHCLと永続stateで管理する場合は、Host API v2に対応したProviderリリースと永続intent store（`store_path`または実行環境の`intent_store_slot`）を用意して使います。

### Provider 5導入前の4確認

1. [Registry](https://registry.terraform.io/providers/tako0614/takoform/latest/docs)で実際に配布されているバージョンを確認する（`5.x`がHost API v2向け、`4.1.0`以前はHost API v1専用）。
2. 利用するHostの`GET /.well-known/takoform/v2`と、使うすべてのForm URLの`GET {baseUrl}/support?form=...`を確認する。
3. 永続intent store（ローカルでは事前の`intent-store-init`と`store_path`、実行環境では`intent_store_slot`）および認証トークン（`TAKOFORM_TOKEN`等）を準備する。
4. 既存のv4ワークスペースがある場合は、同じstateを流用せず別のワークスペースで計画する（v4 stateは自動移行しません）。

## この作者のProvider

[`tako0614/takoform`](https://registry.terraform.io/providers/tako0614/takoform/latest/docs)は、
この作者が選んだFormを扱うOpenTofu / Terraform Providerです。すべてのTakoform対応Hostや
すべての作者のFormを自動的に扱う汎用Providerではありません。特別な「公式Provider」の権限もありません。

- **5.x系列（Host API v2向け）** — `forms.takoform.com/v2`専用です（v1へはフォールバックしません）。認証トークンは環境変数`TAKOFORM_TOKEN`等で渡し、v4の`token_file` / `TAKOFORM_TOKEN_FILE`は扱いません。利用前に[Registry](https://registry.terraform.io/providers/tako0614/takoform/latest/docs)で正確な公開バージョンを確認し、導入手順と既知の制約は[Takoformサイトの参考リンク](https://takoform.com/site#references)からProvider側の案内を参照してください。
- **4.1.0以前の4.x系列（Host API v1専用・非推奨）** — 既存のv4ワークスペース向けの旧系統です。

このサイトにHost API v2向けForm仕様があることだけでは、Providerの配布済み状態やHostの実行対応は確認できません。
使うProvider releaseの資料で、Host APIのバージョンと正確なForm URLへの対応を確認してください。
新しいForm URLを既存の引数に渡すだけで対応できるとは限りません。

### Provider 5.0.0が対象とする18 exact Form URL

Provider 5.0.0は次の18種類の正確なForm URLを固定で参照します。これらのURLに対応していることだけで利用先Hostの対応は保証されないため、実行前に必ずHostの`GET /.well-known/takoform/v2`と`GET {baseUrl}/support?form=<URLエンコードしたForm URL>`で`supported: true`（秘密入力を使うFormでは`privateInputs: true`）を確認してください。

| Resource名 | 正確なForm URL | 用途の目安 |
| --- | --- | --- |
| `takoform_module_worker` | [`https://edge.forms.takoform.com/forms/ModuleWorker/0.3.0/`](https://edge.forms.takoform.com/forms/ModuleWorker/0.3.0/) | Workerの識別 |
| `takoform_worker_bundle` | [`https://edge.forms.takoform.com/forms/WorkerBundle/0.2.0/`](https://edge.forms.takoform.com/forms/WorkerBundle/0.2.0/) | Workerコード配布物 |
| `takoform_static_asset_bundle` | [`https://edge.forms.takoform.com/forms/StaticAssetBundle/0.2.0/`](https://edge.forms.takoform.com/forms/StaticAssetBundle/0.2.0/) | 静的ファイル配布物 |
| `takoform_container` | [`https://edge.forms.takoform.com/forms/Container/0.2.0/`](https://edge.forms.takoform.com/forms/Container/0.2.0/) | 単体コンテナ（Worker接続には0.8.0が必要） |
| `takoform_worker_version` | [`https://edge.forms.takoform.com/forms/WorkerVersion/0.5.0/`](https://edge.forms.takoform.com/forms/WorkerVersion/0.5.0/) | 実行するコード・設定・Bindingのバージョン |
| `takoform_worker_deployment` | [`https://edge.forms.takoform.com/forms/WorkerDeployment/0.4.0/`](https://edge.forms.takoform.com/forms/WorkerDeployment/0.4.0/) | 稼働バージョンのトラフィック配分 |
| `takoform_worker_endpoint` | [`https://edge.forms.takoform.com/forms/WorkerEndpoint/0.3.0/`](https://edge.forms.takoform.com/forms/WorkerEndpoint/0.3.0/) | Host割当のHTTPS入口 |
| `takoform_worker_custom_domain` | [`https://edge.forms.takoform.com/forms/WorkerCustomDomain/0.3.0/`](https://edge.forms.takoform.com/forms/WorkerCustomDomain/0.3.0/) | 独自ドメインのHTTPS入口 |
| `takoform_worker_cron_trigger` | [`https://edge.forms.takoform.com/forms/WorkerCronTrigger/0.3.0/`](https://edge.forms.takoform.com/forms/WorkerCronTrigger/0.3.0/) | UTC定期実行 |
| `takoform_actor_namespace` | [`https://edge.forms.takoform.com/forms/ActorNamespace/0.3.0/`](https://edge.forms.takoform.com/forms/ActorNamespace/0.3.0/) | IDごとの状態を持つActor空間 |
| `takoform_durable_workflow` | [`https://edge.forms.takoform.com/forms/DurableWorkflow/0.3.0/`](https://edge.forms.takoform.com/forms/DurableWorkflow/0.3.0/) | 中断・再開可能なWorkflow |
| `takoform_edge_kv_namespace` | [`https://edge.forms.takoform.com/forms/EdgeKVNamespace/0.2.0/`](https://edge.forms.takoform.com/forms/EdgeKVNamespace/0.2.0/) | 結果整合のKVストア |
| `takoform_edge_object_bucket` | [`https://edge.forms.takoform.com/forms/ObjectBucket/0.2.0/`](https://edge.forms.takoform.com/forms/ObjectBucket/0.2.0/) | オブジェクト保存（streamは長さ必須） |
| `takoform_sqlite_database` | [`https://edge.forms.takoform.com/forms/SQLiteDatabase/0.2.0/`](https://edge.forms.takoform.com/forms/SQLiteDatabase/0.2.0/) | SQLiteデータベース |
| `takoform_sqlite_migration_set` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.2.0/`](https://edge.forms.takoform.com/forms/SQLiteMigrationSet/0.2.0/) | SQLマイグレーション集合 |
| `takoform_sqlite_migration_application` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.2.0/`](https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/0.2.0/) | マイグレーション適用 |
| `takoform_at_least_once_queue` | [`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/0.2.0/`](https://edge.forms.takoform.com/forms/AtLeastOnceQueue/0.2.0/) | 非同期キュー |
| `takoform_queue_consumer` | [`https://edge.forms.takoform.com/forms/QueueConsumer/0.3.0/`](https://edge.forms.takoform.com/forms/QueueConsumer/0.3.0/) | キューからWorkerへの配信 |

`ObjectBucket 0.3.0`や`WorkerVersion 0.7.0` / `0.8.0`、`SQLiteMigrationSet 0.4.0`などの後継バージョンFormはProvider 5.0.0の18マッピングには含まれません。また`takoform_container`は単体の`Container 0.2.0`資源を管理し、Workerから接続するには`WorkerVersion 0.8.0`等の対応バージョンが必要です。

## v4のstateは自動移行しません

**Provider 4（Host API v1）のstateはProvider 5（Host API v2）へ自動変換・自動移行されません。**
Provider 5はstate schema v2を使い、v0/v1 stateのアップグレードはHTTP送信前に明示的に拒否されます。
`import`も既存のv4 stateや孤立資源を自動移行する手段ではありません（v2空間上の既存UIDを正確なHost root・Form・Space・UID・name・generation一致でバインドする操作です）。
既存のv4ワークスペースとは分離した新しいワークスペース・state・intent storeを用意し、[移行と既存資料](/v2/migration/)と対象Hostの手順に従って移行を計画・検証してください。

## 対応バージョンを確認する

実行する前に、以下をそれぞれ確認します。

1. 使用するProviderのreleaseが対応するHost APIのバージョン。
2. Providerが扱う正確なFormのURLまたはv1のFormRef。
3. 利用するHostの同じFormへの対応と、Space・Offeringの利用条件。
4. 既存stateがある場合、そのProviderバージョンが定める更新・import・移行方法。

Providerのバージョンを更新しても、APIやFormの意味は変わりません。逆に、新しいFormを公開しても
Providerが自動的に対応するわけではありません。利用するProviderは再現できるバージョンへ固定し、lock fileも保存します。

## 複数のProviderを組み合わせる

一つのOpenTofu構成で、Workerにはこの作者のProvider、DNSには別のProvider、外部データベースには
そのサービスのProviderを使えます。Takoform以外のProviderと併用するための専用の仲介層は要りません。
値の接続はHCLの参照で表し、資格情報と削除範囲は各Provider・各資源の仕様に従います。

たとえばカスタムドメインを用意する構成でも、DNSゾーンを管理する権限とWorkerを公開する権限は別です。
参照にドメイン名を書いただけでDNSの所有権は移りません。具体的な設定例は対応バージョンのProvider資料で確認します。

## Providerを実装する場合

[Host API v2](https://takoform.com/spec/host-api/v2/http)と、対象とする個別Formの仕様を実装します。
FormのURLを実行時に取得して、HCL schemaやコードを自動生成・実行することは必須ではありません。
再送キー、Operation、世代、秘密入力の省略・補給、削除後の状態を、Provider自身の永続stateと整合させます。
認証方式や提供条件はHostのものを使い、API共通仕様に作者固有の特権を足しません。
