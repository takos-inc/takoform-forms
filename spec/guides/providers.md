---
title: OpenTofu / Terraform で使う
description: Terraform RegistryとOpenTofu Registryで公開中のtakos-inc/edge・takos-inc/takoform v1.0.0 Providerの使い方、HCL例、環境変数と18 Form対応表。
---

# OpenTofu / Terraform で使う

OpenTofu / Terraform では、Provider が HCL の入力を [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/) の HTTP API へ変換し、Resource UID と state を管理します。
Form 仕様は資源の意味と実行契約を定めますが、HCL の resource 名や引数名を固定しません。同じ Form に対して別の Provider を実装することもできます。

## 公開中の 2 つの Takoform v1 Provider（`v1.0.0`） {#published-providers}

**Takos Inc.** は、Terraform Plugin Protocol v6 に準拠した 2 つの Takoform v1 Provider を **Terraform Registry** と **OpenTofu Registry** の両方で公開しています。いずれも共通 Go SDK（[`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go)）上に構築され、共通の `TAKOFORM_*` 環境変数でそのまま連携できます。

| Provider | バージョン | 役割 | レジストリ・リポジトリ |
| --- | --- | --- | --- |
| **`takos-inc/edge`** | `v1.0.0` | **全 18 Edge Forms `1.0.0`** を型付き HCL リソース（`edge_*`）として管理する Provider | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/edge/latest) · [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/edge/latest) · [GitHub](https://github.com/takos-inc/terraform-provider-edge) |
| **`takos-inc/takoform`** | `v1.0.0` | Form 非依存の汎用 Takoform v1 Provider。任意の正規 Form URL を扱う `takoform_resource` と、Host / Offering / Resource を読む 3 つの Data Source を提供 | [Terraform Registry](https://registry.terraform.io/providers/takos-inc/takoform/latest) · [OpenTofu Registry](https://search.opentofu.org/provider/takos-inc/takoform/latest) · [GitHub](https://github.com/takos-inc/terraform-provider-takoform) |

### 要件 {#requirements}

- **OpenTofu `>= 1.11.0`** または **Terraform `>= 1.11.0`**（Write-Only 属性 `private_inputs_wo` を利用するため）
- 接続先 Host が **Takoform v1（`GET /.well-known/takoform` → `"api": "takoform.com/v1"`）** および使用する Form URL（`GET {baseUrl}/forms`）に対応していること

いずれの Provider も特別な特権や公式 Host 独占権を持ちません。任意の Takoform v1 互換 Host に対して同じ手順で利用できます。

## 共通環境変数（`TAKOFORM_*`） {#environment}

`takos-inc/edge`・`takos-inc/takoform` および同じ SDK を使う第三者 Provider はすべて同じ環境変数を継承します。単一の Host を使う場合、各 `provider` ブロックへ設定を重複記述する必要はありません。

| Provider 属性 | 環境変数 | 説明 |
| --- | --- | --- |
| `endpoint` | `TAKOFORM_ENDPOINT` | Takoform v1 Host の正確なオリジン（例: `https://host.example`）。属性または環境変数で必須。 |
| `host_api_root` | `TAKOFORM_HOST_API_ROOT` | 任意の API ルート URL（末尾スラッシュなし）。Discovery の `baseUrl` と照合されます。 |
| `token` | `TAKOFORM_TOKEN` | 静的 Bearer トークン（`token_file` とは排他）。 |
| `token_file` | `TAKOFORM_TOKEN_FILE` | 各リクエスト時に再読込される `0600` 通常ファイルのパス（POSIX のみ）。 |
| `settlement_allowance_id` | `TAKOFORM_ALLOWANCE_ID` | 有料 Offering（`metered` / `included`）に使う既定の Settlement Allowance ID（`free` Offering には送信されません）。 |
| `allow_insecure_loopback` | `TAKOFORM_ALLOW_INSECURE_LOOPBACK` | ループバック（`127.0.0.1`、`[::1]`、`localhost`）限定で平文 `http://` を明示許可します。 |

複数の Takoform Host を同時に扱う場合は、標準の `provider` `alias` ブロックで Host ごとに `endpoint` や資格情報を分けてください。

## HCL 設定例（`takos-inc/edge` + `takos-inc/takoform`） {#hcl-example}

以下は、Terraform Registry / OpenTofu Registry の両方からそのまま取得できる `takos-inc/edge`（`~> 1.0`）と `takos-inc/takoform`（`~> 1.0`）を組み合わせた最小構成例です。

```hcl
terraform {
  required_version = ">= 1.11.0"

  required_providers {
    edge = {
      source  = "takos-inc/edge"
      version = "~> 1.0"
    }
    takoform = {
      source  = "takos-inc/takoform"
      version = "~> 1.0"
    }
  }
}

// 両 Provider が TAKOFORM_ENDPOINT / TAKOFORM_TOKEN（または TAKOFORM_TOKEN_FILE）
// および任意の TAKOFORM_ALLOWANCE_ID を自動継承します。
provider "edge" {}
provider "takoform" {}

variable "api_secret" {
  type      = string
  sensitive = true
  ephemeral = true
}

// Host の Discovery / 対応 Form と Offering を確認
data "takoform_host" "this" {}

data "takoform_offering" "worker" {
  form = "https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/"
}

// 型付き Edge Forms 1.0.0 リソース
resource "edge_kv_namespace" "cache" {
  name = "api-cache"
}

resource "edge_module_worker" "api" {
  name = "api"
}

resource "edge_worker_bundle" "v1" {
  name = "api-bundle-v1"

  spec = {
    artifact = {
      url    = "https://artifacts.example.com/api-v1.tgz"
      sha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  }
}

resource "edge_worker_version" "v1" {
  name = "api-v1"

  spec = {
    worker                  = { resource_uid = edge_module_worker.api.id }
    bundle                  = { resource_uid = edge_worker_bundle.v1.id }
    handlers                = ["fetch"]
    vars_json               = jsonencode({ LOG_LEVEL = "info" })
    required_sensitive_vars = ["API_SECRET"]
    kv_bindings = [
      {
        name     = "CACHE"
        resource = { resource_uid = edge_kv_namespace.cache.id }
      }
    ]
  }

  // Write-Only 秘密値: apply 時に Host へ直接配送され、tfstate には保存されません。
  private_inputs_wo = {
    API_SECRET = var.api_secret
  }
  private_inputs_wo_version = "1"

  lifecycle {
    create_before_destroy = true
  }
}

resource "edge_worker_deployment" "live" {
  name = "api-live"

  spec = {
    worker = { resource_uid = edge_module_worker.api.id }
    versions = [
      {
        worker_version = { resource_uid = edge_worker_version.v1.id }
        weight         = 10000
      }
    ]
  }
}

resource "edge_worker_endpoint" "api" {
  name = "api-endpoint"

  spec = {
    worker = { resource_uid = edge_module_worker.api.id }
  }
}

output "api_url" {
  value = edge_worker_endpoint.api.url
}
```

環境変数を設定して実行します（`terraform` でも同じコマンドで動作します。Settlement 有効 Host で有料 Offering を使う場合は `TAKOFORM_ALLOWANCE_ID` も設定します）。

```sh
export TAKOFORM_ENDPOINT="https://host.example"
export TAKOFORM_TOKEN="<bearer-token>"
export TAKOFORM_ALLOWANCE_ID="<allowance-id>"

tofu init
tofu plan
tofu apply
```

### 任意の Takoform v1 Form を扱う（`takoform_resource`） {#generic-resource}

`takos-inc/edge` が扱わない第三者の Form や新規 Form には、`takos-inc/takoform` の `takoform_resource` を同じ設定内で併用できます。

```hcl
resource "takoform_resource" "custom" {
  form = "https://vendor.example/forms/ManagedPostgres/1.0.0/"
  name = "analytics-db"

  spec_json = jsonencode({
    plan = "small"
  })
}
```

## `takos-inc/edge` `v1.0.0` の全 18 Edge Forms 対応表 {#edge-resources}

`takos-inc/edge` `v1.0.0` は次の全 18 種類の正規 Edge Forms `1.0.0` URL を管理します。利用前に Host の `GET {baseUrl}/forms` で対象 Form の対応（秘密入力を使う Form では `privateInputs: true`）を確認してください。

| HCL Resource 名 | 正規 Form URL（1.0.0） | 更新性と主な役割 |
| --- | --- | --- |
| `edge_module_worker` | [`https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/`](/forms/ModuleWorker/1.0.0/) | Worker の永続的な同一性（空 `spec`） |
| `edge_worker_bundle` | [`https://edge.forms.takoform.com/forms/WorkerBundle/1.0.0/`](/forms/WorkerBundle/1.0.0/) | 不変コード配布物 |
| `edge_static_asset_bundle` | [`https://edge.forms.takoform.com/forms/StaticAssetBundle/1.0.0/`](/forms/StaticAssetBundle/1.0.0/) | 不変静的ファイル配布物 |
| `edge_worker_version` | [`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`](/forms/WorkerVersion/1.0.0/) | 不変スナップショット＋Write-Only `private_inputs_wo`（ローテーション時は置換） |
| `edge_worker_deployment` | [`https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/`](/forms/WorkerDeployment/1.0.0/) | `spec.versions` はインプレース更新可、`spec.worker` 変更は置換 |
| `edge_worker_endpoint` | [`https://edge.forms.takoform.com/forms/WorkerEndpoint/1.0.0/`](/forms/WorkerEndpoint/1.0.0/) | 不変、Host 割当 HTTPS 入口（`hostname`・`url` 出力） |
| `edge_worker_custom_domain` | [`https://edge.forms.takoform.com/forms/WorkerCustomDomain/1.0.0/`](/forms/WorkerCustomDomain/1.0.0/) | 不変、独自ドメイン HTTPS 入口（`hostname`・`url` 出力） |
| `edge_worker_cron_trigger` | [`https://edge.forms.takoform.com/forms/WorkerCronTrigger/1.0.0/`](/forms/WorkerCronTrigger/1.0.0/) | `spec.cron` はインプレース更新可、`spec.worker` 変更は置換 |
| `edge_kv_namespace` | [`https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/`](/forms/EdgeKVNamespace/1.0.0/) | 結果整合 KV 名前空間（空 `spec`） |
| `edge_object_bucket` | [`https://edge.forms.takoform.com/forms/ObjectBucket/1.0.0/`](/forms/ObjectBucket/1.0.0/) | 強整合オブジェクト保管・長さ未申告 stream 対応（空 `spec`） |
| `edge_sqlite_database` | [`https://edge.forms.takoform.com/forms/SQLiteDatabase/1.0.0/`](/forms/SQLiteDatabase/1.0.0/) | 組込み SQLite データベース（空 `spec`） |
| `edge_sqlite_migration_set` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationSet/1.0.0/`](/forms/SQLiteMigrationSet/1.0.0/) | 不変の順序付き SQL マイグレーション集合 |
| `edge_sqlite_migration_application` | [`https://edge.forms.takoform.com/forms/SQLiteMigrationApplication/1.0.0/`](/forms/SQLiteMigrationApplication/1.0.0/) | 不変のマイグレーション適用 |
| `edge_at_least_once_queue` | [`https://edge.forms.takoform.com/forms/AtLeastOnceQueue/1.0.0/`](/forms/AtLeastOnceQueue/1.0.0/) | インプレース更新可、非同期キュー |
| `edge_queue_consumer` | [`https://edge.forms.takoform.com/forms/QueueConsumer/1.0.0/`](/forms/QueueConsumer/1.0.0/) | 配信設定・DLQ はインプレース更新可、`worker` / `queue` 変更は置換 |
| `edge_actor_namespace` | [`https://edge.forms.takoform.com/forms/ActorNamespace/1.0.0/`](/forms/ActorNamespace/1.0.0/) | 不変、Actor ID 空間と class |
| `edge_durable_workflow` | [`https://edge.forms.takoform.com/forms/DurableWorkflow/1.0.0/`](/forms/DurableWorkflow/1.0.0/) | 不変、Durable Workflow class |
| `edge_container` | [`https://edge.forms.takoform.com/forms/Container/1.0.0/`](/forms/Container/1.0.0/) | 全 `spec` 項目＋Write-Only `private_inputs_wo` インプレース更新可 |

`takos-inc/takoform` `v1.0.0` は上記に加えて次の読み取り専用 Data Source を提供します。

- `data "takoform_host"` — `GET /.well-known/takoform` と `GET {baseUrl}/forms` を取得
- `data "takoform_offering"` — 指定 Form URL の有効な Settlement Offering と単価・Meter 構成を取得
- `data "takoform_resource"` — 既存の Takoform v1 Resource を UID（`id`）または `form`＋`name` で参照

既存の Takoform v1 Resource は Host が発行した UID だけで `import` できます（例: `tofu import edge_kv_namespace.cache <resource-uid>`）。

## Write-Only 秘密入力とマルチプロバイダ連携 {#composition}

`edge_worker_version`・`edge_container`・`takoform_resource` の `private_inputs_wo` は OpenTofu / Terraform 1.11+ の Write-Only 属性であり、apply 時に Host へ直接送信され、`terraform.tfstate` へ一切書き込まれず、診断出力でも自動的にマスクされます。秘密値をローテーションするときは `private_inputs_wo_version` を更新します（`edge_worker_version` のような不変 Form では `lifecycle { create_before_destroy = true }` と組み合わせて無停止置換できます）。

Takoform v1 の Resource 参照は単純な UID 文字列であるため、`takos-inc/edge`・`takos-inc/takoform` と、`cloudflare/cloudflare`・`hashicorp/aws`・`hashicorp/random` などの他 Provider を 1 つの HCL グラフで自然に組み合わせられます。専用の仲介層は不要です。

## 過去の `tako0614/takoform`（4.x / 5.x）からの置き換え {#legacy-providers}

旧アドレス `tako0614/takoform`（Host API v1 向けの `4.x` 系列および旧 `forms.takoform.com/v2` の `0.x` Forms を参照していた `5.x` 系列）は、Takoform v1 向けの **`takos-inc/edge` (`v1.0.0`)** と **`takos-inc/takoform` (`v1.0.0`)** へ置き換わりました。

**旧 `tako0614/takoform` の state は `takos-inc/edge` / `takos-inc/takoform` へ自動変換・自動移行されません。** 既存のワークスペースとは分離した新しいワークスペースと state を用意し、[移行と過去の仕様](/v2/migration/)および利用先 Host の案内に従って計画・検証してください。

## Provider を独自実装する場合 {#implementing-providers}

[Takoform v1 Core Protocol](https://takoform.com/spec/v1/http)（必要に応じて共有 Go SDK [`takos-inc/takoform-provider-sdk-go`](https://github.com/takos-inc/takoform-provider-sdk-go)）と、対象とする正規 Form URL の仕様を実装します。
実行時に Form の仕様 URL を取得してコードやスキーマを自動生成することは必須ではありません。`Idempotency-Key`、Operation、`Expected-Generation`、Write-Only `privateInputs`、および削除状態の整合を Provider 側で保証します。
