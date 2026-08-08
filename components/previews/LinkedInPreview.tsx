import type { AnalysisResult } from "@/lib/types";
import type { Device } from "@/components/DeviceToggle";
import { getDomain, truncate } from "@/lib/format";
import PreviewImage from "./PreviewImage";

export default function LinkedInPreview({ result, device }: { result: AnalysisResult; device: Device }) {
  const domain = getDomain(result.finalUrl);
  const title = truncate(result.og["og:title"] || result.title, 100);

  return (
    <div className={`mx-auto ${device === "mobile" ? "max-w-[340px]" : "max-w-[500px]"} font-sans`}>
      <div className="overflow-hidden rounded-md border border-[#d9d9d9]">
        <PreviewImage src={result.image.url} alt={title || "preview"} ratioClass="aspect-[1.91/1]" />
        <div className="bg-white px-3 py-2.5">
          <p className="line-clamp-2 text-[15px] font-semibold leading-tight text-[#000000e6]">{title}</p>
          <p className="mt-1 truncate text-[12px] text-[#00000099]">{domain}</p>
        </div>
      </div>
    </div>
  );
}
