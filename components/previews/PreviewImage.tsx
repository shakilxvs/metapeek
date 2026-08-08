"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";

interface Props {
  src: string | null;
  alt: string;
  className?: string;
  ratioClass?: string;
}

export default function PreviewImage({ src, alt, className = "", ratioClass = "aspect-[1.91/1]" }: Props) {
  const [broken, setBroken] = useState(false);

  if (!src || broken) {
    return (
      <div className={`flex ${ratioClass} w-full items-center justify-center bg-paper text-slate-light ${className}`}>
        <div className="flex flex-col items-center gap-1.5">
          <ImageOff size={20} strokeWidth={1.75} />
          <span className="text-[11px]">No image</span>
        </div>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={`${ratioClass} w-full object-cover ${className}`}
    />
  );
}
