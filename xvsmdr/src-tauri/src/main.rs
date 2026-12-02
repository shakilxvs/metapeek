#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use c2pa::Reader;
use futures_util::StreamExt;
use infer::Infer;
use image::{imageops, DynamicImage, ExtendedColorType, ImageEncoder, ImageFormat, ImageReader, Limits};
use mime_guess::MimeGuess;
use regex::Regex;
use reqwest::{header, redirect::Policy, Client, StatusCode};
use rusqlite::{params, Connection, OptionalExtension};
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{Read, Write},
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Manager, State};
use url::Url;
use walkdir::WalkDir;
use zip::ZipArchive;

const MAX_WEBSITE_BYTES: usize = 2 * 1024 * 1024;
const MAX_TEXT_SAMPLE: usize = 1024 * 1024;
const HASH_BUFFER_BYTES: usize = 1024 * 1024;

struct AppState {
    db: Mutex<Connection>,
    data_dir: PathBuf,
}

#[derive(Debug, Serialize, Clone)]
struct LibraryEntry {
    path: String,
    name: String,
    size: u64,
    extension: String,
    mime: String,
    kind: String,
    modified_at: Option<String>,
    status: String,
    last_export: Option<String>,
}

#[derive(Debug, Serialize)]
struct C2paReport {
    state: String,
    summary: String,
    ai_generated: bool,
    manifest_json: Option<Value>,
}

#[derive(Debug, Serialize)]
struct AiAssessment {
    label: String,
    level: String,
    indicators: Vec<Signal>,
    caveat: String,
}

#[derive(Debug, Serialize)]
struct Signal {
    kind: String,
    strength: String,
    detail: String,
}

#[derive(Debug, Serialize)]
struct FileReport {
    path: String,
    name: String,
    size: u64,
    extension: String,
    mime: String,
    kind: String,
    sha256: String,
    signature: Option<String>,
    metadata: Value,
    metadata_engine: String,
    c2pa: C2paReport,
    ai_assessment: AiAssessment,
    text_sample_bytes: usize,
}

#[derive(Debug, Serialize)]
struct ExportResult {
    source_path: String,
    output_path: String,
    auto_saved: bool,
    size: u64,
    operation: String,
}

#[derive(Debug, Serialize)]
struct SaveExportsResult {
    saved: usize,
    paths: Vec<String>,
}

#[derive(Debug, Serialize)]
struct WebsiteReport {
    url: String,
    final_url: String,
    title: String,
    description: String,
    generator: String,
    word_count: usize,
    image_count: usize,
    empty_alt_count: usize,
    score: u32,
    label: String,
    indicators: Vec<String>,
    caveat: String,
}

#[derive(Debug, Deserialize)]
struct MetadataWrite {
    #[serde(rename = "ImageDescription")]
    description: Option<String>,
    #[serde(rename = "Title")]
    title: Option<String>,
    #[serde(rename = "Artist")]
    artist: Option<String>,
    #[serde(rename = "Copyright")]
    copyright: Option<String>,
    #[serde(rename = "Make")]
    make: Option<String>,
    #[serde(rename = "Model")]
    model: Option<String>,
    #[serde(rename = "LensModel")]
    lens_model: Option<String>,
    #[serde(rename = "DateTimeOriginal")]
    date_time_original: Option<String>,
    #[serde(rename = "ISO")]
    iso: Option<String>,
    #[serde(rename = "FNumber")]
    f_number: Option<String>,
    #[serde(rename = "ExposureTime")]
    exposure_time: Option<String>,
    #[serde(rename = "FocalLength")]
    focal_length: Option<String>,
}

#[derive(Debug, Serialize)]
struct AddFilesResult {
    added: usize,
    items: Vec<LibraryEntry>,
}

fn db_connection(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Could not create local data folder: {e}"))?;
    }
    let conn = Connection::open(path).map_err(|e| format!("Could not open local library database: {e}"))?;
    conn.execute_batch(
        "PRAGMA journal_mode=WAL;
         PRAGMA foreign_keys=ON;
         CREATE TABLE IF NOT EXISTS files (
             path TEXT PRIMARY KEY,
             name TEXT NOT NULL,
             size INTEGER NOT NULL,
             extension TEXT NOT NULL,
             mime TEXT NOT NULL,
             kind TEXT NOT NULL,
             modified_at TEXT,
             added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE TABLE IF NOT EXISTS exports (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             source_path TEXT NOT NULL,
             output_path TEXT NOT NULL,
             operation TEXT NOT NULL,
             auto_saved INTEGER NOT NULL DEFAULT 0,
             created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
         );
         CREATE INDEX IF NOT EXISTS exports_source_path_idx ON exports(source_path);",
    )
    .map_err(|e| format!("Could not initialise local library database: {e}"))?;
    Ok(conn)
}

fn infer_kind(extension: &str, mime: &str) -> String {
    let e = extension.to_ascii_lowercase();
    if mime.starts_with("image/") || ["jpg","jpeg","png","webp","gif","tif","tiff","heic","avif","bmp","svg"].contains(&e.as_str()) {
        return "image".into();
    }
    if mime.starts_with("video/") || ["mp4","mov","m4v","mkv","webm","avi","mts","m2ts","3gp"].contains(&e.as_str()) {
        return "video".into();
    }
    if mime.starts_with("audio/") || ["mp3","m4a","aac","wav","flac","ogg","opus","aiff","wma"].contains(&e.as_str()) {
        return "audio".into();
    }
    if e == "pdf" { return "pdf".into(); }
    if ["doc","docx","odt","rtf","txt","md"].contains(&e.as_str()) { return "document".into(); }
    if ["ppt","pptx","odp","key"].contains(&e.as_str()) { return "presentation".into(); }
    if ["xls","xlsx","ods","csv"].contains(&e.as_str()) { return "spreadsheet".into(); }
    if ["zip","7z","rar","tar","gz"].contains(&e.as_str()) { return "archive".into(); }
    "other".into()
}

