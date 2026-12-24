#!/usr/bin/env node

// Portable 56-oracle black-box conformance runner for Edge Forms 2.0.0.
// Works against any Takoform v1 Host (live HTTP driver) or an in-process mock driver.

import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CASES_PATH = path.join(CURRENT_DIR, "cases.json");

export const EDGE_V2_FORMS = [
  "Worker",
  "CustomDomain",
  "SQLiteDatabase",
  "SQLiteMigration",
  "KVNamespace",
  "ObjectBucket",
  "Queue",
  "QueueConsumer",
  "CronTrigger",
  "ActorNamespace",
  "Container",
];

const FORM_URL_PATTERN =
  /^https:\/\/edge\.forms\.takoform\.com\/forms\/([A-Za-z][A-Za-z0-9]*)\/2\.0\.0\/$/u;
const CASE_ID_PATTERN = /^T-[A-Z]{3}-\d{2}$/u;
const REQ_ID_PATTERN = /^[A-Z]{3}-\d+$/u;
const PROBE_KINDS = new Set(["http", "worker", "control-plane", "export"]);

export function loadEdgeV2Cases(casesPath = DEFAULT_CASES_PATH) {
  const parsed = JSON.parse(readFileSync(casesPath, "utf8"));
  if (
    parsed?.kind !== "takoform.edge-v2-conformance-cases@v1" ||
    parsed?.version !== "2.0.0" ||
    !Array.isArray(parsed.cases)
  ) {
    throw new Error(`invalid Edge v2 conformance manifest: ${casesPath}`);
  }
  const seenIds = new Set();
  const seenReqs = new Set();
  const seenForms = new Set();
  for (const item of parsed.cases) {
    if (!CASE_ID_PATTERN.test(item.id ?? "") || seenIds.has(item.id)) {
      throw new Error(`invalid or duplicate case id: ${item?.id}`);
    }
    if (
      !REQ_ID_PATTERN.test(item.requirementId ?? "") ||
      seenReqs.has(item.requirementId)
    ) {
      throw new Error(
        `invalid or duplicate requirementId: ${item?.requirementId}`,
      );
    }
    const urlMatch = FORM_URL_PATTERN.exec(item.formUrl ?? "");
    if (!urlMatch || urlMatch[1] !== item.form) {
      throw new Error(`invalid canonical 2.0.0 Form URL on ${item.id}`);
    }
    if (!PROBE_KINDS.has(item.probeKind)) {
      throw new Error(`invalid probeKind on ${item.id}: ${item.probeKind}`);
    }
    if (!Array.isArray(item.requiredCapabilities)) {
      throw new Error(`missing requiredCapabilities array on ${item.id}`);
    }
    seenIds.add(item.id);
    seenReqs.add(item.requirementId);
    seenForms.add(item.form);
  }
  for (const form of EDGE_V2_FORMS) {
    if (!seenForms.has(form)) {
      throw new Error(`conformance manifest missing Form: ${form}`);
    }
  }
  return parsed.cases;
}

function check(ok, message) {
  return ok ? null : message;
}

function collectErrors(checks) {
  return checks.filter((entry) => typeof entry === "string");
}

function compareSemverMin(version, minMajor, minMinor) {
  const match = /^(\d+)\.(\d+)/u.exec(String(version ?? ""));
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > minMajor || (major === minMajor && minor >= minMinor);
}

