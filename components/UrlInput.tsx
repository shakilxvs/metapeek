"use client";

import { ArrowRight, Loader2, Link2 } from "lucide-react";
import { FormEvent } from "react";

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  loading: boolean;
}

export default function UrlInput({ value, onChange, onSubmit, loading }: Props) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!loading) onSubmit();
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="flex items-center gap-2 rounded-card border border-line bg-panel p-1.5 shadow-card transition-colors focus-within:border-accent sm:gap-3 sm:p-2">
        <Link2 className="ml-2 hidden h-4 w-4 shrink-0 text-slate-light sm:block" />
        <input
          type="text"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="example.com/blog/your-post"
          className="min-w-0 flex-1 bg-transparent px-2 py-2.5 font-mono text-sm text-ink placeholder:text-slate-light focus:outline-none sm:text-[15px]"
        />
        <button
          type="submit"
          disabled={loading || value.trim().length === 0}
          className="flex shrink-0 items-center gap-1.5 rounded-[7px] bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="hidden sm:inline">Scanning</span>
            </>
          ) : (
            <>
              <span>Analyze</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
