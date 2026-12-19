// Bouton à appui maintenu, contre les arrêts accidentels en course.
import { useEffect, useRef, useState, type ReactNode } from "react";

const HOLD_MS = 1200;

interface HoldButtonProps {
  onHold: () => void;
  icon: ReactNode;
  label: string;
}

const HoldButton = ({ onHold, icon, label }: HoldButtonProps) => {
  const raf = useRef<number | null>(null);
  const [progress, setProgress] = useState(0);

  const cancel = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    setProgress(0);
  };

  const start = () => {
    cancel();
    const t0 = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        cancel();
        onHold();
      } else {
        raf.current = requestAnimationFrame(tick);
      }
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(
    () => () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    },
    []
  );

  return (
    <button
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()} // menu d'appui long de Chrome
      style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
      className="relative h-[clamp(5rem,13vh,7rem)] touch-none select-none overflow-hidden rounded-3xl border border-white/10 bg-destructive/90 flex flex-col items-center justify-center gap-1.5 font-semibold shadow-lift transition-transform active:scale-[0.99]"
    >
      <span
        className="absolute inset-0 origin-left bg-gradient-to-r from-red-500 to-orange-400"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
      <span className="relative">{icon}</span>
      <span className="relative text-sm">
        {progress > 0 ? "Maintenez…" : label}
      </span>
    </button>
  );
};

export default HoldButton;
