import type { AnalysisResult } from "@/lib/types";
import type { Device } from "@/components/DeviceToggle";
import { getDomain, truncate } from "@/lib/format";
import PreviewImage from "./PreviewImage";

export default function WhatsAppPreview({ result, device }: { result: AnalysisResult; device: Device }) {
  const domain = getDomain(result.finalUrl);
  const title = truncate(result.og["og:title"] || result.title, 65);
  const description = truncate(result.og["og:description"] || result.description, 100);

  return (
    <div
      className={`mx-auto ${device === "mobile" ? "max-w-[300px]" : "max-w-[380px]"} rounded-xl bg-[#e5ddd5] p-4 font-sans`}
      style={{
        backgroundImage:
          "radial-gradient(rgba(0,0,0,0.03) 1px, transparent 1px)",
        backgroundSize: "12px 12px",
      }}
    >
      <div className="relative ml-auto w-[92%] rounded-lg rounded-tr-sm bg-[#dcf8c6] p-1.5 shadow-sm">
        <div className="overflow-hidden rounded-md">
          <PreviewImage src={result.image.url} alt={title || "preview"} ratioClass="aspect-[1.91/1]" />
          <div className="bg-[#d4f0bd] px-2.5 py-2">
            <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#111b21]">{title}</p>
            {description && <p className="mt-0.5 line-clamp-2 text-[12px] text-[#3a4a4f]">{description}</p>}
            <p className="mt-1 truncate text-[11px] text-[#5b716a]">{domain}</p>
          </div>
        </div>
        <p className="px-1.5 pb-0.5 pt-1.5 text-[13px] text-[#111b21]">Check this out</p>
        <span className="mt-0.5 flex justify-end px-1.5 pb-0.5 text-[10px] text-[#667781]">9:41 AM</span>
      </div>
    </div>
  );
}
