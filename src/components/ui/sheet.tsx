// Feuille modale réutilisable : bottom-sheet sur mobile, centrée sur écran large.
import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface SheetProps {
  /** Nom accessible de la boîte de dialogue. */
  label: string;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

export default function Sheet({ label, title, onClose, children }: SheetProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4"
      role="dialog"
      aria-label={label}
    >
      <div className="flex max-h-[90%] w-full flex-col overflow-hidden rounded-t-3xl border border-border bg-card text-card-foreground shadow-lift animate-sheet-in sm:max-w-md sm:rounded-3xl">
        <div className="border-b border-border/70 px-5 pb-3 pt-3 sm:pt-4">
          <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-border sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-base font-semibold">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="-mr-1 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          {children}
        </div>
      </div>
    </div>
  );
}
