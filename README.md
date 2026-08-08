# MetaPeek — Meta Tag Checker

Enter any URL and see exactly how it appears when shared on Google search results,
Twitter/X, Facebook, WhatsApp, and LinkedIn. Spot broken or missing Open Graph and
Twitter Card tags, then copy a ready-to-paste fix.

## Stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- cheerio (server-side HTML parsing)
- lucide-react (icons)

No database, no API keys, no environment variables required.

## How it works

1. The browser sends the URL you enter to `POST /api/analyze`.
2. The server fetches that page's HTML directly (this avoids CORS issues you'd hit
   fetching from the browser), parses `<title>`, meta description, canonical link,
   Open Graph tags, and Twitter Card tags with `cheerio`.
3. It resolves the preview image and does a lightweight `GET` (range request) to
   confirm it actually loads.
4. Everything is scored and returned as JSON, which the UI renders as platform
   previews, a tag table, a warnings list, and a suggested `<head>` snippet.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, choose **New Project** → import that repository.
3. Framework preset: **Next.js** (auto-detected). No environment variables needed.
4. Deploy.

## Project structure

```
app/
  api/analyze/route.ts   API route that fetches + parses the target URL
  page.tsx                Main UI
  layout.tsx               Root layout, fonts, metadata
components/
  previews/                One component per platform preview
  TagTable.tsx              Detected-tags table
  Warnings.tsx               Issues list
  SuggestedFix.tsx            Copy-paste fix snippet
  SignalStrip.tsx               Per-tag status strip
lib/
  parseMeta.ts               Tag extraction, scoring, and suggested tags
  types.ts                     Shared TypeScript types
  format.ts                     Small string/URL helpers
```

---

Built by [Shakil](https://shakilxvs.com/).