const ORACLE_EVALUATORS = {
  "T-WRK-01": (obs) =>
    collectErrors([
      check(obs.updateFailed === true, "broken Worker update must fail"),
      check(
        obs.priorRevisionStatus === 200,
        "prior active revision must keep returning HTTP 200",
      ),
      check(
        obs.activeRevisionUnchanged === true,
        "activeRevision must remain unchanged after failed update",
      ),
    ]),
  "T-WRK-02": (obs) =>
    collectErrors([
      check(obs.getStatus === 200, "assets-only GET must return 200"),
      check(obs.headStatus === 200, "assets-only HEAD must return 200"),
      check(
        obs.contentTypeMatches === true,
        "GET must return declared mediaType",
      ),
      check(
        obs.notModifiedStatus === 304,
        "matching If-None-Match must return 304",
      ),
      check(
        obs.postStatus === 405,
        "non-GET/HEAD on assets-only Worker must return 405",
      ),
      check(
        obs.allowHeaderIncludesGetHead === true,
        "405 response must include Allow: GET, HEAD",
      ),
    ]),
  "T-WRK-03": (obs) =>
    collectErrors([
      check(obs.exactPathStatus === 200, "exact asset path must return 200"),
      check(
        obs.autoTrailingSlashCleanRouteStatus === 200,
        "auto-trailing-slash must resolve clean HTML route",
      ),
      check(
        obs.dropTrailingSlashRedirects === true,
        "drop-trailing-slash must redirect trailing slash",
      ),
      check(
        obs.forceTrailingSlashRedirects === true,
        "force-trailing-slash must redirect HTML route to trailing slash",
      ),
      check(
        obs.spaFallbackStatus === 200,
        "single-page-application must serve index.html with 200",
      ),
      check(
        obs.notFoundPageStatus === 404 && obs.notFoundPageServedHtml === true,
        "404-page must serve 404.html with 404",
      ),
      check(obs.noneNotFoundStatus === 404, "none mode must return 404"),
    ]),
  "T-WRK-04": (obs) =>
    collectErrors([
      check(
        obs.runWorkerFirstFalseServesAssetDirectly === true,
        "runWorkerFirst: false must serve matching asset directly",
      ),
      check(
        obs.runWorkerFirstFalseMissInvokesFetch === true,
        "runWorkerFirst: false must route asset misses to fetch()",
      ),
      check(
        obs.runWorkerFirstTrueInvokesFetchFirst === true,
        "runWorkerFirst: true must invoke fetch() first",
      ),
      check(
        obs.assetsBindingFetchStatus === 200,
        "env[assets.binding].fetch() must serve static asset",
      ),
      check(
        obs.assetsOmittedLeavesEnvAssetsUndefined === true,
        "omitting assets.binding must leave env.ASSETS undefined",
      ),
    ]),
  "T-WRK-05": (obs) =>
    collectErrors([
      check(
        obs.nodejsCompatImportWorked === true,
        'compatibilityFlags: ["nodejs_compat"] must allow node:crypto import',
      ),
      check(
        obs.unsupportedFlagStatus === 422,
        "unsupported compatibilityFlags must fail synchronously with 422",
      ),
      check(
        obs.serviceBindingReachable === true,
        "bindings.services must inject working Fetcher",
      ),
      check(
        obs.secretInjectedInEnv === true,
        "requiredSecrets must be injected in Worker env",
      ),
      check(
        obs.secretLeakedOutsideEnv === false,
        "secret value must never appear in observed, output, or errors",
      ),
    ]),
  "T-WRK-06": (obs) =>
    collectErrors([
      check(obs.deleteSucceeded === true, "Worker DELETE must succeed"),
      check(
        obs.postDeleteStatus === 404,
        "deleted Worker output.url must return 404",
      ),
    ]),
  "T-DOM-01": (obs) =>
    collectErrors([
      check(
        obs.phase === "idle",
        "CustomDomain create must settle promptly into phase: idle",
      ),
      check(
        Array.isArray(obs.dnsRecords) && obs.dnsRecords.length > 0,
        "CustomDomain create must return non-empty output.dnsRecords",
      ),
    ]),
  "T-DOM-02": (obs) =>
    collectErrors([
      check(
        obs.hasRequiredDnsPurposes === true,
        "output.dnsRecords must declare required DNS purposes",
      ),
      check(
        obs.dnsVerified === true &&
          obs.tlsReady === true &&
          obs.tlsStatus === "active" &&
          obs.ready === true,
        "refresh must converge to dnsVerified, tlsReady, tlsStatus: active, ready: true",
      ),
    ]),
  "T-DOM-03": (obs) =>
    collectErrors([
      check(
        obs.conflictErrorCode === "name-conflict" ||
          obs.conflictErrorCode === "name_conflict",
        "duplicate hostname claim must fail with 409 name-conflict or async name_conflict",
      ),
    ]),
  "T-DOM-04": (obs) =>
    collectErrors([
      check(
        obs.tlsCertCoversHostname === true,
        "TLS certificate must cover hostname",
      ),
      check(
        obs.tlsMeetsMinVersion === true,
        "TLS handshake must meet or exceed tlsMinVersion",
      ),
      check(
        obs.echoedHostMatches === true,
        "request.url host must preserve CustomDomain hostname",
      ),
      check(
        obs.plainHttpRedirectOrRefused === true,
        "plain HTTP :80 must redirect (301/308) or refuse connection",
      ),
    ]),
  "T-DOM-05": (obs) =>
    collectErrors([
      check(
        obs.targetSwapRoutedToB === true &&
          obs.tlsStayedReadyDuringSwap === true,
        "target swap must route to new target without dropping TLS readiness",
      ),
      check(
        obs.hostnameStoppedAfterDelete === true &&
          obs.targetStillReachableAfterDelete === true,
        "DELETE CustomDomain must stop hostname while keeping target reachable",
      ),
    ]),
  "T-SQL-01": (obs) =>
    collectErrors([
      check(
        compareSemverMin(obs.sqliteVersion, 3, 45),
        `SQLite version (from observed.sqliteVersion or sqlite_version()) must be >= 3.45 (got ${obs.sqliteVersion})`,
      ),
      check(obs.fts5Supported === true, "FTS5 virtual table must work"),
      check(obs.json1Supported === true, "JSON1 json_extract must work"),
      check(
        obs.foreignKeyViolationRejected === true,
        "PRAGMA foreign_keys = ON must be enforced by default",
      ),
    ]),
  "T-SQL-02": (obs) =>
    collectErrors([
      check(
        obs.batchRejected === true,
        "failing statement inside batch() must reject",
      ),
      check(
        obs.priorInsertRolledBack === true &&
          obs.triggerSideEffectRolledBack === true,
        "batch() failure must roll back prior writes and trigger rows",
      ),
    ]),
  "T-SQL-03": (obs) =>
    collectErrors([
      check(obs.params100Succeeded === true, "bind() must accept 100 params"),
      check(
        obs.batch100Succeeded === true,
        "batch() must accept 100 statements",
      ),
      check(
        obs.sql100KiBSucceeded === true,
        "prepare() must accept 100,000-byte SQL",
      ),
      check(
        obs.typesRoundTripped === true,
        "null, UTF-8 string, safe integer, and BLOB must round-trip",
      ),
      check(
        obs.invalidParamsRejected === true,
        "undefined, bigint, NaN, and +/-Infinity must reject",
      ),
    ]),
  "T-SQL-04": (obs) =>
    collectErrors([
      check(obs.firstMissIsNull === true, "first() on miss must return null"),
      check(
        obs.firstColumnMatched === true,
        "first(colName) must return named column value",
      ),
      check(
        obs.rawColumnNamesRow0Matched === true,
        "raw({ columnNames: true }) must return column names at row 0",
      ),
      check(
        obs.selectMetaChanges === 0 && obs.noopDmlMetaChanges === 0,
        "meta.changes must be 0 on SELECT and zero-row DML",
      ),
      check(
        obs.triggerFreeDmlChangesExact === true,
        "meta.changes must equal exact modified rows on trigger-free DML",
      ),
    ]),
  "T-SQL-05": (obs) =>
    collectErrors([
      check(obs.attachRejected === true, "ATTACH DATABASE must be rejected"),
      check(
        obs.crossUidIsolated === true,
        "second SQLiteDatabase UID must not observe first UID tables",
      ),
      check(
        obs.multiStatementRestricted === true,
        "multi-statement prepare() must be rejected or restricted",
      ),
    ]),
  "T-MIG-01": (obs) =>
    collectErrors([
      check(
        obs.appliedInAscendingOrder === true,
        "migrations must apply strictly in ascending path order",
      ),
      check(
        obs.baseline100StatementsApplied === true,
        "control-plane SQLiteMigration must support >= 100 atomic statements per file",
      ),
      check(
        obs.concurrentRunsSerialized === true,
        "concurrent migration runs on one DB must serialize cleanly",
      ),
    ]),
  "T-MIG-02": (obs) =>
    collectErrors([
      check(
        obs.errorCode === "migration_history_mismatch",
        "tampered or dropped migration must fail with migration_history_mismatch",
      ),
      check(
        obs.sqlExecutedCount === 0,
        "migration_history_mismatch must execute zero SQL statements",
      ),
    ]),
  "T-MIG-03": (obs) =>
    collectErrors([
      check(
        obs.errorCode === "migration_sql_failed",
        "failing migration SQL must fail with migration_sql_failed",
      ),
      check(
        obs.failedFileRolledBack === true &&
          obs.failedLedgerRowAbsent === true &&
          obs.priorFilePreserved === true,
        "failed transactional file must roll back DDL and ledger row while keeping prior files",
      ),
    ]),
  "T-MIG-04": (obs) =>
    collectErrors([
      check(
        obs.substitutedDeferForeignKeys !== true &&
          (obs.nonTransactionalSucceeded === true ||
            (obs.errorCode === "unsupported_non_transactional_migration" &&
              obs.fileNotExecuted === true)),
        "transactional: false must run outside a transaction or fail closed with unsupported_non_transactional_migration without substituting defer_foreign_keys",
      ),
    ]),
  "T-MIG-05": (obs) =>
    collectErrors([
      check(
        obs.reapplyWasNoop === true,
        "re-applying an already-applied manifest must be a no-op",
      ),
      check(
        obs.userTablesPreservedAfterDelete === true,
        "DELETE SQLiteMigration must leave user tables and rows intact",
      ),
    ]),
  "T-KVN-01": (obs) =>
    collectErrors([
      check(
        obs.key512AndValue1MiBAndMeta1KiBSucceeded === true,
        "KV must accept 512-byte key, 1 MiB value, and 1024-byte metadata",
      ),
      check(
        obs.invalidKeysRejected === true,
        "KV must reject empty key, '.', '..', and > 512-byte keys",
      ),
    ]),
  "T-KVN-02": (obs) =>
    collectErrors([
      check(
        obs.getWithCacheTtlMatched === true,
        "get(key, { cacheTtl }) must read persisted value",
      ),
      check(
        obs.getWithMetadataHasCacheStatus === true &&
          obs.metadataMatched === true,
        "getWithMetadata() must return value, metadata, and cacheStatus",
      ),
    ]),
  "T-KVN-03": (obs) =>
    collectErrors([
      check(
        obs.sub60TtlRejected === true,
        "expirationTtl < 60 must be rejected",
      ),
      check(
        obs.expiredGetReturnedNull === true &&
          obs.expiredOmittedFromList === true,
        "expired KV entry must return null on get() and be omitted from list() after propagation",
      ),
    ]),
  "T-KVN-04": (obs) =>
    collectErrors([
      check(
        obs.prefixOrderExact === true &&
          obs.noDuplicates === true &&
          obs.terminatedListComplete === true,
        "KV list() pagination must return exact lexicographical set without duplicates",
      ),
    ]),
  "T-KVN-05": (obs) =>
    collectErrors([
      check(
        obs.deleteAbsentResolved === true,
        "delete() on absent key must resolve without error",
      ),
      check(
        obs.crossUidIsolated === true,
        "second KVNamespace UID must not read first UID keys",
      ),
    ]),
  "T-OBJ-01": (obs) =>
    collectErrors([
      check(
        obs.stronglyConsistentRead === true,
        "head/get/list after put() must be strongly consistent",
      ),
      check(
        obs.metadataPreserved === true &&
          obs.writeHttpMetadataPopulatedHeaders === true,
        "httpMetadata, customMetadata, and writeHttpMetadata(headers) must match",
      ),
    ]),
  "T-OBJ-02": (obs) =>
    collectErrors([
      check(
        obs.conditionalPutConflictReturnedNull === true &&
          obs.headersConditionalPutWorked === true,
        "conditional put() via ObjectConditional and Headers must enforce CAS atomically",
      ),
      check(
        obs.conditionalGetFailedReturnedObjectWithoutBody === true,
        "conditional get() failing onlyIf must return StoredObject without body",
      ),
    ]),
  "T-OBJ-03": (obs) =>
    collectErrors([
      check(
        obs.offsetLengthRangeExact === true &&
          obs.suffixRangeExact === true &&
          obs.headersRangeExact === true &&
          obs.rangeMetadataPresent === true,
        "ranged get() must support offset/length, suffix, and Headers and set object.range",
      ),
      check(
        obs.bytesMethodReturnedUint8Array === true &&
          obs.allPutBodyTypesAccepted === true &&
          obs.nullPutCreatedZeroByteObject === true,
        "bytes() must return Uint8Array and put() must accept all required body types including null",
      ),
    ]),
  "T-OBJ-04": (obs) =>
    collectErrors([
      check(
        obs.delimitedPrefixesPopulated === true &&
          obs.startAfterApplied === true,
        "list() must apply startAfter and populate delimitedPrefixes",
      ),
      check(
        obs.bulkDeleteIdempotent === true,
        "delete(keys[]) must succeed idempotently including absent keys",
      ),
    ]),
  "T-OBJ-05": (obs) =>
    collectErrors([
      check(
        obs.unauthenticatedReadBlocked === true,
        "ObjectBucket must never be publicly readable without authorization",
      ),
      check(
        obs.crossUidIsolated === true,
        "second ObjectBucket UID must not observe first UID keys",
      ),
    ]),
  "T-QUE-01": (obs) =>
    collectErrors([
      check(
        obs.survivedRecycleAndDelivered === true,
        "enqueued messages must persist across Worker recycle",
      ),
    ]),
  "T-QUE-02": (obs) =>
    collectErrors([
      check(
        obs.message128KiBAccepted === true &&
          obs.batch100UpTo256KiBAccepted === true &&
          obs.atLeastOnceDelivered === true,
        "Queue must accept 128 KiB message, 100-item/256 KiB batch, and deliver at least once",
      ),
    ]),
  "T-QUE-03": (obs) =>
    collectErrors([
      check(
        obs.jsonAndTextRoundTripped === true &&
          obs.bytesDeliveredAsUint8Array === true,
        "json, text, and bytes (Uint8Array) payloads must round-trip cleanly",
      ),
      check(
        obs.delaySecondsHeldAtLeast5s === true,
        "delaySeconds: 5 must hold message visibility for at least 5 seconds",
      ),
    ]),
  "T-QUE-04": (obs) =>
    collectErrors([
      check(
        obs.unboundSendBlocked === true,
        "unbound Worker must not enqueue onto Queue",
      ),
      check(
        obs.queueNamesUniqueAndImmutable === true,
        "output.queueName must be unique per Principal and immutable",
      ),
      check(
        obs.deleteWhileBoundStatus === 409,
        "deleting a bound Queue must fail with 409 dependency-conflict",
      ),
    ]),
  "T-QCN-01": (obs) =>
    collectErrors([
      check(
        obs.maxBatchSizeRespected === true &&
          obs.batchQueueNameMatched === true &&
          obs.waitUntilAwaited === true,
        "QueueConsumer must honor maxBatchSize, batch.queue === output.queueName, and ctx.waitUntil",
      ),
    ]),
  "T-QCN-02": (obs) =>
    collectErrors([
      check(
        obs.ackedNotRedelivered === true &&
          obs.retriedRedeliveredWithAttempt2 === true,
        "ack() must settle msg 1 while retry() redelivers msg 2 with attempts === 2",
      ),
    ]),
  "T-QCN-03": (obs) =>
    collectErrors([
      check(
        obs.normalReturnImplicitAck === true &&
          obs.throwRetriesUnackedMessages === true,
        "normal return must ack unsettled messages and thrown handler must retry un-acked messages",
      ),
    ]),
  "T-QCN-04": (obs) =>
    collectErrors([
      check(
        obs.movedToDlqAfterRetries === true && obs.dlqPayloadPreserved === true,
        "exhausted message must move to deadLetterQueue with original payload",
      ),
    ]),
  "T-QCN-05": (obs) =>
    collectErrors([
      check(
        obs.stoppedAfterDelete === true && obs.backlogPreserved === true,
        "deleted QueueConsumer must stop invoking queue() while preserving Queue backlog",
      ),
    ]),
  "T-CRN-01": (obs) =>
    collectErrors([
      check(
        obs.firedWithMatchingCronAndUtcMinute === true &&
          obs.noRetryMethodPresent === true,
        "scheduled() must fire with matching cron, UTC :00.000 scheduledTime, and noRetry()",
      ),
      check(
        obs.domDowUnionApplied === true ||
          obs.domDowErrorCode === "invalid-spec" ||
          obs.domDowErrorCode === "unsupported_cron_schedule",
        "simultaneous non-* DOM+DOW must apply Vixie union or fail with 422 invalid-spec or unsupported_cron_schedule",
      ),
    ]),
  "T-CRN-02": (obs) =>
    collectErrors([
      check(
        obs.waitUntilWriteCompleted === true,
        "CronTrigger must await ctx.waitUntil() promises",
      ),
    ]),
  "T-CRN-03": (obs) =>
    collectErrors([
      check(
        obs.observedUpdatedRevisionAndSecret === true,
        "next cron firing must run updated Worker revision and secrets",
      ),
    ]),
  "T-CRN-04": (obs) =>
    collectErrors([
      check(
        obs.replayedMissedTicksCount === 0,
        "resuming after pause must not replay missed historical ticks",
      ),
    ]),
  "T-CRN-05": (obs) =>
    collectErrors([
      check(
        obs.postDeleteInvocations === 0 && obs.workerHttpStatus === 200,
        "deleted CronTrigger must stop firing while Worker HTTP stays 200",
      ),
    ]),
  "T-ACT-01": (obs) =>
    collectErrors([
      check(
        obs.idRoundTripAndGetByNameMatched === true,
        "idFromName, getByName, and idFromString must match deterministically",
      ),
      check(
        obs.concurrentIncrementResult === 20,
        "20 concurrent increments on one ActorId must yield exact 20",
      ),
      check(
        obs.unattachedClientStubStatus === 503,
        "unattached actorClients stub must fail with HTTP 503",
      ),
    ]),
  "T-ACT-02": (obs) =>
    collectErrors([
      check(
        obs.asyncTransactionRolledBack === true &&
          obs.syncTransactionRolledBack === true,
        "both transaction() and transactionSync() must roll back on throw/rollback()",
      ),
      check(
        obs.sqlOneThrewOnZeroAndMultiple === true,
        "ActorSqlCursor.one() must throw on 0 or >1 rows",
      ),
      check(
        obs.committedStateSurvivedRestart === true,
        "committed actor state must survive restart",
      ),
    ]),
  "T-ACT-03": (obs) =>
    collectErrors([
      check(
        obs.alarmFired === true &&
          obs.secondAlarmReplacedFirst === true &&
          obs.deleteAlarmCanceled === true,
        "setAlarm(), replacement, and deleteAlarm() must satisfy single-alarm semantics",
      ),
    ]),
  "T-ACT-04": (obs) =>
    collectErrors([
      check(
        obs.upgradedViaWebSocketPair === true &&
          (obs.hibernationSupported === false ||
            obs.messageDeliveredAfterEviction === true) &&
          obs.tagsPreserved === true &&
          obs.attachmentRoundTripped === true,
        "WebSocketPair must preserve tags and serializeAttachment()/deserializeAttachment() (and survive eviction when capabilities.hibernation is true)",
      ),
    ]),
  "T-ACT-05": (obs) =>
    collectErrors([
      check(
        obs.crossUidIsolated === true,
        "second ActorNamespace UID must observe isolated empty state",
      ),
      check(
        obs.exportListedHexActorIdsWithoutPut === true &&
          obs.exportDownloadedActorSnapshot === true,
        "Exit Grace export must list hex actorIds and download snapshots without PUT",
      ),
    ]),
  "T-CNT-01": (obs) =>
    collectErrors([
      check(
        obs.tagOnlyRejectedStatus === 422,
        "tag-only Container image must fail synchronously with 422",
      ),
      check(
        obs.tamperedDigestRejected === true,
        "tampered image digest must be rejected on pull",
      ),
      check(
        obs.registryAuthSecretAbsentFromEnv === true,
        "registryAuthSecret must never be injected into container runtime env",
      ),
    ]),
  "T-CNT-02": (obs) =>
    collectErrors([
      check(
        obs.privateOmitsUrlAndBlocksPublic === true &&
          obs.privateReachableViaServiceBinding === true,
        "exposure: private must omit output.url and allow access only via Worker bindings.services",
      ),
      check(
        obs.publicServesHttps === true &&
          obs.exposureMutationRejectedStatus === 422,
        "exposure: public must serve HTTPS and exposure must be immutable (422)",
      ),
    ]),
  "T-CNT-03": (obs) =>
    collectErrors([
      check(
        obs.metadataIpv4Blocked === true &&
          obs.metadataEcsBlocked === true &&
          obs.metadataIpv6Blocked === true &&
          obs.hostLoopbackBlocked === true &&
          obs.peerContainerBlocked === true,
        "169.254.169.254, 169.254.170.2, fd00:ec2::254, loopback, and peer containers must be blocked",
      ),
      check(
        obs.egressNoneBlockedPublic === true &&
          obs.egressInternetAllowedPublic === true,
        "egress: none must block public internet and egress: internet must allow public internet",
      ),
      check(
        obs.egressAllowlistEnforced === true ||
          obs.egressAllowlistErrorCode === "invalid-spec" ||
          obs.egressAllowlistErrorCode === "unsupported_egress_mode",
        "egress: allowlist must restrict destinations or fail with 422 invalid-spec or unsupported_egress_mode",
      ),
    ]),
  "T-CNT-04": (obs) =>
    collectErrors([
      check(
        obs.brokenImageErrorCode === "health_check_failed" &&
          obs.priorHealthyInstancesKeptServing === true,
        "failed health check must return health_check_failed without interrupting prior healthy instances",
      ),
    ]),
  "T-CNT-05": (obs) =>
    collectErrors([
      check(
        obs.ingressClosed === true &&
          obs.sigtermReceived === true &&
          obs.stoppedWithinGraceWindow === true,
        "DELETE Container must close ingress, send SIGTERM, and stop within shutdownGraceSeconds",
      ),
    ]),
  "T-CNT-06": (obs) =>
    collectErrors([
      check(
        obs.oomAndEnospcIsolated === true,
        "OOM/ENOSPC inside one container must not affect host or sibling containers",
      ),
      check(
        obs.presetReportedInObserved === true ||
          obs.unsupportedShapeErrorCode === "invalid-spec" ||
          obs.unsupportedShapeErrorCode === "unsupported_instance_shape",
        "discrete presets must be reported in observed or rejected with 422 invalid-spec or unsupported_instance_shape",
      ),
      check(
        obs.ephemeralStateIsolated === true ||
          obs.ephemeralErrorCode === "invalid-spec" ||
          obs.ephemeralErrorCode === "unsupported_ephemeral_instance",
        "ephemeralInstance: true must isolate per-request process/rootfs or reject with 422 invalid-spec or unsupported_ephemeral_instance",
      ),
    ]),
};

