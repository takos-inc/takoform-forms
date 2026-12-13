---
title: WorkerDeployment 1.0.0
description: Active WorkerVersion set and basis-point traffic weights for a ModuleWorker.
formUrl: https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/
hostApi: takoform.com/v1
---

# WorkerDeployment 1.0.0

Defines the active set of [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) snapshots and basis-point traffic weights for one [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/). Creates no endpoints, custom domains, cron triggers, or queue consumers. Weights govern **new** invocation selection only—never migrating in-flight executions, Actor stores, or Workflow history.

Resource framing, auth, idempotency, Problem Details, and Settlement follow [Takoform v1 Core Protocol](https://takoform.com/spec/v1/http).

| Property | Value |
| --- | --- |
| Canonical Form URL | `https://edge.forms.takoform.com/forms/WorkerDeployment/1.0.0/` |
| Host API | `takoform.com/v1` |
| `FormSupport` | `update: true`, `privateInputs: false`, `interfaces: []` |
| Mutability | `versions` mutable in place; `worker` immutable |
| Stability & License | Stable 1.0.0 (MIT License) |

## 1. Overview & Conformance {#conformance}

- **Conformance:** Advertise this exact URL in `GET {root}/forms` only when implementing full CRUD (including `?refresh=true`, in-place `versions` updates, `force: true` reconciliation, and `phase: "error"` recovery `PUT`), the single-active fence, full weighted-Version consistency checks, atomic cutover, and safe retirement.
- **Reference pinning:** `worker` and `versions[].workerVersion` MUST reference live, caller-authorized Resources in the same Host and Principal namespace matching `ModuleWorker/1.0.0/` or `WorkerVersion/1.0.0/`—or a future `1.x` Form URL whose spec declares backwards-compatible additive succession to that `1.0.0/` contract AND which the Host explicitly implements alongside `1.0.0/`. Pre-side-effect errors (Core §3.1, §5.6): missing/deleted/unreadable -> `422 reference-not-found`; unauthorized -> `403 forbidden`; Form URL mismatch/cycle -> `422 invalid-spec`; unconfirmed/deleting/consistency/single-active violation -> `409 dependency-conflict`; locked -> `409 resource-busy`. Seal accepted Form URLs without implicit promotion; never resolve by name, guess kind, or resolve "latest".
- **Closed schemas & isolation:** Reject unknown fields in `spec`, nested objects, `observed`, and `output`. Independent of `WorkerDeployment/0.4.0/`–`0.7.0/` (no auto-migration)—**except** the single-active fence ([§5](#selection)) applies across ALL `WorkerDeployment` Form versions on the same `ModuleWorker`. Normative keywords follow RFC 2119.

## 2. Spec (`spec`) {#input}

Closed 2-key required object (no defaults). Reject unknown keys, `null`, non-integers, negatives, out-of-range weights, or duplicate Version UIDs before side effects with `400 invalid-request` or `422 invalid-spec`.

| Field | Required | Type & Constraints |
| --- | --- | --- |
| `worker` | Yes | Closed `{"resourceUid": string}` -> [ModuleWorker 1.0.0](../../ModuleWorker/1.0.0/) (or compatible `1.x`). Immutable after create. |
| `versions` | Yes | Array of `1..8` closed objects `{"workerVersion": {"resourceUid": string}, "weight": integer}`. |

Every `versions[]` entry MUST satisfy:

1. `workerVersion` references a live [WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/) (or compatible `1.x`) with a non-empty UID.
2. `weight` is an integer in `1..10000` (basis points), and all `weight` values sum to **exactly `10000`**. Weight `0` is forbidden—omit excluded Versions.
3. No duplicate `workerVersion.resourceUid`.
4. Every referenced `WorkerVersion`'s `spec.worker.resourceUid` strictly equals this Deployment's `spec.worker.resourceUid`.

Array order does not affect selection probability.

- **Normalized comparison vs. idempotency:** For safe no-op `204`, compare `versions` as a set sorted by ascending `workerVersion.resourceUid`, ignoring array and object key order. Under `Idempotency-Key` replay (Core §7), reordering `versions` MUST return `409 idempotency-conflict`.

Single version (100%):

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "versions": [
    { "workerVersion": { "resourceUid": "version-uid-a" }, "weight": 10000 }
  ]
}
```

Canary split (90% / 10%):

```json
{
  "worker": { "resourceUid": "worker-uid" },
  "versions": [
    { "workerVersion": { "resourceUid": "version-uid-a" }, "weight": 9000 },
    { "workerVersion": { "resourceUid": "version-uid-b" }, "weight": 1000 }
  ]
}
```

## 3. Private Inputs (`privateInputs`) {#private-inputs}

Unsupported (`FormSupport.privateInputs: false`). Omit `privateInputs` on `CREATE`/`PUT`. Malformed `privateInputs` (non-object or non-string member values) returns `400 invalid-request`; any otherwise valid string map (including `{}`) returns `422 invalid-spec`.

## 4. Observed State & Output {#observed}

`observed` is `{}` before first observation, then a closed 3-field object:

| Field | Type | Description |
| --- | --- | --- |
| `ready` | `boolean` | Activation/serving conditions met (does not guarantee request success, reachability, or SLA). |
| `active` | `boolean` | `true` when this Deployment actively selects Versions for new invocations on `spec.worker`. |
| `selectedVersions` | `array` | Closed `{"resourceUid": string, "weight": integer}` items. MUST be `[]` when `active: false`; when `active: true`, deterministically sorted by ascending `resourceUid` (Unicode scalar order). |

- On `GET ?refresh=true`, if authoritatively absent on the backend, return `200` with `{"ready": false, "active": false, "selectedVersions": []}` (or `{}` if unconfirmed)—not `404`.

```json
{
  "ready": true,
  "active": true,
  "selectedVersions": [
    { "resourceUid": "version-uid-a", "weight": 9000 },
    { "resourceUid": "version-uid-b", "weight": 1000 }
  ]
}
```

```json
{
  "ready": false,
  "active": false,
  "selectedVersions": []
}
```

### Output {#output}

`output` is always `{}`.

## 5. Selection, Consistency & Single-Active Fence {#selection}

- **Single-active fence:** At most ONE `WorkerDeployment` may exist/be active per `ModuleWorker` across ALL past and future `WorkerDeployment` Form versions (switch Form versions via explicit `DELETE` then `CREATE`, never implicit migration).
  - *Unestablished zero-effect exception:* An unestablished `error` Resource whose initial `CREATE` (and any recovery `PUT`s) all failed with `effect: "none"`, `confirmed === null`, no nonterminal Operation, and proven zero published split/routes/traffic does NOT occupy the slot (re-converging it via `PUT` MUST re-verify the fence before side effects).
  - *Deleted history:* Authoritatively deleted past `WorkerVersion` or `WorkerDeployment` records on the same `ModuleWorker` MUST NOT block subsequent `CREATE`, `PUT`, or `DELETE`.
- **Per-invocation selection:** Select one Version by basis-point probability when accepting a new HTTP request, `scheduled`, `queue`, Actor event, or Workflow execution context, pinning it for that invocation (no deterministic hashing or exact short-run counts guaranteed). Never silently fall back to another Version; never switch an in-flight HTTP stream, Actor event, or Workflow context mid-flight (the next Actor event or Workflow retry/wake MAY re-select). Keep each Version UID's sealed Form URL, Bindings, implementation identity, closure digest, and code strictly independent.
- **Pre-activation consistency:** Before `ready: true` (on `CREATE` and `PUT`), verify EVERY weighted Version has its bundle, handlers, assets, Bindings (including `ObjectBucket` and `Container` exact UID/auth/route), and required secrets ready, AND enforce all three invariants on the same `ModuleWorker` (excluding unestablished zero-effect `error` Resources):
  1. **HTTP ingress & Service Bindings:** If [WorkerEndpoint](../../WorkerEndpoint/1.0.0/), [WorkerCustomDomain](../../WorkerCustomDomain/1.0.0/), or another Worker's `serviceBindings` targets this Worker, EVERY weighted Version MUST handle HTTP via declared+exported `fetch` OR verified `assets`.
  2. **Cron & Queue:** Every `scheduled` / `queue` handler required by an attached [WorkerCronTrigger](../../WorkerCronTrigger/1.0.0/) or [QueueConsumer](../../QueueConsumer/1.0.0/) MUST be declared+exported by EVERY weighted Version.
  3. **Actor & Workflow `className` ABI:** Every undeleted [ActorNamespace](../../ActorNamespace/1.0.0/) and [DurableWorkflow](../../DurableWorkflow/1.0.0/) on this Worker (including pending `CREATE`s) MUST have all declared `className`s exported with callable prototype ABI by EVERY weighted Version's main module.
- **Symmetry, races & degradation:** Enforce checks symmetrically regardless of creation order (reject incompatible subsequent Namespace/Workflow `CREATE`s before side effects with `409 dependency-conflict`). Never allow concurrent interleavings to activate an incompatible split (post-acceptance conflicts fail the Operation without retroactive HTTP pre-rejection). Workflow step-name/effect/output history compatibility is the author's responsibility (reject known mismatches; never mask via implicit migration, history rewrite, or Actor store reset). On post-activation degradation, reject new admissions and reflect in `observed`. Hot paths MAY rely on sealed attestations plus fast epoch/fencing/auth checks ([WorkerVersion 1.0.0](../../WorkerVersion/1.0.0/#bindings)).
- **Immediate activation & race freedom:** Once `active: true` and `ready: true`, all attached ingress/triggers/consumers/`serviceBindings` MUST route immediately without an extra `PUT` on `ModuleWorker`. Concurrent Attachment `CREATE` (`QueueConsumer`, `WorkerEndpoint`, `WorkerCustomDomain`, `WorkerCronTrigger`) and `WorkerDeployment` `DELETE` on the same Worker MUST NOT deadlock—serialize them or reject the conflicting call before side effects with `409 dependency-conflict` or `409 resource-busy`.

## 6. Lifecycle, Cutover, Retirement & Error Codes {#lifecycle}

- **CREATE:** Requires `Idempotency-Key`. Validates refs, consistency, and single-active fence; atomically installs as sole active split (never routes traffic to an unready split; pending Operations may wait for dependencies).
- **READ:** `GET` returns last confirmed split and `observed`. `GET ?refresh=true` reads live state without mutating or changing `generation`/`confirmed`/`phase` (`503` without overwriting if unreachable; `409 resource-busy` while `pending`/`deleting`).
- **UPDATE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`). Replaces full `spec`; changing `worker` fails before side effects with `422 invalid-spec`. Safe no-op `204 No Content` when `idle`, `confirmed !== null`, matching normalized `spec`, `privateInputs` omitted, and `force !== true`. Updating `versions` (or `force: true` / `error` / `confirmed: null` recovery) validates the entire new set and cuts over **atomically** (no partial splits).
  - **Removed-Version retirement:** Route NO new invocations to removed Versions. Existing contexts may finish up to **15 minutes (`900,000 ms`)**, after which the Host MUST cancel them, close streams, and confirm safe retirement (physical termination OR fenced lease boundary). [Container 1.0.0](../../Container/1.0.0/#lifecycle) new-call generation selection and **`30,000 ms` drain deadline** follow the Container spec and MUST NOT be extended by this 15-minute cap. Retirement wait does not delay activating the new split, but old `WorkerVersion` deletion stays blocked (`409 dependency-conflict`) until retirement completes (resumed from persisted records across Host restarts).
- **DELETE:** Requires `Idempotency-Key` and `Expected-Generation` (`412`):
  1. Reject before side effects with `409 dependency-conflict` if ANY undeleted `WorkerEndpoint`, `WorkerCustomDomain`, `WorkerCronTrigger`, or `QueueConsumer` (including pending `CREATE`s, excluding unestablished zero-effect `error` attachments) references the same `ModuleWorker` (concurrent races follow [§5](#selection)).
  2. Close admission of all new HTTP, `scheduled`, `queue`, Actor event, and Workflow contexts.
  3. Cancel in-flight invocations; close HTTP bodies, Actor upgrade reservations, Host streams, and remaining Container I/O.
  4. Confirm safe retirement of child executions (physical termination OR fenced lease boundary with synchronous monotonic epoch/fencing token across all Bindings/side-effect capabilities + bounded lease expiry or authoritative revocation; never bare Promise rejection or unenforced DB flags), uncertain post-EOF `ObjectBucket` write resolution, physical native `Container` upload completion, and old-owner fencing before succeeding (succeed if already absent with no attachments or live contexts). Stay `pending`, `reconciling: true`, `effect: "unknown"` while unconfirmed.
  5. Stop dispatching new Actor alarms/socket callbacks or Workflow wakes until a new active Deployment exists; retain Actor stores/alarms/socket identities and Workflow instances/history in their own Resources with no live references to old Version UIDs. Non-cascading: never deletes `ModuleWorker`, `WorkerVersion`, `Container`, `ActorNamespace`, `DurableWorkflow`, or persistent data.

### Recovery & Error Codes {#recovery}

- Concurrent `PUT`/`DELETE` during a nonterminal Operation returns `409 resource-busy` (except exact idempotent replays). For lost responses, replay with the same `Idempotency-Key` within `Discovery.limits.replayWindowSeconds` (Core §7), or reconcile via `GET` afterward without creating duplicate Resources.
- Persist UID, Operation ID, `generation`, single-active fence record, pre/post Version sets, and retirement tracking before side effects. Keep uncertain outcomes `pending`, `reconciling: true`, `effect: "unknown"`; never infer `effect: "none"` or released `ObjectBucket` write ownership from timeout alone; fence before `failed` + `effect: "unknown"`. `Resource.lastError` persists in `phase: "error"`.
- Post-acceptance terminal `error.code` values (plus Core `execution_failed`):

| `error.code` | Condition |
| --- | --- |
| `dependency_conflict` | Blocking dependency or concurrent modification conflict confirmed. |
| `single_active_conflict` | Single-active fence violated by another undeleted Deployment for the same `ModuleWorker`. |
| `version_not_ready` | Weighted `WorkerVersion` unready or unable to resolve code, assets, or secrets. |
| `handler_mismatch` | Weighted Version lacks handler or static-asset capability required by ingress/triggers/consumers/`serviceBindings`. |
| `class_abi_mismatch` | Weighted Version lacks required `className` / callable prototype ABI for undeleted `ActorNamespace` or `DurableWorkflow`. |
| `binding_unavailable` | Weighted Version Binding target unauthorized, unroutable, or unavailable. |
| `retirement_failed` | Could not confirm safe retirement of old contexts, streams, owned I/O, or old-owner fence. |
| `backend_unavailable` | Host infrastructure outage. |
| `cleanup_failed` | Failed to remove routing or allocation state during deletion/cleanup. |

### Ownership, Teardown & Exit Grace {#ownership}

- Undeleted `WorkerDeployment`s (and retiring post-cutover Version refs) block `409 dependency-conflict` on referenced `ModuleWorker` and `WorkerVersion`s; undeleted ingress Attachments block `WorkerDeployment` deletion.
- **Exit grace:** Holds no independent persistent user data. Pausing MAY halt selection/dispatch, MUST NOT delete linked stateful Resources or block `GET`, `?refresh=true`, billing switches, or free `DELETE`, and MUST NOT require `PUT`; normal service MUST resume automatically once billing reactivates.
- *Informative teardown order:* ingress Attachments -> `WorkerDeployment` -> `WorkerVersion` -> `ActorNamespace` / `DurableWorkflow` / `Container` / storage -> `ModuleWorker`.
