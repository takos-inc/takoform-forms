import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export const EDGE_V2_PUBLICATION_ASSET = "_edge-forms-publication.json";
const formRoute = /^\/forms\/([A-Za-z][A-Za-z0-9]*)\/(\d+\.\d+\.\d+)\/$/u;
const meterRoute = /^\/meters\/(\d+\.\d+\.\d+)\/$/u;
const meterExactUrl =
  /^`(https:\/\/edge\.forms\.takoform\.com\/meters\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(\d+\.\d+\.\d+))`$/u;
const digest = /^sha256:[a-f0-9]{64}$/u;

export function htmlFileForRoute(route) {
  if (route === "/") return "index.html";
  return route.endsWith("/")
    ? `${route.slice(1)}index.html`
    : `${route.slice(1)}.html`;
}

const FORM_PUBLICATION_NOTICE = `::: warning Form specification not formally published
This authored Form specification is not a formally published Form release. Host and provider support are separate and are not implied here.
:::`;
const FORM_PUBLICATION_NOTICE_JA = `::: warning Form仕様は未公開
このForm仕様は正式に公開されたFormリリースではありません。Host・providerの対応は別であり、この文書では断定しません。
:::`;
const FORM_PUBLISHED_NOTICE_EN = `::: info Version-fixed Form specification
Canonical English specification · <a href="__SOURCE_URL__">Raw Markdown source</a>.
:::`;
const FORM_PUBLISHED_NOTICE_JA_SOURCE = `::: info Version-fixed Form specification
This version-fixed URL serves the Japanese normative source. <a href="__SOURCE_URL__">Read the exact source</a>. Publication does not imply Host or provider support.
:::`;
const FORM_PUBLISHED_NOTICE_JA = `::: info 版が固定されたForm仕様
この版で固定されたURLの規範本文は日本語です。<a href="__SOURCE_URL__">原文を読む</a>。公開はHostやproviderの対応を意味しません。
:::`;
const FORM_PUBLISHED_NOTICE_JA_EN_SOURCE = `::: info バージョン固定の Form 仕様
この URL の規範本文は英語です。<a href="__SOURCE_URL__">Markdown 原文</a>。
:::`;
const METER_PUBLICATION_NOTICE = `::: warning Meter specification not formally published
This authored Meter specification is not a formally published Meter release. Host and provider support are separate and are not implied here.
:::`;
const METER_PUBLICATION_NOTICE_JA = `::: warning Meter仕様は未公開
このMeter仕様は正式に公開されたMeterリリースではありません。Host・providerの対応は別であり、この文書では断定しません。
:::`;
const METER_PUBLISHED_NOTICE_EN = `::: info Version-fixed Meter specification
Canonical English specification · <a href="__SOURCE_URL__">Raw Markdown source</a>.
:::`;
const METER_PUBLISHED_NOTICE_JA_SOURCE = `::: info Version-fixed Meter specification
This version-fixed URL serves the Japanese normative source. <a href="__SOURCE_URL__">Read the exact source</a>. Publication does not imply Host or provider support.
:::`;
const METER_PUBLISHED_NOTICE_JA = `::: info 版が固定されたMeter仕様
この版で固定されたURLの規範本文は日本語です。<a href="__SOURCE_URL__">原文を読む</a>。公開はHostやproviderの対応を意味しません。
:::`;
const METER_PUBLISHED_NOTICE_JA_EN_SOURCE = `::: info バージョン固定の Meter 仕様
この URL の規範本文は英語です。<a href="__SOURCE_URL__">Markdown 原文</a>。
:::`;

const FORM_SOURCE = /^spec\/forms\/([^/]+)\/([^/]+)\/index\.md$/u;
const METER_SOURCE = /^spec\/meters\/([^/]+)\/index\.md$/u;
const GUIDE_SOURCE = /^spec\/guides\/([^/]+)\.md$/u;
const KIND_ORDER = { guide: 0, form: 1, meter: 2 };