fn mime_for(path: &Path) -> String {
    infer::get_from_path(path)
        .ok()
        .flatten()
        .map(|t| t.mime_type().to_string())
        .filter(|m| !m.is_empty())
        .or_else(|| MimeGuess::from_path(path).first().map(|m| m.to_string()))
        .unwrap_or_else(|| "application/octet-stream".into())
}

fn path_entry(path: &Path) -> Result<LibraryEntry, String> {
    let canonical = path.canonicalize().map_err(|e| format!("Cannot access {}: {e}", path.display()))?;
    let meta = fs::metadata(&canonical).map_err(|e| format!("Cannot read file information: {e}"))?;
    if !meta.is_file() { return Err(format!("Not a regular file: {}", canonical.display())); }
    let name = canonical.file_name().and_then(|s| s.to_str()).unwrap_or("Unnamed file").to_string();
    let extension = canonical.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    let mime = mime_for(&canonical);
    let modified_at = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs().to_string());
    Ok(LibraryEntry {
        path: canonical.to_string_lossy().to_string(),
        name,
        size: meta.len(),
        extension: extension.clone(),
        mime: mime.clone(),
        kind: infer_kind(&extension, &mime),
        modified_at,
        status: "Ready".into(),
        last_export: None,
    })
}

fn insert_entry(conn: &Connection, item: &LibraryEntry) -> Result<(), String> {
    conn.execute(
        "INSERT INTO files(path,name,size,extension,mime,kind,modified_at)
         VALUES(?1,?2,?3,?4,?5,?6,?7)
         ON CONFLICT(path) DO UPDATE SET name=excluded.name,size=excluded.size,extension=excluded.extension,mime=excluded.mime,kind=excluded.kind,modified_at=excluded.modified_at",
        params![item.path, item.name, item.size as i64, item.extension, item.mime, item.kind, item.modified_at],
    ).map_err(|e| format!("Could not add the file to the local library: {e}"))?;
    Ok(())
}

fn list_entries(conn: &Connection) -> Result<Vec<LibraryEntry>, String> {
    let mut stmt = conn.prepare(
        "SELECT f.path,f.name,f.size,f.extension,f.mime,f.kind,f.modified_at,
         (SELECT output_path FROM exports e WHERE e.source_path=f.path AND e.auto_saved=0 ORDER BY e.id DESC LIMIT 1)
         FROM files f ORDER BY f.added_at DESC"
    ).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| {
        Ok(LibraryEntry {
            path: row.get(0)?,
            name: row.get(1)?,
            size: row.get::<_, i64>(2)?.max(0) as u64,
            extension: row.get(3)?,
            mime: row.get(4)?,
            kind: row.get(5)?,
            modified_at: row.get(6)?,
            status: "Ready".into(),
            last_export: row.get(7)?,
        })
    }).map_err(|e| e.to_string())?;
    rows.map(|r| r.map_err(|e| e.to_string())).collect()
}

