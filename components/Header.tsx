import { ScanEye } from "lucide-react";

export default function Header() {
  return (
    <header className="border-b border-line bg-ink text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent text-white">
            <ScanEye size={18} strokeWidth={2.25} />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-[17px] font-semibold tracking-tight">MetaPeek</span>
            <span className="hidden text-xs text-white/45 sm:inline">meta tag checker</span>
          </div>
        </div>
        <a
          href="https://shakilxvs.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:border-white/30 hover:text-white sm:inline-block"
        >
          by Shakil
        </a>
      </div>
    </header>
  );
}