/** Read the authored, Japanese-source v2 documents without deriving package or Host availability. */
export function loadEdgeV2Docs(root) {
  const files = [
    ...walkMarkdown(path.join(root, "spec/forms"), "spec/forms"),
    ...walkMarkdown(path.join(root, "spec/meters"), "spec/meters"),
    ...walkMarkdown(path.join(root, "spec/guides"), "spec/guides"),
  ].sort();
  const entries = [];
  for (const file of files) {
    const formMatch = FORM_SOURCE.exec(file);
    const meterMatch = METER_SOURCE.exec(file);
    const guideMatch = GUIDE_SOURCE.exec(file);
    if (!formMatch && !meterMatch && !guideMatch)
      throw new Error(`unsupported authored v2 documentation path: ${file}`);
    const source = readFileSync(path.join(root, file), "utf8");
    if (!source.trim())
      throw new Error(`authored documentation is empty: ${file}`);
    const kind = formMatch ? "form" : meterMatch ? "meter" : "guide";
    if (
      formMatch &&
      (!/^[A-Za-z][A-Za-z0-9]*$/u.test(formMatch[1]) ||
        !/^\d+\.\d+\.\d+$/u.test(formMatch[2]))
    )
      throw new Error(`invalid authored v2 Form route identity: ${file}`);
    if (meterMatch && !/^\d+\.\d+\.\d+$/u.test(meterMatch[1]))
      throw new Error(`invalid authored v2 Meter route identity: ${file}`);
    if (
      guideMatch &&
      guideMatch[1] !== "index" &&
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(guideMatch[1])
    )
      throw new Error(`invalid authored v2 guide slug: ${file}`);
    const route =
      kind === "form"
        ? `/forms/${formMatch[1]}/${formMatch[2]}/`
        : kind === "meter"
          ? `/meters/${meterMatch[1]}/`
          : guideMatch[1] === "index"
            ? "/v2/"
            : guideMatch[1] === "home"
              ? "/"
              : `/v2/${guideMatch[1]}/`;
    validateAuthoredDocument({ source, route, kind, file });
    const meters =
      kind === "meter"
        ? parseEdgeMeterCatalog(source, { route, file })
        : undefined;
    entries.push({
      file,
      route,
      source,
      kind,
      ...(meters ? { meters } : {}),
    });
  }
  entries.sort((left, right) => {
    if (left.kind !== right.kind)
      return KIND_ORDER[left.kind] - KIND_ORDER[right.kind];
    return left.route.localeCompare(right.route);
  });
  assertUniqueRoutes(entries);
  return entries;
}

