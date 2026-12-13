---
title: WorkerVersion 1.0.0
description: Immutable Worker execution snapshot sealing code bundle, environment, secrets, typed bindings, and static assets.
formUrl: https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/
hostApi: takoform.com/v1
---

# WorkerVersion 1.0.0

Defines an immutable execution snapshot for one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/), sealing an optional code bundle, handler declarations, public vars, write-only secrets, typed bindings, and optional static assets under one UID. Traffic routing is governed independently by [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/).

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/WorkerVersion/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: true \| false`, `interfaces: []` |
| Mutability | Immutable `spec` and sealed secrets (create a new Version to change) |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL in `GET {root}/forms` (`privateInputs: true` only when BOTH `Discovery.privateInputs: true` and this Form's secret inputs are implemented) only when implementing full CRUD (including `?refresh=true`, `force: true` reconciliation, `privateInputs` verification, and `phase: "error"` recovery `PUT`), reference pinning, snapshot sealing, static asset serving, and safe retirement. Using `requiredSensitiveVars: []` with omitted `privateInputs` is valid even on `privateInputs: false` Hosts.
- **Reference pinning:** Every reference is a closed `{"resourceUid": "<non-empty UID>"}` targeting a live, caller-authorized Resource in the same Host and Principal namespace matching the exact required `1.0.0/` Form URL—or a future `1.x` Form URL whose spec declares backwards-compatible additive succession to that `1.0.0/` contract AND which the Host explicitly implements alongside `1.0.0/`. Pre-side-effect errors (Core §3.1, §5.6): missing/deleted/unreadable -> `422 reference-not-found`; unauthorized -> `403 forbidden`; Form URL mismatch/cycle -> `422 invalid-spec`; unconfirmed/deleting/integrity violation -> `409 dependency-conflict`; locked -> `409 resource-busy`. Seal accepted Form URLs on acceptance; never resolve by name, guess kind, follow redirects, resolve "latest", or auto-rebind.
- **Closed schemas & isolation:** Reject unknown fields in `spec`, nested objects, `observed`, and `output`. Independent of `WorkerVersion/0.5.0/`–`0.8.0/` (no auto-migration). Normative keywords follow RFC 2119.

## 2. Spec (`spec`) {#input}

Reject unknown keys, `null` (except JSON `null` inside `vars`), `null` for omitted optional fields, implicit coercions, or invalid Unicode before side effects with `400 invalid-request` or `422 invalid-spec`.

| Field | Required / Default | Type, Constraints & Target Form |
| --- | --- | --- |
| `worker` | Required | Ref -> [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). Owning Worker. |
| `bundle` | Conditional | Ref -> [WorkerBundle 1.0.0](../../WorkerBundle/1.0.0/). Required if `handlers` is non-empty; omittable only for static-only configs. |
| `handlers` | Required | Unique `0..3` strings from `{"fetch", "scheduled", "queue"}`. With `bundle`, MUST match entrypoint `default` export's callable own properties. |
| `vars` | Optional (`{}`) | Non-secret JSON object, max `64` keys, projected onto `env`. |
| `requiredSensitiveVars` | Optional (`[]`) | Unique max `64` secret **names**; values passed via [`privateInputs`](#private-inputs). |
| `kvBindings` | Optional (`[]`) | Max `64` bindings -> [EdgeKVNamespace 1.0.0](../../EdgeKVNamespace/1.0.0/). |
| `sqliteBindings` | Optional (`[]`) | Max `64` bindings -> [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/). |
| `bucketBindings` | Optional (`[]`) | Max `64` bindings -> [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/). |
| `queueProducerBindings` | Optional (`[]`) | Max `64` bindings -> [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/). |
| `serviceBindings` | Optional (`[]`) | Max `64` bindings -> [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). |
| `actorBindings` | Optional (`[]`) | Max `64` bindings -> [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/). |
| `workflowBindings` | Optional (`[]`) | Max `64` bindings -> [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/). |
| `containerBindings` | Optional (`[]`) | Max `64` bindings -> [Container 1.0.0](../../Container/1.0.0/). |
| `assets` | Optional (none) | Closed 3-key object (all required): `bundle` (ref -> [StaticAssetBundle 1.0.0](../../StaticAssetBundle/1.0.0/)), `runWorkerFirst` (`boolean`), `notFoundHandling` (`"none"` \| `"single_page_application"`). |

Each Binding entry MUST be a closed 2-key object: `{"name": string, "resource": {"resourceUid": string}}`.

### Configuration Rules, Naming & `vars` Limits

- **Minimum & static-only:** Omitting BOTH `bundle` and `assets` fails with `422 invalid-spec`. Omitting `bundle` (**static-only**) is allowed ONLY when: (1) `assets` references a verified `StaticAssetBundle 1.0.0`, (2) `handlers` is `[]`, (3) `assets.runWorkerFirst` is `false`, (4) `vars` is `{}`/omitted, (5) `requiredSensitiveVars` is `[]`/omitted, and (6) all 8 Binding arrays are `[]`/omitted. Static-only Versions stay `ready: false` while `StaticAssetBundle` is unverified. With `bundle`, `handlers: []` is allowed (module graph and `default` export are still validated). If `"fetch"` is not in `handlers`, `assets.runWorkerFirst: true` fails with `422 invalid-spec`.
- **Naming grammar:** `vars` keys (top-level & nested): `^[A-Za-z][A-Za-z0-9._-]{0,63}$`; Binding `name`: `^[A-Za-z_$][A-Za-z0-9_$]{0,63}$`; `requiredSensitiveVars`: `^[A-Z][A-Z0-9_]{0,63}$`. No reserved prefixes (unlike [Container 1.0.0](../../Container/1.0.0/#input)).
- **Single `env` namespace:** `vars` top-level keys, `requiredSensitiveVars`, and all Binding `name`s share ONE namespace; any duplicate within or across categories fails before side effects with `422 invalid-spec`.
- **`vars` limits:** Finite JSON numbers, booleans, `null`, valid Unicode strings (`<= 8,192` scalar values), plain arrays (`<= 64` items), plain objects (`<= 64` keys). Max nesting depth `<= 8` (`vars` root = `0`; top-level values = `1`; depth `8` scalars only, arrays/objects up to depth `7`). Never put secrets in `vars`.
- **Normalized comparison vs. idempotency:** For `PUT` immutability and safe no-op `204`, expand omitted `vars` -> `{}` and omitted `requiredSensitiveVars`/Binding arrays -> `[]` (keep omitted vs. present `bundle`/`assets` distinct); sort `handlers`, `requiredSensitiveVars`, and each Binding array by ascending Unicode scalar value of string/`name`; ignore object key order; **preserve** `vars` array order; compare strings by exact Unicode scalars and numbers mathematically. Under `Idempotency-Key` replay (Core §7), changing array order or omitted/explicit defaults MUST return `409 idempotency-conflict`.

Code snapshot:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "bundle": { "resourceUid": "bundle-uid" },
  "handlers": ["fetch"]
}
```

