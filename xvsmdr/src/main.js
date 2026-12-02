import { invoke, isTauri } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { classifyFile, analyzeAiSignals } from "./core.js";
import "./styles.css";

const app = document.querySelector("#app");
const webPicker = document.querySelector("#web-files");
const native = isTauri();
const state = {
  view: "library",
  inspectorTab: "details",
  currentPath: null,
  filter: "all",
  search: "",
  files: [],
  selected: new Set(),
  inspectorOpen: true,
  busy: false,
  report: null,
  websiteReport: null,
  settings: {
    autoSave: false,
    exportDirectory: "",
    preserveOrientation: true,
    rememberLibrary: true
  },
  browserFiles: new Map()
};

const icons = {
  library: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  scan: '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2"/>',
  metadata: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="m19.4 15 1.1 1.9-1.8 3.1-2.2-.4a8 8 0 0 1-1.9 1.1l-.8 2.1h-3.6l-.8-2.1a8 8 0 0 1-1.9-1.1l-2.2.4-1.8-3.1L4.6 15a8 8 0 0 1 0-2l-1.1-1.9 1.8-3.1 2.2.4a8 8 0 0 1 1.9-1.1l.8-2.1h3.6l.8 2.1a8 8 0 0 1 1.9 1.1l2.2-.4 1.8 3.1-1.1 1.9a8 8 0 0 1 0 2Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4"/><path d="M20 16.5v3A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z"/>',
  close: '<path d="m18 6-12 12M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  video: '<rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 4-3v10l-4-3"/>',
  audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  crop: '<path d="M6 3v12a3 3 0 0 0 3 3h12"/><path d="M18 21V9a3 3 0 0 0-3-3H3"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5A7 7 0 0 0 18.4 15"/>',
  external: '<path d="M14 3h7v7m-1-6-9 9"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  harddrive: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15h.01M11 15h.01M3 11h18"/>',
  downloadFolder: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/>'
};