export function evaluateOracle(testCase, observation) {
  const evaluator = ORACLE_EVALUATORS[testCase.id];
  if (!evaluator) {
    throw new Error(`no oracle evaluator registered for ${testCase.id}`);
  }
  if (!observation || typeof observation !== "object") {
    return {
      id: testCase.id,
      requirementId: testCase.requirementId,
      form: testCase.form,
      status: "fail",
      errors: ["driver returned empty observation"],
    };
  }
  const errors = evaluator(observation);
  return {
    id: testCase.id,
    requirementId: testCase.requirementId,
    form: testCase.form,
    status: errors.length === 0 ? "pass" : "fail",
    errors,
  };
}

export function createHttpHostDriver({
  endpoint,
  token,
  fetchImpl = fetch,
  pollIntervalMs = 250,
  pollTimeoutMs = 30_000,
  probeRunner,
}) {
  if (!endpoint || typeof endpoint !== "string") {
    throw new Error("endpoint is required");
  }
  const origin = endpoint.replace(/\/+$/u, "");
  let cachedBaseUrl = null;

  const authHeaders = (extra = {}) => ({
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...extra,
  });

  async function requestJson(url, init = {}) {
    const response = await fetchImpl(url, {
      ...init,
      redirect: "manual",
      headers: authHeaders({
        accept: "application/json, application/problem+json",
        ...(init.headers ?? {}),
      }),
    });
    const text = await response.text();
    let body = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }
    return { status: response.status, headers: response.headers, body };
  }

  async function discover() {
    const res = await requestJson(`${origin}/.well-known/takoform`, {
      method: "GET",
    });
    if (res.status !== 200 || !res.body?.baseUrl) {
      throw new Error(
        `Takoform discovery failed at ${origin}/.well-known/takoform (HTTP ${res.status})`,
      );
    }
    cachedBaseUrl = String(res.body.baseUrl).replace(/\/+$/u, "");
    return res.body;
  }

  async function baseUrl() {
    if (!cachedBaseUrl) await discover();
    return cachedBaseUrl;
  }

  async function listForms() {
    const root = await baseUrl();
    const items = [];
    const seenCursors = new Set();
    let cursor = null;
    for (let page = 0; page < 64; page += 1) {
      const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
      const res = await requestJson(`${root}/forms${qs}`, { method: "GET" });
      if (res.status !== 200 || !Array.isArray(res.body?.items)) {
        throw new Error(`GET ${root}/forms${qs} failed (HTTP ${res.status})`);
      }
      items.push(...res.body.items);
      const nextCursor = res.body.nextCursor ?? null;
      if (nextCursor === null) return items;
      if (
        typeof nextCursor !== "string" ||
        nextCursor.length === 0 ||
        seenCursors.has(nextCursor)
      ) {
        throw new Error(
          `GET ${root}/forms returned invalid or cyclic nextCursor`,
        );
      }
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }
    throw new Error(`GET ${root}/forms exceeded 64 pages`);
  }

  async function pollOperation(operationId) {
    const root = await baseUrl();
    const deadline = Date.now() + pollTimeoutMs;
    while (Date.now() < deadline) {
      const res = await requestJson(
        `${root}/operations/${encodeURIComponent(operationId)}`,
        { method: "GET" },
      );
      if (res.status !== 200) return res;
      if (
        res.body?.status === "succeeded" ||
        res.body?.status === "failed" ||
        res.body?.status === "canceled"
      ) {
        return res;
      }
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
    throw new Error(`operation ${operationId} timed out`);
  }

  async function createResource(payload, idempotencyKey = randomUUID()) {
    const root = await baseUrl();
    return requestJson(`${root}/resources`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    });
  }

  async function getResource(uid, { refresh = false } = {}) {
    const root = await baseUrl();
    const suffix = refresh ? "?refresh=true" : "";
    return requestJson(
      `${root}/resources/${encodeURIComponent(uid)}${suffix}`,
      { method: "GET" },
    );
  }

  async function updateResource(
    uid,
    expectedGeneration,
    payload,
    idempotencyKey = randomUUID(),
  ) {
    const root = await baseUrl();
    return requestJson(`${root}/resources/${encodeURIComponent(uid)}`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
        "expected-generation": String(expectedGeneration),
      },
      body: JSON.stringify(payload),
    });
  }

  async function deleteResource(
    uid,
    expectedGeneration,
    idempotencyKey = randomUUID(),
  ) {
    const root = await baseUrl();
    return requestJson(`${root}/resources/${encodeURIComponent(uid)}`, {
      method: "DELETE",
      headers: {
        "idempotency-key": idempotencyKey,
        "expected-generation": String(expectedGeneration),
      },
    });
  }

  async function exportResource(uid, query = "") {
    const root = await baseUrl();
    const qs = query ? (query.startsWith("?") ? query : `?${query}`) : "";
    return fetchImpl(
      `${root}/ext/edge-v2/export/${encodeURIComponent(uid)}${qs}`,
      {
        method: "GET",
        redirect: "manual",
        headers: authHeaders(),
      },
    );
  }

  async function httpFetch(url, init = {}) {
    return fetchImpl(url, { redirect: "manual", ...init });
  }

  const client = {
    discover,
    listForms,
    pollOperation,
    createResource,
    getResource,
    updateResource,
    deleteResource,
    exportResource,
    httpFetch,
  };

  return {
    ...client,
    async runCase(testCase) {
      if (typeof probeRunner === "function") {
        return probeRunner(testCase, client);
      }
      throw new Error(
        `no live probeRunner configured for ${testCase.id}; supply probeRunner or use --list`,
      );
    },
  };
}

