import type { MouseEvent } from 'react';

export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Einfacher Klick mit der Haupttaste ohne Zusatztaste. Alles andere bleibt dem Browser überlassen, etwa „in neuem Tab öffnen“. */
export const isPlainClick = (e: MouseEvent<Element>) => e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);

/** Scrollt zum Ziel (bei reduzierter Bewegung ohne Animation) und setzt den Fokus darauf. Das Ziel braucht tabIndex={-1}. */
export function scrollToAndFocus(target: HTMLElement) {
  target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
}

/**
 * Sprungmarke innerhalb der Seite: scrollt zum Ziel und setzt den Fokus darauf, ohne die URL zu ändern.
 * So löst der Router keinen Seitenwechsel aus, der den Fokus auf die H1 zurücksetzen würde.
 * Das Ziel braucht tabIndex={-1}. Mit Zusatztaste oder ohne Ziel bleibt das normale Linkverhalten.
 */
export function jumpTo(e: MouseEvent<Element>, id: string) {
  if (!isPlainClick(e)) return;
  const target = document.getElementById(id);
  if (!target) return;
  e.preventDefault();
  scrollToAndFocus(target);
}
