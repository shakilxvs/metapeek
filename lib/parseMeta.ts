import * as cheerio from "cheerio";
import type { AnalysisResult, ImageInfo, Severity, TagRow, Warning } from "./types";

function abs(base: string, maybeUrl: string | null | undefined): string | null {
  if (!maybeUrl) return null;
  try {
    return new URL(maybeUrl, base).toString();
  } catch {
    return null;
  }
}

function lenNote(value: string | null, min: number, max: number, unit = "characters"): {
  severity: Severity;
  note: string;
} {
  if (!value) return { severity: "fail", note: "Missing" };
  const len = value.length;
  if (len < min) return { severity: "warn", note: `${len} ${unit} — a bit short, aim for ${min}-${max}` };
  if (len > max) return { severity: "warn", note: `${len} ${unit} — may get truncated, aim for ${min}-${max}` };
  return { severity: "pass", note: `${len} ${unit} — good length` };
}

export function parseMeta(html: string, requestedUrl: string, finalUrl: string, statusCode: number | null): AnalysisResult {
  const $ = cheerio.load(html);

  const getMeta = (selector: string) => {
    const el = $(selector).first();
    const val = el.attr("content");
    return val && val.trim().length > 0 ? val.trim() : null;
  };

  const title = $("title").first().text().trim() || null;
  const description = getMeta('meta[name="description"]');
  const canonicalHref = $('link[rel="canonical"]').first().attr("href") || null;
  const canonical = abs(finalUrl, canonicalHref);

  let faviconHref =
    $('link[rel="icon"]').first().attr("href") ||
    $('link[rel="shortcut icon"]').first().attr("href") ||
    $('link[rel="apple-touch-icon"]').first().attr("href") ||
    "/favicon.ico";
  const favicon = abs(finalUrl, faviconHref);

  const og: Record<string, string> = {};
  $('meta[property^="og:"]').each((_, el) => {
    const prop = $(el).attr("property");
    const content = $(el).attr("content");
    if (prop && content) og[prop] = content.trim();
  });

  const twitter: Record<string, string> = {};
  $('meta[name^="twitter:"]').each((_, el) => {
    const name = $(el).attr("name");
    const content = $(el).attr("content");
    if (name && content) twitter[name] = content.trim();
  });

  const ogImageRaw = og["og:image:secure_url"] || og["og:image"] || null;
  const twitterImageRaw = twitter["twitter:image"] || twitter["twitter:image:src"] || null;
  const resolvedImageUrl = abs(finalUrl, ogImageRaw) || abs(finalUrl, twitterImageRaw);

  const siteName = og["og:site_name"] || null;
  const locale = og["og:locale"] || null;

  const rows: TagRow[] = [];

  const titleCheck = lenNote(title, 15, 60);
  rows.push({ key: "title", label: "<title>", value: title, severity: titleCheck.severity, note: titleCheck.note });

  const descCheck = lenNote(description, 50, 160);
  rows.push({
    key: "description",
    label: 'meta name="description"',
    value: description,
    severity: descCheck.severity,
    note: descCheck.note,
  });

  rows.push({
    key: "canonical",
    label: 'link rel="canonical"',
    value: canonical,
    severity: canonical ? "pass" : "warn",
    note: canonical ? "Present" : "Missing — helps platforms pick the right URL",
  });

  const ogTitleCheck = lenNote(og["og:title"] || null, 15, 60);
  rows.push({
    key: "og:title",
    label: "og:title",
    value: og["og:title"] || null,
    severity: ogTitleCheck.severity,
    note: ogTitleCheck.note,
  });

  const ogDescCheck = lenNote(og["og:description"] || null, 50, 160);
  rows.push({
    key: "og:description",
    label: "og:description",
    value: og["og:description"] || null,
    severity: ogDescCheck.severity,
    note: ogDescCheck.note,
  });

  rows.push({
    key: "og:image",
    label: "og:image",
    value: resolvedImageUrl,
    severity: resolvedImageUrl ? "pass" : "fail",
    note: resolvedImageUrl ? "Present — verifying reachability" : "Missing — link previews need this to show an image",
  });

  rows.push({
    key: "og:url",
    label: "og:url",
    value: og["og:url"] || null,
    severity: og["og:url"] ? "pass" : "warn",
    note: og["og:url"] ? "Present" : "Missing — recommended for canonical sharing",
  });

  rows.push({
    key: "og:type",
    label: "og:type",
    value: og["og:type"] || null,
    severity: og["og:type"] ? "pass" : "warn",
    note: og["og:type"] ? "Present" : 'Missing — defaults to "website" on most platforms',
  });

  rows.push({
    key: "og:site_name",
    label: "og:site_name",
    value: siteName,
    severity: siteName ? "pass" : "warn",
    note: siteName ? "Present" : "Missing — shown next to the title on Facebook/LinkedIn",
  });

  const cardType = twitter["twitter:card"] || null;
  rows.push({
    key: "twitter:card",
    label: "twitter:card",
    value: cardType,
    severity: cardType ? "pass" : "warn",
    note: cardType ? `Set to "${cardType}"` : 'Missing — falls back to a small "summary" card',
  });

  rows.push({
    key: "twitter:title",
    label: "twitter:title",
    value: twitter["twitter:title"] || null,
    severity: twitter["twitter:title"] ? "pass" : og["og:title"] ? "warn" : "warn",
    note: twitter["twitter:title"] ? "Present" : og["og:title"] ? "Missing — will fall back to og:title" : "Missing",
  });

  rows.push({
    key: "twitter:description",
    label: "twitter:description",
    value: twitter["twitter:description"] || null,
    severity: twitter["twitter:description"] ? "pass" : "warn",
    note: twitter["twitter:description"] ? "Present" : "Missing — will fall back to og:description",
  });

  rows.push({
    key: "twitter:image",
    label: "twitter:image",
    value: twitterImageRaw ? resolvedImageUrl : null,
    severity: twitterImageRaw ? "pass" : "warn",
    note: twitterImageRaw ? "Present" : "Missing — will fall back to og:image",
  });

  const warnings: Warning[] = rows
    .filter((r) => r.severity !== "pass")
    .map((r) => ({
      id: r.key,
      severity: r.severity,
      title: `${r.label} ${r.severity === "fail" ? "is missing" : "needs attention"}`,
      detail: r.note,
    }));

  const score = {
    pass: rows.filter((r) => r.severity === "pass").length,
    warn: rows.filter((r) => r.severity === "warn").length,
    fail: rows.filter((r) => r.severity === "fail").length,
    total: rows.length,
  };

  const fallbackTitle = title || "Your page title";
  const fallbackDesc = description || "A short, compelling summary of this page.";
  const suggestedTags = [
    `<title>${fallbackTitle}</title>`,
    `<meta name="description" content="${fallbackDesc}" />`,
    `<link rel="canonical" href="${canonical || finalUrl}" />`,
    "",
    `<meta property="og:type" content="${og["og:type"] || "website"}" />`,
    `<meta property="og:site_name" content="${siteName || "Your Site Name"}" />`,
    `<meta property="og:title" content="${og["og:title"] || fallbackTitle}" />`,
    `<meta property="og:description" content="${og["og:description"] || fallbackDesc}" />`,
    `<meta property="og:image" content="${resolvedImageUrl || "https://yourdomain.com/og-image.jpg"}" />`,
    `<meta property="og:url" content="${og["og:url"] || finalUrl}" />`,
    "",
    `<meta name="twitter:card" content="${cardType || "summary_large_image"}" />`,
    `<meta name="twitter:title" content="${twitter["twitter:title"] || og["og:title"] || fallbackTitle}" />`,
    `<meta name="twitter:description" content="${twitter["twitter:description"] || og["og:description"] || fallbackDesc}" />`,
    `<meta name="twitter:image" content="${resolvedImageUrl || "https://yourdomain.com/og-image.jpg"}" />`,
  ].join("\n");

  const image: ImageInfo = {
    url: resolvedImageUrl,
    reachable: null,
    contentType: null,
    bytes: null,
  };

  return {
    requestedUrl,
    finalUrl,
    fetchedAt: new Date().toISOString(),
    statusCode,
    title,
    description,
    canonical,
    favicon,
    siteName,
    locale,
    og,
    twitter,
    image,
    tagRows: rows,
    warnings,
    score,
    suggestedTags,
  };
}

export function applyImageResult(
  result: AnalysisResult,
  reachable: boolean,
  contentType: string | null,
  bytes: number | null
): AnalysisResult {
  result.image.reachable = reachable;
  result.image.contentType = contentType;
  result.image.bytes = bytes;

  const row = result.tagRows.find((r) => r.key === "og:image");
  if (row && row.value) {
    if (!reachable) {
      row.severity = "fail";
      row.note = "Image URL did not load — the preview image will likely be broken";
    } else if (contentType && !contentType.startsWith("image/")) {
      row.severity = "warn";
      row.note = `Responded with "${contentType}" instead of an image type`;
    } else {
      row.severity = "pass";
      row.note = "Reachable and loads as an image";
    }
  }

  result.score.pass = result.tagRows.filter((r) => r.severity === "pass").length;
  result.score.warn = result.tagRows.filter((r) => r.severity === "warn").length;
  result.score.fail = result.tagRows.filter((r) => r.severity === "fail").length;

  result.warnings = result.tagRows
    .filter((r) => r.severity !== "pass")
    .map((r) => ({
      id: r.key,
      severity: r.severity,
      title: `${r.label} ${r.severity === "fail" ? "is missing or broken" : "needs attention"}`,
      detail: r.note,
    }));

  return result;
}