function icon(name, size = 16) {
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || icons.file) + '</svg>';
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char]);
}
function formatBytes(value) {
  if (!Number.isFinite(Number(value))) return "—";
  let n = Number(value), unit = 0;
  const units = ["B", "KB", "MB", "GB", "TB"];
  while (n >= 1024 && unit < units.length - 1) { n /= 1024; unit++; }
  return (unit && n < 10 ? n.toFixed(1) : Math.round(n)) + " " + units[unit];
}
function toast(message) {
  let node = document.querySelector(".toast");
  if (!node) { node = document.createElement("div"); node.className = "toast"; document.body.append(node); }
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove("show"), 3400);
}
function selectedFiles() {
  return state.files.filter(item => state.selected.has(item.path || item.id));
}
function currentFile() {
  return state.files.find(item => (item.path || item.id) === state.currentPath) || selectedFiles()[0] || null;
}
function setView(view) {
  state.view = view;
  render();
}
function updateHeader() {
  const titles = {
    library: ["LIBRARY", "Your media library", "Browse, inspect and process files without uploading your media."],
    image: ["IMAGE STUDIO", "Image editor", "Resize, crop and adjust selected images, then export copies."],
    ai: ["PROVENANCE & AI SIGNALS", "AI signal checker", "Review embedded provenance, generator fingerprints and evidence. Not an authorship verdict."],
    website: ["PUBLIC WEBSITE AUDIT", "Website signal audit", "Check a public page for metadata, disclosure and repetitive-template signals."],
    settings: ["PREFERENCES", "Settings", "Control export behaviour, local storage and processing tools."]
  };
  const item = titles[state.view] || titles.library;
  document.querySelector("#eyebrow").textContent = "XVSMDR / " + item[0];
  document.querySelector("#page-title").textContent = item[1];
  document.querySelector("#page-subtitle").textContent = item[2];
  document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === state.view));
}
function renderStats() {
  const counts = { all: state.files.length, image: 0, video: 0, audio: 0, document: 0, other: 0, exports: 0 };
  for (const item of state.files) {
    const kind = item.kind || classifyFile(item.name, item.mime);
    counts[kind] = (counts[kind] || 0) + 1;
    if (["pdf","document","presentation","spreadsheet"].includes(kind)) counts.document++;
    if (item.last_export) counts.exports++;
  }
  document.querySelector("#stat-files").textContent = counts.all;
  document.querySelector("#stat-images").textContent = counts.image;
  document.querySelector("#stat-media").textContent = counts.video + counts.audio;
  document.querySelector("#stat-exports").textContent = counts.exports;
  const saveButton = document.querySelector("#save-exports");
  if (saveButton) saveButton.classList.toggle("visible", state.files.some(item => Boolean(item.last_export || item.browserExport)));
  document.querySelectorAll("[data-filter]").forEach(button => {
    const key = button.dataset.filter;
    const label = key === "all" ? "All files" : key[0].toUpperCase() + key.slice(1) + "s";
    button.textContent = label + " · " + (counts[key] || 0);
    button.classList.toggle("active", state.filter === key);
  });
}
function visibleFiles() {
  const query = state.search.trim().toLowerCase();
  return state.files.filter(item => {
    const type = item.kind || classifyFile(item.name, item.mime);
    return (state.filter === "all" || (state.filter === "document" ? ["pdf","document","presentation","spreadsheet"].includes(type) : type === state.filter)) && (!query || item.name.toLowerCase().includes(query));
  });
}
function thumb(item) {
  if (item.kind === "image" && item.preview) return '<img class="file-thumb-img" loading="lazy" src="' + escapeHtml(item.preview) + '" alt="">';
  const kind = item.kind === "image" ? "image" : item.kind === "video" ? "video" : item.kind === "audio" ? "audio" : "file";
  return '<div class="file-placeholder">' + icon(kind, 29) + '<span>' + escapeHtml((item.extension || item.name.split(".").pop() || "FILE").toUpperCase()) + '</span></div>';
}
function renderLibrary() {
  const list = visibleFiles();
  const selected = selectedFiles();
  const grid = document.querySelector("#library-grid");
  if (!list.length) {
    grid.innerHTML = '<div class="empty-state"><div class="empty-icon">' + icon("folder", 27) + '</div><h3>Your workspace is ready</h3><p>Add files or a folder. XVSMDR keeps your source files where they are.</p><button class="button primary" data-action="add-files">' + icon("plus", 15) + ' Add files</button></div>';
  } else {
    grid.innerHTML = '<div class="masonry">' + list.map(item => {
      const key = item.path || item.id;
      return '<article class="media-card ' + (state.selected.has(key) ? "selected" : "") + '" data-card="' + escapeHtml(key) + '"><div class="media-card-visual" data-action="open-card" data-key="' + escapeHtml(key) + '">' + thumb(item) + '<div class="card-overlay"><button class="round-action" data-action="toggle-selection" data-key="' + escapeHtml(key) + '" aria-label="Select file">' + (state.selected.has(key) ? icon("check", 15) : "") + '</button><button class="round-action" data-action="inspect-file" data-key="' + escapeHtml(key) + '" aria-label="Inspect file">' + icon("scan", 15) + '</button></div></div><div class="media-card-info"><strong title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</strong><div><span>' + formatBytes(item.size) + ' · ' + escapeHtml((item.kind || "file").toUpperCase()) + '</span><span class="status ' + (item.status === "error" ? "error" : item.status === "done" ? "done" : "") + '">' + escapeHtml(item.status || "Ready") + '</span></div></div></article>';
    }).join("") + '</div>';
  }
  const bar = document.querySelector("#selection-bar");
  bar.innerHTML = selected.length ? '<span><b>' + selected.length + '</b> selected</span><div class="grow"></div><button class="button subtle" data-action="inspect-selected">' + icon("scan", 14) + ' Inspect</button><button class="button subtle" data-action="edit-metadata">' + icon("edit", 14) + ' Edit metadata</button><button class="button danger" data-action="clean-selected">' + icon("shield", 14) + ' Clean metadata</button>' : "";
  renderStats();
}
function detailRows(values) {
  return Object.entries(values || {}).filter(([,v]) => v !== null && v !== undefined && String(v).trim() !== "").slice(0, 80).map(([key,value]) =>
    '<div class="metadata-row"><span>' + escapeHtml(key) + '</span><b>' + escapeHtml(Array.isArray(value) ? value.join(", ") : typeof value === "object" ? JSON.stringify(value) : value) + '</b></div>'
  ).join("");
}
function renderInspector() {
  const pane = document.querySelector("#inspector");
  const item = currentFile();
  pane.classList.toggle("closed", !state.inspectorOpen);
  document.querySelector("#workspace").classList.toggle("inspector-closed", !state.inspectorOpen);
  document.querySelector("#inspector-title").textContent = state.view === "settings" ? "Preferences" : state.view === "website" ? "Audit report" : item ? item.name : "Inspector";
  document.querySelector("#inspector-subtitle").textContent = item ? formatBytes(item.size) + " · " + (item.kind || "file") : "Select a file to inspect details.";
  document.querySelectorAll("[data-inspector-tab]").forEach(button => button.classList.toggle("active", button.dataset.inspectorTab === state.inspectorTab));
  if (state.view === "settings") { pane.querySelector(".inspector-content").innerHTML = '<div class="inspector-empty">Preferences are shown in the main workspace.</div>'; return; }
  if (state.view === "website") { pane.querySelector(".inspector-content").innerHTML = state.websiteReport ? websiteReportHtml(state.websiteReport) : '<div class="inspector-empty">Run a website audit to see its findings here.</div>'; return; }
  if (state.view === "image") { pane.querySelector(".inspector-content").innerHTML = '<div class="inspector-empty">Image settings are available in the main editor. Original files are never overwritten.</div>'; return; }
  if (!item) { pane.querySelector(".inspector-content").innerHTML = '<div class="inspector-empty">' + icon("info", 24) + '<p>Select one or more files in the library to inspect, edit or clean them.</p></div>'; return; }
  const report = item.report;
  if (state.inspectorTab === "metadata") {
    pane.querySelector(".inspector-content").innerHTML = report ? '<div class="section-title">Embedded metadata</div><div class="metadata-list">' + detailRows(report.metadata) + '</div><div class="helper">Empty or missing fields are not proof that a file is human-created.</div>' : '<div class="inspector-empty">Metadata has not been inspected yet.<button class="button primary full" data-action="inspect-selected">Inspect file</button></div>';
  } else if (state.inspectorTab === "ai") {
    pane.querySelector(".inspector-content").innerHTML = report ? aiReportHtml(report.ai_assessment) : '<div class="inspector-empty">Run Inspect to collect metadata and provenance indicators.</div>';
  } else {
    pane.querySelector(".inspector-content").innerHTML = '<div class="inspector-preview">' + thumb(item) + '</div><div class="section-title">File information</div><div class="detail-grid"><div><small>Size</small><b>' + formatBytes(item.size) + '</b></div><div><small>Type</small><b>' + escapeHtml((item.kind || "file").toUpperCase()) + '</b></div><div><small>Modified</small><b>' + escapeHtml(item.modified_at || "—") + '</b></div><div><small>SHA-256</small><b class="hash">' + escapeHtml(report?.sha256 || "Not calculated") + '</b></div></div><div class="section-title">Quick actions</div><button class="button primary full" data-action="inspect-selected">' + icon("scan", 14) + ' Inspect metadata & provenance</button><button class="button subtle full" data-action="edit-metadata">' + icon("edit", 14) + ' Add / edit metadata</button><button class="button subtle full" data-action="clean-selected">' + icon("shield", 14) + ' Create cleaned copy</button>' + (report ? c2paHtml(report.c2pa) : "") + (item.last_export ? '<div class="export-result"><span>Latest export</span><b>' + escapeHtml(item.last_export) + '</b></div>' : "");
  }
}
function aiReportHtml(result) {
  if (!result) return '<div class="inspector-empty">No AI signal report available.</div>';
  return '<div class="ai-summary"><div class="eyebrow-small">EVIDENCE SUMMARY</div><h3>' + escapeHtml(result.label || "Inconclusive") + '</h3><p>' + escapeHtml(result.level || "inconclusive") + '</p></div><div class="section-title">Indicators</div>' + ((result.indicators || []).length ? result.indicators.map(entry => '<div class="signal-row"><span class="signal-dot ' + escapeHtml(entry.strength || "low") + '"></span><div><b>' + escapeHtml(entry.kind) + '</b><p>' + escapeHtml(entry.detail) + '</p></div></div>').join("") : '<div class="inspector-empty compact">No obvious indicators were found in the inspected evidence.</div>') + '<div class="caveat">' + escapeHtml(result.caveat || "No definitive authorship decision can be made from this report.") + '</div>';
}
function c2paHtml(c2pa) {
  if (!c2pa) return "";
  return '<div class="section-title">Content Credentials</div><div class="credential-row"><b>' + escapeHtml(c2pa.state || "Not checked") + '</b><span>' + escapeHtml(c2pa.summary || "No manifest information returned.") + '</span></div>';
}
function websiteReportHtml(report) {
  return '<div class="section-title">Page findings</div><div class="detail-grid"><div><small>Title</small><b>' + escapeHtml(report.title || "Not found") + '</b></div><div><small>Word sample</small><b>' + escapeHtml(report.word_count || 0) + '</b></div></div><div class="ai-summary"><div class="eyebrow-small">HEURISTIC INDICATORS</div><h3>' + escapeHtml(report.label || "No conclusion") + '</h3><p>Indicator score: ' + escapeHtml(report.score ?? "—") + '/100</p></div>' + (report.indicators || []).map(text => '<div class="signal-row"><span class="signal-dot low"></span><div><p>' + escapeHtml(text) + '</p></div></div>').join("") + '<div class="caveat">' + escapeHtml(report.caveat || "A single page cannot establish the origin or quality of a whole website.") + '</div>';
}
function settingsView() {
  const browser = !native;
  return '<div class="settings-block"><div class="section-title">Export behaviour</div><label class="setting-row"><span><b>Auto-save exports</b><small>' +
    (browser ? 'Available in the native Mac and Windows apps. In the web version, exports are downloaded when you choose Save exports.' : 'When enabled, successful operations copy files directly into your export folder.') +
    '</small></span><input id="auto-save" type="checkbox" ' + (state.settings.autoSave ? "checked" : "") + (browser ? " disabled" : "") + '></label><div class="field-label">Export folder</div><div class="path-box">' + escapeHtml(state.settings.exportDirectory || (browser ? "Available in the native desktop app" : "Not selected")) + '</div><button class="button subtle full" data-action="choose-export-folder" ' + (browser ? "disabled" : "") + '>' + icon("folder", 14) + ' Choose export folder</button><div class="section-title">Processing</div><label class="setting-row"><span><b>Preserve image orientation & color profile</b><small>Keep these where the format and processor support preservation.</small></span><input id="preserve-orientation" type="checkbox" ' + (state.settings.preserveOrientation ? "checked" : "") + '></label><label class="setting-row"><span><b>Remember local library</b><small>' + (browser ? 'Store selected file copies in this browser when IndexedDB quota permits.' : 'Keep file paths and reports in the private local app database.') + '</small></span><input id="remember-library" type="checkbox" ' + (state.settings.rememberLibrary ? "checked" : "") + '></label><div class="caveat">XVSMDR does not upload local files. Website audits contact the public URL you enter. AI signals are evidence indicators, not proof of authorship.</div></div>';
}

