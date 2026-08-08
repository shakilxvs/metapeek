import type { AnalysisResult } from "@/lib/types";
import type { Device } from "@/components/DeviceToggle";
import { getDomain, truncate } from "@/lib/format";
import PreviewImage from "./PreviewImage";

export default function TwitterPreview({ result, device }: { result: AnalysisResult; device: Device }) {
  const domain = getDomain(result.finalUrl);
  const title = truncate(result.twitter["twitter:title"] || result.og["og:title"] || result.title, 70);
  const description = truncate(result.twitter["twitter:description"] || result.og["og:description"] || result.description, 125);
  const isLargeCard = (result.twitter["twitter:card"] || "summary_large_image") !== "summary";

  return (
    <div className={`mx-auto ${device === "mobile" ? "max-w-[340px]" : "max-w-[500px]"} font-sans`}>
      <div className="overflow-hidden rounded-2xl border border-line">
        {isLargeCard ? (
          <>
            <PreviewImage src={result.image.url} alt={title || "preview"} ratioClass="aspect-[1.91/1]" />
            <div className="border-t border-line px-3 py-2.5">
              <p className="truncate text-[13px] text-slate-light">{domain}</p>
              <p className="truncate text-[15px] font-semibold text-ink">{title}</p>
              {description && <p className="mt-0.5 truncate text-[13px] text-slate">{description}</p>}
            </div>
          </>
        ) : (
          <div className="flex">
            <div className="h-[88px] w-[88px] shrink-0">
              <PreviewImage src={result.image.url} alt={title || "preview"} ratioClass="aspect-square h-full" />
            </div>
            <div className="min-w-0 flex-1 border-l border-line px-3 py-2.5">
              <p className="truncate text-[13px] text-slate-light">{domain}</p>
              <p className="truncate text-[15px] font-semibold text-ink">{title}</p>
              {description && <p className="mt-0.5 line-clamp-2 text-[13px] text-slate">{description}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
