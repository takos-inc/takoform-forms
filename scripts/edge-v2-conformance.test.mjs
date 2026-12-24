import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EDGE_V2_FORMS,
  createHttpHostDriver,
  createReferenceMockDriver,
  evaluateOracle,
  loadEdgeV2Cases,
  parseCliArgs,
  runEdgeV2Conformance,
} from "../conformance/edge-v2/runner.mjs";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const NEGATIVE_MUTATIONS = {
  "T-WRK-01": { priorRevisionStatus: 500 },
  "T-WRK-02": { postStatus: 404 },
  "T-WRK-03": { autoTrailingSlashCleanRouteStatus: 404 },
  "T-WRK-04": { assetsOmittedLeavesEnvAssetsUndefined: false },
  "T-WRK-05": { nodejsCompatImportWorked: false },
  "T-WRK-06": { postDeleteStatus: 200 },
  "T-DOM-01": { phase: "pending" },
  "T-DOM-02": { ready: false },
  "T-DOM-03": { conflictErrorCode: "invalid-spec" },
  "T-DOM-04": { plainHttpRedirectOrRefused: false },
  "T-DOM-05": { targetStillReachableAfterDelete: false },
  "T-SQL-01": { sqliteVersion: "3.44.0" },
  "T-SQL-02": { triggerSideEffectRolledBack: false },
  "T-SQL-03": { invalidParamsRejected: false },
  "T-SQL-04": { selectMetaChanges: 1 },
  "T-SQL-05": { attachRejected: false },
  "T-MIG-01": { baseline100StatementsApplied: false },
  "T-MIG-02": { sqlExecutedCount: 1 },
  "T-MIG-03": { failedLedgerRowAbsent: false },
  "T-MIG-04": {
    nonTransactionalSucceeded: false,
    errorCode: "unsupported_non_transactional_migration",
    fileNotExecuted: false,
    substitutedDeferForeignKeys: true,
  },
  "T-MIG-05": { userTablesPreservedAfterDelete: false },
  "T-KVN-01": { invalidKeysRejected: false },
  "T-KVN-02": { getWithMetadataHasCacheStatus: false },
  "T-KVN-03": { sub60TtlRejected: false },
  "T-KVN-04": { noDuplicates: false },
  "T-KVN-05": { crossUidIsolated: false },
  "T-OBJ-01": { writeHttpMetadataPopulatedHeaders: false },
  "T-OBJ-02": { conditionalGetFailedReturnedObjectWithoutBody: false },
  "T-OBJ-03": { suffixRangeExact: false },
  "T-OBJ-04": { startAfterApplied: false },
  "T-OBJ-05": { unauthenticatedReadBlocked: false },
  "T-QUE-01": { survivedRecycleAndDelivered: false },
  "T-QUE-02": { batch100UpTo256KiBAccepted: false },
  "T-QUE-03": { bytesDeliveredAsUint8Array: false },
  "T-QUE-04": { queueNamesUniqueAndImmutable: false },
  "T-QCN-01": { batchQueueNameMatched: false },
  "T-QCN-02": { retriedRedeliveredWithAttempt2: false },
  "T-QCN-03": { throwRetriesUnackedMessages: false },
  "T-QCN-04": { dlqPayloadPreserved: false },
  "T-QCN-05": { backlogPreserved: false },
  "T-CRN-01": { domDowUnionApplied: false, domDowErrorCode: null },
  "T-CRN-02": { waitUntilWriteCompleted: false },
  "T-CRN-03": { observedUpdatedRevisionAndSecret: false },
  "T-CRN-04": { replayedMissedTicksCount: 3 },
  "T-CRN-05": { postDeleteInvocations: 1 },
  "T-ACT-01": { unattachedClientStubStatus: 500 },
  "T-ACT-02": { asyncTransactionRolledBack: false },
  "T-ACT-03": { secondAlarmReplacedFirst: false },
  "T-ACT-04": { attachmentRoundTripped: false },
  "T-ACT-05": { exportListedHexActorIdsWithoutPut: false },
  "T-CNT-01": { registryAuthSecretAbsentFromEnv: false },
  "T-CNT-02": { exposureMutationRejectedStatus: 200 },
  "T-CNT-03": { metadataIpv4Blocked: false },
  "T-CNT-04": { priorHealthyInstancesKeptServing: false },
  "T-CNT-05": { stoppedWithinGraceWindow: false },
  "T-CNT-06": { ephemeralStateIsolated: false, ephemeralErrorCode: null },
};

