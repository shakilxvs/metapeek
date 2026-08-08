import { Facebook, Instagram } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-line bg-panel">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-5 py-7 text-sm text-slate sm:flex-row sm:justify-between sm:px-8">
        <p>
          Built by{" "}
          <a
            href="https://shakilxvs.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-accent"
          >
            Shakil
          </a>
        </p>
        <div className="flex items-center gap-3">
          <a
            href="https://www.instagram.com/shakilxvs"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-slate transition-colors hover:border-accent hover:text-accent"
          >
            <Instagram size={15} strokeWidth={2} />
          </a>
          <a
            href="https://www.facebook.com/shakilxvso"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Facebook"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-slate transition-colors hover:border-accent hover:text-accent"
          >
            <Facebook size={15} strokeWidth={2} />
          </a>
        </div>
      </div>
    </footer>
  );
}
