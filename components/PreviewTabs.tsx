"use client";

import { useState } from "react";
import { Search, Twitter, Facebook, MessageCircle, Linkedin } from "lucide-react";
import type { AnalysisResult } from "@/lib/types";
import DeviceToggle, { Device } from "./DeviceToggle";
import GooglePreview from "./previews/GooglePreview";
import TwitterPreview from "./previews/TwitterPreview";
import FacebookPreview from "./previews/FacebookPreview";
import WhatsAppPreview from "./previews/WhatsAppPreview";
import LinkedInPreview from "./previews/LinkedInPreview";

type PlatformKey = "google" | "twitter" | "facebook" | "whatsapp" | "linkedin";

const PLATFORMS: { key: PlatformKey; label: string; icon: typeof Search }[] = [
  { key: "google", label: "Google", icon: Search },
  { key: "twitter", label: "Twitter / X", icon: Twitter },
  { key: "facebook", label: "Facebook", icon: Facebook },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { key: "linkedin", label: "LinkedIn", icon: Linkedin },
];

export default function PreviewTabs({ result }: { result: AnalysisResult }) {
  const [active, setActive] = useState<PlatformKey>("google");
  const [device, setDevice] = useState<Device>("desktop");

  return (
    <div className="rounded-card border border-line bg-panel shadow-card">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="scrollbar-thin flex gap-1 overflow-x-auto">
          {PLATFORMS.map((p) => {
            const Icon = p.icon;
            const isActive = active === p.key;
            return (
              <button
                key={p.key}
                onClick={() => setActive(p.key)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive ? "bg-accent-dim text-accent" : "text-slate hover:bg-paper hover:text-ink"
                }`}
              >
                <Icon size={13} strokeWidth={2.25} />
                {p.label}
              </button>
            );
          })}
        </div>
        <DeviceToggle value={device} onChange={setDevice} />
      </div>

      <div className="flex min-h-[280px] items-center justify-center bg-paper px-4 py-8 sm:px-8">
        <div key={`${active}-${device}`} className="w-full animate-rise">
          {active === "google" && <GooglePreview result={result} device={device} />}
          {active === "twitter" && <TwitterPreview result={result} device={device} />}
          {active === "facebook" && <FacebookPreview result={result} device={device} />}
          {active === "whatsapp" && <WhatsAppPreview result={result} device={device} />}
          {active === "linkedin" && <LinkedInPreview result={result} device={device} />}
        </div>
      </div>
    </div>
  );
}