/** Materialize both locale routes. Japanese remains the canonical authored body. */
export function writeEdgeV2Docs({
  root,
  docsRoot,
  existingRoutes = [],
  selectedForms,
  sourcePreview = true,
}) {
  const all = loadEdgeV2Docs(root);
  const selected =
    selectedForms === undefined
      ? null
      : validateEdgeV2PublicationEntries(selectedForms);
  const selectedUrls = new Set((selected ?? []).map((entry) => entry.url));
  const entries = sourcePreview
    ? all
    : selectedUrls.size
      ? all.filter(
          (entry) =>
            entry.kind === "guide" ||
            selectedUrls.has(`https://edge.forms.takoform.com${entry.route}`),
        )
      : [];
  if (!sourcePreview) {
    for (const entry of selected ?? []) {
      if (!entries.some((candidate) => candidate.file === entry.path))
        throw new Error(`published Form source is not authored: ${entry.path}`);
    }
    for (const entry of entries) {
      for (const match of entry.source.matchAll(
        /\]\((\/(?:forms\/[A-Za-z][A-Za-z0-9]*|meters)\/\d+\.\d+\.\d+\/)(?:#[^)]*)?\)/gu,
      )) {
        if (!selectedUrls.has(`https://edge.forms.takoform.com${match[1]}`))
          throw new Error(
            `published document links to an unpublished ${match[1].startsWith("/meters/") ? "Meter" : "Form"}: ${entry.file} -> ${match[1]}`,
          );
      }
    }
  }
  const occupied = new Set(existingRoutes.map(normalizeRoute));
  const routes = [];
  const meterAliases = [];
  for (const entry of entries) {
    const sourceRoute = entry.route;
    const preparedSource =
      entry.kind === "meter"
        ? linkifyMeterCatalogUrls(entry.source, entry.meters)
        : entry.source;
    for (const locale of ["en", "ja"]) {
      const route = `${locale === "ja" ? "/ja" : ""}${sourceRoute}`;
      const normalized = normalizeRoute(route);
      const replacesLegacyHome =
        entry.file === "spec/guides/home.md" && ["/", "/ja/"].includes(route);
      if (occupied.has(normalized) && !replacesLegacyHome)
        throw new Error(`authored v2 documentation route collision: ${route}`);
      occupied.add(normalized);
      const relative = route.replace(/^\//u, "");
      const directory = path.join(docsRoot, relative);
      mkdirSync(directory, { recursive: true });
      const sourceIsJapanese = hasJapaneseText(preparedSource);
      const notices = buildDocNotices({
        kind: entry.kind,
        route: entry.route,
        locale,
        sourcePreview,
        sourceIsJapanese,
      });
      const localizedSource =
        locale === "ja"
          ? localizeInternalMarkdownLinks(preparedSource)
          : preparedSource;
      writeFileSync(
        path.join(directory, "index.md"),
        withNotices(localizedSource, notices, sourceIsJapanese),
      );
      routes.push(route);
    }
    for (const meter of entry.meters ?? []) {
      const meterSource = renderMeterItemMarkdown(meter);
      const meterSourceIsJapanese = hasJapaneseText(meterSource);
      for (const locale of ["en", "ja"]) {
        const route = `${locale === "ja" ? "/ja" : ""}${meter.route}`;
        const normalized = normalizeRoute(route);
        if (occupied.has(normalized))
          throw new Error(
            `authored v2 documentation route collision: ${route}`,
          );
        occupied.add(normalized);
        const relative = route.replace(/^\//u, "");
        const filePath = path.join(docsRoot, `${relative}.md`);
        mkdirSync(path.dirname(filePath), { recursive: true });
        const notices = buildDocNotices({
          kind: "meter",
          route: entry.route,
          locale,
          sourcePreview,
          sourceIsJapanese: meterSourceIsJapanese,
        });
        const localizedSource =
          locale === "ja"
            ? localizeInternalMarkdownLinks(meterSource)
            : meterSource;
        writeFileSync(
          filePath,
          withNotices(localizedSource, notices, meterSourceIsJapanese),
        );
        routes.push(route);
        meterAliases.push({
          route,
          aliasRoute: `${route}/`,
          sourceHtml: `${relative}.html`,
          aliasHtml: `${relative}/index.html`,
        });
      }
    }
  }
  return { entries, routes, meterAliases };
}

/** Publisher-local deployment inventory, not a Takoform API or Form identity. */
export function validateEdgeV2PublicationEntries(entries) {
  if (!Array.isArray(entries) || entries.length > 256)
    throw new Error("invalid Edge Form publication inventory size");
  const seenUrls = new Set();
  const seenPaths = new Set();
  for (const entry of entries) {
    if (
      !entry ||
      Object.keys(entry).sort().join() !== "path,sha256,url" ||
      typeof entry.url !== "string" ||
      typeof entry.path !== "string" ||
      typeof entry.sha256 !== "string" ||
      !digest.test(entry.sha256)
    )
      throw new Error("invalid Edge Form publication inventory entry");
    const url = new URL(entry.url);
    const formMatch = formRoute.exec(url.pathname);
    const meterMatch = meterRoute.exec(url.pathname);
    const expectedPath = formMatch
      ? `spec/forms/${formMatch[1]}/${formMatch[2]}/index.md`
      : meterMatch
        ? `spec/meters/${meterMatch[1]}/index.md`
        : null;
    if (
      url.origin !== "https://edge.forms.takoform.com" ||
      !expectedPath ||
      entry.url !== `https://edge.forms.takoform.com${url.pathname}` ||
      entry.path !== expectedPath ||
      seenUrls.has(entry.url) ||
      seenPaths.has(entry.path)
    )
      throw new Error("invalid or duplicate Edge Form publication identity");
    seenUrls.add(entry.url);
    seenPaths.add(entry.path);
  }
  return entries;
}

export function edgeV2PublicationBytes(entries) {
  return `${JSON.stringify({ kind: "edge.forms.site-publication", forms: validateEdgeV2PublicationEntries(entries) })}\n`;
}

export function parseEdgeV2PublicationBytes(bytes) {
  if (!bytes || bytes.length > 131072)
    throw new Error("invalid Edge Form public inventory size");
  let value;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new Error("invalid Edge Form public inventory JSON");
  }
  if (
    !value ||
    Object.keys(value).sort().join() !== "forms,kind" ||
    value.kind !== "edge.forms.site-publication"
  )
    throw new Error("invalid Edge Form public inventory kind");
  return validateEdgeV2PublicationEntries(value.forms);
}

export function writeEdgeV2PublicationAssets({
  root,
  outputDirectory,
  entries,
}) {
  for (const entry of validateEdgeV2PublicationEntries(entries)) {
    const source = readFileSync(path.join(root, entry.path));
    if (
      `sha256:${createHash("sha256").update(source).digest("hex")}` !==
      entry.sha256
    )
      throw new Error(`frozen Form source bytes changed: ${entry.path}`);
    const route = new URL(entry.url).pathname;
    const destination = path.join(outputDirectory, route.slice(1), "source.md");
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, source);
  }
  writeFileSync(
    path.join(outputDirectory, EDGE_V2_PUBLICATION_ASSET),
    edgeV2PublicationBytes(entries),
  );
}

export function edgeV2SidebarItems(entries, locale = "en") {
  const ja = locale === "ja";
  const routeFor = (route) => `${ja ? "/ja" : ""}${route}`;
  return entries.flatMap((entry) => [
    {
      text: documentTitle(entry.source, entry),
      link: routeFor(entry.route),
    },
    ...(entry.meters ?? []).map((meter) => ({
      text: `${meter.slug} ${meter.version}`,
      link: routeFor(meter.route),
    })),
  ]);
}

function buildDocNotices({
  kind,
  route,
  locale,
  sourcePreview,
  sourceIsJapanese = true,
}) {
  const notices = [];
  if (locale === "en" && sourceIsJapanese)
    notices.push(`::: info Japanese source
The original specification is authored in Japanese. The Japanese route contains the same source text; this English route is a reading aid, not a separate translation or an implementation-availability claim.
:::`);
  if (kind === "form")
    notices.push(
      sourcePreview
        ? locale === "ja"
          ? FORM_PUBLICATION_NOTICE_JA
          : FORM_PUBLICATION_NOTICE
        : (locale === "ja"
            ? sourceIsJapanese
              ? FORM_PUBLISHED_NOTICE_JA
              : FORM_PUBLISHED_NOTICE_JA_EN_SOURCE
            : sourceIsJapanese
              ? FORM_PUBLISHED_NOTICE_JA_SOURCE
              : FORM_PUBLISHED_NOTICE_EN
          ).replace("__SOURCE_URL__", `${route}source.md`),
    );
  else if (kind === "meter")
    notices.push(
      sourcePreview
        ? locale === "ja"
          ? METER_PUBLICATION_NOTICE_JA
          : METER_PUBLICATION_NOTICE
        : (locale === "ja"
            ? sourceIsJapanese
              ? METER_PUBLISHED_NOTICE_JA
              : METER_PUBLISHED_NOTICE_JA_EN_SOURCE
            : sourceIsJapanese
              ? METER_PUBLISHED_NOTICE_JA_SOURCE
              : METER_PUBLISHED_NOTICE_EN
          ).replace("__SOURCE_URL__", `${route}source.md`),
    );
  return notices;
}

/** Parse versioned Meter ExactUrl entries from an authored Edge Meters catalog. */
export function parseEdgeMeterCatalog(source, { route, file }) {
  const catalogMatch = meterRoute.exec(route);
  if (!catalogMatch)
    throw new Error(`invalid Meter route version: ${route} (${file})`);
  const version = catalogMatch[1];
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, "");
  const aggregationBody = extractSectionBody(body, "aggregation");
  const compatibilityBody = extractSectionBody(body, "compatibility");
  const meters = [];
  const seenSlugs = new Set();
  let currentCategory = "";
  for (const rawLine of body.split(/\r?\n/u)) {
    const line = rawLine.trim();
    const heading = line.match(
      /^###\s+(?:\d+(?:\.\d+)*\.?\s+)?(.+?)(?:\s*\{#[^}]+\})?\s*$/u,
    );
    if (heading) {
      currentCategory = heading[1].trim();
      continue;
    }
    const row = line.match(
      /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/u,
    );
    if (!row || !row[1].includes("https://edge.forms.takoform.com/meters/"))
      continue;
    const urlMatch = meterExactUrl.exec(row[1].trim());
    if (!urlMatch)
      throw new Error(`invalid Meter ExactUrl in ${file}: ${row[1].trim()}`);
    const [, exactUrl, slug, rowVersion] = urlMatch;
    if (rowVersion !== version)
      throw new Error(
        `Meter ExactUrl version ${rowVersion} does not match catalog ${version} in ${file}: ${exactUrl}`,
      );
    if (seenSlugs.has(slug))
      throw new Error(`duplicate Meter slug ${slug} in ${file}`);
    const unit = row[2].trim();
    const definition = row[3].trim();
    if (!unit || !definition)
      throw new Error(`incomplete Meter row for ${exactUrl} in ${file}`);
    seenSlugs.add(slug);
    meters.push({
      slug,
      version,
      exactUrl,
      route: `/meters/${slug}/${version}`,
      trailingSlashRoute: `/meters/${slug}/${version}/`,
      catalogRoute: route,
      category: currentCategory,
      unit,
      definition,
      aggregationBody,
      compatibilityBody,
    });
  }
  return meters;
}

