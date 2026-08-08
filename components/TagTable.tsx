"use client";

import { useState } from "react";
import { Check, Copy, CircleAlert, CircleX } from "lucide-react";
import type { TagRow } from "@/lib/types";

const ICON = {
  pass: <Check size={13} strokeWidth={3} className="text-signal-pass" />,
  warn: <CircleAlert size={13} strokeWidth={2.25} className="text-signal-warn" />,
  fail: <CircleX size={13} strokeWidth={2.25} className="text-signal-fail" />,
};

function Row({ row }: { row: TagRow }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!row.value) return;
    try {
      await navigator.clipboard.writeText(row.value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // clipboard unavailable — silently ignore
    }
  };

  return (
    <tr className="border-b border-line last:border-0">
      <td className="whitespace-nowrap py-3 pl-4 pr-3 align-top sm:pl-5">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-paper">{ICON[row.severity]}</span>
      </td>
      <td className="whitespace-nowrap py-3 pr-4 align-top font-mono text-[13px] text-ink">{row.label}</td>
      <td className="max-w-[280px] py-3 pr-3 align-top text-sm text-slate sm:max-w-[420px]">
        {row.value ? (
          <span className="block truncate" title={row.value}>
            {row.value}
          </span>
        ) : (
          <span className="italic text-slate-light">not set</span>
        )}
        <span className="mt-0.5 block text-xs text-slate-light">{row.note}</span>
      </td>
      <td className="py-3 pl-2 pr-4 align-top sm:pr-5">
        {row.value && (
          <button
            type="button"
            onClick={copy}
            aria-label={`Copy ${row.label} value`}
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-light transition-colors hover:bg-paper hover:text-accent"
          >
            {copied ? <Check size={13} className="text-signal-pass" /> : <Copy size={13} />}
          </button>
        )}
      </td>
    </tr>
  );
}

export default function TagTable({ rows }: { rows: TagRow[] }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-panel shadow-card">
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="border-b border-line bg-paper/60 text-xs uppercase tracking-wide text-slate-light">
            <th className="py-2.5 pl-4 font-medium sm:pl-5">Status</th>
            <th className="py-2.5 pr-3 font-medium">Tag</th>
            <th className="py-2.5 pr-3 font-medium">Value</th>
            <th className="py-2.5 pr-4 sm:pr-5" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Row key={row.key} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
