"use client";

import type { TagRow } from "@/lib/types";

const HEIGHT: Record<string, string> = {
  pass: "h-full",
  warn: "h-[62%]",
  fail: "h-[30%]",
};

const COLOR: Record<string, string> = {
  pass: "bg-signal-pass",
  warn: "bg-signal-warn",
  fail: "bg-signal-fail",
};

export default function SignalStrip({ rows }: { rows: TagRow[] }) {
  return (
    <div className="flex items-end gap-[3px] rounded-lg border border-line bg-panel px-3 py-2.5">
      {rows.map((row, i) => (
        <div
          key={row.key}
          title={`${row.label}: ${row.severity}`}
          className="group relative flex h-8 w-2.5 items-end overflow-hidden rounded-[2px] bg-line/60 sm:w-3"
        >
          <span
            className={`w-full origin-bottom animate-tick rounded-[2px] ${HEIGHT[row.severity]} ${COLOR[row.severity]}`}
            style={{ animationDelay: `${i * 45}ms` }}
          />
        </div>
      ))}
    </div>
  );
}
