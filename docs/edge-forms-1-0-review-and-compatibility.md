# Edge Forms 1.0.0 Design Review and Compatibility Record

> **Status:** Informative historical review record (initial cohort review
> 2026-11-30; aligned to `takoform.com/v1` on 2026-12-04; frozen in
> `spec/forms.freeze.json` alongside Edge Meters `1.0.0` on 2026-12-06).
>
> This document is non-normative. `takoform-forms` (Takos Inc.) is one
> independent Form publisher; specification authorship or freezing does not
> assert Host support, Provider compatibility, or runtime availability.

## 1. Cohort Design Principles

The `0.x` Edge Forms accumulated branching version chains as capabilities were
added incrementally (`ObjectBucket 0.2.0..0.3.0`, `Container 0.1.0..0.2.0`,
`WorkerVersion 0.5.0..0.8.0`, `WorkerDeployment 0.4.0..0.7.0`,
`SQLiteMigrationSet`/`SQLiteMigrationApplication 0.2.0..0.4.0`). The `1.0.0`
cohort consolidated all 18 resource kinds cleanly without carrying legacy `0.x`
branches forward:

- **Immutable `0.x` retention:** All 30 frozen `0.x` anchors in
  [`spec/forms.freeze.json`](../spec/forms.freeze.json) remain byte-for-byte
  unchanged at their original URLs.
- **No implicit migration:** Each `1.0.0` Form URL is an independent contract.
  Hosts, Providers, and Clients match Forms by exact URL string.
- **Clean `1.0.0` cross-references:** All 18 `1.0.0` Forms default their
  inter-Form references to `https://edge.forms.takoform.com/forms/<Kind>/1.0.0/`,
  while allowing future backward-compatible `1.x` successors declared explicitly
  and supported by the Host to avoid cascading version bumps.
- **Citable normative structure:** Every `1.0.0` document carries canonical
  `formUrl` and `hostApi: takoform.com/v1` frontmatter, stable ASCII section
  anchors (`#conformance`, `#input`, `#private-inputs`, `#observed`,
  `#lifecycle`, `#recovery`, `#ownership`, `#compatibility`), explicit separation
  of normative vs. informative text, and closed `error.code` tables.

## 2. Six-Axis Normative Review Criteria

Every `1.0.0` Form was audited against six criteria prior to freeze:

| Axis | Unified `1.0.0` baseline |
| --- | --- |
| 1. Inputs (`spec` / `privateInputs`) | Closed JSON objects with explicit types, bounds, normalization, mutual exclusions, and immutability. Forms without secrets advertise `privateInputs: false` and reject any `privateInputs` key (including `{}`) before side effects. |
| 2. Outputs (`output` / `observed`) | Explicit initial values, update boundaries, confirmation points, and immutable snapshot semantics; clear distinction between unset and empty values. |
| 3. Lifecycle (`CREATE` / `PUT` / `DELETE`) | Pre-effect rejection on immutable field edits, idempotent no-op `PUT` (`204 No Content`) vs. `force: true` reconciliation, symmetric `409 dependency-conflict` delete guards, and re-registration rules after delete. |
| 4. Failure & lost-ACK recovery | `Idempotency-Key` replay, three-state Operations (`pending` / `succeeded` / `failed`) plus boolean `reconciling`, strict `effect` semantics (`none` / `partial` / `unknown` / `complete`), and preserved `Resource.lastError`. |
| 5. Interfaces & Bindings | TypeScript runtime shapes, separation of `TypeError` vs. domain errors, bounded inputs, and retirement/drain isolation (`ctx.waitUntil`, fenced leases, Container process/socket teardown). |
| 6. Host neutrality & `0.x` boundary | Removed `0.x` copy-paste errata and Host-specific phrasing; explicit non-migration from `0.x`. |

## 3. Pre-Freeze Design Refinements

Seven concrete refinements from reference Host, application, and provider testing
were incorporated across the cohort before freeze:

1. **`observed.requiredDnsRecords` (`WorkerCustomDomain`):** Closed,
   vendor-neutral `TXT`/`CNAME` verification records so DNS setup can be
   completed purely through API, CLI, or OpenTofu.
