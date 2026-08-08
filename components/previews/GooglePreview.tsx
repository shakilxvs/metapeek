import type { AnalysisResult } from "@/lib/types";
import type { Device } from "@/components/DeviceToggle";
import { getDomain, truncate } from "@/lib/format";

export default function GooglePreview({ result, device }: { result: AnalysisResult; device: Device }) {
  const domain = getDomain(result.finalUrl);
  const title = truncate(result.og["og:title"] || result.title || "Untitled page", 60);
  const description = truncate(result.description || "No meta description found for this page.", 155);

  return (
    <div className={`mx-auto ${device === "mobile" ? "max-w-[360px]" : "max-w-[560px]"} font-sans`}>
      {device === "mobile" ? (
        <div className="flex items-center gap-2">
          {result.favicon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={result.favicon} alt="" className="h-6 w-6 rounded-full border border-line object-contain p-0.5" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
          ) : (
            <span className="h-6 w-6 rounded-full bg-paper" />
          )}
          <div className="min-w-0">
            <p className="truncate text-[13px] text-ink">{domain}</p>
            <p className="truncate text-[11px] text-slate-light">{result.finalUrl}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1 text-sm text-slate">
          <span className="truncate">{domain}</span>
          <span className="text-slate-light">›</span>
          <span className="truncate text-slate-light">{result.finalUrl.replace(/^https?:\/\//, "").split("/").slice(1).join(" › ") || "..."}</span>
        </div>
      )}
      <p className="mt-1 truncate text-[19px] leading-6 text-[#1a0dab] hover:underline">{title}</p>
      <p className="mt-1 text-sm leading-5 text-[#4d5156]">{description}</p>
    </div>
  );
}