describe("Edge Forms 2.0.0 56-oracle black-box conformance suite", () => {
  test("cases.json matches all 56 numbered MUST requirements in spec/forms/*/2.0.0/index.md 1-to-1", () => {
    const cases = loadEdgeV2Cases();
    expect(cases).toHaveLength(56);

    const specRequirements = [];
    for (const form of EDGE_V2_FORMS) {
      const text = readFileSync(
        path.join(REPO_ROOT, "spec/forms", form, "2.0.0/index.md"),
        "utf8",
      );
      for (const match of text.matchAll(/^\d+\.\s+`\[([A-Z]{3}-\d+)\]`/gmu)) {
        specRequirements.push({ form, requirementId: match[1] });
      }
    }
    expect(specRequirements).toHaveLength(56);
    expect(
      cases.map(({ form, requirementId }) => `${form}:${requirementId}`),
    ).toEqual(
      specRequirements.map(
        ({ form, requirementId }) => `${form}:${requirementId}`,
      ),
    );
  });

  test("all 56 oracles PASS on a conforming reference Host driver", async () => {
    const report = await runEdgeV2Conformance({
      driver: createReferenceMockDriver(),
    });
    expect(report.kind).toBe("takoform.edge-v2-conformance-report@v1");
    expect(report.ok).toBe(true);
    expect(report.total).toBe(56);
    expect(report.passed).toBe(56);
    expect(report.failed).toBe(0);
    expect(report.skipped).toBe(0);
  });

  test("every single one of the 56 oracles FAILS when its normative invariant is violated", async () => {
    const cases = loadEdgeV2Cases();
    expect(Object.keys(NEGATIVE_MUTATIONS).sort()).toEqual(
      cases.map((item) => item.id).sort(),
    );

    const report = await runEdgeV2Conformance({
      driver: createReferenceMockDriver({ overrides: NEGATIVE_MUTATIONS }),
    });
    expect(report.ok).toBe(false);
    expect(report.passed).toBe(0);
    expect(report.failed).toBe(56);
    for (const entry of report.results) {
      expect(entry.status).toBe("fail");
      expect(entry.errors.length).toBeGreaterThan(0);
    }
  });

  test("optional capability fail-closed alternatives pass only on exact error code", async () => {
    const cases = new Map(loadEdgeV2Cases().map((item) => [item.id, item]));
    const failClosedDriver = createReferenceMockDriver({
      overrides: {
        "T-MIG-04": {
          nonTransactionalSucceeded: false,
          errorCode: "unsupported_non_transactional_migration",
          fileNotExecuted: true,
          substitutedDeferForeignKeys: false,
        },
        "T-CRN-01": {
          domDowUnionApplied: false,
          domDowErrorCode: "unsupported_cron_schedule",
        },
        "T-CNT-03": {
          egressAllowlistEnforced: false,
          egressAllowlistErrorCode: "unsupported_egress_mode",
        },
        "T-CNT-06": {
          presetReportedInObserved: false,
          unsupportedShapeErrorCode: "unsupported_instance_shape",
          ephemeralStateIsolated: false,
          ephemeralErrorCode: "unsupported_ephemeral_instance",
        },
      },
    });
    const report = await runEdgeV2Conformance({
      driver: failClosedDriver,
      caseIds: ["T-MIG-04", "T-CRN-01", "T-CNT-03", "T-CNT-06"],
    });
    expect(report.ok).toBe(true);
    expect(report.passed).toBe(4);

    // Silent defer_foreign_keys substitution on T-MIG-04 MUST fail on BOTH branches.
    const badMig4FailClosed = evaluateOracle(cases.get("T-MIG-04"), {
      nonTransactionalSucceeded: false,
      errorCode: "unsupported_non_transactional_migration",
      fileNotExecuted: true,
      substitutedDeferForeignKeys: true,
    });
    expect(badMig4FailClosed.status).toBe("fail");

    const badMig4SneakySuccess = evaluateOracle(cases.get("T-MIG-04"), {
      nonTransactionalSucceeded: true,
      errorCode: null,
      fileNotExecuted: false,
      substitutedDeferForeignKeys: true,
    });
    expect(badMig4SneakySuccess.status).toBe("fail");
  });

  test("listForms() paginates across nextCursor and rejects cyclic or runaway cursors", async () => {
    const pages = {
      "https://host.example/.well-known/takoform": {
        api: "takoform.com/v1",
        baseUrl: "https://host.example/v1",
      },
      "https://host.example/v1/forms": {
        items: [
          { form: "https://edge.forms.takoform.com/forms/Worker/2.0.0/" },
        ],
        nextCursor: "page-2",
      },
      "https://host.example/v1/forms?cursor=page-2": {
        items: [
          { form: "https://edge.forms.takoform.com/forms/Container/2.0.0/" },
        ],
        nextCursor: null,
      },
    };
    const driver = createHttpHostDriver({
      endpoint: "https://host.example",
      fetchImpl: async (url) => {
        const body = pages[String(url)];
        return body
          ? Response.json(body)
          : new Response("not found", { status: 404 });
      },
    });
    const forms = await driver.listForms();
    expect(forms.map((f) => f.form)).toEqual([
      "https://edge.forms.takoform.com/forms/Worker/2.0.0/",
      "https://edge.forms.takoform.com/forms/Container/2.0.0/",
    ]);

    const cyclicDriver = createHttpHostDriver({
      endpoint: "https://host.example",
      fetchImpl: async (url) => {
        if (String(url).endsWith("/.well-known/takoform")) {
          return Response.json({
            api: "takoform.com/v1",
            baseUrl: "https://host.example/v1",
          });
        }
        return Response.json({ items: [], nextCursor: "loop-token" });
      },
    });
    await expect(cyclicDriver.listForms()).rejects.toThrow("cyclic nextCursor");
  });

  test("fails closed when selected or requested forms/cases are skipped and supports allowPartialHost", async () => {
    const workerOnlyDriver = createReferenceMockDriver({
      supportedForms: ["https://edge.forms.takoform.com/forms/Worker/2.0.0/"],
    });

    // Default (strict): partial host advertising only 1 of 11 forms MUST NOT pass ok: true.
    const defaultReport = await runEdgeV2Conformance({
      driver: workerOnlyDriver,
    });
    expect(defaultReport.passed).toBe(6);
    expect(defaultReport.skipped).toBe(50);
    expect(defaultReport.ok).toBe(false);

    // Explicit allowPartialHost without filter allows partial host verification.
    const partialReport = await runEdgeV2Conformance({
      driver: workerOnlyDriver,
      allowPartialHost: true,
    });
    expect(partialReport.passed).toBe(6);
    expect(partialReport.skipped).toBe(50);
    expect(partialReport.ok).toBe(true);

    // Explicitly requested --forms Worker,Container MUST fail closed even with allowPartialHost: true!
    const requestedMissing = await runEdgeV2Conformance({
      driver: workerOnlyDriver,
      forms: ["Worker", "Container"],
      allowPartialHost: true,
    });
    expect(requestedMissing.passed).toBe(6);
    expect(requestedMissing.skipped).toBe(6);
    expect(requestedMissing.ok).toBe(false);

    // Unknown form in filter throws synchronously.
    await expect(
      runEdgeV2Conformance({
        driver: workerOnlyDriver,
        forms: ["Worker", "BogusForm"],
      }),
    ).rejects.toThrow("unknown form in filter");
  });

  test("parseCliArgs rejects missing, flag-like, or empty filter values", () => {
    expect(() => parseCliArgs(["--endpoint", "--json"])).toThrow(
      "missing value for --endpoint",
    );
    expect(() => parseCliArgs(["--endpoint"])).toThrow(
      "missing value for --endpoint",
    );
    expect(() => parseCliArgs(["--token", "--list"])).toThrow(
      "missing value for --token",
    );
    expect(() => parseCliArgs(["--forms", ""])).toThrow(
      "missing value for --forms",
    );
    expect(() => parseCliArgs(["--forms", "Worker,"])).toThrow(
      "empty entry in --forms",
    );
    expect(() => parseCliArgs(["--cases", ""])).toThrow(
      "missing value for --cases",
    );
    expect(
      parseCliArgs([
        "--endpoint",
        "https://host.example",
        "--forms",
        "Worker,Container",
        "--allow-partial-host",
        "--json",
      ]),
    ).toMatchObject({
      endpoint: "https://host.example",
      forms: ["Worker", "Container"],
      allowPartialHost: true,
      json: true,
    });
  });

  test("HTTP driver exercises Takoform v1 Discovery, Forms, CRUD headers, 422 errors, and Exit Grace export", async () => {
    const seen = [];
    const mockFetch = async (url, init = {}) => {
      const target = String(url);
      const method = init.method ?? "GET";
      const headers = new Headers(init.headers ?? {});
      seen.push({
        method,
        url: target,
        auth: headers.get("authorization"),
        idem: headers.get("idempotency-key"),
        gen: headers.get("expected-generation"),
      });
      if (target === "https://host.example/.well-known/takoform") {
        return Response.json({
          api: "takoform.com/v1",
          baseUrl: "https://host.example/v1",
          privateInputs: true,
        });
      }
      if (target === "https://host.example/v1/forms") {
        return Response.json({
          items: [
            {
              form: "https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/",
              update: false,
              privateInputs: false,
            },
          ],
        });
      }
      if (target === "https://host.example/v1/resources" && method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}"));
        if (body.spec?.badRef) {
          return new Response(
            JSON.stringify({
              type: "https://takoform.com/v1/problems/reference-not-found",
              title: "Reference not found",
              status: 422,
            }),
            {
              status: 422,
              headers: { "content-type": "application/problem+json" },
            },
          );
        }
        return Response.json(
          { uid: "res_sql_1", generation: 1, phase: "idle" },
          { status: 201 },
        );
      }
      if (
        target === "https://host.example/v1/resources/res_sql_1?refresh=true"
      ) {
        return Response.json({
          uid: "res_sql_1",
          generation: 1,
          observed: { exists: true, sqliteVersion: "3.46.1" },
        });
      }
      if (target === "https://host.example/v1/ext/edge-v2/export/res_sql_1") {
        return new Response("SQLite format 3\0", {
          status: 200,
          headers: { "content-type": "application/vnd.sqlite3" },
        });
      }
      if (
        target === "https://host.example/v1/resources/res_sql_1" &&
        method === "DELETE"
      ) {
        return Response.json({ operationId: "op_del_1" }, { status: 202 });
      }
      return new Response("not found", { status: 404 });
    };

    const driver = createHttpHostDriver({
      endpoint: "https://host.example",
      token: "test-token",
      fetchImpl: mockFetch,
    });
    expect((await driver.discover()).api).toBe("takoform.com/v1");
    expect(await driver.listForms()).toHaveLength(1);
    const badRef = await driver.createResource({
      form: "https://edge.forms.takoform.com/forms/SQLiteMigration/2.0.0/",
      name: "mig",
      spec: { badRef: true },
    });
    expect(badRef.status).toBe(422);
    const created = await driver.createResource({
      form: "https://edge.forms.takoform.com/forms/SQLiteDatabase/2.0.0/",
      name: "app-db",
      spec: {},
    });
    expect(created.status).toBe(201);
    const refreshed = await driver.getResource("res_sql_1", { refresh: true });
    expect(refreshed.body.observed.exists).toBe(true);
    const exported = await driver.exportResource("res_sql_1");
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-type")).toBe(
      "application/vnd.sqlite3",
    );
    const deleted = await driver.deleteResource("res_sql_1", 1);
    expect(deleted.status).toBe(202);
    const deleteReq = seen.find((entry) => entry.method === "DELETE");
    expect(deleteReq.gen).toBe("1");
    expect(deleteReq.idem).toBeTruthy();
    expect(deleteReq.auth).toBe("Bearer test-token");
  });

  test("CLI --list --json outputs all 56 cases cleanly", () => {
    const result = spawnSync(
      process.execPath,
      ["conformance/edge-v2/runner.mjs", "--list", "--json"],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    const payload = JSON.parse(result.stdout);
    expect(payload.count).toBe(56);
    expect(payload.cases).toHaveLength(56);
  });
});