Container binding:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "bundle": { "resourceUid": "bundle-uid" },
  "handlers": ["fetch"],
  "containerBindings": [
    { "name": "APP", "resource": { "resourceUid": "container-uid" } }
  ]
}
```

Static-only snapshot:

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "handlers": [],
  "assets": {
    "bundle": { "resourceUid": "assets-uid" },
    "runWorkerFirst": false,
    "notFoundHandling": "none"
  }
}
```

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Keys correspond to `requiredSensitiveVars`. Every value MUST be valid UTF-8, `1..16,384` Unicode scalar values (non-empty), contain no NUL (`U+0000`), and total UTF-8 byte length across ALL values in the request MUST be `<= 65,536` bytes.

Validate before side effects (simultaneous violations follow Core §10.2): non-object `privateInputs` or non-string member values return `400 invalid-request`; capability, string/size, name-set, or `PUT` value mismatches return `422 invalid-spec`:

| Op | `requiredSensitiveVars` | `privateInputs` | Result |
| --- | --- | --- | --- |
| `CREATE`/`PUT` | Any | Non-object or non-string value | `400 invalid-request` |
| `CREATE`/`PUT` | Any | Empty, NUL, `> 16,384` scalars, or total `> 65,536` UTF-8 bytes | `422 invalid-spec` |
| `CREATE` | `[]` | Omitted | Succeeds (even when `privateInputs: false`). |
| `CREATE` | `[]` | `{}` | Succeeds iff BOTH `Discovery.privateInputs` & `FormSupport.privateInputs` are `true`; else `422`. |
| `CREATE` | `[]` | Non-empty | `422 invalid-spec` |
| `CREATE` | Non-empty | Exact matching full map | Seals all values (requires both `privateInputs: true`; else `422`). |
| `CREATE` | Non-empty | Omitted, missing, or extra keys | `422 invalid-spec` |
| `PUT` | Same `[]` | Omitted | Allowed even if `privateInputs: false`. `204` if `idle`, `confirmed !== null`, `force !== true`; else reconcile/recover. |
| `PUT` | Same `[]` | `{}` | Requires both `privateInputs: true` (else `422`). Creates reconcile Operation (no `204`). |
| `PUT` | Same `[]` | Non-empty | `422 invalid-spec` |
| `PUT` | Same non-empty | Omitted | Requires both `privateInputs: true` (else `422`). Inherits sealed (or last accepted staged) values; `204` if `idle`, `confirmed !== null`, `force !== true`; else reconcile/recover. |
| `PUT` | Same non-empty | Full map matching sealed values | Requires both `privateInputs: true` (else `422`). Verifies match; creates reconcile/recovery Operation (no `204`). |
| `PUT` | Same non-empty | Partial, missing/extra keys, or differing value | `422 invalid-spec` |

