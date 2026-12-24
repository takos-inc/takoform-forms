import { createHash } from "node:crypto";
import { describe, expect, test } from "bun:test";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  edgeV2SidebarItems,
  htmlFileForRoute,
  loadEdgeV2Docs,
  parseEdgeMeterCatalog,
  validateEdgeV2PublicationEntries,
  writeEdgeV2Docs,
  writeEdgeV2PublicationAssets,
} from "./edge-v2-docs.mjs";

describe("authored Host API v2 documentation routes", () => {
  test("production selection excludes every pending authored Form and guide before first publication", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "generated");
    try {
      write(root, formPath("HostAPI", "2.0.0"), formSource());
      write(root, "spec/guides/index.md", guideSource("Draft guide"));
      const result = writeEdgeV2Docs({
        root,
        docsRoot,
        selectedForms: [],
        sourcePreview: false,
      });
      expect(result.entries).toEqual([]);
      expect(result.routes).toEqual([]);
      expect(
        readFileSync(path.join(root, formPath("HostAPI", "2.0.0")), "utf8"),
      ).toContain("日本語の規範本文");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  test("loads Japanese Form and guide sources into stable localized routes", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "generated");
    try {
      write(root, formPath("HostAPI", "2.0.0"), formSource());
      write(root, "spec/guides/index.md", guideSource("Host API v2 guide"));
      write(
        root,
        "spec/guides/client-setup.md",
        guideSource(
          "クライアント設定",
          "手順。draftという語は本文の説明として残せる。",
        ),
      );
      const result = writeEdgeV2Docs({ root, docsRoot });
      expect(result.entries.map(({ route }) => route)).toEqual([
        "/v2/",
        "/v2/client-setup/",
        "/forms/HostAPI/2.0.0/",
      ]);
      expect(result.routes).toEqual([
        "/v2/",
        "/ja/v2/",
        "/v2/client-setup/",
        "/ja/v2/client-setup/",
        "/forms/HostAPI/2.0.0/",
        "/ja/forms/HostAPI/2.0.0/",
      ]);

      const ja = readFileSync(
        path.join(docsRoot, "ja/forms/HostAPI/2.0.0/index.md"),
        "utf8",
      );
      expect(ja).toContain("Form仕様は未公開");
      expect(ja).toContain("日本語の規範本文。");
      expect(ja).toContain("edgeSourceLanguage: ja");
      expect(ja).toContain("edge-source-ja:start");
      const en = readFileSync(
        path.join(docsRoot, "forms/HostAPI/2.0.0/index.md"),
        "utf8",
      );
      expect(en).toContain("authored in Japanese");
      expect(en).toContain("日本語の規範本文。");
      expect(en).not.toContain("This English translation");
      expect(en).not.toMatch(/\bdraft\b/iu);
      expect(loadEdgeV2Docs(root)).toHaveLength(result.entries.length);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects exact collisions with existing v1 routes before writing", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "generated");
    try {
      write(
        root,
        formPath("WorkerVersion", "0.4.0"),
        formSource("WorkerVersion", "0.4.0"),
      );
      expect(() =>
        writeEdgeV2Docs({
          root,
          docsRoot,
          existingRoutes: [
            "/forms/WorkerVersion/0.4.0/",
            "/ja/forms/WorkerVersion/0.4.0/",
          ],
        }),
      ).toThrow("route collision");
      expect(() =>
        readFileSync(path.join(docsRoot, "forms/WorkerVersion/0.4.0/index.md")),
      ).toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("maps the authored home page to root and keeps the guide index at /v2", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "generated");
    try {
      write(
        root,
        "spec/guides/home.md",
        guideSource(
          "Edge Forms",
          "[ガイド](/v2/) [Form](/forms/HostAPI/2.0.0/) [過去資料](/v1/)",
        ),
      );
      write(root, "spec/guides/index.md", guideSource("API v2を使う"));
      const result = writeEdgeV2Docs({
        root,
        docsRoot,
        existingRoutes: ["/", "/ja/"],
      });
      expect(result.routes).toEqual(["/", "/ja/", "/v2/", "/ja/v2/"]);
      expect(readFileSync(path.join(docsRoot, "index.md"), "utf8")).toContain(
        "edgeSourceLanguage: ja",
      );
      expect(
        readFileSync(path.join(docsRoot, "v2/index.md"), "utf8"),
      ).toContain("API v2を使う");
      const jaHome = readFileSync(path.join(docsRoot, "ja/index.md"), "utf8");
      expect(jaHome).toContain("[ガイド](/ja/v2/)");
      expect(jaHome).toContain("[Form](/ja/forms/HostAPI/2.0.0/)");
      expect(jaHome).toContain("[過去資料](/ja/v1/)");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("validates canonical Form metadata and parses authored JSON examples", () => {
    const root = fixtureRoot();
    try {
      write(
        root,
        formPath("HostAPI", "2.0.0"),
        `${formSource()}\n\n\`\`\`json\n{"valid":true}\n\`\`\``,
      );
      write(
        root,
        "spec/guides/broken.md",
        `${guideSource("Broken")}\n\n\`\`\`json\n{broken}\n\`\`\``,
      );
      expect(() => loadEdgeV2Docs(root)).toThrow("invalid JSON example");

      rmSync(path.join(root, "spec/guides/broken.md"));
      write(
        root,
        formPath("WorkerVersion", "0.5.0"),
        formSource("WorkerVersion", "0.5.0").replace(
          "WorkerVersion/0.5.0/",
          "WorkerVersion/0.4.0/",
        ),
      );
      expect(() => loadEdgeV2Docs(root)).toThrow(
        "formUrl must match canonical route",
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("enforces hostApi by Form major version (0.x uses forms.takoform.com/v2; >=1.0.0 uses takoform.com/v1)", () => {
    const validRoot = fixtureRoot();
    try {
      write(
        validRoot,
        formPath("WorkerVersion", "0.4.0"),
        formSource("WorkerVersion", "0.4.0", "forms.takoform.com/v2"),
      );
      write(
        validRoot,
        formPath("WorkerVersion", "1.0.0"),
        formSource("WorkerVersion", "1.0.0", "takoform.com/v1"),
      );
      expect(loadEdgeV2Docs(validRoot)).toHaveLength(2);
    } finally {
      rmSync(validRoot, { recursive: true, force: true });
    }

    const legacyMismatch = fixtureRoot();
    try {
      write(
        legacyMismatch,
        formPath("WorkerVersion", "0.4.0"),
        formSource("WorkerVersion", "0.4.0", "takoform.com/v1"),
      );
      expect(() => loadEdgeV2Docs(legacyMismatch)).toThrow(
        "Form hostApi must be forms.takoform.com/v2",
      );
    } finally {
      rmSync(legacyMismatch, { recursive: true, force: true });
    }

    const v1Mismatch = fixtureRoot();
    try {
      write(
        v1Mismatch,
        formPath("WorkerVersion", "1.0.0"),
        formSource("WorkerVersion", "1.0.0", "forms.takoform.com/v2"),
      );
      expect(() => loadEdgeV2Docs(v1Mismatch)).toThrow(
        "Form hostApi must be takoform.com/v1",
      );
    } finally {
      rmSync(v1Mismatch, { recursive: true, force: true });
    }
  });

  test("allows empty fixture roots and ignores non-Markdown assets", () => {
    const root = fixtureRoot();
    try {
      expect(loadEdgeV2Docs(root)).toEqual([]);
      write(root, "spec/guides/alpha.md", guideSource("A"));
      write(root, "spec/guides/assets/diagram.svg", "<svg/>");
      expect(loadEdgeV2Docs(root)).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("loads, previews, localizes, and publishes versioned Meter specifications alongside Forms", () => {
    const root = fixtureRoot();
    const previewDocs = path.join(root, "preview");
    const publishedDocs = path.join(root, "published");
    const publishedAssets = path.join(root, "assets");
    try {
      const formBody = formSource("ModuleWorker", "1.0.0", "takoform.com/v1");
      const meterBody = meterSource("1.0.0");
      write(root, formPath("ModuleWorker", "1.0.0"), formBody);
      write(root, meterPath("1.0.0"), meterBody);
      write(
        root,
        "spec/guides/index.md",
        guideSource("Guides", "[Meters](/meters/1.0.0/)"),
      );

      const loaded = loadEdgeV2Docs(root);
      expect(loaded.map(({ kind, route }) => ({ kind, route }))).toEqual([
        { kind: "guide", route: "/v2/" },
        { kind: "form", route: "/forms/ModuleWorker/1.0.0/" },
        { kind: "meter", route: "/meters/1.0.0/" },
      ]);

      const preview = writeEdgeV2Docs({
        root,
        docsRoot: previewDocs,
        sourcePreview: true,
      });
      expect(preview.routes).toContain("/meters/1.0.0/");
      expect(preview.routes).toContain("/ja/meters/1.0.0/");
      const enPreview = readFileSync(
        path.join(previewDocs, "meters/1.0.0/index.md"),
        "utf8",
      );
      expect(enPreview).toContain("Meter specification not formally published");
      expect(enPreview).not.toMatch(/\bdraft\b/iu);
      const jaPreview = readFileSync(
        path.join(previewDocs, "ja/meters/1.0.0/index.md"),
        "utf8",
      );
      expect(jaPreview).toContain("Meter仕様は未公開");
      const jaGuide = readFileSync(
        path.join(previewDocs, "ja/v2/index.md"),
        "utf8",
      );
      expect(jaGuide).toContain("[Meters](/ja/meters/1.0.0/)");

      const formEntry = {
        url: "https://edge.forms.takoform.com/forms/ModuleWorker/1.0.0/",
        path: formPath("ModuleWorker", "1.0.0"),
        sha256: `sha256:${createHash("sha256").update(formBody).digest("hex")}`,
      };
      const meterEntry = {
        url: "https://edge.forms.takoform.com/meters/1.0.0/",
        path: meterPath("1.0.0"),
        sha256: `sha256:${createHash("sha256").update(meterBody).digest("hex")}`,
      };

      expect(() =>
        writeEdgeV2Docs({
          root,
          docsRoot: path.join(root, "blocked"),
          selectedForms: [formEntry],
          sourcePreview: false,
        }),
      ).toThrow("published document links to an unpublished Meter");

      const published = writeEdgeV2Docs({
        root,
        docsRoot: publishedDocs,
        selectedForms: [formEntry, meterEntry],
        sourcePreview: false,
      });
      expect(published.routes).toContain("/meters/1.0.0/");
      expect(published.routes).toContain("/ja/meters/1.0.0/");
      const enPublished = readFileSync(
        path.join(publishedDocs, "meters/1.0.0/index.md"),
        "utf8",
      );
      expect(enPublished).toContain("Version-fixed Meter specification");
      expect(enPublished).toContain('href="/meters/1.0.0/source.md"');
      const jaPublished = readFileSync(
        path.join(publishedDocs, "ja/meters/1.0.0/index.md"),
        "utf8",
      );
      expect(jaPublished).toContain("版が固定されたMeter仕様");
      expect(jaPublished).toContain('href="/meters/1.0.0/source.md"');

      writeEdgeV2PublicationAssets({
        root,
        outputDirectory: publishedAssets,
        entries: [formEntry, meterEntry],
      });
      expect(
        readFileSync(
          path.join(publishedAssets, "meters/1.0.0/source.md"),
          "utf8",
        ),
      ).toBe(meterBody);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("validates Meter routes, hostApi, and publication inventory identities", () => {
    const badVersion = fixtureRoot();
    try {
      write(badVersion, "spec/meters/v1/index.md", meterSource("1.0.0"));
      expect(() => loadEdgeV2Docs(badVersion)).toThrow(
        "invalid authored v2 Meter route identity",
      );
    } finally {
      rmSync(badVersion, { recursive: true, force: true });
    }

    const badHostApi = fixtureRoot();
    try {
      write(
        badHostApi,
        meterPath("1.0.0"),
        meterSource("1.0.0", "forms.takoform.com/v2"),
      );
      expect(() => loadEdgeV2Docs(badHostApi)).toThrow(
        "Meter hostApi must be takoform.com/v1",
      );
    } finally {
      rmSync(badHostApi, { recursive: true, force: true });
    }

    const validMeter = {
      url: "https://edge.forms.takoform.com/meters/1.0.0/",
      path: "spec/meters/1.0.0/index.md",
      sha256: `sha256:${"a".repeat(64)}`,
    };
    expect(validateEdgeV2PublicationEntries([validMeter])).toEqual([
      validMeter,
    ]);
    expect(() =>
      validateEdgeV2PublicationEntries([
        { ...validMeter, path: "spec/meters/2.0.0/index.md" },
      ]),
    ).toThrow("invalid or duplicate Edge Form publication identity");
  });

  test("generates individual canonical Meter pages and trailing-slash aliases from catalog entries", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "published");
    try {
      const catalog = `---
title: Edge Meters 1.0.0
description: Meterの説明
hostApi: takoform.com/v1
---

# Edge Meters 1.0.0

## 2. 共通の集約区間と境界分割規則 {#aggregation}

1. **非負整数数量:** 10進非負整数。

## 3. Edge Meter \`ExactUrl\` 一覧（1.0.0） {#meters}

### 3.1 永続ストレージ（\`EdgeKVNamespace\`）

| 正規 Meter \`ExactUrl\` | 計測単位 | 計測定義 |
| --- | --- | --- |
| \`https://edge.forms.takoform.com/meters/kv-reads/1.0.0\` | キー読取件数（\`read\`） | \`get\` 呼出し件数。 |
| \`https://edge.forms.takoform.com/meters/kv-writes/1.0.0\` | キー書込件数（\`write\`） | \`put\` 呼出し件数。 |

## 4. バージョン固定と非保証 {#compatibility}

各 Meter はバージョン固定である。
`;
      write(root, meterPath("1.0.0"), catalog);
      const entry = {
        url: "https://edge.forms.takoform.com/meters/1.0.0/",
        path: meterPath("1.0.0"),
        sha256: `sha256:${createHash("sha256").update(catalog).digest("hex")}`,
      };
      const result = writeEdgeV2Docs({
        root,
        docsRoot,
        selectedForms: [entry],
        sourcePreview: false,
      });
      expect(result.routes).toEqual([
        "/meters/1.0.0/",
        "/ja/meters/1.0.0/",
        "/meters/kv-reads/1.0.0",
        "/ja/meters/kv-reads/1.0.0",
        "/meters/kv-writes/1.0.0",
        "/ja/meters/kv-writes/1.0.0",
      ]);
      expect(result.meterAliases).toEqual([
        {
          route: "/meters/kv-reads/1.0.0",
          aliasRoute: "/meters/kv-reads/1.0.0/",
          sourceHtml: "meters/kv-reads/1.0.0.html",
          aliasHtml: "meters/kv-reads/1.0.0/index.html",
        },
        {
          route: "/ja/meters/kv-reads/1.0.0",
          aliasRoute: "/ja/meters/kv-reads/1.0.0/",
          sourceHtml: "ja/meters/kv-reads/1.0.0.html",
          aliasHtml: "ja/meters/kv-reads/1.0.0/index.html",
        },
        {
          route: "/meters/kv-writes/1.0.0",
          aliasRoute: "/meters/kv-writes/1.0.0/",
          sourceHtml: "meters/kv-writes/1.0.0.html",
          aliasHtml: "meters/kv-writes/1.0.0/index.html",
        },
        {
          route: "/ja/meters/kv-writes/1.0.0",
          aliasRoute: "/ja/meters/kv-writes/1.0.0/",
          sourceHtml: "ja/meters/kv-writes/1.0.0.html",
          aliasHtml: "ja/meters/kv-writes/1.0.0/index.html",
        },
      ]);
      expect(htmlFileForRoute("/")).toBe("index.html");
      expect(htmlFileForRoute("/meters/1.0.0/")).toBe(
        "meters/1.0.0/index.html",
      );
      expect(htmlFileForRoute("/meters/kv-reads/1.0.0")).toBe(
        "meters/kv-reads/1.0.0.html",
      );
      expect(edgeV2SidebarItems(result.entries, "en")).toEqual([
        { text: "Edge Meters 1.0.0", link: "/meters/1.0.0/" },
        { text: "kv-reads 1.0.0", link: "/meters/kv-reads/1.0.0" },
        { text: "kv-writes 1.0.0", link: "/meters/kv-writes/1.0.0" },
      ]);
      expect(edgeV2SidebarItems(result.entries, "ja")).toEqual([
        { text: "Edge Meters 1.0.0", link: "/ja/meters/1.0.0/" },
        { text: "kv-reads 1.0.0", link: "/ja/meters/kv-reads/1.0.0" },
        { text: "kv-writes 1.0.0", link: "/ja/meters/kv-writes/1.0.0" },
      ]);

      const enCatalog = readFileSync(
        path.join(docsRoot, "meters/1.0.0/index.md"),
        "utf8",
      );
      expect(enCatalog).toContain(
        "[`https://edge.forms.takoform.com/meters/kv-reads/1.0.0`](/meters/kv-reads/1.0.0)",
      );
      const jaCatalog = readFileSync(
        path.join(docsRoot, "ja/meters/1.0.0/index.md"),
        "utf8",
      );
      expect(jaCatalog).toContain(
        "[`https://edge.forms.takoform.com/meters/kv-reads/1.0.0`](/ja/meters/kv-reads/1.0.0)",
      );

      const enMeter = readFileSync(
        path.join(docsRoot, "meters/kv-reads/1.0.0.md"),
        "utf8",
      );
      expect(enMeter).toContain(
        "`https://edge.forms.takoform.com/meters/kv-reads/1.0.0`",
      );
      expect(enMeter).toContain("キー読取件数（`read`）");
      expect(enMeter).toContain("`get` 呼出し件数。");
      expect(enMeter).toContain("10進非負整数。");
      expect(enMeter).toContain("[Edge Meters 1.0.0](/meters/1.0.0/)");
      expect(enMeter).toContain('href="/meters/1.0.0/source.md"');

      const jaMeter = readFileSync(
        path.join(docsRoot, "ja/meters/kv-reads/1.0.0.md"),
        "utf8",
      );
      expect(jaMeter).toContain("[Edge Meters 1.0.0](/ja/meters/1.0.0/)");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("rejects malformed, mismatched-version, and duplicate Meter ExactUrls and parses all 23 repository meters", () => {
    const base = `---\ntitle: Edge Meters 1.0.0\ndescription: Meterの説明\nhostApi: takoform.com/v1\n---\n\n# Edge Meters 1.0.0\n\n`;
    expect(() =>
      parseEdgeMeterCatalog(
        `${base}| \`https://edge.forms.takoform.com/meters/kv-reads/1.0.0/\` | read | trailing slash |\n`,
        { route: "/meters/1.0.0/", file: "spec/meters/1.0.0/index.md" },
      ),
    ).toThrow("invalid Meter ExactUrl");
    expect(() =>
      parseEdgeMeterCatalog(
        `${base}| \`https://edge.forms.takoform.com/meters/kv-reads/2.0.0\` | read | wrong version |\n`,
        { route: "/meters/1.0.0/", file: "spec/meters/1.0.0/index.md" },
      ),
    ).toThrow("does not match catalog 1.0.0");
    expect(() =>
      parseEdgeMeterCatalog(
        `${base}| \`https://edge.forms.takoform.com/meters/kv-reads/1.0.0\` | read | first |\n| \`https://edge.forms.takoform.com/meters/kv-reads/1.0.0\` | read | second |\n`,
        { route: "/meters/1.0.0/", file: "spec/meters/1.0.0/index.md" },
      ),
    ).toThrow("duplicate Meter slug");

    const repoDocs = loadEdgeV2Docs(path.resolve("."));
    const repoMeters = repoDocs.find(
      (entry) => entry.route === "/meters/1.0.0/",
    )?.meters;
    expect(repoMeters).toHaveLength(23);
    for (const meter of repoMeters) {
      expect(meter.exactUrl).toBe(
        `https://edge.forms.takoform.com/meters/${meter.slug}/1.0.0`,
      );
      expect(meter.exactUrl.endsWith("/")).toBe(false);
      expect(meter.aggregationBody).toMatch(/60[- ]second/i);
    }

    const repoMetersV2 = repoDocs.find(
      (entry) => entry.route === "/meters/2.0.0/",
    )?.meters;
    expect(repoMetersV2).toHaveLength(9);
    expect(repoMetersV2.map((m) => m.slug)).toEqual([
      "edge-requests",
      "compute-cpu-ms",
      "container-milli-vcpu-seconds",
      "container-memory-mib-seconds",
      "actor-active-mib-seconds",
      "storage-byte-seconds",
      "storage-reads",
      "storage-writes",
      "egress-bytes",
    ]);
    for (const meter of repoMetersV2) {
      expect(meter.exactUrl).toBe(
        `https://edge.forms.takoform.com/meters/${meter.slug}/2.0.0`,
      );
      expect(meter.exactUrl.endsWith("/")).toBe(false);
      expect(meter.aggregationBody).toContain("1-hour UTC buckets");
    }
  });

  test("renders canonical English 1.0.0 Forms and Meters without Japanese source notices", () => {
    const root = fixtureRoot();
    const docsRoot = path.join(root, "published");
    try {
      const formBody = `---\ntitle: SampleForm 1.0.0\ndescription: Canonical English Form specification.\nformUrl: https://edge.forms.takoform.com/forms/SampleForm/1.0.0/\nhostApi: takoform.com/v1\n---\n\n# SampleForm 1.0.0\n\nNormative English specification.\n`;
      const meterBody = `---\ntitle: Edge Meters 1.0.0\ndescription: Canonical English Edge Meters catalog.\nhostApi: takoform.com/v1\n---\n\n# Edge Meters 1.0.0\n\n## Aggregation {#aggregation}\n\nUTC-aligned 60-second intervals.\n\n## Meters {#meters}\n\n### Storage\n\n| Meter ExactUrl | Unit | Definition |\n| --- | --- | --- |\n| \`https://edge.forms.takoform.com/meters/kv-reads/1.0.0\` | \`read\` | Count of KV get calls. |\n\n## Compatibility {#compatibility}\n\nMeters are version-fixed.\n`;
      write(root, formPath("SampleForm", "1.0.0"), formBody);
      write(root, meterPath("1.0.0"), meterBody);
      const selectedForms = [
        {
          url: "https://edge.forms.takoform.com/forms/SampleForm/1.0.0/",
          path: formPath("SampleForm", "1.0.0"),
          sha256: `sha256:${createHash("sha256").update(formBody).digest("hex")}`,
        },
        {
          url: "https://edge.forms.takoform.com/meters/1.0.0/",
          path: meterPath("1.0.0"),
          sha256: `sha256:${createHash("sha256").update(meterBody).digest("hex")}`,
        },
      ];
      writeEdgeV2Docs({
        root,
        docsRoot,
        selectedForms,
        sourcePreview: false,
      });
      const enForm = readFileSync(
        path.join(docsRoot, "forms/SampleForm/1.0.0/index.md"),
        "utf8",
      );
      expect(enForm).not.toContain("Version-fixed Form specification");
      expect(enForm).not.toContain("Raw Markdown source");
      expect(enForm).not.toContain("Japanese source");
      expect(enForm).not.toContain("edgeSourceLanguage: ja");
      const enMeterCatalog = readFileSync(
        path.join(docsRoot, "meters/1.0.0/index.md"),
        "utf8",
      );
      expect(enMeterCatalog).not.toContain("Version-fixed Meter specification");
      expect(enMeterCatalog).not.toContain("Raw Markdown source");
      const enMeter = readFileSync(
        path.join(docsRoot, "meters/kv-reads/1.0.0.md"),
        "utf8",
      );
      expect(enMeter).toContain("Canonical `ExactUrl`");
      expect(enMeter).toContain("## Definition {#definition}");
      expect(enMeter).not.toContain("Version-fixed Meter specification");
      expect(enMeter).not.toContain("Raw Markdown source");
      expect(enMeter).not.toContain("計測定義");
      expect(enMeter).not.toContain("Japanese source");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

function fixtureRoot() {
  return mkdtempSync(path.join(tmpdir(), "edge-v2-docs-"));
}

function formPath(kind, version) {
  return `spec/forms/${kind}/${version}/index.md`;
}

function meterPath(version) {
  return `spec/meters/${version}/index.md`;
}

function defaultHostApi(version) {
  return version.startsWith("0.") ? "forms.takoform.com/v2" : "takoform.com/v1";
}

function formSource(
  kind = "HostAPI",
  version = "2.0.0",
  hostApi = defaultHostApi(version),
) {
  return `---\ntitle: ${kind} ${version}\ndescription: Formの説明\nformUrl: https://edge.forms.takoform.com/forms/${kind}/${version}/\nhostApi: ${hostApi}\n---\n\n# ${kind} ${version}\n\n日本語の規範本文。`;
}

function meterSource(version = "1.0.0", hostApi = "takoform.com/v1") {
  return `---\ntitle: Edge Meters ${version}\ndescription: Meterの説明\nhostApi: ${hostApi}\n---\n\n# Edge Meters ${version}\n\n日本語のMeter規範本文。`;
}

function guideSource(title, body = "接続方法を説明する。") {
  return `---\ntitle: ${title}\ndescription: Guideの説明\n---\n\n# ${title}\n\n${body}`;
}

function write(root, relative, value) {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, value);
}
