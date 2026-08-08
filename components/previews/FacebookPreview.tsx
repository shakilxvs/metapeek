import type { AnalysisResult } from "@/lib/types";
import type { Device } from "@/components/DeviceToggle";
import { getDomain, truncate, upper } from "@/lib/format";
import PreviewImage from "./PreviewImage";

export default function FacebookPreview({ result, device }: { result: AnalysisResult; device: Device }) {
  const domain = getDomain(result.finalUrl);
  const title = truncate(result.og["og:title"] || result.title, 100);
  const description = truncate(result.og["og:description"] || result.description, 165);

  return (
    <div className={`mx-auto ${device === "mobile" ? "max-w-[340px]" : "max-w-[500px]"} font-sans`}>
      <div className="overflow-hidden rounded-md border border-[#dadde1] bg-[#f0f2f5]">
        <PreviewImage src={result.image.url} alt={title || "preview"} ratioClass="aspect-[1.91/1]" />
        <div className="border-t border-[#dadde1] bg-white px-3 py-2.5">
          <p className="truncate text-[11px] uppercase tracking-wide text-[#65676b]">{upper(domain)}</p>
          <p className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-tight text-[#050505]">{title}</p>
          {description && <p className="mt-0.5 truncate text-[13px] text-[#65676b]">{description}</p>}
        </div>
      </div>
    </div>
  );
}
