---
title: QueueConsumer 2.0.0
description: Push-delivery queue consumer connecting a Queue to a Worker queue() handler with MessageBatch settlement, retries, and dead-letter routing.
formUrl: https://edge.forms.takoform.com/forms/QueueConsumer/2.0.0/
hostApi: takoform.com/v1
---

# QueueConsumer 2.0.0

ExactUrl: `https://edge.forms.takoform.com/forms/QueueConsumer/2.0.0/`. Status: Stable (2.0.0). License: MIT. Inherits: [Edge Forms 2.0.0 Common Contract](/v2/common-v2/).

## 1. Managed Entity and Ownership

A `QueueConsumer` Resource owns one push-delivery consumer subscription connecting a live `Queue` to a live `Worker`'s `queue(batch, env, ctx)` handler, along with its batching, retry, and dead-letter queue configuration. `create` attaches delivery. `update` changes batching, retry, concurrency, or dead-letter routing. `delete` detaches delivery without destroying `queue`, `deadLetterQueue`, or `worker`. `FormSupport.update` is `true` and `FormSupport.privateInputs` is `false`.

## 2. Desired Configuration (`spec`) and Private Inputs

```ts
type QueueConsumerSpec = {
  queue: ResourceRef;                  // Interface: message-queue/2.0.0 (immutable)
  worker: ResourceRef;                 // Form: Worker/2.0.0 with `code` set (immutable)
  deadLetterQueue?: ResourceRef;       // Interface: message-queue/2.0.0 (mutable, != `queue`)
  maxBatchSize?: Integer;              // 1..100, default: 10
  maxBatchTimeoutSeconds?: Integer;    // 0..60, default: 5
  maxRetries?: Integer;                // 0..100, default: 3
  retryDelaySeconds?: Integer;         // 0..43200, default: 0
  maxConcurrency?: Integer;            // 1..100, optional concurrent batch cap
};
```

`queue` and `worker` are `(immutable)`. `deadLetterQueue` MUST NOT equal `queue`, failing synchronously with `invalid-spec` (`422`). At most one live `QueueConsumer` MAY attach to a given `queue`, failing synchronously with `dependency-conflict` (`409`) otherwise (`http.md`, Section 5.6). Multiple `QueueConsumer` Resources for distinct queues MAY target the same `worker` (distinguished inside `queue(batch, env, ctx)` by `batch.queue === Queue.output.queueName`). `privateInputs` is not accepted.

## 3. Runtime Interface (`MessageBatch` Aligned)

Delivered to `ExportedHandler.queue(batch, env, ctx)` on `worker`. Directly compatible with `@cloudflare/workers-types` `MessageBatch<Body>`.

```ts
export interface QueueMessage<Body = unknown> {
  readonly id: string;
  readonly timestamp: Date;
  readonly attempts: number;           // 1-indexed delivery attempt count
  readonly body: Body;
  ack(): void;
  retry(options?: { delaySeconds?: number }): void;
}
export interface MessageBatch<Body = unknown> {
  readonly queue: string;              // Matches Queue output.queueName
  readonly messages: readonly QueueMessage<Body>[];
  ackAll(): void;
  retryAll(options?: { delaySeconds?: number }): void;
}
```

## 4. Normative Guarantees

1. `[QCN-1]` A Host MUST invoke `worker.queue(batch, env, ctx)` with `1..maxBatchSize` messages and `batch.queue === Queue.output.queueName`, flush partial batches after `maxBatchTimeoutSeconds`, and await promises registered via `ctx.waitUntil(...)` before finalizing the invocation.
2. `[QCN-2]` Calling `message.ack()` MUST mark that message acknowledged even if another message in the batch calls `retry()` or the handler later throws. Calling `message.retry({ delaySeconds })` MUST schedule redelivery with `attempts` incremented by `1` (honoring `delaySeconds` when supplied, or `spec.retryDelaySeconds` otherwise). `batch.ackAll()` and `batch.retryAll()` settle all not-yet-settled messages in the batch.
3. `[QCN-3]` If `queue()` resolves normally, any message without an explicit `ack()` or `retry()` call MUST be acknowledged. If `queue()` throws or rejects, any message not explicitly `ack()`'d MUST be retried rather than dropped.
4. `[QCN-4]` When a message fails after `1 + maxRetries` delivery attempts and `deadLetterQueue` is set, the Host MUST enqueue the message onto `deadLetterQueue` (preserving its payload) before removing it from `queue`. Otherwise the Host MUST drop the message after retries are exhausted.
5. `[QCN-5]` After `delete` succeeds, the Host MUST stop invoking `worker.queue()` for `queue` while leaving remaining queued messages, `worker`, and `deadLetterQueue` intact.

## 5. Observable State, Outputs, and References

Provides no Interfaces. References `queue` (`message-queue/2.0.0`, immutable, mutating), `worker` (`Worker/2.0.0`, immutable, read-only), and optional `deadLetterQueue` (`message-queue/2.0.0`, mutable, mutating). No other Form references `QueueConsumer`.

```ts
type QueueConsumerObserved = {
  exists: boolean;
  active: boolean;
  maxBatchSize?: Integer;
  maxBatchTimeoutSeconds?: Integer;
  maxRetries?: Integer;
  retryDelaySeconds?: Integer;
  maxConcurrency?: Integer | null;
  deadLetterQueueResourceUid?: Identifier | null;
};
type QueueConsumerOutput = { consumerId: Identifier };
```

## 6. Errors, Reconciliation, and Pause Behavior

Synchronous admission rejections use Core HTTP Problem types (`422 invalid-spec` when `deadLetterQueue` equals `queue` or target `Worker` has no `code`; `409 dependency-conflict` when another live `QueueConsumer` is already attached to `queue`). Asynchronous execution failures record `Operation.error.code`:

| `Operation.error.code` | `effect` | Condition |
| --- | --- | --- |
| `worker_missing_queue_handler` | `none` | Target `Worker` bundle does not export `queue` |

Reconciliation uses `(principal, resourceUid, queue.resourceUid, worker.resourceUid)` in the target consumer registry. Interrupted actions read attachment state by `queue.resourceUid` and converge idempotently. Pausing compute suspends consumer delivery without acknowledging or deleting queued messages; resuming restarts delivery from the backlog.
