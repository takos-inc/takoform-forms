---
title: CustomDomain 2.0.0
description: Custom HTTPS hostname route and TLS certificate lifecycle attached to a live Worker or public Container.
formUrl: https://edge.forms.takoform.com/forms/CustomDomain/2.0.0/
hostApi: takoform.com/v1
---

# CustomDomain 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/CustomDomain/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `CustomDomain` Resource owns one custom HTTPS hostname route and its TLS certificate lifecycle attached to a live `Worker` or public `Container`. `create` reserves the hostname and returns DNS verification records promptly. `update` switches the target Resource or minimum TLS version. `delete` removes routing and TLS serving for `hostname` on this Host without modifying `target`. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type CustomDomainSpec = {
  hostname: string;              // Lowercase FQDN (<= 253 chars, >= 2 labels, no port/trailing dot) (immutable)
  target: ResourceRef;           // Interface: http-origin/2.0.0 (Worker or public Container)
  tlsMinVersion?: "1.2" | "1.3"; // Default: "1.2"
};
```

Each label in `hostname` MUST match `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`. IP literals, wildcards, trailing dots, and reserved local suffixes (`.localhost`, `.local`, `.internal`, `.invalid`, `.test`, `.example`) MUST fail synchronously with `invalid-spec` (`422`). When `target` is a `Container`, its immutable `confirmed.spec.exposure` MUST be `"public"`, failing synchronously with `invalid-spec` (`422`) otherwise. `hostname` is `(immutable)`. `privateInputs` is not accepted.

## 3. Runtime Interface

This Form injects no runtime binding. Requests to `https://<hostname>/...` reach `target` with `https://<hostname>` intact in `request.url`, the `Host` header set to `<hostname>`, and `X-Forwarded-Proto: https` preserved when a reverse proxy sits ahead of `target`. TLS termination MUST select the certificate for `hostname` via SNI.

## 4. Normative Guarantees

1. `[DOM-1]` `create` MUST complete promptly into `phase: "idle"` after reserving `hostname` and generating `output.dnsRecords`, rather than holding the Operation `"pending"` past `operationTimeoutSeconds` waiting on external DNS or ACME propagation.
2. `[DOM-2]` `output.dnsRecords` MUST list every DNS record (`CNAME`, `A`, `AAAA`, or `TXT`) required for routing, ownership, and TLS validation. `observed.dnsVerified`, `observed.tlsReady`, and `observed.ready` MUST report live state on `?refresh=true`.
3. `[DOM-3]` Two live `CustomDomain` Resources (in the same or different Principals) MUST NOT serve the same `hostname` simultaneously. A conflicting claim MUST fail synchronously with `name-conflict` (`409`), or asynchronously with `Operation.error.code: "name_conflict"` if claimed concurrently in the execution target.
4. `[DOM-4]` When `observed.ready === true`, `https://<hostname>/...` MUST serve a valid TLS certificate covering `hostname` at or above `tlsMinVersion` and forward requests to `target` with `https://<hostname>` preserved. Plain HTTP (`:80`) MUST either redirect (`301` or `308`) to `https://<hostname>` or refuse connection.
5. `[DOM-5]` Updating `target` MUST route `hostname` to the new Resource without dropping active TLS readiness. Deleting `CustomDomain` MUST stop routing `hostname` to `target` while leaving `target` reachable on its own generated URL.

## 5. Observable State, Outputs, and References

Provides no Interfaces. References `target` via Interface `http-origin/2.0.0` (mutable, read-only access; requires a `Worker` or a `Container` with `confirmed.spec.exposure === "public"`). No other Form references `CustomDomain`.

```ts
type CustomDomainObserved = {
  exists: boolean;
  ready: boolean;
  hostname?: string;
  targetResourceUid?: Identifier;
  tlsMinVersion?: "1.2" | "1.3";
  dnsVerified?: boolean;
  tlsReady?: boolean;
  tlsStatus?: "pending_dns" | "issuing" | "active" | "error";
  certificateExpiresAt?: Timestamp;
  capabilities?: { automaticHttpToHttpsRedirect?: boolean; customCertUpload?: boolean };
};
type CustomDomainOutput = {
  url: ExactUrl;
  hostname: string;
  dnsRecords: Array<{
    type: "CNAME" | "A" | "AAAA" | "TXT";
    name: string;
    value: string;
    purpose: "routing" | "ownership" | "tls_validation";
  }>;
};
```

`observed.ready` MUST be `true` if and only if `dnsVerified === true`, `tlsReady === true`, `tlsStatus === "active"`, and routing to `target` is active. Apex domains that cannot publish a `CNAME` record use `A`/`AAAA` (or provider-supported CNAME flattening) in `output.dnsRecords`.

## 6. Errors, Reconciliation, and Pause Behavior

Synchronous admission rejections use Core HTTP Problem types (`422 invalid-spec` for disallowed/reserved hostnames or a `Container` with `confirmed.spec.exposure === "private"`; `409 name-conflict` for an already claimed `hostname`). Asynchronous execution failures record `Operation.error.code`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `name_conflict` | `none` | Hostname claimed concurrently in the execution target |
| `tls_issuance_failed` | `none` | Certificate authority validation error (also reflected in `observed.tlsStatus`) |

Reconciliation uses `(principal, resourceUid, hostname)` in the Host's domain routing table. Interrupted actions query the edge hostname and certificate provider by `hostname` and ownership tag before completing or releasing. Because `CustomDomain` holds no user data, Exit Grace export does not apply. Pausing compute suspends forwarding to `target`; resuming restores forwarding without re-verifying DNS while DNS records remain valid.
