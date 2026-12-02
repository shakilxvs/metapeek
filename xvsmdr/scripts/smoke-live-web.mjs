import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = (process.env.XVSMDR_WEB_URL || "https://xvsmdr.shakilxvs.workers.dev").replace(/\/$/, "");
const expectedBuild = "xvsmdr-web-20261203-02";
const errors = [];

const diagResponse = await fetch(base + "/_diag", { cache: "no-store" });
assert.equal(diagResponse.status, 200, "diagnostic endpoint should return HTTP 200");
const diagnostics = await diagResponse.json();
assert.equal(diagnostics.ok, true);
assert.equal(diagnostics.build, expectedBuild);
assert.equal(diagnostics.checks.cssLink, true);
assert.equal(diagnostics.checks.importMap, true);
assert.equal(diagnostics.checks.imageStudio, true);

const htmlResponse = await fetch(base + "/", { cache: "no-store" });
assert.equal(htmlResponse.status, 200, "application shell should return HTTP 200");
const html = await htmlResponse.text();
assert.match(html, /<title>XVSMDR/);
assert.match(html, /href="\/src\/styles\.css"/);
assert.match(html, /type="importmap"/);

for (const [path, type] of [
  ["/src/main.js", "javascript"],
  ["/src/core.js", "javascript"],
  ["/src/styles.css", "css"],
  ["/browser/tauri-core.js", "javascript"],
  ["/browser/tauri-dialog.js", "javascript"]
]) {
  const response = await fetch(base + path, { cache: "no-store" });
  assert.equal(response.status, 200, path + " should return HTTP 200");
  assert.match(response.headers.get("content-type") || "", new RegExp(type === "css" ? "text/css" : "javascript"));
  assert.ok((await response.text()).length > 20, path + " should not be empty");
}

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.on("pageerror", error => errors.push("pageerror: " + error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push("console: " + message.text());
  });
  page.on("requestfailed", request => errors.push("request: " + request.url() + " " + request.failure()?.errorText));

  await page.goto(base + "/?smoke=" + Date.now(), { waitUntil: "networkidle", timeout: 45000 });
  await page.locator("#page-title").waitFor({ state: "visible", timeout: 20000 });
  assert.equal((await page.locator("#page-title").textContent()).trim(), "Your media library");
  assert.equal(await page.locator(".topbar").evaluate(el => getComputedStyle(el).height), "64px", "application CSS should be loaded");
  assert.equal(await page.locator(".sidebar").count(), 1);

  // Exercise local file import and image export using a tiny known PNG fixture.
  const pngDataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 16, 16);
    gradient.addColorStop(0, "#e60023"); gradient.addColorStop(1, "#f8dfe3");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 16, 16);
    return canvas.toDataURL("image/png");
  });
  const png = Buffer.from(pngDataUrl.split(",")[1], "base64");
  await page.locator("#web-files").setInputFiles({ name: "xvsmdr-smoke.png", mimeType: "image/png", buffer: png });
  await page.locator(".media-card").waitFor({ state: "visible", timeout: 15000 });
  await page.locator('[data-view="image"]').click();
  await page.locator("#image-editor-form").waitFor({ state: "visible" });
  await page.locator('input[name="width"]').fill("128");
  await page.locator('[data-action="resize-selected"]').click();
  await page.locator(".toast").filter({ hasText: "Resizing images finished" }).waitFor({ state: "visible", timeout: 30000 });
  assert.match(await page.locator(".toast").textContent(), /1 succeeded, 0 failed/);
  await page.locator(".media-card .status").filter({ hasText: "Image export ready" }).waitFor({ state: "visible" });
  await page.locator("#save-exports").waitFor({ state: "visible" });
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    page.locator("#save-exports").click()
  ]);
  assert.match(download.suggestedFilename(), /xvsmdr-smoke_.*\.jpg$/);

  // Exercise the browser WASM metadata reader and its inspector integration.
  await page.locator('[data-view="library"]').click();
  await page.locator('[data-action="inspect-selected"]').first().click();
  await page.locator(".toast").filter({ hasText: "Inspecting files finished" }).waitFor({ state: "visible", timeout: 90000 });
  assert.match(await page.locator(".toast").textContent(), /1 succeeded, 0 failed/);
  await page.locator('[data-inspector-tab="metadata"]').click();
  assert.ok((await page.locator(".inspector-content").textContent()).length > 10);

  assert.deepEqual(errors, [], "browser console, module and network errors should be absent");
  console.log(JSON.stringify({
    ok: true,
    build: diagnostics.build,
    checks: ["worker diagnostics", "HTML and CSS", "module shims", "library boot", "IndexedDB file import", "image resize and download", "browser metadata inspection"],
    download: download.suggestedFilename()
  }, null, 2));
} finally {
  await browser.close();
}