let browserExifPromise = null;
let browserDatabasePromise = null;
function openBrowserDatabase() {
  if (browserDatabasePromise) return browserDatabasePromise;
  browserDatabasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open("xvsmdr-local-library", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { browserDatabasePromise = null; reject(request.error || new Error("Local browser storage could not be opened.")); };
  });
  return browserDatabasePromise;
}
async function storeBrowserFile(id, file) {
  const db = await openBrowserDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put({ id, name:file.name, type:file.type, lastModified:file.lastModified, blob:file });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Browser storage quota may be full."));
    tx.onabort = () => reject(tx.error || new Error("Browser storage write was cancelled."));
  });
}
async function restoreBrowserFile(id) {
  const db = await openBrowserDatabase();
  const record = await new Promise((resolve, reject) => {
    const tx = db.transaction("files", "readonly");
    const request = tx.objectStore("files").get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("Could not restore local file."));
  });
  if (!record || !record.blob) return null;
  return new File([record.blob], record.name, { type: record.type || "", lastModified: record.lastModified || Date.now() });
}
async function getBrowserFile(item) {
  const id = item.path || item.id;
  if (state.browserFiles.has(id)) return state.browserFiles.get(id);
  const file = await restoreBrowserFile(id);
  if (file) state.browserFiles.set(id, file);
  return file;
}
async function getBrowserExifTool() {
  if (!browserExifPromise) {
    browserExifPromise = import("https://esm.sh/@colorhythm/exiftool-wasm@1.0.9").catch(error => {
      browserExifPromise = null;
      throw new Error("The browser metadata engine could not load. Check your connection and retry. " + error.message);
    });
  }
  return browserExifPromise;
}
const BROWSER_METADATA_MAX = 75 * 1024 * 1024;

