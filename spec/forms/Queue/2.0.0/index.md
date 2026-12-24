---
title: Queue 2.0.0
description: Durable at-least-once asynchronous message queue exposing @cloudflare/workers-types Queue producer semantics with delayed delivery and unique queueName routing.
formUrl: https://edge.forms.takoform.com/forms/Queue/2.0.0/
hostApi: takoform.com/v1
---

# Queue 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/Queue/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `Queue` Resource owns one durable, at-least-once asynchronous message queue and its unacknowledged message backlog. `create` provisions an empty queue. `update` changes `messageRetentionSeconds`. `delete` destroys the queue and discards any remaining unconsumed messages. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type QueueSpec = {
  messageRetentionSeconds?: Integer; // 60..1209600 (1 minute to 14 days), default: 345600 (4 days)
};
```

`spec: {}` is valid and normalizes `messageRetentionSeconds` to `345600`. `privateInputs` is not accepted.

## 3. Runtime Interface (`Queue` Producer Aligned)

Bound at `env[name]` via `Worker.spec.bindings.queues`. Directly compatible with `@cloudflare/workers-types` `Queue<Body>`.

```ts
export type QueueContentType = "json" | "text" | "bytes";
export interface QueueSendOptions {
  contentType?: QueueContentType; // Default: "json"
  delaySeconds?: number;          // 0..43200 (12 hours), default: 0
}
export interface QueueSendBatchOptions {
  contentType?: QueueContentType; // Default for items omitting contentType
  delaySeconds?: number;          // Default for items omitting delaySeconds
}
export interface QueueSendBatchItem<Body = unknown> {
  body: Body;
  contentType?: QueueContentType;
  delaySeconds?: number;
}
export interface Queue<Body = unknown> {
  send(message: Body, options?: QueueSendOptions): Promise<void>;
  sendBatch(
    messages: Iterable<QueueSendBatchItem<Body>>,
    options?: QueueSendBatchOptions,
  ): Promise<void>;
}
```

## 4. Normative Guarantees

1. `[QUE-1]` When `send()` or `sendBatch()` resolves, the accepted message(s) MUST be durably persisted in the queue backend so an immediate Worker isolate recycle does not lose them.
2. `[QUE-2]` Accepted messages MUST be delivered at least once to an attached [QueueConsumer 2.0.0](/forms/QueueConsumer/2.0.0/) until acknowledged, moved to a dead-letter queue, or expired past `messageRetentionSeconds`. A Host MUST accept single messages up to at least `128 KiB` and `sendBatch()` up to `100` messages (total batch up to `256 KiB`).
3. `[QUE-3]` `contentType: "json"` MUST round-trip valid JSON values, `"text"` MUST preserve UTF-8 strings, and `"bytes"` MUST accept `Uint8Array` or `ArrayBuffer` on send and deliver `Uint8Array` on the consumer `Message.body`. When `delaySeconds > 0`, a message MUST NOT become visible to consumers before `enqueuedAt + delaySeconds`.
4. `[QUE-4]` Only authorized bound `Worker` Resources (or a `QueueConsumer` in the same Principal targeting this queue as `deadLetterQueue`) MAY enqueue onto a `Queue` UID. `output.queueName` MUST be immutable for the Resource's lifetime and unique among live `Queue` Resources in the same Principal. Deleting a `Queue` MUST NOT delete any `Worker` or other `Queue`.

## 5. Observable State, Outputs, and References

Provides `message-queue/2.0.0`. Holds no outgoing references. Deleting a `Queue` referenced by any live `Worker` (`bindings.queues.*`) or any live `QueueConsumer` (`queue` or `deadLetterQueue`) MUST fail with `dependency-conflict` (`409`).

```ts
type QueueObserved = {
  exists: boolean;
  messageRetentionSeconds?: Integer;
  approximateBacklog?: Integer;
  capabilities?: {
    maxMessageBytes?: Integer;
    maxDelaySeconds?: Integer;
    fifoOrdering?: boolean;
  };
};
type QueueOutput = { queueId: Identifier; queueName: string };
```

## 6. Errors, Reconciliation, and Pause Behavior

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `queue_backlog_limit_exceeded` | `none` | Principal queue backlog limit reached |

Reconciliation uses `(principal, resourceUid)` mapped 1-to-1 to the backend queue identifier (Cloudflare Queue ID, AWS SQS queue URL tag, or SQLite queue partition). Queues hold transient delivery state rather than primary user data. Pausing compute suspends consumer delivery while preserving queued messages up to `messageRetentionSeconds`; resuming restores delivery. A Host MAY expose a read-only peek export at `GET {root}/ext/edge-v2/export/{uid}`.
