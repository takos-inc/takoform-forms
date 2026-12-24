---
title: CronTrigger 2.0.0
description: Five-field UTC cron schedule invoking a Worker scheduled() handler with ScheduledController and no missed-tick replay.
formUrl: https://edge.forms.takoform.com/forms/CronTrigger/2.0.0/
hostApi: takoform.com/v1
---

# CronTrigger 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/CronTrigger/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `CronTrigger` Resource owns one UTC cron schedule attached to a live `Worker`'s `scheduled(controller, env, ctx)` handler. `create` registers the schedule. `update` changes the cron expression. `delete` removes the schedule and stops future ticks without modifying `worker`. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type CronTriggerSpec = {
  worker: ResourceRef; // Form: Worker/2.0.0 with `code` set (immutable)
  cron: string;        // 5-field UTC cron: "<min> <hour> <dom> <mon> <dow>"
};
```

`worker` is `(immutable)`. `cron` MUST be a valid 5-field UTC cron expression separated by single ASCII spaces with no `@` aliases and no seconds field. `privateInputs` is not accepted.

| Field | Range | Allowed Tokens |
| --- | --- | --- |
| `minute` | `0-59` | `*`, `,`, `-`, `/` |
| `hour` | `0-23` | `*`, `,`, `-`, `/` |
| `day-of-month` | `1-31` | `*`, `,`, `-`, `/` |
| `month` | `1-12` or `JAN-DEC` | `*`, `,`, `-`, `/` |
| `day-of-week` | `0-6` (`0` = Sunday) or `SUN-SAT` | `*`, `,`, `-`, `/` |

Non-standard extensions (`L`, `W`, `#`, `?`, `7` for Sunday) MUST be rejected synchronously with `invalid-spec` (`422`). When both `day-of-month` and `day-of-week` are restricted (neither is `*`), a Host that supports simultaneous restriction applies standard Vixie cron union semantics (firing when either field matches the UTC date); a Host whose scheduler forbids simultaneous non-`*` `day-of-month` and `day-of-week` MUST reject the expression synchronously with `invalid-spec` (`422`, or asynchronously with `Operation.error.code: "unsupported_cron_schedule"` if rejected by the target scheduler).

## 3. Runtime Interface (`ScheduledController` Aligned)

Delivered to `ExportedHandler.scheduled(controller, env, ctx)` on `worker`. Directly compatible with `@cloudflare/workers-types` `ScheduledController`.

```ts
export interface ScheduledController {
  readonly scheduledTime: number; // Scheduled UTC firing timestamp in epoch milliseconds
  readonly cron: string;          // Normalized 5-field UTC cron expression from spec.cron
  noRetry(): void;                // Suppresses automatic retry on handler throw (no-op if Host does not auto-retry)
}
```

## 4. Normative Guarantees

1. `[CRN-1]` A Host MUST evaluate `spec.cron` strictly in UTC (never local timezone or daylight saving time) and invoke `worker.scheduled(controller, env, ctx)` with `controller.cron === spec.cron` and `controller.scheduledTime` set to the nominal UTC minute boundary (`:00.000` seconds).
2. `[CRN-2]` A Host MUST await all promises registered with `ctx.waitUntil(...)` (up to the Host's execution timeout) before terminating the scheduled invocation.
3. `[CRN-3]` Each scheduled invocation MUST run `worker`'s currently active revision with the same `env` bindings and secrets declared on `Worker`.
4. `[CRN-4]` Cron triggers are best-effort periodic wakeups, not durable queues. After a Host outage or pause, a Host MUST NOT replay a backlog of missed historical ticks into `worker.scheduled()`. Applications needing durable work MUST pair cron ticks with `SQLiteDatabase` or `Queue`.
5. `[CRN-5]` After `delete` succeeds, the Host MUST stop scheduling ticks for this trigger while leaving `worker` and any sibling `CronTrigger` Resources unaffected.

## 5. Observable State, Outputs, and References

Provides no Interfaces. References `worker` via Form `Worker/2.0.0` (immutable, read-only access; target MUST declare `code`). No other Form references `CronTrigger`.

```ts
type CronTriggerObserved = {
  exists: boolean;
  active: boolean;
  cron?: string;
  lastScheduledAt?: Timestamp | null;
  lastOutcome?: "ok" | "error" | null;
  capabilities?: { automaticRetryOnError?: boolean; vixieDomDowUnion?: boolean };
};
type CronTriggerOutput = {
  triggerId: Identifier;
  cron: string;
};
```

## 6. Errors, Reconciliation, and Pause Behavior

Synchronous admission rejections use Core HTTP Problem types (`422 invalid-spec` for malformed 5-field UTC cron syntax, out-of-range fields, unsupported simultaneous non-`*` `day-of-month` and `day-of-week` schedules, or target `Worker` without `code`). Asynchronous execution failures record `Operation.error.code`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `unsupported_cron_schedule` | `none` | Target scheduler rejected simultaneous non-`*` `day-of-month` and `day-of-week` |
| `worker_missing_scheduled_handler` | `none` | Target `Worker` bundle does not export `scheduled` |

Reconciliation uses `(principal, resourceUid, worker.resourceUid)` in the target scheduler. Interrupted `create`, `update`, or `delete` actions read the target schedule table for `worker.resourceUid` and converge `spec.cron` idempotently. Because `CronTrigger` holds no user data, Exit Grace export does not apply. Pausing compute suppresses future ticks; resuming re-enables firing from the next matching UTC minute without replaying missed ticks.
