---
title: 移行と過去の仕様
description: 過去のHost API v1パッケージおよび0.x（旧Host API v2）仕様の保持方針と、Takoform v1（1.0.0）への明示的な移行境界。
---

# 移行と過去の仕様

現行の Edge Forms `1.0.0`（18 種類）および Edge Meters `1.0.0`（23 種類）は、**[Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)** を対象とした版固定の正規仕様です。
それ以前に公開・凍結された **過去の `0.x` Edge Forms（旧 `forms.takoform.com/v2`）** および **過去の Host API v1 パッケージ（`/v1/`）** のバイト列と識別子は、既存の参照や検証を壊さないよう変更不可のまま保持しています。

## 3 つの系統の整理 {#generations}

| 系統 | プロトコル | 識別子と URL | 対応 Provider | 位置づけ |
| --- | --- | --- | --- | --- |
| **現行: Edge Forms `1.0.0` & Edge Meters `1.0.0`** | **Takoform v1 (`takoform.com/v1`)** | `/forms/<Kind>/1.0.0/`（18 種）・`/meters/<slug>/1.0.0`（23 種） | **`takos-inc/edge` `v1.0.0`**・**`takos-inc/takoform` `v1.0.0`** | **現行の安定仕様** |
| 過去: Edge Forms `0.x`（30 件） | 旧 Host API v2 (`forms.takoform.com/v2`) | `/forms/<Kind>/0.x.0/` | 旧 `tako0614/takoform` `5.x` | 凍結済み過去仕様として原文保持 |
| 過去: Host API v1 パッケージ | 旧 Host API v1 | 4 項目 `FormRef`＋署名付きパッケージ（[一覧](/v1/)） | 旧 `tako0614/takoform` `4.x` 以前 | 署名済み過去資料として保持 |

## 変わるものと変わらないもの {#preserved-vs-changed}

| 対象 | 扱い |
| --- | --- |
| 現行の `1.0.0` Form・Meter 仕様 | `takoform.com/v1` の Core Protocol および任意の Settlement Profile に準拠します。 |
| 過去の `0.x` Form 仕様（30 件） | 元の URL と原文 SHA-256 をそのまま保持します。`1.0.0` へ黙って置換しません。 |
| 過去の Host API v1 パッケージ・タグ・署名 | 既存のバイト列・Git タグ・ページ（`/v1/`）を保持します。上書きしません。 |
| OpenTofu / Terraform Provider | 新規導入では `takos-inc/edge` `v1.0.0`・`takos-inc/takoform` `v1.0.0` を使用します。 |

Takoform v1 は仕様パッケージのインストール、署名検証、Core ライブラリの組込みを参加条件にしません。
一方、`WorkerBundle 1.0.0` 等のアプリ実データ（artifact）に対する SHA-256 検証は、仕様配布パッケージとは別の実行データ整合性要件として引き続き必須です。

## 自動では引き継がない 3 つの境界 {#boundaries}

1. **Form 識別子の境界（v1 `FormRef` / 過去 `0.x` URL → `1.0.0` URL）**: Form URL は Resource 作成後に変更できず、過去の `0.x` URL や v1 `FormRef` の UID を `1.0.0` 資源として暗黙に読み替えることはできません。
2. **プロトコルの境界（旧 `forms.takoform.com/v2` / 旧 v1 → `takoform.com/v1`）**: Discovery は `GET /.well-known/takoform`（旧 `/.well-known/takoform/v2` は廃止）、対応 Form 確認は `GET {baseUrl}/forms`（旧 `/support` は廃止）、楽観ロックは `Expected-Generation`（旧 `Takoform-Expected-Generation` は廃止）、Resource 名前空間は Principal 単位（旧 `space` は廃止）へ整理されました。また任意機能として [Settlement Profile](https://takoform.com/spec/v1/settlement) が加わっています。
3. **OpenTofu / Terraform state の境界（旧 `tako0614/takoform` `4.x` / `5.x` → `takos-inc/edge`・`takos-inc/takoform` `1.0.0`）**: 旧 Provider の state は新 Provider へ自動変換・自動移行されません。既存ワークスペースとは分離した新しいワークスペースと state を用意し、対象 Host の移行手順に従って移行・検証してください（Takoform v1 上の既存 Resource は UID で明示的に `import` できます。詳細は [OpenTofu / Terraform で使う](/v2/providers/) を参照）。

## 既存 Resource を引き継ぐときの確認事項 {#checklist}

移行前には、元の Form と state、背後のデータ（KV / ObjectBucket / SQLite / Actor / Workflow 履歴）、参照元、保持すべきデータを確認します。
新しい Resource の作成や `import` が必要か、既存の背後資源を二重所有しないか、接続を切り替えた後に何を安全に削除できるかを、利用先の Host の案内で確認してください。このサイトは特定 Host における移行の成功を保証しません。

## 関連資料 {#references}

- 現行の共通仕様: [Takoform v1 (`takoform.com/v1`)](https://takoform.com/spec/v1/)
- 現行の Provider 案内: [OpenTofu / Terraform で使う](/v2/providers/)
- 過去の Host API v1 パッケージ一覧: [旧 Host API v1 一覧](/v1/)
- 公開リポジトリ: [takos-inc/takoform-forms](https://github.com/takos-inc/takoform-forms)（Takos Inc.）