export function createReferenceMockDriver({
  overrides = {},
  supportedForms = EDGE_V2_FORMS.map(
    (form) => `https://edge.forms.takoform.com/forms/${form}/2.0.0/`,
  ),
} = {}) {
  const defaultObservations = {
    "T-WRK-01": {
      updateFailed: true,
      priorRevisionStatus: 200,
      activeRevisionUnchanged: true,
    },
    "T-WRK-02": {
      getStatus: 200,
      headStatus: 200,
      contentTypeMatches: true,
      notModifiedStatus: 304,
      postStatus: 405,
      allowHeaderIncludesGetHead: true,
    },
    "T-WRK-03": {
      exactPathStatus: 200,
      autoTrailingSlashCleanRouteStatus: 200,
      dropTrailingSlashRedirects: true,
      forceTrailingSlashRedirects: true,
      spaFallbackStatus: 200,
      notFoundPageStatus: 404,
      notFoundPageServedHtml: true,
      noneNotFoundStatus: 404,
    },
    "T-WRK-04": {
      runWorkerFirstFalseServesAssetDirectly: true,
      runWorkerFirstFalseMissInvokesFetch: true,
      runWorkerFirstTrueInvokesFetchFirst: true,
      assetsBindingFetchStatus: 200,
      assetsOmittedLeavesEnvAssetsUndefined: true,
    },
    "T-WRK-05": {
      nodejsCompatImportWorked: true,
      unsupportedFlagStatus: 422,
      serviceBindingReachable: true,
      secretInjectedInEnv: true,
      secretLeakedOutsideEnv: false,
    },
    "T-WRK-06": { deleteSucceeded: true, postDeleteStatus: 404 },
    "T-DOM-01": {
      phase: "idle",
      dnsRecords: [
        {
          type: "CNAME",
          name: "app.example.net",
          value: "edge.host.example",
          purpose: "routing",
        },
      ],
    },
    "T-DOM-02": {
      hasRequiredDnsPurposes: true,
      dnsVerified: true,
      tlsReady: true,
      tlsStatus: "active",
      ready: true,
    },
    "T-DOM-03": { conflictErrorCode: "name_conflict" },
    "T-DOM-04": {
      tlsCertCoversHostname: true,
      tlsMeetsMinVersion: true,
      echoedHostMatches: true,
      plainHttpRedirectOrRefused: true,
    },
    "T-DOM-05": {
      targetSwapRoutedToB: true,
      tlsStayedReadyDuringSwap: true,
      hostnameStoppedAfterDelete: true,
      targetStillReachableAfterDelete: true,
    },
    "T-SQL-01": {
      sqliteVersion: "3.46.1",
      fts5Supported: true,
      json1Supported: true,
      foreignKeyViolationRejected: true,
    },
    "T-SQL-02": {
      batchRejected: true,
      priorInsertRolledBack: true,
      triggerSideEffectRolledBack: true,
    },
    "T-SQL-03": {
      params100Succeeded: true,
      batch100Succeeded: true,
      sql100KiBSucceeded: true,
      typesRoundTripped: true,
      invalidParamsRejected: true,
    },
    "T-SQL-04": {
      firstMissIsNull: true,
      firstColumnMatched: true,
      rawColumnNamesRow0Matched: true,
      selectMetaChanges: 0,
      noopDmlMetaChanges: 0,
      triggerFreeDmlChangesExact: true,
    },
    "T-SQL-05": {
      attachRejected: true,
      crossUidIsolated: true,
      multiStatementRestricted: true,
    },
    "T-MIG-01": {
      appliedInAscendingOrder: true,
      baseline100StatementsApplied: true,
      concurrentRunsSerialized: true,
    },
    "T-MIG-02": {
      errorCode: "migration_history_mismatch",
      sqlExecutedCount: 0,
    },
    "T-MIG-03": {
      errorCode: "migration_sql_failed",
      failedFileRolledBack: true,
      failedLedgerRowAbsent: true,
      priorFilePreserved: true,
    },
    "T-MIG-04": {
      nonTransactionalSucceeded: true,
      errorCode: null,
      fileNotExecuted: false,
      substitutedDeferForeignKeys: false,
    },
    "T-MIG-05": {
      reapplyWasNoop: true,
      userTablesPreservedAfterDelete: true,
    },
    "T-KVN-01": {
      key512AndValue1MiBAndMeta1KiBSucceeded: true,
      invalidKeysRejected: true,
    },
    "T-KVN-02": {
      getWithCacheTtlMatched: true,
      getWithMetadataHasCacheStatus: true,
      metadataMatched: true,
    },
    "T-KVN-03": {
      sub60TtlRejected: true,
      expiredGetReturnedNull: true,
      expiredOmittedFromList: true,
    },
    "T-KVN-04": {
      prefixOrderExact: true,
      noDuplicates: true,
      terminatedListComplete: true,
    },
    "T-KVN-05": { deleteAbsentResolved: true, crossUidIsolated: true },
    "T-OBJ-01": {
      stronglyConsistentRead: true,
      metadataPreserved: true,
      writeHttpMetadataPopulatedHeaders: true,
    },
    "T-OBJ-02": {
      conditionalPutConflictReturnedNull: true,
      headersConditionalPutWorked: true,
      conditionalGetFailedReturnedObjectWithoutBody: true,
    },
    "T-OBJ-03": {
      offsetLengthRangeExact: true,
      suffixRangeExact: true,
      headersRangeExact: true,
      rangeMetadataPresent: true,
      bytesMethodReturnedUint8Array: true,
      allPutBodyTypesAccepted: true,
      nullPutCreatedZeroByteObject: true,
    },
    "T-OBJ-04": {
      delimitedPrefixesPopulated: true,
      startAfterApplied: true,
      bulkDeleteIdempotent: true,
    },
    "T-OBJ-05": {
      unauthenticatedReadBlocked: true,
      crossUidIsolated: true,
    },
    "T-QUE-01": { survivedRecycleAndDelivered: true },
    "T-QUE-02": {
      message128KiBAccepted: true,
      batch100UpTo256KiBAccepted: true,
      atLeastOnceDelivered: true,
    },
    "T-QUE-03": {
      jsonAndTextRoundTripped: true,
      bytesDeliveredAsUint8Array: true,
      delaySecondsHeldAtLeast5s: true,
    },
    "T-QUE-04": {
      unboundSendBlocked: true,
      queueNamesUniqueAndImmutable: true,
      deleteWhileBoundStatus: 409,
    },
    "T-QCN-01": {
      maxBatchSizeRespected: true,
      batchQueueNameMatched: true,
      waitUntilAwaited: true,
    },
    "T-QCN-02": {
      ackedNotRedelivered: true,
      retriedRedeliveredWithAttempt2: true,
    },
    "T-QCN-03": {
      normalReturnImplicitAck: true,
      throwRetriesUnackedMessages: true,
    },
    "T-QCN-04": {
      movedToDlqAfterRetries: true,
      dlqPayloadPreserved: true,
    },
    "T-QCN-05": { stoppedAfterDelete: true, backlogPreserved: true },
    "T-CRN-01": {
      firedWithMatchingCronAndUtcMinute: true,
      noRetryMethodPresent: true,
      domDowUnionApplied: true,
      domDowErrorCode: null,
    },
    "T-CRN-02": { waitUntilWriteCompleted: true },
    "T-CRN-03": { observedUpdatedRevisionAndSecret: true },
    "T-CRN-04": { replayedMissedTicksCount: 0 },
    "T-CRN-05": { postDeleteInvocations: 0, workerHttpStatus: 200 },
    "T-ACT-01": {
      idRoundTripAndGetByNameMatched: true,
      concurrentIncrementResult: 20,
      unattachedClientStubStatus: 503,
    },
    "T-ACT-02": {
      asyncTransactionRolledBack: true,
      syncTransactionRolledBack: true,
      sqlOneThrewOnZeroAndMultiple: true,
      committedStateSurvivedRestart: true,
    },
    "T-ACT-03": {
      alarmFired: true,
      secondAlarmReplacedFirst: true,
      deleteAlarmCanceled: true,
    },
    "T-ACT-04": {
      upgradedViaWebSocketPair: true,
      messageDeliveredAfterEviction: true,
      tagsPreserved: true,
      attachmentRoundTripped: true,
    },
    "T-ACT-05": {
      crossUidIsolated: true,
      exportListedHexActorIdsWithoutPut: true,
      exportDownloadedActorSnapshot: true,
    },
    "T-CNT-01": {
      tagOnlyRejectedStatus: 422,
      tamperedDigestRejected: true,
      registryAuthSecretAbsentFromEnv: true,
    },
    "T-CNT-02": {
      privateOmitsUrlAndBlocksPublic: true,
      privateReachableViaServiceBinding: true,
      publicServesHttps: true,
      exposureMutationRejectedStatus: 422,
    },
    "T-CNT-03": {
      metadataIpv4Blocked: true,
      metadataEcsBlocked: true,
      metadataIpv6Blocked: true,
      hostLoopbackBlocked: true,
      peerContainerBlocked: true,
      egressNoneBlockedPublic: true,
      egressInternetAllowedPublic: true,
      egressAllowlistEnforced: true,
      egressAllowlistErrorCode: null,
    },
    "T-CNT-04": {
      brokenImageErrorCode: "health_check_failed",
      priorHealthyInstancesKeptServing: true,
    },
    "T-CNT-05": {
      ingressClosed: true,
      sigtermReceived: true,
      stoppedWithinGraceWindow: true,
    },
    "T-CNT-06": {
      oomAndEnospcIsolated: true,
      presetReportedInObserved: true,
      unsupportedShapeErrorCode: null,
      ephemeralStateIsolated: true,
      ephemeralErrorCode: null,
    },
  };

  return {
    async discover() {
      return {
        api: "takoform.com/v1",
        baseUrl: "https://mock-host.invalid/v1",
        privateInputs: true,
      };
    },
    async listForms() {
      return supportedForms.map((form) => ({
        form,
        update:
          !form.includes("SQLiteDatabase") &&
          !form.includes("KVNamespace") &&
          !form.includes("ObjectBucket") &&
          !form.includes("ActorNamespace"),
        privateInputs:
          form.includes("/Worker/") || form.includes("/Container/"),
      }));
    },
    async runCase(testCase) {
      const base = defaultObservations[testCase.id];
      const override = overrides[testCase.id];
      return typeof override === "function"
        ? override(structuredClone(base))
        : { ...base, ...(override ?? {}) };
    },
  };
}

