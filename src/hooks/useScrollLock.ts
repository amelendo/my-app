// Bloque le défilement de la page sous l'écran de course. Chrome Android exige
// un verrouillage renforcé (html + body + position) à cause de sa barre
// d'adresse rétractable.
import { useEffect } from "react";

export function useScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return;
    const html = document.documentElement.style;
    const body = document.body.style;
    const scrollY = window.scrollY;
    const prev = {
      htmlOverflow: html.overflow,
      overflow: body.overflow,
      position: body.position,
      top: body.top,
      width: body.width,
    };
    html.overflow = "hidden";
    body.overflow = "hidden";
    body.position = "fixed";
    body.top = `-${scrollY}px`;
    body.width = "100%";
    return () => {
      html.overflow = prev.htmlOverflow;
      body.overflow = prev.overflow;
      body.position = prev.position;
      body.top = prev.top;
      body.width = prev.width;
      window.scrollTo(0, scrollY);
    };
  }, [locked]);
}