function extractSectionBody(body, anchor) {
  const lines = body.split(/\r?\n/u);
  const startPattern = new RegExp(`^##\\s+.*\\{#${anchor}\\}\\s*$`, "u");
  const startIndex = lines.findIndex((line) => startPattern.test(line.trim()));
  if (startIndex === -1) return "";
  const collected = [];
  for (let i = startIndex + 1; i < lines.length; i++) {
    if (/^##\s+/u.test(lines[i])) break;
    collected.push(lines[i]);
  }
  return collected.join("\n").trim();
}

function linkifyMeterCatalogUrls(source, meters) {
  if (!meters?.length) return source;
  let linked = source;
  for (const meter of meters) {
    linked = linked.replaceAll(
      `| \`${meter.exactUrl}\` |`,
      `| [\`${meter.exactUrl}\`](${meter.route}) |`,
    );
  }
  return linked;
}

function renderMeterItemMarkdown(meter) {
  const plainUnit = meter.unit.replaceAll("`", "");
  const title = `${meter.slug} ${meter.version}`;
  const isJapanese =
    hasJapaneseText(meter.definition) ||
    hasJapaneseText(meter.aggregationBody) ||
    hasJapaneseText(meter.compatibilityBody);
  if (isJapanese) {
    const description = `Edge Meter ${meter.slug} ${meter.version}（${plainUnit}）の正規仕様。正規 ExactUrl: ${meter.exactUrl}。`;
    const rows = [
      `| 正規 Meter \`ExactUrl\` | \`${meter.exactUrl}\` |`,
      `| バージョン | \`${meter.version}\` |`,
      ...(meter.category ? [`| カテゴリ | ${meter.category} |`] : []),
      `| 計測単位 | ${meter.unit} |`,
      `| 規範仕様カタログ | [Edge Meters ${meter.version}](${meter.catalogRoute}) |`,
    ].join("\n");
    const aggregation = meter.aggregationBody
      ? `\n\n## 共通の集約区間と境界分割規則 {#aggregation}\n\n${meter.aggregationBody}`
      : "";
    const compatibility = meter.compatibilityBody
      ? `\n\n## バージョン固定と非保証 {#compatibility}\n\n${meter.compatibilityBody}`
      : "";
    return `---
title: ${JSON.stringify(title)}
description: ${JSON.stringify(description)}
---

# Edge Meter: \`${meter.slug}\` (\`${meter.version}\`)

| 項目 | 値 |
| --- | --- |
${rows}

## 計測定義 {#definition}

${meter.definition}

本識別子は末尾スラッシュを含まない完全一致の \`ExactUrl\` であり、通貨・単価・課金精度・税・無料枠・支払い手段は定義しない。すべての Meter 定義と規範本文は [Edge Meters ${meter.version}](${meter.catalogRoute}) を参照すること。${aggregation}${compatibility}
`;
  }
  const description = `Edge Meter ${meter.slug} ${meter.version} (${plainUnit}). Canonical ExactUrl: ${meter.exactUrl}.`;
  const rows = [
    `| Canonical \`ExactUrl\` | \`${meter.exactUrl}\` |`,
    `| Version | \`${meter.version}\` |`,
    ...(meter.category ? [`| Category | ${meter.category} |`] : []),
    `| Unit | ${meter.unit} |`,
    `| Catalog | [Edge Meters ${meter.version}](${meter.catalogRoute}) |`,
  ].join("\n");
  const aggregation = meter.aggregationBody
    ? `\n\n## Aggregation & Interval Rules {#aggregation}\n\n${meter.aggregationBody}`
    : "";
  const compatibility = meter.compatibilityBody
    ? `\n\n## Versioning & Scope {#compatibility}\n\n${meter.compatibilityBody}`
    : "";
  return `---
title: ${JSON.stringify(title)}
description: ${JSON.stringify(description)}
---

# Edge Meter: \`${meter.slug}\` (\`${meter.version}\`)

| Property | Value |
| --- | --- |
${rows}

## Definition {#definition}

${meter.definition}

This identifier is an exact-match \`ExactUrl\` (no trailing slash). It defines measurement semantics only—pricing, currency, taxes, and free tiers belong to each Host's Settlement \`Offering\`. See [Edge Meters ${meter.version}](${meter.catalogRoute}) for the full catalog.${aggregation}${compatibility}
`;
}

function documentTitle(source, entry) {
  return parseFrontmatter(source).title;
}

function validateAuthoredDocument({ source, route, kind, file }) {
  const frontmatter = parseFrontmatter(source);
  if (!frontmatter.title?.trim() || !frontmatter.description?.trim())
    throw new Error(
      `authored documentation requires title and description: ${file}`,
    );
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, "");
  if ([...body.matchAll(/^#\s+.+$/gmu)].length !== 1)
    throw new Error(`authored documentation requires exactly one H1: ${file}`);
  if (kind === "form") {
    const expectedUrl = `https://edge.forms.takoform.com${route}`;
    if (frontmatter.formUrl !== expectedUrl)
      throw new Error(
        `Form formUrl must match canonical route ${expectedUrl}: ${file}`,
      );
    const majorMatch = /^\/forms\/[^/]+\/(\d+)\.\d+\.\d+\/$/u.exec(route);
    if (!majorMatch)
      throw new Error(`invalid Form route version: ${route} (${file})`);
    const major = Number.parseInt(majorMatch[1], 10);
    const expectedHostApi =
      major === 0 ? "forms.takoform.com/v2" : "takoform.com/v1";
    if (frontmatter.hostApi !== expectedHostApi)
      throw new Error(
        `Form hostApi must be ${expectedHostApi} for ${route}: ${file}`,
      );
  } else if (kind === "meter") {
    const majorMatch = /^\/meters\/(\d+)\.\d+\.\d+\/$/u.exec(route);
    if (!majorMatch)
      throw new Error(`invalid Meter route version: ${route} (${file})`);
    if (frontmatter.hostApi !== "takoform.com/v1")
      throw new Error(
        `Meter hostApi must be takoform.com/v1 for ${route}: ${file}`,
      );
    parseEdgeMeterCatalog(source, { route, file });
  }
  for (const match of body.matchAll(
    /^(`{3,}|~{3,})json[^\n]*\n([\s\S]*?)\n\1\s*$/gmu,
  )) {
    try {
      JSON.parse(match[2]);
    } catch (error) {
      throw new Error(`invalid JSON example in ${file}: ${error.message}`);
    }
  }
}

function parseFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/u);
  if (!match) return {};
  return Object.fromEntries(
    [...match[1].matchAll(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/gmu)].map(
      ([, key, value]) => [
        key,
        value.replace(
          /^(?:"([^"]*)"|'([^']*)')$/u,
          (_, double, single) => double ?? single,
        ),
      ],
    ),
  );
}

function walkMarkdown(absolute, relative) {
  let entries;
  try {
    entries = readdirSync(absolute, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  return entries.flatMap((entry) => {
    const childRelative = `${relative}/${entry.name}`;
    const childAbsolute = path.join(absolute, entry.name);
    if (entry.isSymbolicLink())
      throw new Error(
        `authored documentation cannot be a symlink: ${childRelative}`,
      );
    if (entry.isDirectory()) return walkMarkdown(childAbsolute, childRelative);
    if (!entry.isFile() || !entry.name.endsWith(".md")) return [];
    return [childRelative];
  });
}

function assertUniqueRoutes(entries) {
  const seen = new Set();
  for (const entry of entries) {
    const route = normalizeRoute(entry.route);
    if (seen.has(route))
      throw new Error(`duplicate authored v2 route: ${entry.route}`);
    seen.add(route);
  }
}

function normalizeRoute(route) {
  return route.endsWith("/") ? route : `${route}/`;
}

function hasJapaneseText(text) {
  return /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(text);
}

function withNotices(source, notices, sourceIsJapanese = true) {
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u)?.[0];
  if (!frontmatter)
    throw new Error("authored documentation requires YAML frontmatter");
  const body = source.slice(frontmatter.length).replace(/^\s+/u, "");
  if (!sourceIsJapanese)
    return `${frontmatter}${notices.length ? `${notices.join("\n\n")}\n\n` : ""}${body}\n`;
  const metadata = "edgeSourceLanguage: ja\n";
  const amendedFrontmatter = frontmatter.replace(
    /---\r?\n$/u,
    `${metadata}---\n`,
  );
  return `${amendedFrontmatter}${notices.length ? `${notices.join("\n\n")}\n\n` : ""}<!-- edge-source-ja:start -->\n\n${body}\n\n<!-- edge-source-ja:end -->\n`;
}

function localizeInternalMarkdownLinks(source) {
  const frontmatter = source.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u)?.[0];
  if (!frontmatter) return source;
  const body = source.slice(frontmatter.length);
  let inFence = false;
  let fenceMarker = "";
  const localizedBody = body
    .split(/(?<=\n)/u)
    .map((line) => {
      const fence = line.match(/^\s*(`{3,}|~{3,})/u)?.[1];
      if (fence) {
        if (!inFence) {
          inFence = true;
          fenceMarker = fence[0];
        } else if (fence[0] === fenceMarker) {
          inFence = false;
          fenceMarker = "";
        }
        return line;
      }
      if (inFence) return line;
      return line.replace(
        /(\]\()\/(forms|meters|v2|v1)(?=\/|\))/gu,
        "$1/ja/$2",
      );
    })
    .join("");
  return `${frontmatter}${localizedBody}`;
}
