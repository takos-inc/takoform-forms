---
title: Worker 2.0.0
description: Deployable workerd HTTP and event script and/or static asset site with atomic blue/green updates, compatibility flags, and typed bindings.
formUrl: https://edge.forms.takoform.com/forms/Worker/2.0.0/
hostApi: takoform.com/v1
---

# Worker 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/Worker/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `Worker` Resource owns one deployable edge HTTP and event script and/or static asset site, its immutable code and asset bundles, its active routing revision, and its Host-assigned HTTPS endpoint. `create` stages and activates the initial revision. `update` performs atomic blue/green cutover. `delete` withdraws serving traffic and deletes owned code and asset copies. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `true`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type WorkerCodeFile = ManifestFile & {
  moduleType?: "esm" | "wasm" | "json" | "text" | "data"; // Default by extension: .js/.mjs -> "esm", .wasm -> "wasm", .json -> "json"
};
type WorkerSpec = {
  compatibilityDate: string;          // YYYY-MM-DD (UTC), required
  compatibilityFlags?: string[];      // Sorted unique allowlisted workerd flags, default: []
  code?: { manifest: ArtifactManifestRef }; // Manifest JSON: { entrypoint: string, files: WorkerCodeFile[] }
  assets?: {
    manifest: ArtifactManifestRef;    // Manifest JSON: { files: (ManifestFile & { mediaType: string })[] }
    binding?: string;                 // JS identifier (e.g. "ASSETS"); valid only when `code` is set
    runWorkerFirst?: boolean;         // Default: false
    htmlHandling?: "auto-trailing-slash" | "drop-trailing-slash" | "force-trailing-slash" | "none"; // Default: "auto-trailing-slash"
    notFoundHandling?: "none" | "single-page-application" | "404-page"; // Default: "none"
  };
  vars?: Record<string, string>;      // At most 128 keys; each value at most 5120 UTF-8 bytes
  requiredSecrets?: string[];         // Sorted unique secret names supplied via `privateInputs`, default: []
  bindings?: {
    sqlite?: Record<string, ResourceRef>;     // Interface: sqlite-database/2.0.0
    kv?: Record<string, ResourceRef>;         // Interface: kv-namespace/2.0.0
    buckets?: Record<string, ResourceRef>;    // Interface: object-bucket/2.0.0
    queues?: Record<string, ResourceRef>;       // Interface: message-queue/2.0.0
    actors?: Record<string, ResourceRef>;       // Interface: actor-namespace/2.0.0 (owner; exports className)
    actorClients?: Record<string, ResourceRef>; // Interface: actor-namespace/2.0.0 (cross-worker client)
    services?: Record<string, ResourceRef>;     // Interface: http-service/2.0.0 (Worker or Container)
  };
};
```

At least one of `code` or `assets` MUST be set. If `assets.runWorkerFirst` is `true`, `code` MUST be set. In `code.manifest`, `entrypoint` MUST match an `"esm"` file in `files` (`.js` or `.mjs`), and Hosts MUST support `"esm"` modules by default alongside optional `"wasm"`, `"json"`, `"text"`, and `"data"` modules (rejecting unsupported extensions or module types with `invalid_bundle`).

Every Host MUST support the open `workerd` compatibility flags `"nodejs_compat"`, `"global_fetch_strictly_public"`, `"enable_request_signal"`, and `"no_handle_cross_request_promise_resolution"`. Additional Host-supported flags MAY be advertised in `observed.capabilities.compatibilityFlags`. Any unrecognized or unsupported flag in `compatibilityFlags` MUST fail synchronously with `invalid-spec` (`422`).

Names in `vars`, `assets.binding`, and `bindings.*` MUST match `^[A-Za-z_][A-Za-z0-9_]{0,63}$`. Names in `requiredSecrets` MUST follow [Common Contract, Section 2](/v2/common-v2/#private-inputs) (`^[A-Z][A-Z0-9_]{0,63}$`, no `TAKOFORM_` or `CLOUDFLARE_` prefix). All names across `vars`, `requiredSecrets`, `assets.binding`, and `bindings.*` MUST be distinct, failing synchronously with `invalid-spec` (`422`) on collision. At most one live `Worker` MAY bind a given `ActorNamespace` under `bindings.actors`, failing synchronously with `dependency-conflict` (`409`) otherwise (`http.md`, Section 5.6).

`privateInputs` follows [Common Contract, Section 2](/v2/common-v2/#private-inputs). On `create`, `privateInputs` keys MUST equal `requiredSecrets` (or `privateInputs` is omitted when `requiredSecrets` is empty). On `update`, omitting `privateInputs` preserves all existing secrets, while providing `privateInputs` stages a full replacement of all secrets; if the effective secret set omits any key in `requiredSecrets` or carries an undeclared key, admission MUST fail synchronously with `invalid-spec` (`422`). No public value is derived from `privateInputs`.

## 3. Runtime Interface (`workerd` / WinterTC)

```ts
export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}
export interface ExportedHandler<Env = Record<string, unknown>> {
  fetch?(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response>;
  scheduled?(controller: ScheduledController, env: Env, ctx: ExecutionContext): void | Promise<void>;
  queue?(batch: MessageBatch<unknown>, env: Env, ctx: ExecutionContext): void | Promise<void>;
}
```

## 4. Normative Guarantees

1. `[WRK-1]` On `update`, a Host MUST stage and verify new `code` and `assets` before switching traffic. If staging or compilation fails (`artifact_*`, `invalid_bundle`), the prior live revision MUST continue serving without interruption.
2. `[WRK-2]` When `code` is omitted and `assets` is set, a Host MUST serve `GET` and `HEAD` requests directly from verified `assets` with the declared `mediaType` and `ETag` (returning `304` on matching `If-None-Match`) without requiring a JS entrypoint, and MUST reject other HTTP methods with `405 Method Not Allowed` (`Allow: GET, HEAD`).
3. `[WRK-3]` Static path lookup MUST resolve exact manifest paths first, then apply `assets.htmlHandling` (`"auto-trailing-slash"` resolves `/dir` to `dir/index.html` and `/page` to `page.html` while normalizing `.html` suffixes; `"drop-trailing-slash"` redirects trailing slashes to clean paths; `"force-trailing-slash"` redirects HTML routes to trailing slashes; `"none"` serves exact manifest paths only). On unmatched `GET`/`HEAD` requests, `"single-page-application"` MUST serve `index.html` with `200`, `"404-page"` MUST serve `404.html` with `404`, and `"none"` MUST return `404`.
4. `[WRK-4]` When both `code` and `assets` are set and `runWorkerFirst` is `false` (default), matching static asset requests MUST be served directly while unmatched requests invoke `fetch()`. When `runWorkerFirst` is `true`, all requests MUST invoke `fetch()` first and the Worker serves assets through `env[assets.binding].fetch()`. If `assets.binding` is declared, `env[assets.binding]` MUST expose `Fetcher`; if omitted, the Host MUST NOT inject `env.ASSETS`.
5. `[WRK-5]` A Host MUST apply declared `compatibilityDate` and `compatibilityFlags`, inject every declared `bindings.*` entry at `env[name]` with its Form's runtime interface, inject `vars` as strings, and inject every `requiredSecrets` entry as a string on `env[name]`.
6. `[WRK-6]` After `delete` succeeds, `output.url` MUST return `404` and reject new invocations.

## 5. Observable State, Outputs, and References

Provides `http-origin/2.0.0` and `http-service/2.0.0`. References `bindings.sqlite.*` (`sqlite-database/2.0.0`, mutating), `bindings.kv.*` (`kv-namespace/2.0.0`, mutating), `bindings.buckets.*` (`object-bucket/2.0.0`, mutating), `bindings.queues.*` (`message-queue/2.0.0`, mutating), `bindings.actors.*` and `bindings.actorClients.*` (`actor-namespace/2.0.0`, mutating), and `bindings.services.*` (`http-service/2.0.0`, read-only). All references are mutable. Deleting a `Worker` referenced by a live `CustomDomain`, `QueueConsumer`, `CronTrigger`, or another `Worker`'s `bindings.services.*` MUST fail with `dependency-conflict` (`409`).

```ts
type WorkerObserved = {
  exists: boolean;
  ready: boolean;
  activeRevision: string | null;
  codeSha256?: Sha256Hex;
  assetsSha256?: Sha256Hex;
  capabilities?: { smartPlacement?: boolean; compatibilityFlags?: string[] };
};
type WorkerOutput = { url: ExactUrl; hostname: string };
```

## 6. Errors, Reconciliation, and Pause Behavior

Synchronous admission rejections use Core HTTP Problem types (`422 invalid-spec` for invalid `spec`, duplicate binding/secret names, unsupported `compatibilityFlags`, or missing/undeclared `privateInputs`; `409 dependency-conflict` when another live `Worker` already owns a referenced `ActorNamespace`). Asynchronous execution failures record `Operation.error.code`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `invalid_bundle` | `none` | JS syntax error, missing `entrypoint`, or unsupported module import or module type |
| `actor_class_not_exported` | `none` | Bundle does not export `className` required by `bindings.actors.*` |

Reconciliation uses `(principal, resourceUid, operationId)` tagged on the target script revision. On uncertain updates, the Host inspects the active revision digest to confirm cutover or discard unactivated staging artifacts. Because `Worker` is stateless, pausing compute stops HTTP and event execution (`503` or `404`) without modifying referenced stateful Resources; resuming restores serving.
