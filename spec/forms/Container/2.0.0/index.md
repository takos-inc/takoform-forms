---
title: Container 2.0.0
description: Digest-pinned Linux OCI HTTP workload with private Fetcher or public HTTPS exposure, strict metadata and egress isolation, health-gated rollouts, and bounded SIGTERM drain.
formUrl: https://edge.forms.takoform.com/forms/Container/2.0.0/
hostApi: takoform.com/v1
---

# Container 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/Container/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `Container` Resource owns one Linux OCI container workload behind a managed HTTP ingress, exposed either privately to bound `Worker` Resources (`Fetcher`) or publicly over HTTPS (and attachable to `CustomDomain`). `create` pulls and verifies the digest-pinned image, starts instance(s), and activates routing after health checks pass. `update` performs rolling blue/green replacement. `delete` drains, stops, and removes all instances and owned ephemeral disks. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `true`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type ContainerSpec = {
  image: string;                     // Pinned OCI ref: "<registry>/<repo>@sha256:<64-hex>"
  exposure: "private" | "public";    // "private": Worker Fetcher only; "public": also public HTTPS URL (immutable)
  port: Integer;                     // Container HTTP port (1..65535)
  cpu: number;                       // Requested vCPU: 0.25 | 0.5 | 1 | 2 | 4
  memoryMb: Integer;                 // Requested memory limit in MiB (128..16384)
  diskMb?: Integer;                  // Ephemeral writable disk in MiB (256..20480), default: 1024
  shutdownGraceSeconds?: Integer;    // Graceful SIGTERM drain budget (5..900), default: 30
  ephemeralInstance?: boolean;       // True enforces per-HTTP-request fresh process and rootfs isolation (requires scaling.minInstances === 0), default: false
  healthCheck: {
    path: string;                    // Clean HTTP path starting with "/" (e.g. "/healthz")
    timeoutSeconds?: Integer;        // 1..30, default: 5
    startupTimeoutSeconds?: Integer; // 5..300, default: 60
  };
  scaling?: {                        // Default when omitted: { minInstances: 0, maxInstances: 1 }
    minInstances?: Integer;          // 0..10 (0 = scale-to-zero), default: 0
    maxInstances?: Integer;          // 1..100 (>= minInstances), default: 1
  };
  egress: "none" | "internet" | "allowlist";
  egressAllowlist?: string[];        // Required iff egress === "allowlist" (<= 64 exact public hostnames or public unicast IP/CIDR literals)
  env?: Record<string, string>;      // Plain env vars (<= 128 keys, each value <= 5120 UTF-8 bytes)
  requiredSecrets?: string[];        // Sorted unique runtime secret names supplied via `privateInputs`, default: []
  registryAuthSecret?: string;       // Optional secret name in `privateInputs` for private OCI registry pulls only
};
```

`exposure` is `(immutable)`. Omitting `scaling` materializes `{ minInstances: 0, maxInstances: 1 }` into normalized `Resource.spec`. When `ephemeralInstance` is `true`, `scaling.minInstances` MUST be `0`, failing synchronously with `invalid-spec` (`422`) otherwise. `egressAllowlist` MUST be omitted unless `egress === "allowlist"`. Each `egressAllowlist` entry MUST be either a lowercase public DNS hostname (labels matching `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`, no wildcards, no ports, no trailing dot, no userinfo) or a public unicast IPv4/IPv6 literal or CIDR prefix; private, `0.0.0.0/8`, `::/128`, loopback, link-local (`169.254.0.0/16`, `fe80::/10`), RFC 1918, CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), IPv4-mapped IPv6 (`::ffff:0:0/96`), multicast, reserved broadcast, or metadata entries MUST fail synchronously with `invalid-spec` (`422`).

Names in `requiredSecrets` and `registryAuthSecret` MUST follow [Common Contract, Section 2](/v2/common-v2/#private-inputs) (`^[A-Z][A-Z0-9_]{0,63}$`, no `TAKOFORM_` or `CLOUDFLARE_` prefix). Every name across `env`, `requiredSecrets`, and `registryAuthSecret` MUST be distinct, failing synchronously with `invalid-spec` (`422`) on collision. `registryAuthSecret` carries UTF-8 JSON formatted strictly as `{"username":"...","password":"..."}` or `{"bearer":"..."}` (non-empty strings, no extra members); malformed JSON or invalid fields MUST fail synchronously with `invalid-spec` (`422`) without logging or echoing the secret value. The Host MUST use `registryAuthSecret` only for OCI image pulls on the image registry origin, MUST strip credentials on cross-origin redirects per [Common Contract, Section 3](/v2/common-v2/#artifact-integrity), and MUST NOT inject it into the container's runtime environment.

`privateInputs` follows [Common Contract, Section 2](/v2/common-v2/#private-inputs). On `create`, `privateInputs` keys MUST equal `requiredSecrets` union `{registryAuthSecret}` (or be omitted when both are empty). On `update`, omitting `privateInputs` preserves all existing secrets, while providing `privateInputs` stages a full replacement; if the effective secret set omits any key required by `spec` or carries an undeclared key, admission MUST fail synchronously with `invalid-spec` (`422`). No public value is derived from `privateInputs`.

## 3. Runtime Interface (`Fetcher` Aligned)

When bound via `Worker.spec.bindings.services`, injected at `env[name]` as standard `Fetcher`:

```ts
export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
```

When `exposure === "public"`, the Container is also reachable over HTTPS at `output.url` and satisfies `http-origin/2.0.0` for `CustomDomain`.

## 4. Normative Guarantees

1. `[CNT-1]` `spec.image` MUST include an explicit `@sha256:<64-hex>` digest (tag-only references fail synchronously with `invalid-spec` `422`). The Host MUST verify manifest, config, and layer digests before starting any instance.
2. `[CNT-2]` When `exposure === "private"`, the Container MUST NOT be reachable from the public internet and `output.url` MUST be omitted; only authorized bound `Worker` Resources via `env[name].fetch()` MAY reach `spec.port`. When `exposure === "public"`, HTTPS traffic at `output.url` MUST reach `spec.port`.
3. `[CNT-3]` Under every `egress` mode, containers MUST be blocked from `0.0.0.0/8`, `::/128`, host loopback (`127.0.0.0/8`, `::1`), cloud metadata endpoints (`169.254.169.254`, `169.254.170.2`, `fd00:ec2::254`), full link-local (`169.254.0.0/16`, `fe80::/10`), RFC 1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), IPv4-mapped IPv6 (`::ffff:0:0/96`), multicast, reserved broadcast (`240.0.0.0/4`), host internal networks, and other Principals' containers. Every Host MUST support `egress: "none"` (blocking all outbound internet IPv4, IPv6, and DNS) and `egress: "internet"` (permitting public unicast internet while keeping internal and peer isolation). If a Host accepts `egress: "allowlist"`, it MUST permit only declared public destinations and block runtime DNS rebinding to any restricted IP range; otherwise it MUST reject `egress: "allowlist"` synchronously with `invalid-spec` (`422`, or asynchronously with `Operation.error.code: "unsupported_egress_mode"`).
4. `[CNT-4]` Before switching traffic on `create` or `update`, the Host MUST probe `GET <healthCheck.path>` on `spec.port` without following redirects and require a `2xx` status within `startupTimeoutSeconds`. On failure (`health_check_failed`), prior healthy instances MUST keep serving unaffected.
5. `[CNT-5]` On `update` cutover, scale-down, or `delete`, the Host MUST stop routing new requests to retiring instances, send `SIGTERM` for graceful drain (up to `min(shutdownGraceSeconds, observed.capabilities.maxDrainSeconds)`, at least `5` seconds where supported), and forcefully terminate (`SIGKILL` or platform stop API) once the drain window expires.
6. `[CNT-6]` Each instance MUST enforce realized `cpu`, `memoryMb`, and `diskMb` ceilings. Hosts with discrete instance presets MUST either round up to the smallest enclosing preset and report realized `cpu`, `memoryMb`, and `diskMb` in `observed`, or reject unsupported combinations synchronously with `invalid-spec` (`422`, or asynchronously with `Operation.error.code: "unsupported_instance_shape"`). Preset rounding affects only realized `observed` values and MUST NOT modify normalized `Resource.spec` or `confirmed.spec`. Local container filesystem state is ephemeral and MUST NOT be relied upon across restarts or updates. When `ephemeralInstance` is `true`, a Host MUST isolate each HTTP request in a fresh container process and writable root filesystem (never reusing memory or `/tmp` state across distinct HTTP requests), or reject synchronously with `invalid-spec` (`422`, or asynchronously with `Operation.error.code: "unsupported_ephemeral_instance"`). Multi-request isolated jobs (such as OpenTofu runs issuing health, run, and progress calls) use `ephemeralInstance: false` with one short-lived `Container` Resource per job.

Compatibility Note: Standard Cloud Run services leave `169.254.169.254` reachable inside the container and therefore do not satisfy `[CNT-3]`. Portable targets include Cloudflare Containers, Fly.io Machines, AWS Fargate without a task IAM role (with metadata blocking), Koyeb, and self-hosted Firecracker or rootless Docker with isolated network namespaces.

## 5. Observable State, Outputs, and References

Provides `http-service/2.0.0`, and satisfies `http-origin/2.0.0` when `confirmed.spec.exposure === "public"`. Holds no outgoing references. Deleting a `Container` referenced by a live `Worker` (`bindings.services.*`) or `CustomDomain` MUST fail with `dependency-conflict` (`409`).

```ts
type ContainerObserved = {
  exists: boolean;
  ready: boolean;
  exposure?: "private" | "public";
  port?: Integer;
  cpu?: number;
  memoryMb?: Integer;
  diskMb?: Integer;
  egress?: "none" | "internet" | "allowlist";
  runningInstances?: Integer;
  activeImageDigest?: string;
  capabilities?: {
    scaleToZero?: boolean;
    egressAllowlist?: boolean;
    ephemeralInstance?: boolean;
    arch?: string;
    maxDrainSeconds?: Integer;
  };
};
type ContainerOutput = { containerId: Identifier; url?: ExactUrl };
```

## 6. Errors, Reconciliation, and Pause Behavior

Synchronous admission rejections use Core HTTP Problem types (`422 invalid-spec` for tag-only images, duplicate env/secret names, missing or undeclared `privateInputs` keys, malformed `registryAuthSecret`, disallowed `egressAllowlist` entries, `ephemeralInstance: true` with `minInstances > 0`, or unsupported `(cpu, memoryMb, diskMb)`, `egress: "allowlist"`, or `ephemeralInstance`). Asynchronous execution failures record `Operation.error.code`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `unsupported_instance_shape` | `none` | Target rejected requested `(cpu, memoryMb, diskMb)` combination |
| `unsupported_egress_mode` | `none` | Target does not support `egress: "allowlist"` |
| `unsupported_ephemeral_instance` | `none` | Target does not support per-request `ephemeralInstance: true` |
| `image_pull_failed` | `none` | Registry unreachable, unauthorized, or arch unsupported |
| `container_startup_failed` | `none` | Process crashed before becoming healthy |

Reconciliation uses `(principal, resourceUid, operationId)` tagged on the target container deployment. Interrupted updates inspect the active revision digest and retire orphaned non-serving instances. Because `Container` is ephemeral compute, pausing scales running instances to `0` (`503` or `404`); resuming restarts instances per `spec.scaling`.
