import { CircleAlert, CircleX, PartyPopper } from "lucide-react";
import type { Warning } from "@/lib/types";

export default function Warnings({ warnings }: { warnings: Warning[] }) {
  if (warnings.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-card border border-line bg-panel p-4 shadow-card">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-signal-pass/10 text-signal-pass">
          <PartyPopper size={15} strokeWidth={2.25} />
        </span>
        <div>
          <p className="text-sm font-medium text-ink">No issues found</p>
          <p className="text-xs text-slate-light">Every checked tag looks complete and well-formed.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {warnings.map((w) => (
        <div
          key={w.id}
          className="flex items-start gap-3 rounded-card border border-line bg-panel p-3.5 shadow-card"
        >
          <span
            className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
              w.severity === "fail" ? "bg-signal-fail/10 text-signal-fail" : "bg-signal-warn/10 text-signal-warn"
            }`}
          >
            {w.severity === "fail" ? (
              <CircleX size={13} strokeWidth={2.25} />
            ) : (
              <CircleAlert size={13} strokeWidth={2.25} />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">{w.title}</p>
            <p className="text-xs text-slate-light">{w.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