- **Confidentiality:** Never expose raw values, raw hashes, or value-derived material in `spec`, `observed`, `output`, Operations, diagnostics, or logs. Idempotency distinguishes omitted vs. `{}` using keyed digests (e.g., `HMAC-SHA-256` with an external Host key per Core §8).
- **Rotation & loss:** Secrets are immutable per Version UID; rotate by creating a new `WorkerVersion` and switching `WorkerDeployment`. If sealed secrets are lost, MUST NOT silently overwrite under the same UID—report `observed.ready: false`. If staged `privateInputs` expire before use on a nonterminal Operation, terminate `failed` with Core `private_inputs_expired` (or Form `secret_unavailable` if sealed storage is unrecoverable) and enter `phase: "error"` keeping `Resource.lastError`; clients recover via explicit `PUT` with latest `Expected-Generation`, same normalized `spec`, and full `privateInputs`.

## 4. Observed State & Output {#observed}

`observed` is `{}` before first observation, then a closed object:

| Field | Presence | Type | Description |
| --- | --- | --- | --- |
| `ready` | Required | `boolean` | All refs, assets, secrets, and exports verified; Version is selectable (does not guarantee active traffic or reachability). |
| `resolvedBindings` | Required | `boolean` | All declared Binding targets resolvable (`true` when none declared). |
| `bundleVerified` | Required iff `spec.bundle` is set | `boolean` | `WorkerBundle` module graph and exports verified. **MUST be omitted** (never `false`) for static-only Versions. |

- On `GET ?refresh=true`, if the snapshot is authoritatively absent on the backend, return `200` with reflected `observed` (e.g., `ready: false`, or `{}` if unconfirmed)—not `404`.

```json
{
  "ready": true,
  "resolvedBindings": true,
  "bundleVerified": true
}
```

Static-only (`bundleVerified` omitted):

```json
{
  "ready": true,
  "resolvedBindings": true
}
```

### Output {#output}

`output` is always `{}`.

## 5. Lifecycle, Ownership & Error Codes {#lifecycle}

