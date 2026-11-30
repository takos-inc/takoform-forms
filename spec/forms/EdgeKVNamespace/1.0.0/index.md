---
title: EdgeKVNamespace 1.0.0
description: 世界各地へ複製される、結果整合な不透明byte列Key-Value名前空間のEdge Form契約。
formUrl: https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/
hostApi: forms.takoform.com/v2
---

# EdgeKVNamespace 1.0.0

このFormは世界各地へ複製される、一つのキーと値の名前空間を表す。値は文字列ではなく不透明なbyte列である。書込みの複製には遅れがあり、直後の読取りが古い値または不在を返すことがある。この結果整合性の意味はFormに固定され、Host設定で強い一貫性へ変更できない。この仕様は [Takoform Host API v2](https://takoform.com/spec/host-api/v2/http) 用のForm契約であり、公開だけで特定HostやProviderの対応・実装を示すものではない。

Resourceの作成・取得・更新・削除と管理OperationのHTTP形式は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。本書では名前空間固有の契約と、Worker内から直接呼び出すJavaScript Binding契約を定める。データの読書きはHost管理Operationではなく、Worker内からの非同期Binding呼出しである。

## 1. 目的と範囲 {#conformance}

`EdgeKVNamespace` はキーから不透明なbyte列（および任意のメタデータ・TTL）への対応を保持する永続名前空間である。キー単位で読み書きでき、複数キーをまたぐtransactionや強い整合性（read-after-write、linearizability、snapshot isolation）は提供しない。TTLを設定した値は指定時間の経過後に削除が進むが、正確な削除時刻は保証しない。

WorkerにBindingを作る場合のJavaScript機能も本Formが直接所有し、独立したInterfaceバージョンを持たない。

Canonical Form URLは `https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/` である。末尾スラッシュを含む完全なURL文字列が識別子であり、URLの正規化、リダイレクト、別名による置換を行ってはならない。

本仕様の「〜しなければならない」「〜してはならない」は適合性判定の規範要件であり、「例（非規範）」または「注記（非規範）」と明示した記述・サンプル JSON は参考情報である。

## 2. 入力と既定値 {#input}

`spec` は空のJSON object `{}` のみを受け付ける。

例（非規範）:

```json
{}
```

設定フィールド、Form由来の既定値、作成後に変更できるフィールド、Host個別設定はいずれも存在しない。`null`、配列、プリミティブ、または未知のフィールドを含むobjectは副作用前に `422 invalid_spec`（HTTP/JSONリクエスト構文違反は `400 invalid_request`）で拒否する。

HostがOfferingを提供する場合も、それはHost API v2共通の選択であり `spec` の一部ではない。同一 `spec` の比較では `{}` のみを有効とする。

## 3. 秘密入力 {#private-inputs}

本Formは `privateInputs` を持たない。Hostは `GET /support` において本Formの `privateInputs` を `false` として広告しなければならない。

クライアントは要求から `privateInputs` フィールドを省略しなければならない。`privateInputs` が存在する場合、Hostは副作用前にまず構文・型を検証し（HTTP/JSONエンベロープ違反やobject以外の値は `400 invalid_request`、非文字列値など入力値型違反は `422 invalid_spec`）、形式妥当な `privateInputs`（空object `{}` を含む）の存在を `422 capability_required` で拒否しなければならない。

KVの値とメタデータは通常のデータであり、秘密情報を安全に封入・保管する用途ではない。

## 4. 観測状態、出力、利用可能状態 {#observed}

作成直後および初回の確定観測前は `observed: {}`、`output: {}`、`observedAt: null` である。

確定観測後の `observed` は、次の5フィールドをすべて持つ閉じたobjectでなければならない。未知のフィールドを追加してはならない。

| フィールド | 型・固定値 | 意味 |
| --- | --- | --- |
| `namespaceExists` | `boolean` | 名前空間の存在確認結果。`true` は存在確認済み、`false` は権威ある確認による不在。 |
| `maxKeyBytes` | 整数 `467` | キーの最大UTF-8 byte長。 |
| `maxValueBytes` | 整数 `26214400` | 値の最大byte長。 |
| `maxMetadataBytes` | 整数 `1024` | RFC 8785 canonical JSON表現でのメタデータ最大UTF-8 byte長。 |
| `consistency` | `"eventual"` | 整合性モデル（結果整合性で固定）。 |

例（非規範）:

```json
{
  "namespaceExists": true,
  "maxKeyBytes": 467,
  "maxValueBytes": 26214400,
  "maxMetadataBytes": 1024,
  "consistency": "eventual"
}
```

観測値が上記の上限（キー467 UTF-8 byte、値26,214,400 byte、メタデータ1,024 UTF-8 byte）または `consistency: "eventual"` と一致しないHostは本Formに適合しない。

一時的な障害やタイムアウト等により外部状態を確定できない場合、Hostは不在と断定して `namespaceExists: false` を捏造してはならず、最後に確実に観測した `observed` と `observedAt` を保持する（初回観測前であれば `observed: {}`、`observedAt: null` を維持する）。削除完了後やバックエンドからの権威ある応答により名前空間の不在を確実に確認できた場合は、`namespaceExists: false` とともに上記5フィールドすべてを報告する。

`observedAt` は最後に全5フィールドを確認した時刻であり、個々のキーの状態や複製完了を示さない。`output` は常に `{}` である。

このFormは利用可能状態を定義しない。名前空間の作成が完了しても、直前の書込みが別の複製先から読めるとは限らない。Hostがサポート情報に複製目標を示しても、自分の書込みを直後に読める保証にはならない。

## 5. 操作、失敗、応答喪失時の回復 {#lifecycle}

HostはResourceの `create`、`read`、`update`、`delete` を実装する。HTTP受付、Problem Details、Operation状態遷移は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。

- **作成 (`create`):** 空の名前空間を一つ作成する。既に存在する名前空間を別Resourceとして初期化または引き継いではならない。結果不明のまま新しいUIDで盲目的に作り直してはならない。
- **取得 (`read`):** 管理記録と最後に確定した `observed` 状態を返す。Resource GETおよびOperation GETは観測のみを行い、作成・更新・削除・修復を実行しない。外部状態を確認できない場合は不在と断定しない。
- **更新 (`update`):** 空object `{}` と異なる `spec` による更新は副作用前に `422 invalid_spec` で拒否する。同一の空 `spec`（`{}`）による `PUT` はHost API v2に従い新generation・新Operationとして受理し、既存の名前空間の実在と管理対応を再確認する。`update` は既存名前空間の同一性を検証する操作であり、名前空間の不在が権威ある形で確認された場合に異なる識別子の新しい名前空間を暗黙に新規作成して健全とみなしてはならない。権威ある不在を確認した場合は `observed` に `namespaceExists: false`（全5フィールド）を記録し、Operationを `failed`（`effect: "none"`、`error.code: "backend_unavailable"`）で終了する。
- **削除 (`delete`):** 対象名前空間とその配下データ（全キー・値・メタデータ）を削除する。未削除の参照元Resourceが存在する間は副作用前に `409 dependency_conflict` で拒否する（詳細は §6）。既知の部分削除は保存した進捗から再開し、対象の不在を権威ある形で確認できれば削除を完了できる。

### 応答喪失時の回復と並行制御 {#recovery}

作成・更新・削除の応答を失った場合の再送は [Host API v2の再試行と保持](https://takoform.com/spec/host-api/v2/http#retry) に従う。`replayWindowSeconds` 内の同一要求・同一 `Idempotency-Key` の再送は元のOperationを返す。保持期限後はResource GETおよびOperation GETで状態を照合し、結果不明のまま盲目的に再送してはならない。

Hostは元の実行先と識別子を永続化し、再起動後もバックグラウンドで結果の照合を試みる。結果を安全に判定できない間は `effect: "unknown"` のまま `reconciling` を維持し、後続の照合または運用者による確定を待つ。非終端のOperationが存在する間、同じResourceへの新しい `PUT` / `DELETE` は副作用前に `409 resource_busy` で拒否しなければならない。

元Operationが `failed` で終了した後は、最新generationを指定した新しい `PUT` / `DELETE` で同じUIDの状態を収束させる。既知の部分失敗または孤児状態は同一UIDの管理記録に残し、後続の操作で収束・後始末できなければならない。

### Operation の `effect` と閉じた `error.code` 集合

管理Operationの失敗または照合中における `effect` は次の規則に従う。

- `none`: 外部バックエンドに副作用が生じていないと確実に確認できた場合のみ使用する。応答待ち時間超過や再起動だけを理由に `none` としてはならない。
- `partial`: 名前空間の作成途中やデータの一部削除など、部分的な副作用が残存していると確定した場合に使用する。
- `unknown`: 外部副作用の有無を確定できない場合に使用する。

本Formの管理Operationが失敗時に返す `error.code` は次の閉じた集合に限る。

| `error.code` | 意味 |
| --- | --- |
| `dependency_conflict` | 受理後の照合または削除開始時に、削除未完了の参照元Resourceが残存していることが確定した場合。 |
| `backend_unavailable` | 外部KVバックエンドの障害、到達不能、タイムアウト、または `update` 時の権威ある名前空間不在確認。 |
| `cleanup_failed` | 削除または失敗後の後始末において、対象名前空間または配下データの除去を完了できなかった場合。 |

HTTP受付時の同期拒否コード（`400 invalid_request`、`409 dependency_conflict`、`409 resource_busy`、`422 invalid_spec`、`422 capability_required` 等）はHost API v2のProblem Detailsに従う。

Worker Binding呼出しはHost管理Operationではないため、管理Operation IDや管理用 `Idempotency-Key` を持たない。`put` 応答喪失時に再実行が安全かはアプリケーション側で判断し、必要に応じて重複防止や条件設計を行う。

## 6. 参照、所有、削除 {#ownership}

このResourceが所有するのは名前空間本体とその配下の全キー・値・メタデータである。

参照元Resource（例: [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `kvBindings`）は、同一Host・同一Space上で `{"resourceUid": "..."}` と本Formの正確なForm URL一致によってこの名前空間を参照できる。名前によるUID推測や別Host/Spaceの参照を行ってはならない。参照自体は呼出者やWorkerに新しいHost認可を与えず、Hostは参照元Resourceの作成時およびWorker実行時に権限を検証する。

未削除の任意のResource（未選択・非稼働の `WorkerVersion` を含む）がこの `EdgeKVNamespace` を参照している間、Hostは `DELETE` を副作用前に **`409 dependency_conflict`** で拒否し、何も削除してはならない。参照元Resourceを暗黙に連鎖削除・強制削除してはならない。

すべての参照元が明示的に削除された後の `DELETE` は、管理記録のUIDと実行先識別子を照合したうえで対象名前空間と配下データのみを削除し、他Resourceや別名前空間には触れない。

## 7. Worker Binding 契約 {#interface}

[WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/)（`https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/`）の `kvBindings` からこのResourceを参照すると、Worker内の `env[NAME]`（`NAME` は宣言されたJavaScript識別子）に次の非同期Bindingオブジェクトが渡される。本契約は本Formが直接所有し、独立したInterfaceバージョンやデータ操作用のHost HTTP endpointを持たない。

```ts
type Metadata = Record<string, string>;

type PutOptions = {
  metadata?: Metadata;
  expirationTtlSeconds?: number;
};

type ListOptions = {
  prefix?: string;
  limit?: number;
  cursor?: string;
};

interface EdgeKVNamespaceBinding {
  get(key: string): Promise<ArrayBuffer | null>;
  getWithMetadata(
    key: string,
  ): Promise<{ value: ArrayBuffer; metadata?: Metadata } | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string,
    options?: PutOptions,
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: ListOptions): Promise<{
    keys: { name: string }[];
    listComplete: boolean;
    cursor?: string;
  }>;
}
```

### メソッド一覧

すべてのメソッドはPromiseを返す。成功時は表の値で解決し、失敗時はPromiseを拒否する。Host APIのHTTPステータスや管理Operation IDは用いない。

| 関数 | 入力（必須を太字） | Promiseが解決する値 | 拒否時の `Error.name` | 再実行と一貫性 |
| --- | --- | --- | --- | --- |
| `get` | **`key`**: 1〜467 UTF-8 byte | `ArrayBuffer` または `null` | `invalid_key`, `backend_unavailable` | 読取専用・冪等。複製先により古い値や不在が返り得る。 |
| `getWithMetadata` | **`key`**: 1〜467 UTF-8 byte | `{ value: ArrayBuffer; metadata?: Metadata }` または `null` | `invalid_key`, `backend_unavailable` | 読取専用・冪等。`value` と `metadata` は同一複製先の対。 |
| `put` | **`key`**, **`value`**; `options`? | `undefined` | `invalid_key`, `value_too_large`, `metadata_too_large`, `invalid_ttl`, `backend_unavailable` | 非冪等。値・メタデータ・TTLを全置換。別複製先への反映は遅れる。 |
| `delete` | **`key`**: 1〜467 UTF-8 byte | `undefined` | `invalid_key`, `backend_unavailable` | 冪等。不在キーでも成功。削除後も別複製先に古い値が残り得る。 |
| `list` | `options`? | `{ keys: { name: string }[]; listComplete: boolean; cursor?: string }` | `invalid_key`, `invalid_limit`, `invalid_cursor`, `backend_unavailable` | 読取専用・冪等。UTF-8 byte辞書順。複製反映は遅れ、ページ間snapshot一貫性なし。 |

### 引数、値表現、上限の規則

- **長さの計測単位:** `key`、`prefix`、メタデータの各keyはUTF-8 byte数で数える。メタデータの各valueおよび `cursor` はUnicodeスカラー値数で数える。数値はすべて有限整数である。
- **`key`:** 1〜467 UTF-8 byteの有効なUnicodeスカラー列。空文字列または467 UTF-8 byte超過は `invalid_key`。
- **`value`:** `string`（UTF-8へ符号化して保存）、`ArrayBuffer`、または `ArrayBufferView`（`byteOffset` から `byteLength` までのbyte範囲を保存）。`0..26,214,400` byteを許容し、26,214,400 byte超過は `value_too_large`。`get` および `getWithMetadata` が返す `ArrayBuffer` は複製されたbyte列であり、呼出側の変更が格納値へ影響してはならない。
- **`metadata`:** 省略可能。指定時はplain object（`Record<string, string>`）とし、最大64項目、各keyは0〜256 UTF-8 byte、各valueは0〜8,192 Unicodeスカラー値、RFC 8785 canonical JSON表現全体は1,024 UTF-8 byte以下とする。これらの上限超過は `metadata_too_large`。
  - `put` で `metadata` を省略（または `undefined`）した場合、メタデータは未設定として保存され、`getWithMetadata` の返却オブジェクトから `metadata` プロパティを省略する（`null` や `undefined` を付与しない）。
  - `put` で空object `metadata: {}` を明示した場合、空のメタデータmapとして保存され、`getWithMetadata` は `metadata: {}` を返す。
  - 同じキーへの `put` は値・メタデータ・TTLのすべてを置換し、以前のメタデータやTTLを引き継がない。
- **`expirationTtlSeconds`:** 省略可能（省略時は期限なし）。指定時は整数 `60..315,360,000` 秒。整数だが `60` 未満または `315,360,000` 超過は `invalid_ttl`。指定時間より後に削除が進むが、正確な時刻は保証しない。
- **`ListOptions`:**
  - `prefix`: 省略時は `""`。0〜467 UTF-8 byte。467 UTF-8 byte超過は `invalid_key`。
  - `limit`: 省略時は `100`。指定時は整数 `1..1,000`。整数だが `1` 未満または `1,000` 超過は `invalid_limit`。
  - `cursor`: 省略可能。Hostが発行する1〜4,096文字の不透明文字列を変更せず次頁要求へ渡す。空文字列、4,096文字超過、構文不正、期限切れ、別名前空間で発行されたcursor、または発行時と異なる `prefix` に対して再利用されたcursorは `invalid_cursor` で拒否する。
  - `listComplete: true` の場合、返却オブジェクトから `cursor` プロパティを省略しなければならない。`listComplete: false` の場合は次頁取得用の `cursor` を含める。

`put` のPromiseが解決しても、別の複製先または同一Worker・同一拠点からの直後の `get` / `getWithMetadata` / `list` が新しい値を返す保証はない。`get` と `getWithMetadata` は不在時に `null` で解決する。

### エラー境界の完全対応

すべての入力検証失敗および実行失敗はPromise rejectionで通知し、以下のとおり `TypeError` と名前付き `Error` に漏れなく分類する。`Error.message` の文面は固定しない。

**`TypeError` で拒否する条件（JavaScript引数型・形状の不正）:**

- 必須・任意引数の型不正（`key` が `string` でない、`value` が `string` / `ArrayBuffer` / `ArrayBufferView` でない、`options` が `undefined` でもplain objectでもない、`prefix` / `cursor` が `undefined` 以外の非文字列、余分な位置引数）。
- detached（切り離された）`ArrayBuffer`、またはdetached `ArrayBuffer` を参照する `ArrayBufferView`。
- `key`、`value`（文字列時）、`prefix`、`cursor`、メタデータのkeyまたはvalueのいずれかに孤立サロゲート（unpaired surrogate）を含む文字列。
- `expirationTtlSeconds` または `limit` が `undefined` 以外で有限整数でない値（小数、`NaN`、`Infinity`、`-Infinity`、数値以外の型）。
- `PutOptions` または `ListOptions` に未定義の未知キーが含まれる場合。
- `metadata` が `undefined` 以外で通常のplain objectでない場合（`null`、配列、Date、Map、class instance等）、または `metadata` の値に `string` 以外が含まれる場合。

**`Error`（`Error.name` に以下の閉じたコードを設定）で拒否する条件（型は正当だが仕様範囲外または基盤障害）:**

| `Error.name` | 発生条件 |
| --- | --- |
| `invalid_key` | `key` が空文字列または467 UTF-8 byte超過、あるいは `list` の `prefix` が467 UTF-8 byte超過。 |
| `value_too_large` | `value` のbyte長が26,214,400 byte超過。 |
| `metadata_too_large` | `metadata` が64項目超過、いずれかのkeyが256 UTF-8 byte超過、いずれかのvalueが8,192 Unicodeスカラー値超過、またはRFC 8785 canonical JSON表現全体が1,024 UTF-8 byte超過。 |
| `invalid_ttl` | `expirationTtlSeconds` が整数だが `60` 未満または `315,360,000` 超過。 |
| `invalid_limit` | `limit` が整数だが `1` 未満または `1,000` 超過。 |
| `invalid_cursor` | `cursor` が空文字列、4,096文字超過、不正形式、期限切れ、または異なる名前空間・異なる `prefix` での再利用。 |
| `backend_unavailable` | バックエンド障害、到達不能、タイムアウト等により操作を完了できない場合。 |

## 8. 未知のフィールド、旧バージョンとの境界、非保証 {#compatibility}

`spec`、`observed`、`PutOptions`、`ListOptions`、および各引数は閉じた形であり、未定義の未知フィールドや未知の引数を拒否する（無視・保持・転送しない）。Host API Resource/Operationの共通エンベロープ拡張は [Host API v2](https://takoform.com/spec/host-api/v2/http) に従う。入力や挙動の意味を変更する場合は新しいForm URLを公開する。

本バージョン（`https://edge.forms.takoform.com/forms/EdgeKVNamespace/1.0.0/`）は旧バージョン `https://edge.forms.takoform.com/forms/EdgeKVNamespace/0.2.0/` から独立した契約である。旧バージョンURLとの同一視、リダイレクト、自動移行、および旧バージョンResourceの暗黙の読み替えを行わない。

本仕様の公開は、特定Hostまたは特定Providerによる対応・実装、容量、複製遅延、可用性、料金、アプリケーション稼働を保証しない。
