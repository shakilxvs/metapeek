"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleAlert, CircleX } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import UrlInput from "@/components/UrlInput";
import PreviewTabs from "@/components/PreviewTabs";
import TagTable from "@/components/TagTable";
import Warnings from "@/components/Warnings";
import SuggestedFix from "@/components/SuggestedFix";
import SignalStrip from "@/components/SignalStrip";
import type { AnalysisResult } from "@/lib/types";

const EXAMPLES = ["github.com", "nytimes.com", "stripe.com"];

export default function Home() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);

  const runAnalysis = async (target?: string) => {
    const toAnalyze = (target ?? url).trim();
    if (!toAnalyze) return;
    if (target) setUrl(target);

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: toAnalyze }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Something went wrong while analyzing that URL");
      } else {
        setResult(data as AnalysisResult);
      }
    } catch {
      setError("Network error — check your connection and try again");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <section className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-slate">
            Open Graph &amp; Twitter Card inspector
          </span>
          <h1 className="mt-4 text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[36px]">
            See your link the way the internet sees it
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-slate">
            Paste a URL to preview it on Google, Twitter/X, Facebook, WhatsApp, and LinkedIn — then fix
            whatever&apos;s broken before you hit share.
          </p>

          <div className="mt-7">
            <UrlInput value={url} onChange={setUrl} onSubmit={() => runAnalysis()} loading={loading} />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-xs text-slate-light">
              <span>Try:</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  onClick={() => runAnalysis(ex)}
                  className="rounded-full border border-line bg-panel px-2.5 py-1 font-mono transition-colors hover:border-accent hover:text-accent"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        </section>

        {error && (
          <div className="mx-auto mt-8 flex max-w-2xl items-start gap-3 rounded-card border border-signal-fail/25 bg-signal-fail/5 p-4">
            <AlertTriangle size={17} className="mt-0.5 shrink-0 text-signal-fail" strokeWidth={2.25} />
            <div>
              <p className="text-sm font-medium text-ink">Couldn&apos;t analyze that URL</p>
              <p className="mt-0.5 text-sm text-slate">{error}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="mx-auto mt-12 flex max-w-2xl flex-col items-center gap-3 text-slate">
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-2 w-2 animate-pulse rounded-full bg-accent"
                  style={{ animationDelay: `${i * 150}ms` }}
                />
              ))}
            </div>
            <p className="text-sm">Fetching the page and reading its tags…</p>
          </div>
        )}

        {result && !loading && (
          <section className="mt-12 flex flex-col gap-8">
            <div className="flex flex-col items-start justify-between gap-4 rounded-card border border-line bg-panel p-4 shadow-card sm:flex-row sm:items-center sm:p-5">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm text-ink">{result.finalUrl}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-light">
                  <span className="inline-flex items-center gap-1 text-signal-pass">
                    <CheckCircle2 size={12} /> {result.score.pass} passing
                  </span>
                  <span className="inline-flex items-center gap-1 text-signal-warn">
                    <CircleAlert size={12} /> {result.score.warn} warnings
                  </span>
                  <span className="inline-flex items-center gap-1 text-signal-fail">
                    <CircleX size={12} /> {result.score.fail} missing
                  </span>
                </div>
              </div>
              <SignalStrip rows={result.tagRows} />
            </div>

            <PreviewTabs result={result} />

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
              <div className="flex flex-col gap-3 lg:col-span-3">
                <h2 className="text-sm font-semibold text-ink">Detected tags</h2>
                <TagTable rows={result.tagRows} />
              </div>
              <div className="flex flex-col gap-3 lg:col-span-2">
                <h2 className="text-sm font-semibold text-ink">Issues to fix</h2>
                <Warnings warnings={result.warnings} />
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink">Copy-paste fix</h2>
              <SuggestedFix code={result.suggestedTags} />
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