fn hash_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| format!("Cannot open file for hashing: {e}"))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; HASH_BUFFER_BYTES];
    loop {
        let n = file.read(&mut buffer).map_err(|e| format!("File read failed while hashing: {e}"))?;
        if n == 0 { break; }
        hasher.update(&buffer[..n]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn exiftool_path(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(value) = std::env::var("XVSMDR_EXIFTOOL") {
        let p = PathBuf::from(value);
        if p.is_file() { return Some(p); }
    }
    if let Ok(resources) = app.path().resource_dir() {
        for candidate in [resources.join("tools/exiftool"), resources.join("tools/exiftool.exe"), resources.join("exiftool.exe")] {
            if candidate.is_file() { return Some(candidate); }
        }
    }
    #[cfg(target_os = "macos")]
    for candidate in [PathBuf::from("/opt/homebrew/bin/exiftool"), PathBuf::from("/usr/local/bin/exiftool"), PathBuf::from("/usr/bin/exiftool")] {
        if candidate.is_file() { return Some(candidate); }
    }
    #[cfg(target_os = "windows")]
    for candidate in [PathBuf::from(r"C:\Program Files\ExifTool\exiftool.exe"), PathBuf::from(r"C:\Tools\exiftool.exe")] {
        if candidate.is_file() { return Some(candidate); }
    }
    Some(PathBuf::from(if cfg!(windows) { "exiftool.exe" } else { "exiftool" }))
}

fn read_exiftool(app: &AppHandle, path: &Path) -> Result<Value, String> {
    let executable = exiftool_path(app).ok_or("ExifTool is not installed.")?;
    let output = Command::new(executable)
        .args(["-m", "-q", "-j", "-G1", "-a", "-s", "-n"])
        .arg(path)
        .output()
        .map_err(|e| format!("ExifTool could not start. Install ExifTool or place it in the app tools folder: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() { "ExifTool could not read this file format.".into() } else { stderr });
    }
    if output.stdout.is_empty() { return Ok(json!({})); }
    let parsed: Value = serde_json::from_slice(&output.stdout).map_err(|e| format!("ExifTool returned invalid JSON: {e}"))?;
    Ok(parsed.as_array().and_then(|a| a.first()).cloned().unwrap_or(parsed))
}

fn c2pa_report(path: &Path) -> C2paReport {
    match Reader::default().with_file(path) {
        Ok(reader) => {
            let state = format!("{:?}", reader.validation_state()).to_ascii_lowercase();
            let manifest = reader.json_checked().ok().and_then(|s| serde_json::from_str::<Value>(&s).ok());
            let text = manifest.as_ref().map(Value::to_string).unwrap_or_default().to_ascii_lowercase();
            let ai_generated = text.contains("trainedalgorithmicmedia")
                || text.contains("ai_generated")
                || text.contains("digital source type");
            let summary = if state == "trusted" {
                "A C2PA manifest validated and chains to a trusted authority.".to_string()
            } else if state == "valid" {
                "A C2PA manifest passed integrity validation, but is not marked as trusted.".to_string()
            } else {
                "A C2PA manifest exists but reported validation issues.".to_string()
            };
            C2paReport { state, summary, ai_generated, manifest_json: manifest }
        }
        Err(_) => C2paReport {
            state: "absent".into(),
            summary: "No supported embedded or sidecar C2PA manifest was found.".into(),
            ai_generated: false,
            manifest_json: None,
        },
    }
}

fn extract_text_sample(path: &Path, extension: &str) -> String {
    let ext = extension.to_ascii_lowercase();
    if ["txt","md","csv","html","htm","json","xml","rtf"].contains(&ext.as_str()) {
        if let Ok(file) = File::open(path) {
            let mut bytes = Vec::new();
            let _ = file.take(MAX_TEXT_SAMPLE as u64).read_to_end(&mut bytes);
            return String::from_utf8_lossy(&bytes).into_owned();
        }
    }

    if ["docx","pptx","xlsx","odt","odp"].contains(&ext.as_str()) {
        if let Ok(file) = File::open(path) {
            if let Ok(mut archive) = ZipArchive::new(file) {
                let mut sample = String::new();
                let mut names = Vec::new();
                for i in 0..archive.len().min(120) {
                    if let Ok(entry) = archive.by_index(i) {
                        let name = entry.name().to_string();
                        let relevant = name == "word/document.xml"
                            || name == "ppt/slides/slide1.xml"
                            || name == "xl/sharedStrings.xml"
                            || name == "content.xml"
                            || (name.starts_with("ppt/slides/slide") && name.ends_with(".xml"));
                        if relevant { names.push(name); }
                    }
                }
                names.sort();
                for name in names {
                    if sample.len() >= MAX_TEXT_SAMPLE { break; }
                    if let Ok(mut entry) = archive.by_name(&name) {
                        let mut bytes = Vec::new();
                        let remaining = (MAX_TEXT_SAMPLE - sample.len()).min(256 * 1024);
                        let _ = entry.by_ref().take(remaining as u64).read_to_end(&mut bytes);
                        let xml = String::from_utf8_lossy(&bytes);
                        let no_tags = Regex::new(r"<[^>]+>").map(|re| re.replace_all(&xml, " ").into_owned()).unwrap_or(xml.into_owned());
                        sample.push_str(&no_tags);
                        sample.push(' ');
                    }
                }
                return sample;
            }
        }
    }
    String::new()
}

fn ai_assessment(metadata: &Value, text_sample: &str, c2pa: &C2paReport) -> AiAssessment {
    let metadata_text = metadata.to_string().to_ascii_lowercase();
    let content = format!("{}\n{}", metadata_text, text_sample.to_ascii_lowercase());
    let providers = [
        "openai","dall-e","dalle","sora","midjourney","stable diffusion","stability ai",
        "comfyui","automatic1111","invokeai","adobe firefly","runway","pika labs",
        "luma ai","dream machine","leonardo.ai","ideogram","kling ai","flux.1",
        "elevenlabs","suno","udio","synthesia","heygen"
    ];
    let prompts = ["negative prompt","cfg scale","sampler","model hash","workflow","seed","trainedalgorithmicmedia","ai generated"];
    let phrases = ["as an ai language model","delve into","it is important to note","in today's rapidly evolving","unlock the potential","seamlessly integrate","robust solution","multifaceted","a testament to","in the ever-changing landscape"];
    let provider_matches: Vec<&str> = providers.iter().copied().filter(|v| content.contains(v)).collect();
    let prompt_matches: Vec<&str> = prompts.iter().copied().filter(|v| content.contains(v)).collect();
    let phrase_matches: Vec<&str> = phrases.iter().copied().filter(|v| content.contains(v)).collect();
    let mut indicators = Vec::new();
    if !provider_matches.is_empty() {
        indicators.push(Signal { kind: "generator-name".into(), strength: "medium".into(), detail: format!("Generator-related names found: {}", provider_matches.join(", ")) });
    }
    if !prompt_matches.is_empty() {
        indicators.push(Signal { kind: "prompt-or-workflow".into(), strength: if prompt_matches.len() > 1 { "high" } else { "low" }.into(), detail: format!("Prompt or workflow fields found: {}", prompt_matches.join(", ")) });
    }
    if !phrase_matches.is_empty() {
        indicators.push(Signal { kind: "text-style".into(), strength: "low".into(), detail: format!("{} common AI-style phrases found in sampled text.", phrase_matches.len()) });
    }
    if c2pa.ai_generated {
        indicators.push(Signal { kind: "c2pa-declared-source".into(), strength: "high".into(), detail: "C2PA manifest contains a generative-AI source indicator.".into() });
    }
    if c2pa.state == "trusted" || c2pa.state == "valid" {
        indicators.push(Signal { kind: "content-credentials".into(), strength: "verified-integrity".into(), detail: format!("C2PA validation state is {}. Review the manifest claims to understand what is being asserted.", c2pa.state) });
    }
    if c2pa.state == "invalid" {
        indicators.push(Signal { kind: "content-credentials".into(), strength: "warning".into(), detail: "A Content Credentials manifest was present but did not validate.".into() });
    }

    let explicit = !provider_matches.is_empty() || prompt_matches.len() > 1 || c2pa.ai_generated;
    let style_only = phrase_matches.len() >= 3;
    let (label, level) = if explicit {
        ("AI-related provenance indicators found".to_string(), "signals".to_string())
    } else if style_only {
        ("Some AI-style writing indicators found".to_string(), "weak-signals".to_string())
    } else if indicators.is_empty() {
        ("Insufficient evidence to determine origin".to_string(), "inconclusive".to_string())
    } else {
        ("Provenance information found; authorship is unclear".to_string(), "inconclusive".to_string())
    };
    AiAssessment {
        label,
        level,
        indicators,
        caveat: "This is an evidence and heuristic report, not proof of authorship. Metadata can be edited or removed. No indicators does not mean human-created.".into(),
    }
}

#[tauri::command]
fn list_library(state: State<'_, AppState>) -> Result<Vec<LibraryEntry>, String> {
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    list_entries(&conn)
}

#[tauri::command]
fn add_files_to_library(paths: Vec<String>, state: State<'_, AppState>) -> Result<Vec<LibraryEntry>, String> {
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    let mut result = Vec::new();
    for input in paths {
        let entry = path_entry(Path::new(&input))?;
        insert_entry(&conn, &entry)?;
        result.push(entry);
    }
    Ok(result)
}

#[tauri::command]
fn add_folder_to_library(folder: String, state: State<'_, AppState>) -> Result<Vec<LibraryEntry>, String> {
    let root = PathBuf::from(&folder);
    if !root.is_dir() { return Err("The selected path is not a folder.".into()); }
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    let mut result = Vec::new();
    for entry in WalkDir::new(root).follow_links(false).max_depth(40).into_iter().filter_map(Result::ok) {
        if entry.file_type().is_file() {
            if let Ok(item) = path_entry(entry.path()) {
                insert_entry(&conn, &item)?;
                result.push(item);
            }
        }
    }
    Ok(result)
}

#[tauri::command]
fn resize_image(
    state: State<'_, AppState>,
    path: String,
    ratio: String,
    custom_ratio: Option<String>,
    width: u32,
    fit: String,
    output_format: String,
    quality: u8,
    rotation: u16,
    flip_horizontal: bool,
    brightness: i16,
    contrast: f32,
    auto_save: bool,
    export_directory: Option<String>,
) -> Result<ExportResult, String> {
    let source = PathBuf::from(&path).canonicalize().map_err(|e| format!("Cannot access image: {e}"))?;
    if !source.is_file() { return Err("Source is not a regular file.".into()); }
    let extension = source.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    let mime = mime_for(&source);
    if infer_kind(&extension, &mime) != "image" { return Err("Image editing is only available for image files.".into()); }
    let mut reader = ImageReader::open(&source)
        .map_err(|e| format!("Could not open image: {e}"))?
        .with_guessed_format()
        .map_err(|e| format!("Could not identify image format: {e}"))?;
    let mut limits = Limits::default();
    limits.max_image_width = Some(40_000);
    limits.max_image_height = Some(40_000);
    limits.max_alloc = Some(512 * 1024 * 1024);
    reader.limits(limits);
    let mut image = reader.decode().map_err(|e| format!("Image decode failed or exceeded the 512 MiB safety limit: {e}"))?;

    image = match rotation {
        90 => image.rotate90(),
        180 => image.rotate180(),
        270 => image.rotate270(),
        0 => image,
        _ => return Err("Rotation must be 0, 90, 180 or 270 degrees.".into()),
    };
    if flip_horizontal { image = image.fliph(); }
    image = image.brighten(brightness.clamp(-100, 100) as i32 * 2);
    image = image.adjust_contrast(contrast.clamp(-80.0, 80.0));

    let (source_width, source_height) = image.dimensions();
    let aspect = match ratio.as_str() {
        "original" => source_width as f64 / source_height.max(1) as f64,
        "1:1" => 1.0,
        "4:5" => 4.0 / 5.0,
        "3:4" => 3.0 / 4.0,
        "3:2" => 3.0 / 2.0,
        "16:9" => 16.0 / 9.0,
        "9:16" => 9.0 / 16.0,
        "custom" => {
            let raw = custom_ratio.ok_or("Enter a custom aspect ratio such as 4:5.")?;
            let parts: Vec<f64> = raw.split(':').map(|v| v.trim().parse::<f64>()).collect::<Result<Vec<_>,_>>().map_err(|_| "Custom ratio must use width:height numbers.")?;
            if parts.len() != 2 || parts[0] <= 0.0 || parts[1] <= 0.0 || parts[0] > 10000.0 || parts[1] > 10000.0 {
                return Err("Custom ratio values must be between 0 and 10000.".into());
            }
            parts[0] / parts[1]
        }
        _ => return Err("Unsupported aspect ratio.".into()),
    };
    if !aspect.is_finite() || aspect <= 0.0 { return Err("Invalid aspect ratio.".into()); }
    if !["cover","contain"].contains(&fit.as_str()) { return Err("Crop behaviour must be Fill frame or Fit entire image.".into()); }
    let out_width = width.clamp(64, 10_000);
    let out_height = ((out_width as f64 / aspect).round() as u32).clamp(1, 10_000);
    if (out_width as u64) * (out_height as u64) > 40_000_000 {
        return Err("The requested export exceeds the 40 megapixel output safety limit. Reduce the output width.".into());
    }
    if !["image/jpeg","image/png","image/webp"].contains(&output_format.as_str()) {
        return Err("Export format must be JPEG, PNG or WebP.".into());
    }
    let resized = if fit == "cover" {
        image.resize_to_fill(out_width, out_height, imageops::FilterType::Lanczos3)
    } else {
        let inner = image.resize(out_width, out_height, imageops::FilterType::Lanczos3);
        let (inner_width, inner_height) = inner.dimensions();
        let mut canvas = if output_format == "image/jpeg" {
            DynamicImage::ImageRgb8(image::RgbImage::from_pixel(out_width, out_height, image::Rgb([255,255,255])))
        } else {
            DynamicImage::new_rgba8(out_width, out_height)
        };
        imageops::overlay(&mut canvas, &inner, ((out_width - inner_width) / 2) as i64, ((out_height - inner_height) / 2) as i64);
        canvas
    };
    let (final_width, final_height) = resized.dimensions();
    let output_extension = match output_format.as_str() { "image/png" => "png", "image/webp" => "webp", _ => "jpg" };
    let folder = output_directory(&state.data_dir, auto_save, export_directory)?;
    let stem = source.file_stem().and_then(|s| s.to_str()).unwrap_or("image");
    let ratio_label = ratio.replace(':', "x");
    let output = unique_named_output(&folder, &format!("{stem}_{ratio_label}"), output_extension)?;
    match output_format.as_str() {
        "image/jpeg" => {
            let rgb = resized.to_rgb8();
            let file = File::create(&output).map_err(|e| format!("Could not create image export: {e}"))?;
            image::codecs::jpeg::JpegEncoder::new_with_quality(file, quality.clamp(40, 100))
                .write_image(rgb.as_raw(), final_width, final_height, ExtendedColorType::Rgb8)
                .map_err(|e| format!("JPEG export failed: {e}"))?;
        }
        "image/png" | "image/webp" => {
            let format = if output_format == "image/png" { ImageFormat::Png } else { ImageFormat::WebP };
            resized.save_with_format(&output, format).map_err(|e| format!("Image export failed: {e}"))?;
        }
        _ => unreachable!(),
    }
    let size = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    register_export(&state, &source.to_string_lossy(), &output, "resize", auto_save)?;
    Ok(ExportResult {
        source_path: source.to_string_lossy().to_string(),
        output_path: output.to_string_lossy().to_string(),
        auto_saved: auto_save,
        size,
        operation: format!("resize {}x{}", final_width, final_height),
    })
}

fn unique_named_output(directory: &Path, stem: &str, extension: &str) -> Result<PathBuf, String> {
    fs::create_dir_all(directory).map_err(|e| format!("Could not create export directory: {e}"))?;
    for index in 0..10_000u32 {
        let suffix = if index == 0 { String::new() } else { format!("_{index}") };
        let path = directory.join(format!("{stem}{suffix}.{extension}"));
        if !path.exists() { return Ok(path); }
    }
    Err("Could not choose a unique image export filename.".into())
}

#[tauri::command]
fn remove_library_file(path: String, state: State<'_, AppState>) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    conn.execute("DELETE FROM files WHERE path=?1", params![path]).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn inspect_file(app: AppHandle, path: String) -> Result<FileReport, String> {
    let file_path = PathBuf::from(&path);
    let entry = path_entry(&file_path)?;
    let sha256 = hash_file(&file_path)?;
    let signature = infer::get_from_path(&file_path).ok().flatten().map(|kind| format!("{} ({})", kind.extension(), kind.mime_type()));
    let metadata = match read_exiftool(&app, &file_path) {
        Ok(v) => v,
        Err(err) => json!({ "_inspection_warning": err }),
    };
    let c2pa = c2pa_report(&file_path);
    let text_sample = extract_text_sample(&file_path, &entry.extension);
    let ai = ai_assessment(&metadata, &text_sample, &c2pa);
    let engine = if metadata.get("_inspection_warning").is_some() { "ExifTool unavailable or unsupported format" } else { "ExifTool" };
    Ok(FileReport {
        path: entry.path,
        name: entry.name,
        size: entry.size,
        extension: entry.extension,
        mime: entry.mime,
        kind: entry.kind,
        sha256,
        signature,
        metadata,
        metadata_engine: engine.into(),
        c2pa,
        ai_assessment: ai,
        text_sample_bytes: text_sample.len(),
    })
}

fn unique_output_path(source: &Path, directory: &Path, suffix: &str) -> Result<PathBuf, String> {
    fs::create_dir_all(directory).map_err(|e| format!("Could not create export directory: {e}"))?;
    let stem = source.file_stem().and_then(|s| s.to_str()).unwrap_or("export");
    let extension = source.extension().and_then(|s| s.to_str()).map(|s| format!(".{s}")).unwrap_or_default();
    for index in 0..10_000u32 {
        let extra = if index == 0 { String::new() } else { format!("_{index}") };
        let path = directory.join(format!("{stem}_{suffix}{extra}{extension}"));
        if !path.exists() { return Ok(path); }
    }
    Err("Could not choose a unique export filename.".into())
}

fn output_directory(data_dir: &Path, auto_save: bool, export_directory: Option<String>) -> Result<PathBuf, String> {
    if auto_save {
        let folder = export_directory.filter(|s| !s.trim().is_empty()).ok_or("Auto-save is enabled, but no export folder has been selected in Settings.")?;
        let path = PathBuf::from(folder);
        if !path.is_dir() { return Err("The selected auto-save folder no longer exists.".into()); }
        Ok(path)
    } else {
        Ok(data_dir.join("pending-exports"))
    }
}

fn run_exiftool(app: &AppHandle, args: Vec<String>) -> Result<(), String> {
    let executable = exiftool_path(app).ok_or("ExifTool is not installed.")?;
    let output = Command::new(executable)
        .args(args)
        .output()
        .map_err(|e| format!("ExifTool could not start. Install ExifTool or bundle it with XVSMDR: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(if stderr.is_empty() { format!("ExifTool exited with status {:?}.", output.status.code()) } else { stderr });
    }
    Ok(())
}

fn register_export(state: &AppState, source: &str, output: &Path, operation: &str, auto_saved: bool) -> Result<(), String> {
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    conn.execute(
        "INSERT INTO exports(source_path,output_path,operation,auto_saved) VALUES(?1,?2,?3,?4)",
        params![source, output.to_string_lossy().to_string(), operation, if auto_saved { 1 } else { 0 }],
    ).map_err(|e| format!("Export exists on disk but could not be added to the local export queue: {e}"))?;
    Ok(())
}

#[tauri::command]
fn clean_file(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    auto_save: bool,
    export_directory: Option<String>,
    preserve_orientation: bool,
) -> Result<ExportResult, String> {
    let source = PathBuf::from(&path).canonicalize().map_err(|e| format!("Cannot access source file: {e}"))?;
    if !source.is_file() { return Err("Source is not a regular file.".into()); }
    let extension = source.extension().and_then(|s| s.to_str()).unwrap_or("").to_ascii_lowercase();
    let kind = infer_kind(&extension, &mime_for(&source));
    let folder = output_directory(&state.data_dir, auto_save, export_directory)?;
    let output = unique_output_path(&source, &folder, "cleaned")?;
    let mut args = vec!["-m".into(), "-q".into(), "-all=".into()];
    if preserve_orientation && kind == "image" {
        args.extend(["-tagsFromFile".into(), "@".into(), "-Orientation".into(), "-ICC_Profile".into()]);
    }
    args.extend(["-o".into(), output.to_string_lossy().to_string(), source.to_string_lossy().to_string()]);
    run_exiftool(&app, args)?;
    if !output.is_file() || fs::metadata(&output).map(|m| m.len()).unwrap_or(0) == 0 {
        return Err("ExifTool finished without creating a non-empty output file. The format may not support metadata rewriting.".into());
    }
    let size = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    register_export(&state, &source.to_string_lossy(), &output, "clean", auto_save)?;
    Ok(ExportResult {
        source_path: source.to_string_lossy().to_string(),
        output_path: output.to_string_lossy().to_string(),
        auto_saved: auto_save,
        size,
        operation: "clean".into(),
    })
}

#[tauri::command]
fn write_metadata(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    tags: HashMap<String, String>,
    auto_save: bool,
    export_directory: Option<String>,
) -> Result<ExportResult, String> {
    let source = PathBuf::from(&path).canonicalize().map_err(|e| format!("Cannot access source file: {e}"))?;
    if !source.is_file() { return Err("Source is not a regular file.".into()); }
    let allowed = ["Title","ImageDescription","Artist","Copyright","Make","Model","LensModel","DateTimeOriginal","ISO","FNumber","ExposureTime","FocalLength"];
    let folder = output_directory(&state.data_dir, auto_save, export_directory)?;
    let output = unique_output_path(&source, &folder, "metadata")?;
    let mut args = vec!["-m".into(), "-q".into()];
    let mut count = 0usize;
    for (key,value) in tags {
        if !allowed.contains(&key.as_str()) { return Err(format!("Metadata field is not allowed: {key}")); }
        if value.len() > 4096 { return Err(format!("Metadata value is too long: {key}")); }
        args.push(format!("-{key}={value}"));
        count += 1;
    }
    if count == 0 { return Err("No metadata changes were provided.".into()); }
    args.extend(["-o".into(), output.to_string_lossy().to_string(), source.to_string_lossy().to_string()]);
    run_exiftool(&app, args)?;
    if !output.is_file() || fs::metadata(&output).map(|m| m.len()).unwrap_or(0) == 0 {
        return Err("ExifTool finished without creating a non-empty output file.".into());
    }
    let size = fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
    register_export(&state, &source.to_string_lossy(), &output, "metadata", auto_save)?;
    Ok(ExportResult {
        source_path: source.to_string_lossy().to_string(),
        output_path: output.to_string_lossy().to_string(),
        auto_saved: auto_save,
        size,
        operation: "metadata".into(),
    })
}

#[tauri::command]
fn save_pending_exports(
    state: State<'_, AppState>,
    destination: String,
) -> Result<SaveExportsResult, String> {
    let target_dir = PathBuf::from(destination).canonicalize().map_err(|e| format!("Cannot access the selected destination folder: {e}"))?;
    if !target_dir.is_dir() { return Err("Selected destination is not a folder.".into()); }
    let conn = state.db.lock().map_err(|_| "Local database lock failed")?;
    let mut stmt = conn.prepare("SELECT id,output_path FROM exports WHERE auto_saved=0 ORDER BY id").map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |row| Ok((row.get::<_,i64>(0)?,row.get::<_,String>(1)?))).map_err(|e| e.to_string())?;
    let exports: Vec<(i64,String)> = rows.filter_map(Result::ok).collect();
    drop(stmt);
    let mut saved = Vec::new();
    for (id,source) in exports {
        let from = PathBuf::from(&source);
        if !from.is_file() { continue; }
        let file_name = from.file_name().and_then(|s| s.to_str()).unwrap_or("xvsmdr-export");
        let mut target = target_dir.join(file_name);
        let stem = from.file_stem().and_then(|s| s.to_str()).unwrap_or("export");
        let ext = from.extension().and_then(|s| s.to_str()).map(|s| format!(".{s}")).unwrap_or_default();
        let mut suffix = 1u32;
        while target.exists() {
            target = target_dir.join(format!("{stem}_{suffix}{ext}"));
            suffix += 1;
        }
        fs::copy(&from, &target).map_err(|e| format!("Could not save {}: {e}", from.display()))?;
        conn.execute("UPDATE exports SET auto_saved=1,output_path=?1 WHERE id=?2", params![target.to_string_lossy().to_string(),id]).map_err(|e| e.to_string())?;
        saved.push(target.to_string_lossy().to_string());
    }
    Ok(SaveExportsResult { saved: saved.len(), paths: saved })
}

fn ip_is_public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let octets = v4.octets();
            !(v4.is_private() || v4.is_loopback() || v4.is_link_local() || v4.is_broadcast()
                || v4.is_unspecified() || v4.is_multicast()
                || octets[0] == 0
                || (octets[0] == 100 && (64..=127).contains(&octets[1]))
                || (octets[0] == 192 && octets[1] == 0 && octets[2] == 0)
                || (octets[0] == 198 && (octets[1] == 18 || octets[1] == 19)))
        }
        IpAddr::V6(v6) => {
            if let Some(mapped) = v6.to_ipv4_mapped() { return ip_is_public(IpAddr::V4(mapped)); }
            let segments = v6.segments();
            let unique_local = (segments[0] & 0xfe00) == 0xfc00;
            let link_local = (segments[0] & 0xffc0) == 0xfe80;
            !(v6.is_loopback() || v6.is_unspecified() || v6.is_multicast() || unique_local || link_local)
        }
    }
}

