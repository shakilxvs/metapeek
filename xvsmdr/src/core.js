const PROVIDER_MARKERS = [
  "openai", "dall-e", "dalle", "sora", "midjourney", "stable diffusion",
  "stability ai", "comfyui", "automatic1111", "invokeai", "adobe firefly",
  "firefly", "runway", "pika labs", "pika.art", "luma ai", "dream machine",
  "leonardo.ai", "ideogram", "kling ai", "flux.1", "black forest labs",
  "elevenlabs", "suno", "udio", "synthesia", "heygen", "deepseek"
];

const PROMPT_MARKERS = [
  "prompt", "negative prompt", "seed", "sampler", "cfg scale",
  "steps", "workflow", "model hash", "generator", "ai generated",
  "trainedalgorithmicmedia", "digital source type"
];

const STYLE_PHRASES = [
  "as an ai language model", "as an ai", "delve into", "it is important to note",
  "in today's rapidly evolving", "in conclusion", "furthermore", "moreover",
  "unlock the potential", "seamlessly integrate", "robust solution",
  "multifaceted", "a testament to", "in the ever-changing landscape"
];

export function classifyFile(name = "", mime = "") {
  const ext = String(name).split(".").pop().toLowerCase();
  const type = String(mime).toLowerCase();
  if (type.startsWith("image/") || ["jpg","jpeg","png","webp","gif","tif","tiff","heic","avif","bmp","svg"].includes(ext)) return "image";
  if (type.startsWith("video/") || ["mp4","mov","m4v","mkv","webm","avi","mts","m2ts","3gp"].includes(ext)) return "video";
  if (type.startsWith("audio/") || ["mp3","m4a","aac","wav","flac","ogg","opus","aiff","wma"].includes(ext)) return "audio";
  if (["pdf"].includes(ext)) return "pdf";
  if (["doc","docx","odt","rtf","txt","md"].includes(ext)) return "document";
  if (["ppt","pptx","odp","key"].includes(ext)) return "presentation";
  if (["xls","xlsx","ods","csv"].includes(ext)) return "spreadsheet";
  if (["zip","7z","rar","tar","gz"].includes(ext)) return "archive";
  return "other";
}

export function analyzeAiSignals({ tags = {}, text = "", c2pa = null } = {}) {
  const entries = Object.entries(tags || {}).map(([key, value]) => key + ": " + (Array.isArray(value) ? value.join(" ") : String(value ?? "")));
  const metadataText = entries.join("\n").toLowerCase();
  const combinedText = (metadataText + "\n" + String(text || "").slice(0, 1_000_000)).toLowerCase();
  const providerMatches = PROVIDER_MARKERS.filter(marker => combinedText.includes(marker));
  const promptMatches = PROMPT_MARKERS.filter(marker => combinedText.includes(marker));
  const styleMatches = STYLE_PHRASES.filter(phrase => combinedText.includes(phrase));
  const c2paState = c2pa?.state || "not_checked";
  const c2paAiAction = Boolean(c2pa?.aiGenerated === true);
  const explicit = providerMatches.length > 0 || promptMatches.length > 1 || c2paAiAction;
  const styleOnly = styleMatches.length >= 3;
  const indicators = [];
  if (providerMatches.length) indicators.push({ kind: "generator-name", strength: "medium", detail: "Generator-related names found: " + providerMatches.join(", ") });
  if (promptMatches.length) indicators.push({ kind: "prompt-or-workflow", strength: promptMatches.length > 1 ? "high" : "low", detail: "Prompt or generation workflow fields found: " + promptMatches.join(", ") });
  if (styleMatches.length) indicators.push({ kind: "text-style", strength: "low", detail: styleMatches.length + " common AI-style phrases found in the sampled text." });
  if (c2paState === "trusted" || c2paState === "valid") indicators.push({ kind: "content-credentials", strength: "verified-integrity", detail: "A C2PA manifest was found with state: " + c2paState + ". Read its claims before interpreting authorship." });
  if (c2paState === "invalid") indicators.push({ kind: "content-credentials", strength: "warning", detail: "A C2PA manifest was present but did not validate." });

  let label = "No clear AI indicators found";
  let level = "inconclusive";
  if (explicit) { label = "AI-related provenance indicators found"; level = "signals"; }
  else if (styleOnly) { label = "Some AI-style writing indicators found"; level = "weak-signals"; }
  else if (c2paState === "absent" || c2paState === "not_checked") { label = "Insufficient evidence to determine origin"; level = "inconclusive"; }

  return {
    label, level, indicators, providerMatches, promptMatches, styleMatches,
    caveat: "This is an evidence and heuristic report, not proof of authorship. Metadata can be edited or removed. No indicators does not mean human-created."
  };
}

export function scoreWebsiteSignals({ title = "", description = "", generator = "", text = "", imageCount = 0, emptyAltCount = 0 } = {}) {
  const sample = (title + "\n" + description + "\n" + generator + "\n" + String(text).slice(0, 60000)).toLowerCase();
  const providerMatches = PROVIDER_MARKERS.filter(marker => sample.includes(marker));
  const phraseMatches = STYLE_PHRASES.filter(phrase => sample.includes(phrase));
  const words = sample.split(/\s+/).filter(Boolean);
  const genericHeadings = (String(text).match(/\b(our services|why choose us|welcome to|learn more|contact us)\b/gi) || []).length;
  const indicators = [];
  if (providerMatches.length) indicators.push("AI platform or model references found in page text: " + providerMatches.join(", "));
  if (phraseMatches.length) indicators.push(phraseMatches.length + " generic AI-style phrases found in the sampled page copy.");
  if (genericHeadings > 5) indicators.push("Repeated generic headings appear across the sampled content.");
  if (imageCount > 0 && emptyAltCount / imageCount > 0.7) indicators.push("Most sampled images have empty alternative text.");
  if (generator) indicators.push("CMS / generator disclosure: " + generator);
  if (words.length < 120) indicators.push("The returned page contains limited text; content signals are weak.");

  const score = Math.min(100, providerMatches.length * 22 + phraseMatches.length * 7 + Math.max(0, genericHeadings - 3) * 3 + (imageCount ? Math.round(emptyAltCount / imageCount * 8) : 0));
  let label = "No strong low-quality automation signals";
  if (score >= 45) label = "Several automation / template signals";
  else if (score >= 18) label = "Some automation / template signals";
  return {
    score, label, indicators,
    caveat: "This is a lightweight public-page heuristic, not an AI-authorship detector or a site-wide quality verdict. A single page cannot establish whether a website is AI-generated or spam."
  };
}