async function loadLibrary() {
  if (native) {
    try { state.files = await invoke("list_library"); }
    catch (error) { toast("Could not open the local library: " + error); }
  } else {
    try {
      const raw = localStorage.getItem("xvsmdr-browser-index");
      if (raw) {
        state.files = JSON.parse(raw).map(item => ({ ...item, browserOnly: true, status: "Restoring local file…" }));
        for (const item of state.files) {
          try {
            const file = await restoreBrowserFile(item.id);
            if (file) {
              state.browserFiles.set(item.id, file);
              item.status = "Ready (stored on this browser)";
              if (file.type.startsWith("image/")) item.preview = URL.createObjectURL(file);
            } else item.status = "Re-select file to inspect";
          } catch { item.status = "Re-select file to inspect"; }
        }
      }
    } catch (error) { toast("Browser local storage could not be restored: " + error.message); }
  }
  render();
}
function persistBrowserIndex() {
  if (native) return;
  const index = state.files.map(({id,name,size,kind,extension}) => ({id,name,size,kind,extension}));
  try { localStorage.setItem("xvsmdr-browser-index", JSON.stringify(index)); } catch {}
}
async function addFiles() {
  if (state.busy) return;
  if (native) {
    try {
      const picked = await openDialog({ multiple: true, directory: false, title: "Add media and documents" });
      if (!picked || !picked.length) return;
      const added = await invoke("add_files_to_library", { paths: picked });
      state.files = mergeByPath(state.files, added);
      added.forEach(item => state.selected.add(item.path));
      render();
      toast("Added " + added.length + " item(s) to your local library.");
    } catch (error) { toast("Could not add files: " + error); }
  } else {
    webPicker.click();
  }
}
function mergeByPath(existing, incoming) {
  const map = new Map(existing.map(item => [item.path || item.id, item]));
  incoming.forEach(item => map.set(item.path || item.id, item));
  return Array.from(map.values());
}
async function addBrowserFiles(fileList) {
  const files = Array.from(fileList || []);
  let stored = 0, sessionOnly = 0;
  for (const file of files) {
    const id = "browser-" + crypto.randomUUID();
    const item = { id, path: id, name: file.name, size: file.size, mime: file.type, kind: classifyFile(file.name, file.type), status: "Ready (browser mode)", browserOnly: true, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null };
    state.files.push(item); state.browserFiles.set(id, file); state.selected.add(id);
    try { await storeBrowserFile(id, file); stored++; }
    catch { item.status = "Session only (browser quota)"; sessionOnly++; }
  }
  persistBrowserIndex(); render();
  toast("Added " + files.length + " file(s). " + stored + " stored locally; " + sessionOnly + " are session-only due to browser storage limits.");
}
async function inspectSelected() {
  const targets = selectedFiles();
  if (!targets.length) { toast("Select at least one file first."); return; }
  if (!native) {
    await runSequential(targets, async item => {
      const file = await getBrowserFile(item);
      if (!file) throw new Error("Re-select this file before inspecting it.");
      if (file.size > BROWSER_METADATA_MAX) throw new Error("Browser metadata inspection is limited to 75 MB per file. Use the desktop app for larger files.");
      const tool = await getBrowserExifTool();
      const parsed = await tool.parseMetadata(file, {
        args: ["-m","-q","-j","-G1","-a","-s","-n"],
        transform: raw => JSON.parse(raw)
      });
      if (!parsed.success) throw new Error(parsed.error || "Metadata inspection failed for this format.");
      const metadata = Array.isArray(parsed.data) ? parsed.data[0] : parsed.data;
      let sample = "";
      if (["txt","md","csv"].includes(item.name.split(".").pop().toLowerCase()) && file.size <= 1024 * 1024) sample = await file.text();
      item.report = {
        name:item.name,size:item.size,kind:item.kind,metadata:metadata || {},
        c2pa:{state:"not_checked",summary:"C2PA cryptographic validation is available in the native desktop build."},
        ai_assessment:analyzeAiSignals({tags:metadata || {},text:sample})
      };
      item.status = "Inspected (browser)";
    }, "Inspecting files");
    return;
  }
  await runSequential(targets, async item => {
    const report = await invoke("inspect_file", { path: item.path });
    item.report = report;
    item.status = "Inspected";
  }, "Inspecting files");
}
async function cleanSelected() {
  const targets = selectedFiles();
  if (!targets.length) { toast("Select files before cleaning."); return; }
  const confirmed = window.confirm("Create cleaned copies of " + targets.length + " selected file(s)? The originals will never be overwritten.");
  if (!confirmed) return;
  if (!native) {
    await runSequential(targets, async item => {
      const file = await getBrowserFile(item);
      if (!file) throw new Error("Re-select this file before cleaning.");
      if (file.size > BROWSER_METADATA_MAX) throw new Error("Browser cleaning is limited to 75 MB per file. Use the desktop app for larger files.");
      const tool = await getBrowserExifTool();
      const args = ["-m","-q","-all="];
      if (state.settings.preserveOrientation && item.kind === "image") args.push("-TagsFromFile","@","-Orientation","-ICC_Profile");
      const result = await tool.writeMetadata(file, {}, { args });
      if (!result.success) throw new Error(result.error || "This format does not support browser-side metadata rewriting.");
      item.browserExport = new Blob([result.data], { type:file.type || "application/octet-stream" });
      item.browserExportName = "cleaned_" + item.name;
      item.status = "Cleaned copy ready";
    }, "Cleaning metadata");
    return;
  }
  await runSequential(targets, async item => {
    const result = await invoke("clean_file", {
      path: item.path,
      autoSave: Boolean(state.settings.autoSave),
      exportDirectory: state.settings.exportDirectory || null,
      preserveOrientation: Boolean(state.settings.preserveOrientation)
    });
    item.last_export = result.output_path;
    item.status = result.auto_saved ? "Export saved" : "Export ready";
  }, "Cleaning metadata");
}
async function saveExports() {
  if (!native) {
    const exports = state.files.filter(item => item.browserExport instanceof Blob);
    if (!exports.length) { toast("No browser exports are ready."); return; }
    for (const item of exports) {
      const url = URL.createObjectURL(item.browserExport);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = item.browserExportName || ("xvsmdr_" + item.name);
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    toast("Downloaded " + exports.length + " browser export(s).");
    return;
  }
  try {
    const folder = await openDialog({ directory: true, multiple: false, title: "Choose where to save XVSMDR exports" });
    if (!folder) return;
    const result = await invoke("save_pending_exports", { destination: folder });
    toast("Saved " + result.saved + " export(s) to your chosen folder.");
    await loadLibrary();
  } catch (error) { toast("Could not save exports: " + error); }
}
async function editMetadata() {
  const targets = selectedFiles();
  if (!targets.length) { toast("Select at least one file first."); return; }
  if (targets.some(item => !item.report)) {
    await inspectSelected();
    if (targets.some(item => !item.report)) { toast("Some selected files could not be inspected. Review their errors first."); return; }
  }
  const item = targets[0];
  const existing = item.report?.metadata || {};
  const current = tag => {
    const key = Object.keys(existing).find(name => name.toLowerCase().endsWith(tag.toLowerCase()));
    return key ? String(existing[key] ?? "") : "";
  };
  const fields = [
    ["Title","Title",current("Title")],
    ["ImageDescription","Description",current("ImageDescription")],
    ["Artist","Creator / artist",current("Artist")],
    ["Copyright","Copyright",current("Copyright")],
    ["Make","Camera make",current("Make")],
    ["Model","Camera model",current("Model")],
    ["LensModel","Lens model",current("LensModel")],
    ["DateTimeOriginal","Date taken",current("DateTimeOriginal")],
    ["ISO","ISO",current("ISO")],
    ["FNumber","Aperture / f-number",current("FNumber")],
    ["ExposureTime","Shutter speed",current("ExposureTime")],
    ["FocalLength","Focal length",current("FocalLength")]
  ];
  const modal = document.createElement("div");
  modal.className = "xvsmdr-modal-backdrop";
  modal.innerHTML = `
    <section class="xvsmdr-modal" role="dialog" aria-modal="true" aria-labelledby="metadata-dialog-title">
      <header class="xvsmdr-modal-head">
        <div><span class="eyebrow-small">METADATA STUDIO</span><h2 id="metadata-dialog-title">Edit file information</h2>
        <p>Values are applied to ${targets.length} selected file(s). A new copy is created for each file.</p></div>
        <button type="button" class="modal-x" data-modal-close aria-label="Close">×</button>
      </header>
      <form id="metadata-editor-form">
        <div class="metadata-editor-grid">
          ${fields.map(([tag,label,value]) => `
            <label class="metadata-edit-field ${tag === "ImageDescription" ? "wide" : ""}">
              <span>${label}</span>
              ${tag === "ImageDescription"
                ? `<textarea name="${tag}" rows="3" placeholder="Enter ${label.toLowerCase()}">${escapeHtml(value)}</textarea>`
                : `<input name="${tag}" value="${escapeHtml(value)}" placeholder="Enter ${label.toLowerCase()}">`}
            </label>`).join("")}
        </div>
        <div class="readonly-camera"><span><b>Shutter count</b><small>Read-only. Only displayed when the source file contains a manufacturer shutter-count tag.</small></span><strong>${escapeHtml(current("ShutterCount") || current("ImageCount") || "Not recorded")}</strong></div>
        <p class="metadata-editor-note">Blank fields are left unchanged. Camera values you enter are not proof of original capture. Original files are never overwritten.</p>
        <footer class="xvsmdr-modal-actions">
          <button class="button subtle" type="button" data-modal-close>Cancel</button>
          <button class="button primary" type="submit">Apply to ${targets.length} selected file(s)</button>
        </footer>
      </form>
    </section>`;
  document.body.append(modal);
  const close = () => modal.remove();
  modal.querySelectorAll("[data-modal-close]").forEach(button => button.addEventListener("click", close));
  modal.addEventListener("click", event => { if (event.target === modal) close(); });
  modal.querySelector("#metadata-editor-form").addEventListener("submit", async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tags = {};
    for (const [key,value] of form.entries()) {
      if (String(value).trim()) tags[key] = String(value).trim();
    }
    if (!Object.keys(tags).length) { toast("Enter at least one metadata value."); return; }
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "Applying metadata…";
    await runSequential(targets, async target => {
      if (native) {
        const result = await invoke("write_metadata", {
          path: target.path,
          tags,
          autoSave: Boolean(state.settings.autoSave),
          exportDirectory: state.settings.exportDirectory || null
        });
        target.last_export = result.output_path;
        target.status = result.auto_saved ? "Export saved" : "Metadata copy ready";
      } else {
        const file = await getBrowserFile(target);
        if (!file) throw new Error("Re-select this file before editing metadata.");
        if (file.size > BROWSER_METADATA_MAX) throw new Error("Browser metadata editing is limited to 75 MB per file. Use the desktop app for larger files.");
        const tool = await getBrowserExifTool();
        const result = await tool.writeMetadata(file, tags, { args:["-m","-q"] });
        if (!result.success) throw new Error(result.error || "This format does not support browser-side metadata writing.");
        target.browserExport = new Blob([result.data], { type:file.type || "application/octet-stream" });
        target.browserExportName = "metadata_" + target.name;
        target.status = "Metadata copy ready";
      }
    }, "Writing metadata");
    close();
  });
  modal.querySelector("input")?.focus();
}
async function resizeSelectedImages() {
  const targets = selectedFiles().filter(item => item.kind === "image");
  if (!targets.length) { toast("Select at least one image in the library."); return; }
  const form = document.querySelector("#image-editor-form");
  if (!form) { toast("Image editor settings are unavailable."); return; }
  const values = Object.fromEntries(new FormData(form).entries());
  const width = Number(values.width);
  const quality = Math.max(40, Math.min(100, Number(values.quality) || 92));
  const brightness = Math.max(-100, Math.min(100, Number(values.brightness) || 0));
  const contrast = Math.max(-80, Math.min(80, Number(values.contrast) || 0));
  const rotation = Number(values.rotation) || 0;
  if (!Number.isFinite(width) || width < 64 || width > 10000) {
    toast("Output width must be between 64 and 10,000 pixels."); return;
  }
  if (values.ratio === "custom" && !/^\s*\d+(?:\.\d+)?\s*:\s*\d+(?:\.\d+)?\s*$/.test(values.customRatio || "")) {
    toast("Enter a custom ratio such as 4:5."); return;
  }
  if (native) {
    await runSequential(targets, async item => {
      const result = await invoke("resize_image", {
        path: item.path,
        ratio: values.ratio,
        customRatio: values.ratio === "custom" ? values.customRatio : null,
        width,
        fit: values.fit,
        outputFormat: values.outputFormat,
        quality,
        rotation,
        flipHorizontal: values.flipHorizontal === "true",
        brightness,
        contrast,
        autoSave: Boolean(state.settings.autoSave),
        exportDirectory: state.settings.exportDirectory || null
      });
      item.last_export = result.output_path;
      item.status = result.auto_saved ? "Export saved" : "Image export ready";
    }, "Resizing images");
    return;
  }
  await runSequential(targets, async item => {
    const file = state.browserFiles.get(item.id);
    if (!file) throw new Error("Re-select this file in browser mode before editing.");
    if (file.size > 150 * 1024 * 1024) throw new Error("Browser editing is limited to files under 150 MB. Use the desktop app for larger files.");
    const bitmap = await createImageBitmap(file);
    try {
      const angle = ((rotation % 360) + 360) % 360;
      const sw = angle % 180 ? bitmap.height : bitmap.width;
      const sh = angle % 180 ? bitmap.width : bitmap.height;
      if (sw * sh > 40_000_000) throw new Error("This image exceeds the 40 megapixel browser safety limit. Use the desktop app.");
      const source = document.createElement("canvas");
      source.width = sw; source.height = sh;
      const sourceContext = source.getContext("2d");
      sourceContext.translate(sw / 2, sh / 2);
      sourceContext.rotate(angle * Math.PI / 180);
      sourceContext.scale(values.flipHorizontal === "true" ? -1 : 1, 1);
      sourceContext.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
      const ratio = values.ratio === "custom" ? values.customRatio : values.ratio;
      const ratioParts = ratio === "original" ? null : ratio.split(":").map(Number);
      const targetRatio = ratioParts ? ratioParts[0] / ratioParts[1] : sw / sh;
      const outWidth = width, outHeight = Math.max(1, Math.round(width / targetRatio));
      if (outWidth * outHeight > 40_000_000) throw new Error("Requested output exceeds 40 megapixels.");
      const canvas = document.createElement("canvas");
      canvas.width = outWidth; canvas.height = outHeight;
      const ctx = canvas.getContext("2d", { alpha: values.outputFormat !== "image/jpeg" });
      if (values.outputFormat === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, outWidth, outHeight); }
      ctx.filter = "brightness(" + (100 + brightness) + "%) contrast(" + (100 + contrast) + "%)";
      if (values.fit === "cover") {
        const sourceRatio = sw / sh;
        let sx = 0, sy = 0, cropW = sw, cropH = sh;
        if (sourceRatio > targetRatio) { cropW = sh * targetRatio; sx = (sw - cropW) / 2; }
        else { cropH = sw / targetRatio; sy = (sh - cropH) / 2; }
        ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, outWidth, outHeight);
      } else {
        const scale = Math.min(outWidth / sw, outHeight / sh);
        const drawW = sw * scale, drawH = sh * scale;
        ctx.drawImage(source, (outWidth - drawW) / 2, (outHeight - drawH) / 2, drawW, drawH);
      }
      const blob = await new Promise((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error("Image export failed")),
        values.outputFormat,
        quality / 100
      ));
      const extension = values.outputFormat === "image/png" ? "png" : values.outputFormat === "image/webp" ? "webp" : "jpg";
      const stem = item.name.replace(/\.[^.]+$/, "");
      item.browserExport = blob;
      item.browserExportName = stem + "_" + String(ratio).replace(":", "x") + "." + extension;
      item.status = "Image export ready";
      source.width = 1; source.height = 1; canvas.width = 1; canvas.height = 1;
    } finally { bitmap.close(); }
  }, "Resizing images");
}