async fn resolve_public_host(url: &Url) -> Result<Vec<SocketAddr>, String> {
    let host = url.host_str().ok_or("URL does not contain a host.")?;
    let port = url.port_or_known_default().ok_or("URL has no usable port.")?;
    if port != 80 && port != 443 {
        return Err("Website audit only allows standard HTTP and HTTPS ports (80 and 443).".into());
    }
    let lower = host.to_ascii_lowercase();
    if lower == "localhost" || lower.ends_with(".localhost") || lower.ends_with(".local") || lower.ends_with(".internal") {
        return Err("Local or internal hostnames are blocked.".into());
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if !ip_is_public(ip) {
            return Err("Local, private or reserved network destinations are blocked.".into());
        }
        return Ok(vec![SocketAddr::new(ip, port)]);
    }
    let addresses: Vec<SocketAddr> = tokio::net::lookup_host((host, port))
        .await
        .map_err(|e| format!("Could not resolve website host: {e}"))?
        .collect();
    if addresses.is_empty() || addresses.iter().any(|address| !ip_is_public(address.ip())) {
        return Err("The website resolves to a private or reserved address, so it was blocked.".into());
    }
    Ok(addresses)
}

async fn fetch_public_html(initial: &str) -> Result<(String,String), String> {
    let mut url = Url::parse(initial).map_err(|e| format!("Invalid website URL: {e}"))?;
    if !["http","https"].contains(&url.scheme()) { return Err("Only public http:// and https:// websites can be audited.".into()); }
    if !url.username().is_empty() || url.password().is_some() { return Err("URLs containing embedded credentials are not accepted.".into()); }
    for _ in 0..6 {
        // Validate DNS and pin this request to the exact public addresses that
        // were checked, preventing a second lookup from rebinding to an internal IP.
        let resolved = resolve_public_host(&url).await?;
        let host = url.host_str().ok_or("URL does not contain a host.")?.to_string();
        let client = Client::builder()
            .resolve_to_addrs(&host, &resolved)
            .redirect(Policy::none())
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(14))
            .user_agent("XVSMDR-WebsiteAudit/0.1 (+local quality signal inspection)")
            .build().map_err(|e| e.to_string())?;
        let response = client.get(url.clone()).header(header::ACCEPT, "text/html,application/xhtml+xml;q=0.9").send().await.map_err(|e| format!("Website request failed: {e}"))?;
        if response.status().is_redirection() {
            let location = response.headers().get(header::LOCATION).and_then(|v| v.to_str().ok()).ok_or("Website returned a redirect without a valid Location header.")?;
            url = url.join(location).map_err(|e| format!("Invalid redirect URL: {e}"))?;
            if !["http","https"].contains(&url.scheme()) { return Err("Redirected to a non-web URL scheme; blocked.".into()); }
            continue;
        }
        if response.status() != StatusCode::OK { return Err(format!("Website returned HTTP {}.", response.status())); }
        let content_type = response.headers().get(header::CONTENT_TYPE).and_then(|v| v.to_str().ok()).unwrap_or("");
        if !content_type.to_ascii_lowercase().contains("text/html") { return Err("The URL did not return an HTML page.".into()); }
        if response.content_length().unwrap_or(0) > MAX_WEBSITE_BYTES as u64 { return Err("Website HTML is larger than the 2 MB audit safety limit.".into()); }
        let mut stream = response.bytes_stream();
        let mut body = Vec::new();
        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|e| format!("Could not read website response: {e}"))?;
            if body.len() + chunk.len() > MAX_WEBSITE_BYTES { return Err("Website HTML exceeded the 2 MB audit safety limit.".into()); }
            body.extend_from_slice(&chunk);
        }
        return Ok((url.to_string(), String::from_utf8_lossy(&body).into_owned()));
    }
    Err("Website exceeded the allowed redirect count.".into())
}

