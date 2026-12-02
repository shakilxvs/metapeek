import test from "node:test";
import assert from "node:assert/strict";
import { classifyFile, analyzeAiSignals, scoreWebsiteSignals } from "../src/core.js";

test("classifies common document and media extensions", () => {
  assert.equal(classifyFile("portrait.webp"), "image");
  assert.equal(classifyFile("movie.mov"), "video");
  assert.equal(classifyFile("voice.wav"), "audio");
  assert.equal(classifyFile("proposal.pdf"), "pdf");
  assert.equal(classifyFile("brief.docx"), "document");
  assert.equal(classifyFile("deck.pptx"), "presentation");
  assert.equal(classifyFile("budget.xlsx"), "spreadsheet");
});

test("reports explicit generation workflow fields as indicators", () => {
  const report = analyzeAiSignals({ tags: { "XMP:Prompt": "a photo", "XMP:Software": "ComfyUI" } });
  assert.equal(report.level, "signals");
  assert.ok(report.indicators.length >= 1);
});

test("does not label a no-signal file as human-authored", () => {
  const report = analyzeAiSignals({ tags: {} });
  assert.equal(report.level, "inconclusive");
  assert.match(report.caveat, /not proof/i);
});

test("website audit returns heuristic caveat", () => {
  const report = scoreWebsiteSignals({ title: "Welcome to our services", text: "delve into " + "useful content ".repeat(80) });
  assert.ok(report.score >= 0 && report.score <= 100);
  assert.match(report.caveat, /heuristic/i);
});
