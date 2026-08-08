"use client";

import { useState } from "react";
import { Check, ClipboardCopy, Wand2 } from "lucide-react";

export default function SuggestedFix({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable — silently ignore
    }
  };

  return (
    <div className="overflow-hidden rounded-card border border-line bg-ink shadow-card">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-medium text-white/70">
          <Wand2 size={13} strokeWidth={2.25} />
          Suggested tags to paste in &lt;head&gt;
        </div>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
        >
          {copied ? <Check size={12} /> : <ClipboardCopy size={12} />}
          {copied ? "Copied" : "Copy all"}
        </button>
      </div>
      <pre className="scrollbar-thin overflow-x-auto px-4 py-4 font-mono text-[12.5px] leading-relaxed text-white/85">
        <code>{code}</code>
      </pre>
    </div>
  );
}