export async function runEdgeV2Conformance({
  driver,
  cases = loadEdgeV2Cases(),
  forms,
  caseIds,
  stopOnFailure = false,
  allowPartialHost = false,
}) {
  const discovery = await driver.discover();
  if (discovery?.api !== "takoform.com/v1") {
    throw new Error(
      `unsupported Host API: ${String(discovery?.api ?? "<missing>")}`,
    );
  }
  const advertisedForms = new Set(
    (await driver.listForms()).map((entry) => entry.form),
  );
  const validForms = new Set(cases.map((item) => item.form));
  const validIds = new Set(cases.map((item) => item.id));
  if (forms !== undefined && forms !== null) {
    if (!Array.isArray(forms) || forms.length === 0) {
      throw new Error("forms filter must be a non-empty list");
    }
    for (const form of forms) {
      if (!validForms.has(form)) {
        throw new Error(`unknown form in filter: ${form}`);
      }
    }
  }
  if (caseIds !== undefined && caseIds !== null) {
    if (!Array.isArray(caseIds) || caseIds.length === 0) {
      throw new Error("caseIds filter must be a non-empty list");
    }
    for (const id of caseIds) {
      if (!validIds.has(id)) {
        throw new Error(`unknown case id in filter: ${id}`);
      }
    }
  }
  const formFilter = forms?.length ? new Set(forms) : null;
  const idFilter = caseIds?.length ? new Set(caseIds) : null;
  const selected = cases.filter(
    (item) =>
      (!formFilter || formFilter.has(item.form)) &&
      (!idFilter || idFilter.has(item.id)),
  );
  if (selected.length === 0) {
    throw new Error("no conformance cases matched filter");
  }

  const results = [];
  for (const testCase of selected) {
    if (!advertisedForms.has(testCase.formUrl)) {
      results.push({
        id: testCase.id,
        requirementId: testCase.requirementId,
        form: testCase.form,
        status: "skip",
        errors: [`Host does not advertise ${testCase.formUrl}`],
      });
      continue;
    }
    let outcome;
    try {
      const observation = await driver.runCase(testCase);
      outcome = evaluateOracle(testCase, observation);
    } catch (error) {
      outcome = {
        id: testCase.id,
        requirementId: testCase.requirementId,
        form: testCase.form,
        status: "fail",
        errors: [error instanceof Error ? error.message : String(error)],
      };
    }
    results.push(outcome);
    if (stopOnFailure && outcome.status === "fail") break;
  }

  const passed = results.filter((entry) => entry.status === "pass").length;
  const failed = results.filter((entry) => entry.status === "fail").length;
  const skipped = results.filter((entry) => entry.status === "skip").length;
  const strictNoSkips =
    !allowPartialHost || formFilter !== null || idFilter !== null;
  return {
    kind: "takoform.edge-v2-conformance-report@v1",
    version: "2.0.0",
    ok: failed === 0 && passed > 0 && (!strictNoSkips || skipped === 0),
    total: results.length,
    passed,
    failed,
    skipped,
    results,
  };
}