fn selected_text(document: &Html, selector: &str) -> String {
    Selector::parse(selector).ok().map(|s| document.select(&s).flat_map(|e| e.text()).collect::<Vec<_>>().join(" ").trim().to_string()).unwrap_or_default()
}

#[tauri::command]
async fn audit_website(url: String) -> Result<WebsiteReport, String> {
    let (final_url, html) = fetch_public_html(&url).await?;
    let document = Html::parse_document(&html);
    let title = selected_text(&document, "title");
    let description = Selector::parse("meta[name='description']").ok().and_then(|selector| document.select(&selector).next()).and_then(|el| el.value().attr("content")).unwrap_or("").to_string();
    let generator = Selector::parse("meta[name='generator']").ok().and_then(|selector| document.select(&selector).next()).and_then(|el| el.value().attr("content")).unwrap_or("").to_string();
    let body_text = selected_text(&document, "body");
    let word_count = body_text.split_whitespace().count();
    let image_selector = Selector::parse("img").map_err(|e| e.to_string())?;
    let images: Vec<_> = document.select(&image_selector).collect();
    let image_count = images.len();
    let empty_alt_count = images.iter().filter(|img| img.value().attr("alt").unwrap_or("").trim().is_empty()).count();
    let lowered = format!("{}\n{}\n{}\n{}", title, description, generator, body_text).to_ascii_lowercase();
    let provider_markers = ["openai","chatgpt","midjourney","stable diffusion","adobe firefly","runway","sora","generated by ai","ai-generated"];
    let phrase_markers = ["delve into","it is important to note","in today's rapidly evolving","unlock the potential","seamlessly integrate","robust solution","multifaceted","a testament to"];
    let provider_hits: Vec<&str> = provider_markers.iter().copied().filter(|p| lowered.contains(p)).collect();
    let phrase_hits: Vec<&str> = phrase_markers.iter().copied().filter(|p| lowered.contains(p)).collect();
    let generic_count = Regex::new(r"(?i)\b(our services|why choose us|welcome to|learn more|contact us)\b").map(|r| r.find_iter(&body_text).count()).unwrap_or(0);
    let mut indicators = Vec::new();
    if !provider_hits.is_empty() { indicators.push(format!("AI platform or model references in page text: {}", provider_hits.join(", "))); }
    if !phrase_hits.is_empty() { indicators.push(format!("{} generic AI-style phrases appear in the sampled copy.", phrase_hits.len())); }
    if generic_count > 5 { indicators.push("Repeated generic headings appear across the sampled page.".into()); }
    if image_count > 0 && (empty_alt_count as f64 / image_count as f64) > 0.7 { indicators.push("Most sampled images have empty alternative text.".into()); }
    if !generator.is_empty() { indicators.push(format!("CMS / generator disclosure: {generator}")); }
    if word_count < 120 { indicators.push("The returned page contains limited text; content signals are weak.".into()); }
    let score = (provider_hits.len() as u32 * 22 + phrase_hits.len() as u32 * 7 + generic_count.saturating_sub(3) as u32 * 3 + if image_count > 0 { ((empty_alt_count as f64 / image_count as f64) * 8.0).round() as u32 } else { 0 }).min(100);
    let label = if score >= 45 { "Several automation / template signals" } else if score >= 18 { "Some automation / template signals" } else { "No strong low-quality automation signals" };
    Ok(WebsiteReport {
        url, final_url, title, description, generator, word_count, image_count, empty_alt_count,
        score, label: label.into(), indicators,
        caveat: "This is a single-page heuristic, not an AI-authorship detector or a site-wide quality verdict. A single page cannot establish whether a website is AI-generated or spam.".into(),
    })
}