2. **Fenced lease retirement & deploy-time verification (`ModuleWorker`,
   `WorkerVersion`, `WorkerDeployment`, `ActorNamespace`, `DurableWorkflow`,
   `QueueConsumer`, `WorkerCronTrigger`):** Added monotonic epoch/fencing token
   enforcement and bounded lease expiration alongside physical process termination.
3. **Portable data-plane limits (`AtLeastOnceQueue`, `ActorNamespace`):**
   Aligned `sendBatch` total limit (`256,000` bytes) and Actor WebSocket limits
   (`2,048`-byte attachment, `1 MiB` frame/outbound queue, `1,000..10,000`
   concurrent connections).
4. **Validated HTTPS redirects on artifact fetch (`WorkerBundle`,
   `StaticAssetBundle`, `SQLiteMigrationSet`):** Allowed up to 5 HTTPS-to-HTTPS
   hops with per-hop SSRF/TLS revalidation, no credential forwarding, and strict
   final `sha256` verification (canonical Form URLs still forbid redirects).
5. **Explicit `1.x` successor acceptance:** Standardized exact-URL acceptance of
   declared backward-compatible `1.x` successors across referencing Forms.
6. **Zero-effect failed initial Resource rule:** Proven zero-effect failed
   initial resources (`phase: "error"`, `confirmed: null`, `effect: "none"`) do
   not block single-active fences or parent updates/deletes; recovery `PUT`
   re-validates all invariants.
7. **Actor private SQL schema PRAGMAs (`ActorNamespace`):** Aligned allowed
   `PRAGMA defer_foreign_keys` and read-only metadata introspection (`table_info`,
   `foreign_key_list`, `index_list`, `index_info`, `main.sqlite_master`/`sqlite_schema`)
   with `SQLiteMigrationApplication 1.0.0`.

## 4. Takoform v1 (`takoform.com/v1`) Alignment

On 2026-12-04, all 18 Edge Forms `1.0.0` and the Edge Meters `1.0.0` catalog
([`spec/meters/1.0.0/index.md`](../spec/meters/1.0.0/index.md), 23 canonical
meters) were aligned from legacy `forms.takoform.com/v2` to **Takoform v1
(`takoform.com/v1`)**:

| Area | Legacy `0.x` (`forms.takoform.com/v2`) | Frozen `1.0.0` (`takoform.com/v1`) |
| --- | --- | --- |
| Discovery & catalog | `GET /.well-known/takoform/v2`, `GET {root}/support?form=...` | `GET /.well-known/takoform`, `GET {root}/forms` (`FormSupport`) |
| Isolation namespace | `space` parameter | Authenticated Principal namespace (`422 reference-not-found`, `403 forbidden`) |
| Concurrency header | `Takoform-Expected-Generation` | `Expected-Generation` |
| State & Operation model | `observedGeneration`, `status: "reconciling"` | `confirmed: { generation, spec } \| null`, `lastError`, `status: "pending" \| "succeeded" \| "failed"` + `reconciling: boolean` |
| Metering | Undefined | Optional Settlement Profile + 23 version-fixed `Edge Meters 1.0.0` (`https://edge.forms.takoform.com/meters/<slug>/1.0.0`) |

## 5. Frozen Cohort Summary (18 Forms + 1 Meter Catalog)

All 18 Edge Forms `1.0.0` and `spec/meters/1.0.0/index.md` are now anchored in
[`spec/forms.freeze.json`](../spec/forms.freeze.json) (49 total frozen entries,
including 30 historical `0.x` anchors):

- **Worker & Ingress (7):** `ModuleWorker`, `WorkerBundle`, `StaticAssetBundle`,
  `WorkerVersion`, `WorkerDeployment`, `WorkerEndpoint`, `WorkerCustomDomain`
- **Storage (5):** `EdgeKVNamespace`, `ObjectBucket`, `SQLiteDatabase`,
  `SQLiteMigrationSet`, `SQLiteMigrationApplication`
- **Events, State, Scheduling & Compute (6):** `AtLeastOnceQueue`,
  `QueueConsumer`, `WorkerCronTrigger`, `ActorNamespace`, `DurableWorkflow`,
  `Container`
- **Metering (1 catalog / 23 meters):** `spec/meters/1.0.0/index.md`
  (`https://edge.forms.takoform.com/meters/1.0.0/`)