function requireFlagValue(argv, index, flag) {
  const value = argv[index + 1];
  if (value === undefined || value.length === 0 || value.startsWith("-")) {
    throw new Error(`missing value for ${flag}`);
  }
  return value;
}

function parseCsvFlag(argv, index, flag) {
  const raw = requireFlagValue(argv, index, flag);
  const parts = raw.split(",");
  if (parts.some((part) => part.trim().length === 0)) {
    throw new Error(`empty entry in ${flag}`);
  }
  return parts.map((part) => part.trim());
}

export function parseCliArgs(argv) {
  const options = {
    list: false,
    json: false,
    allowPartialHost: false,
    endpoint: null,
    token: process.env.TAKOFORM_TOKEN ?? null,
    forms: null,
    caseIds: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--list") options.list = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--allow-partial-host") options.allowPartialHost = true;
    else if (arg === "--endpoint") {
      options.endpoint = requireFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === "--token") {
      options.token = requireFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === "--forms") {
      options.forms = parseCsvFlag(argv, i, arg);
      i += 1;
    } else if (arg === "--cases") {
      options.caseIds = parseCsvFlag(argv, i, arg);
      i += 1;
    } else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const opts = parseCliArgs(process.argv.slice(2));
  const cases = loadEdgeV2Cases();
  if (opts.list) {
    if (opts.json) {
      process.stdout.write(
        `${JSON.stringify({ count: cases.length, cases }, null, 2)}\n`,
      );
    } else {
      for (const item of cases) {
        process.stdout.write(
          `${item.id} [${item.requirementId}] (${item.form}) ${item.title}\n`,
        );
      }
      process.stdout.write(`Total: ${cases.length} Edge Forms 2.0.0 oracles\n`);
    }
    process.exit(0);
  }
  if (!opts.endpoint) {
    process.stderr.write(
      "usage: node conformance/edge-v2/runner.mjs --list [--json] | --endpoint <https://host> [--token <bearer>] [--forms ...] [--cases ...] [--allow-partial-host] [--json]\n",
    );
    process.exit(2);
  }
  const driver = createHttpHostDriver({
    endpoint: opts.endpoint,
    token: opts.token,
  });
  const report = await runEdgeV2Conformance({
    driver,
    cases,
    forms: opts.forms,
    caseIds: opts.caseIds,
    allowPartialHost: opts.allowPartialHost,
  });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exit(report.ok ? 0 : 1);
}