#[tauri::command]
fn get_tool_status(app: AppHandle) -> Value {
    let exif = exiftool_path(&app).map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    let installed = Command::new(&exif).arg("-ver").output().map(|o| o.status.success()).unwrap_or(false);
    json!({
        "native": true,
        "exiftool_available": installed,
        "exiftool_path": if installed { exif } else { String::new() },
        "c2pa": true,
        "max_in_memory_file_bytes": 0,
        "processing_mode": "native file-path streaming"
    })
}

fn app_setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = app.path().app_local_data_dir()?;
    fs::create_dir_all(&data_dir)?;
    let db = db_connection(&data_dir.join("xvsmdr-library.sqlite"))?;
    app.manage(AppState { db: Mutex::new(db), data_dir });
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(app_setup)
        .invoke_handler(tauri::generate_handler![
            list_library,
            add_files_to_library,
            add_folder_to_library,
            remove_library_file,
            inspect_file,
            clean_file,
            write_metadata,
            resize_image,
            save_pending_exports,
            audit_website,
            get_tool_status
        ])
        .run(tauri::generate_context!())
        .expect("XVSMDR failed to start");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn infer_common_document_types() {
        assert_eq!(infer_kind("pdf", "application/pdf"), "pdf");
        assert_eq!(infer_kind("docx", "application/zip"), "document");
        assert_eq!(infer_kind("pptx", "application/zip"), "presentation");
        assert_eq!(infer_kind("mp4", "video/mp4"), "video");
    }

    #[test]
    fn private_networks_are_blocked() {
        assert!(!ip_is_public(IpAddr::V4(Ipv4Addr::new(127,0,0,1))));
        assert!(!ip_is_public(IpAddr::V4(Ipv4Addr::new(192,168,1,1))));
        assert!(ip_is_public(IpAddr::V4(Ipv4Addr::new(1,1,1,1))));
        assert!(!ip_is_public(IpAddr::V6(Ipv6Addr::LOCALHOST)));
    }

    #[test]
    fn ai_signals_do_not_claim_human_authorship() {
        let c2pa = C2paReport { state: "absent".into(), summary: String::new(), ai_generated: false, manifest_json: None };
        let result = ai_assessment(&json!({}), "", &c2pa);
        assert_eq!(result.level, "inconclusive");
        assert!(result.caveat.contains("not proof"));
    }
}
