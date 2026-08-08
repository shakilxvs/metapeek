import { NextRequest, NextResponse } from "next/server";
import { applyImageResult, parseMeta } from "@/lib/parseMeta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (compatible; MetaPeekBot/1.0; +https://shakilxvs.com) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  return url;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await promise;
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!body.url || typeof body.url !== "string") {
    return NextResponse.json({ error: "Please provide a URL" }, { status: 400 });
  }

  const requestedUrl = normalizeUrl(body.url);

  let parsed: URL;
  try {
    parsed = new URL(requestedUrl);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error("bad protocol");
  } catch {
    return NextResponse.json({ error: "That doesn't look like a valid URL" }, { status: 400 });
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname === "0.0.0.0" ||
    hostname.endsWith(".local") ||
    /^127\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  ) {
    return NextResponse.json({ error: "Local and private network URLs aren't supported" }, { status: 400 });
  }

  let res: Response;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    res = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch (err: any) {
    const message = err?.name === "AbortError" ? "The site took too long to respond" : "Couldn't reach that URL";
    return NextResponse.json({ error: message, detail: String(err?.message || err) }, { status: 502 });
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/html") && !contentType.includes("xhtml")) {
    return NextResponse.json(
      { error: "That URL didn't return an HTML page", detail: `Content-Type: ${contentType || "unknown"}` },
      { status: 415 }
    );
  }

  const html = await res.text();
  const finalUrl = res.url || requestedUrl;

  let result = parseMeta(html, requestedUrl, finalUrl, res.status);

  if (result.image.url) {
    try {
      const imgRes = await withTimeout(
        fetch(result.image.url, { method: "GET", headers: { "User-Agent": UA, Range: "bytes=0-0" } }),
        8000
      );
      const imgType = imgRes.headers.get("content-type");
      const len = imgRes.headers.get("content-length");
      result = applyImageResult(result, imgRes.ok, imgType, len ? Number(len) : null);
    } catch {
      result = applyImageResult(result, false, null, null);
    }
  }

  return NextResponse.json(result, { status: 200 });
}
