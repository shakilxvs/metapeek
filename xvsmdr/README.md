# XVSMDR

XVSMDR is a local-first media and document inspection workspace. It is being built as:
- Web application (browser-safe subset)
- macOS desktop application (Tauri 2, DMG)
- Windows desktop application (Tauri 2, NSIS installer EXE)

The desktop app performs file operations by path in a native process. It does not transfer whole files into the webview JavaScript heap. The library index and settings are stored locally. Exports are staged locally and are not copied to a user-selected folder unless the user presses **Save exports**, unless Auto-save is explicitly enabled in Settings.

## Important accuracy note about AI detection

There is no universally reliable test that can identify AI authorship for every document, image, video, audio recording, or website. XVSMDR therefore reports **evidence and indicators**, not a definitive human/AI verdict.

It checks:
- C2PA / Content Credentials manifest presence and validation state.
- Embedded metadata, prompt-like fields, software names and generator fingerprints.
- Textual style indicators for supported text-bearing content.
- Website HTML and copy signals using bounded, local heuristic analysis.

A missing manifest or a clean metadata report does **not** prove human authorship. The report always distinguishes verified provenance from heuristic indicators.

## Desktop tools

The native application uses ExifTool for broad-format metadata inspection and export-copy cleaning. ExifTool must be available in the app's bundled tools directory or on the system PATH. The app reports a clear dependency error instead of pretending the operation succeeded.

FFmpeg integration is planned as an optional separate tool for stream-copy media operations. It is not loaded by the UI and is not required to launch the app.

## Development

Requirements: Node.js 20+, Rust stable (C2PA currently requires Rust 1.96+), and platform Tauri build prerequisites.

```bash
cd xvsmdr
npm ci
npm run dev
```

Desktop development:

```bash
cd xvsmdr
npm run tauri dev
```

Build the web application:

```bash
npm run build
```

Build a native bundle:

```bash
npm run tauri build
```

## Tests

```bash
npm test
```

GitHub Actions builds the web frontend and native packages on macOS and Windows. Unsigned builds can show normal Gatekeeper / SmartScreen warnings. Code signing and notarization require the publisher's certificates and secrets; none are fabricated or embedded in this project.

## Current scope

- Native file library with SQLite persistence.
- Streaming SHA-256 hashing and file signature identification.
- ExifTool metadata inspection and export-copy cleaning.
- C2PA manifest validation when a supported manifest is embedded.
- Transparent heuristic AI-signal reports.
- Bounded public website audit with private-network / SSRF protections.
- User-controlled export folder and opt-in auto-save.
- Browser mode with browser security and file-size limitations.

No user media is uploaded by the desktop file-analysis engine. Website audit necessarily makes a request to the URL the user enters.


## CI validation

The XVSMDR CI workflow runs web logic tests, a Vite production build, and platform-specific macOS / Windows desktop bundle jobs for changes in this project folder.
