"use client";

import { Monitor, Smartphone } from "lucide-react";

export type Device = "desktop" | "mobile";

interface Props {
  value: Device;
  onChange: (d: Device) => void;
}

export default function DeviceToggle({ value, onChange }: Props) {
  const options: { key: Device; label: string; icon: typeof Monitor }[] = [
    { key: "desktop", label: "Desktop", icon: Monitor },
    { key: "mobile", label: "Mobile", icon: Smartphone },
  ];

  return (
    <div className="inline-flex items-center rounded-full border border-line bg-panel p-1">
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              active ? "bg-ink text-white" : "text-slate hover:text-ink"
            }`}
          >
            <Icon size={13} strokeWidth={2.25} />
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