async function auditWebsite() {
  const input = document.querySelector("#website-url");
  const url = input.value.trim();
  if (!url) { toast("Enter a public website URL."); return; }
  if (!native) { toast("Website audit runs in the native app so redirects and private-network destinations can be checked safely."); return; }
  state.busy = true;
  render();
  try {
    state.websiteReport = await invoke("audit_website", { url });
    render();
    toast("Website audit complete. Review the evidence and caveats.");
  } catch (error) { toast("Website audit failed: " + error); }
  finally { state.busy = false; render(); }
}
async function runSequential(targets, worker, label) {
  if (state.busy) return;
  state.busy = true;
  state.view = "library";
  render();
  let done = 0, failures = 0;
  for (const item of targets) {
    item.status = "Working…";
    render();
    try { await worker(item); }
    catch (error) { item.status = "Error"; item.error = String(error); failures++; }
    done++;
    document.querySelector("#job-status").textContent = label + " · " + done + " of " + targets.length;
  }
  state.busy = false;
  render();
  toast(label + " finished: " + (done - failures) + " succeeded, " + failures + " failed.");
}
function renderAiPage() {
  const selected = selectedFiles();
  return '<div class="tool-page"><div class="tool-hero"><span class="eyebrow-small">PROVENANCE WORKBENCH</span><h2>What evidence is inside this file?</h2><p>Scan embedded tags, C2PA Content Credentials and known generator fingerprints. Results are evidence-based and never presented as certainty.</p><button class="button primary" data-action="inspect-selected" ' + (!selected.length ? "disabled" : "") + '>' + icon("scan", 15) + ' Scan selected files (' + selected.length + ')</button></div><div class="tool-columns"><div class="tool-card"><h3>Verified provenance</h3><p>C2PA manifest presence, validation state and declared edit actions where supported.</p></div><div class="tool-card"><h3>Metadata indicators</h3><p>Generator names, prompt-like fields, model identifiers and authoring software tags.</p></div><div class="tool-card"><h3>Content signals</h3><p>Limited text-style indicators for document formats where extractable text is supported.</p></div></div><div class="caveat wide">No metadata is not proof of human creation. AI detectors can be wrong, especially after re-encoding, editing, screenshots or metadata stripping.</div></div>';
}
function renderWebsitePage() {
  return '<div class="tool-page"><div class="tool-hero"><span class="eyebrow-small">PUBLIC-PAGE REVIEW</span><h2>Audit a website for low-quality automation signals</h2><p>XVSMDR checks a single public page for metadata, disclosure, repeated generic copy and template signals. It does not crawl the whole domain by default.</p><div class="website-input"><input id="website-url" type="url" placeholder="https://example.com" /><button class="button primary" data-action="audit-website" ' + (state.busy ? "disabled" : "") + '>' + icon("globe", 15) + ' Audit page</button></div><p class="helper">The request is made from your computer. Local/private network destinations and unsafe redirects are blocked.</p></div>' + (state.websiteReport ? '<div class="tool-card website-result"><h3>' + escapeHtml(state.websiteReport.label) + '</h3>' + websiteReportHtml(state.websiteReport) + '</div>' : "") + '</div>';
}
function renderImagePage() {
  const imageCount = selectedFiles().filter(item => item.kind === "image").length;
  const ratios = [["original","Original"],["1:1","Square"],["4:5","Portrait"],["3:4","3:4"],["3:2","Landscape"],["16:9","Wide"],["9:16","Story"],["custom","Custom"]];
  return '<div class="tool-page"><div class="tool-hero"><span class="eyebrow-small">IMAGE STUDIO</span><h2>Resize and compose image exports</h2><p>Choose a frame, output size and format. The editor creates new files and never changes the originals. Desktop processing runs natively, one image at a time.</p></div><form id="image-editor-form" class="image-editor-card"><div class="section-title">Aspect ratio</div><div class="image-ratio-grid">' +
    ratios.map(([value,label]) => '<label class="image-ratio"><input type="radio" name="ratio" value="' + value + '" ' + (value === "original" ? "checked" : "") + '><span class="ratio-outline" data-ratio="' + value + '"></span><b>' + label + '</b></label>').join("") +
    '</div><div class="image-editor-fields"><label><span>Custom ratio (width:height)</span><input name="customRatio" value="4:5" placeholder="4:5"></label><label><span>Output width (pixels)</span><input name="width" type="number" min="64" max="10000" value="2048"></label><label><span>Crop behaviour</span><select name="fit"><option value="cover">Fill frame · crop edges</option><option value="contain">Fit entire image · no crop</option></select></label><label><span>Output format</span><select name="outputFormat"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label><label><span>JPEG quality</span><input name="quality" type="number" min="40" max="100" value="92"></label><label><span>Rotation</span><select name="rotation"><option value="0">0°</option><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270°</option></select></label><label><span>Flip</span><select name="flipHorizontal"><option value="false">No flip</option><option value="true">Horizontal</option></select></label><label><span>Brightness (-100 to 100)</span><input name="brightness" type="number" min="-100" max="100" value="0"></label><label><span>Contrast (-80 to 80)</span><input name="contrast" type="number" min="-80" max="80" value="0"></label></div><div class="image-editor-footer"><span>' + imageCount + ' selected image(s) ready for editing.</span><button class="button primary" type="button" data-action="resize-selected" ' + (imageCount ? "" : "disabled") + '>Export resized images</button></div><p class="helper">Desktop safety limits: 40 megapixels per output and a 512 MiB decoder allocation budget. Some RAW, HEIC or animated formats may require conversion. Browser mode has stricter practical limits.</p></form></div>';
}
function renderSettingsPage() { return '<div class="settings-page">' + settingsView() + '<div class="tool-card"><h3>Privacy & storage</h3><p>Desktop library records live in a local SQLite database. Source media remains in its original location. Temporary and completed exports are stored locally until saved or cleared.</p><p>Web mode cannot access arbitrary local paths and cannot promise the same large-file processing capabilities as the desktop app.</p></div></div>'; }
function render() {
  updateHeader();
  renderStats();
  document.querySelector("#workspace").classList.toggle("inspector-closed", !state.inspectorOpen);
  document.querySelector("#library-tools").classList.toggle("hidden", state.view !== "library");
  document.querySelector("#library-grid").classList.toggle("hidden", state.view !== "library");
  document.querySelector("#selection-bar").classList.toggle("hidden", state.view !== "library");
  document.querySelector("#tool-page").innerHTML = state.view === "ai" ? renderAiPage() : state.view === "website" ? renderWebsitePage() : state.view === "settings" ? renderSettingsPage() : state.view === "image" ? renderImagePage() : "";
  if (state.view !== "library") {
    document.querySelector("#library-tools").classList.add("hidden");
    document.querySelector("#library-grid").classList.add("hidden");
    document.querySelector("#selection-bar").classList.add("hidden");
  }
  if (state.view === "library") renderLibrary();
  else document.querySelector("#selection-bar").innerHTML = "";
  document.querySelector("#job-status").textContent = state.busy ? "Processing one file at a time…" : "Ready";
  renderInspector();
}
async function chooseExportFolder() {
  if (!native) { toast("Choose an export folder from the desktop app."); return; }
  try {
    const folder = await openDialog({ directory: true, multiple: false, title: "Choose default export folder" });
    if (folder) { state.settings.exportDirectory = folder; saveSettings(); render(); }
  } catch (error) { toast("Folder selection failed: " + error); }
}
function loadSettings() {
  try { state.settings = { ...state.settings, ...JSON.parse(localStorage.getItem("xvsmdr-settings") || "{}") }; } catch {}
}
function saveSettings() {
  localStorage.setItem("xvsmdr-settings", JSON.stringify(state.settings));
  toast("Settings saved on this device.");
}
function bindEvents() {
  document.addEventListener("click", async event => {
    const control = event.target.closest("[data-action],[data-view],[data-filter],[data-inspector-tab]");
    if (!control) return;
    if (control.dataset.view) { setView(control.dataset.view); return; }
    if (control.dataset.filter) { state.filter = control.dataset.filter; render(); return; }
    if (control.dataset.inspectorTab) { state.inspectorTab = control.dataset.inspectorTab; renderInspector(); return; }
    const action = control.dataset.action;
    const key = control.dataset.key;
    if (action === "add-files") await addFiles();
    else if (action === "add-folder") {
      if (!native) { toast("Folder import is available in the desktop app."); return; }
      try { const folder = await openDialog({ directory: true, multiple: false }); if (folder) { const added = await invoke("add_folder_to_library", { folder }); state.files = mergeByPath(state.files, added); added.forEach(item => state.selected.add(item.path)); render(); } } catch (error) { toast("Folder import failed: " + error); }
    }
    else if (action === "toggle-selection") {
      state.currentPath = key;
      if (state.selected.has(key)) state.selected.delete(key); else state.selected.add(key);
      render();
    }
    else if (action === "open-card" || action === "inspect-file") {
      state.currentPath = key;
      if (!state.selected.has(key)) { state.selected.clear(); state.selected.add(key); }
      state.inspectorOpen = true;
      state.inspectorTab = "details";
      render();
    }
    else if (action === "inspect-selected") await inspectSelected();
    else if (action === "clean-selected") await cleanSelected();
    else if (action === "resize-selected") await resizeSelectedImages();
    else if (action === "select-visible") { visibleFiles().forEach(item => state.selected.add(item.path || item.id)); render(); }
    else if (action === "clear-selection") { state.selected.clear(); render(); }
    else if (action === "edit-metadata") await editMetadata();
    else if (action === "save-exports") await saveExports();
    else if (action === "audit-website") await auditWebsite();
    else if (action === "choose-export-folder") await chooseExportFolder();
    else if (action === "close-inspector") { state.inspectorOpen = false; render(); }
    else if (action === "open-inspector") { state.inspectorOpen = true; render(); }
    else if (action === "save-settings") saveSettings();
  });
  document.querySelector("#add-files").addEventListener("click", addFiles);
  document.querySelector("#save-exports").addEventListener("click", saveExports);
  document.querySelector("#search").addEventListener("input", event => { state.search = event.target.value; renderLibrary(); });
  webPicker.addEventListener("change", event => { addBrowserFiles(event.target.files); webPicker.value = ""; });
  document.addEventListener("change", event => {
    if (event.target.id === "auto-save") state.settings.autoSave = event.target.checked;
    if (event.target.id === "preserve-orientation") state.settings.preserveOrientation = event.target.checked;
    if (event.target.id === "remember-library") state.settings.rememberLibrary = event.target.checked;
    if (["auto-save","preserve-orientation","remember-library"].includes(event.target.id)) localStorage.setItem("xvsmdr-settings", JSON.stringify(state.settings));
  });
  const drop = document.querySelector("#dropzone");
  drop.addEventListener("dragover", event => { event.preventDefault(); drop.classList.add("dragging"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
  drop.addEventListener("drop", async event => {
    event.preventDefault(); drop.classList.remove("dragging");
    if (native) { toast("For desktop drag-and-drop, add paths using Add files or Add folder."); }
    else addBrowserFiles(event.dataTransfer.files);
  });
}
loadSettings();
bindEvents();
render();
loadLibrary();