- **CREATE:** Requires `Idempotency-Key`. Validates `spec`, `privateInputs`, target refs/auth/Form URLs, bundle graph/exports, assets, and bindings; seals immutable snapshot. Never mark `ready: true` if any condition fails.
- **READ:** `GET` returns control record, `spec`, and last `observed`. `GET ?refresh=true` reads live snapshot/binding/secret integrity without mutating or changing `generation`/`confirmed`/`phase` (`503` without overwriting if unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Any change to `worker`, `bundle`, `handlers`, `vars`, `requiredSensitiveVars`, Bindings, or `assets` fails before side effects with `422 invalid-spec`. Safe no-op `204 No Content` when `idle`, `confirmed !== null`, matching normalized `spec`, `privateInputs` omitted, and `force !== true`. `force: true`, exact-matching full `privateInputs`, or recovery from `error`/`confirmed: null` reconciles/recovers the sealed snapshot.
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`).
  - Reject before side effects with `409 dependency-conflict` while selected in a [WorkerDeployment 1.0.0](../../WorkerDeployment/1.0.0/) OR while unretired contexts reference this Version.
  - **Retirement completion:** Confirm safe retirement of all execution contexts and external I/O (physical runtime termination OR fenced lease boundary with synchronous monotonic epoch/fencing token across all Bindings and external side-effect capabilities + bounded lease expiry or authoritative revocation; never bare Promise rejection or unenforced DB flags), PLUS (1) [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) post-EOF uncertain write ownership resolution, and (2) physical native completion of [Container 1.0.0](../../Container/1.0.0/) request body uploads (JS stream cancellation alone is insufficient).
  - Removes only this Version's control record, Host execution copy, and sealed secrets (succeeds if already absent with no references or live contexts). Dormant `ActorNamespace` stores/alarms/socket identities and sleeping/waiting `DurableWorkflow` instances/history belong to those Resources and MUST NOT block old Version deletion. Non-cascading: never deletes `ModuleWorker`, bundles, or Binding targets/data.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Persist UID, Operation ID, `generation`, pinned ref UIDs & Form URLs, implementation identity / closure digest, and sealed secret ref before side effects. Keep uncertain outcomes `pending`, `reconciling: true`, `effect: "unknown"`; never infer `effect: "none"` from timeout alone; fence before `failed` + `effect: "unknown"`. `Resource.lastError` persists in `phase: "error"`.
- Post-acceptance terminal `error.code` values (plus Core `private_inputs_expired`, `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Active Deployment selection or blocking dependency confirmed. |
| `bundle_invalid` | `WorkerBundle` unverified, corrupted, syntax error, invalid `mediaType`, or static import failure. |
| `export_mismatch` | Entrypoint `default` export shape mismatches `handlers`. |
| `asset_invalid` | `StaticAssetBundle` unverified, corrupted, or missing root `index.html` under `single_page_application`. |
| `binding_unavailable` | Binding target absent, authorization revoked, or binding unresolvable. |
| `secret_unavailable` | Sealed secrets unrecoverable or secret store failure (use Core `private_inputs_expired` for staged expiry before use). |
| `retirement_failed` | Could not confirm safe retirement of invocations, uncertain `ObjectBucket` writes, or native `Container` uploads. |
| `backend_unavailable` | Host infrastructure outage. |
| `cleanup_failed` | Failed to remove Host execution copy or sealed secret store. |

### Ownership & Settlement Exit Grace {#ownership}

- Any live undeleted `WorkerVersion` (including `pending` or unweighted) blocks deletion (`409 dependency-conflict`) of its referenced `ModuleWorker`, `WorkerBundle`, `StaticAssetBundle`, and all 8 Binding target Resources (including `Container`). References grant no control-plane authorization.
- **Exit grace:** Holds no independent persistent user data. Pausing MAY stop running invocations, MUST NOT delete Binding targets or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`; normal service MUST resume automatically once billing reactivates.

## 6. Typed Bindings, Snapshot Sealing & Static Assets {#bindings}

Validate module graph, `mediaType`, and `default` export per [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#runtime). Runtime `env` own enumerable keys equal the exact union of `vars`, `requiredSensitiveVars`, and Binding names; unresolvable required Bindings block `ready: true`.

| Binding Field | Pinned Target Form | Projected `env[name]` Methods |
| --- | --- | --- |
| `kvBindings` | [EdgeKVNamespace 1.0.0](../../EdgeKVNamespace/1.0.0/) | `get`, `getWithMetadata`, `put`, `delete`, `list` |
| `sqliteBindings` | [SQLiteDatabase 1.0.0](../../SQLiteDatabase/1.0.0/) | `execute`, `query`, `transaction` |
| `bucketBindings` | [ObjectBucket 1.0.0](../../ObjectBucket/1.0.0/) | `head`, `get`, `put`, `delete`, `list`, `createMultipartUpload`, `uploadPart`, `completeMultipartUpload`, `abortMultipartUpload` |
| `queueProducerBindings` | [AtLeastOnceQueue 1.0.0](../../AtLeastOnceQueue/1.0.0/) | `send`, `sendBatch` only (no consumer settlement methods) |
| `serviceBindings` | [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/#service-binding) | `fetch(Request)` / `fetch(url, init?)` returning streaming `Response` |
| `actorBindings` | [ActorNamespace 1.0.0](../../ActorNamespace/1.0.0/) | Sync `idFromName(name)`, `newUniqueId()`, `get(id)`, stub `fetch` |
| `workflowBindings` | [DurableWorkflow 1.0.0](../../DurableWorkflow/1.0.0/) | `create({id?, params?})`, `get(id)`, instance `status()`, `sendEvent({type, payload?})`, `terminate()` |
| `containerBindings` | [Container 1.0.0](../../Container/1.0.0/#worker-binding) | `fetch(Request): Promise<Response>` only (private HTTP to logical Container UID; no underlying namespace/process control) |

- Method signatures, errors, consistency, and limits follow each target `1.0.0` Form's Worker Binding section (data-plane only: never pass control-plane `Idempotency-Key` or Operation IDs; no separate Interface version stream or legacy package digest required).
- **Actor / Workflow classes:** Every weighted Version of a Worker hosting an `ActorNamespace` or `DurableWorkflow` MUST export all referenced `className`s with callable prototype ABI. `WorkerVersion` may be created before the Namespace/Workflow exists; validated at `WorkerDeployment` activation/update. Static-only Versions MUST NOT be selected for Workers with Actors or Workflows.
- **Container non-propagation:** Calls via `containerBindings` MUST NOT forward this Version's `vars`, sealed secrets, other Bindings, or caller/Host credentials.
- **Snapshot sealing & hot-path separation:** Seal fixed inputs, target UIDs, Principal namespace, auth, exact accepted Form URLs, Binding projections, module/asset bytes, exports, named class ABI, and closure digest into an immutable snapshot—never implicitly reinterpret, regenerate, or migrate it under future `1.x` specs or compiler defaults. Strict verification runs at Version creation, Deployment rollout, and explicit reconciliation; per-request hot paths MUST enforce active Deployment epoch, fencing/revocation state, and authorization boundaries, and MAY rely on the persisted publication attestation without re-fetching bundles, re-checking class ABI, recomputing closures, or polling control-plane APIs per request.

### Static Asset Lookup & Serving Rules {#assets}

Apply identically across [WorkerEndpoint 1.0.0](../../WorkerEndpoint/1.0.0/), [WorkerCustomDomain 1.0.0](../../WorkerCustomDomain/1.0.0/), and `serviceBindings`:

1. **Lookup key:** Split `Request.url` pathname (percent-encoded, excluding query) on `/` and percent-decode each segment **once** as UTF-8. Treat as an **asset miss without SPA fallback** if any segment has malformed percent-encoding or invalid UTF-8, decodes to contain `/`, `\`, or control chars (`U+0000..U+001F`, `U+007F`), equals `.` or `..`, or is an empty interior segment (e.g., `//`).
2. **Exact match:** No Unicode normalization, case folding, double decoding, extension appending, or external fetch. Strip only the leading `/`; append `index.html` for `/` or trailing `/`. Match strictly against `StaticAssetBundle` manifest `path`; query strings are ignored.
3. **Methods & headers:** Asset lookup and SPA fallback apply ONLY to `GET` and `HEAD`. Matches return HTTP `200` with manifest `mediaType` (`HEAD` returns identical headers with empty body).
4. **`runWorkerFirst`:** `false` checks assets (+ eligible SPA fallback) first, calling `fetch` only on miss. `true` calls `fetch` first and checks assets (+ eligible SPA fallback) ONLY on HTTP `404` (returning original `404` on miss).
5. **`notFoundHandling`:** `"single_page_application"` serves bundle root `index.html` ONLY when a valid lookup key misses. Missing root `index.html` prevents saving/readiness (`422 invalid-spec` pre-acceptance, or `asset_invalid` async).
6. **Other methods & missing `fetch`:** Non-`GET`/`HEAD` skips asset lookup (forwards to `fetch` if declared, else HTTP `404`). Without `fetch`, `runWorkerFirst: true` is forbidden and asset + SPA miss returns HTTP `404`.
7. **No side effects:** Attaching `assets` never mutates `WorkerBundle` or adds hidden Bindings to `env`.
