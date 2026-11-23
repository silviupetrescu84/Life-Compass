type Focusable = HTMLElement | SVGElement;

/**
 * Draws into `stage` at its current width, and again whenever that width changes while it is shown.
 * Hidden stages are not drawn, and one not laid out yet has no width, so it draws once it has.
 * Redrawing replaces what was drawn, so focus moves to the part at the same place in `focusableParts`.
 */
export function createResponsiveDrawing(
  stage: HTMLElement,
  draw: (width: number) => void,
  focusableParts: () => readonly Focusable[],
) {
  let lastWidth = 0;
  const isShown = () => stage.closest('[hidden]') === null;

  function redraw(): void {
    if (!isShown()) return;
    // Remember the width even when skipping, so the observer redraws once there is room.
    lastWidth = stage.getBoundingClientRect().width;
    if (lastWidth > 0) draw(lastWidth);
  }

  const observer = new ResizeObserver(() => {
    if (!isShown() || Math.abs(stage.getBoundingClientRect().width - lastWidth) < 0.5) return;
    const index = focusableParts().findIndex((part) => part === document.activeElement);
    redraw();
    if (index >= 0) focusableParts()[index]?.focus({ preventScroll: true });
  });
  observer.observe(stage);

  return { redraw, disconnect: (): void => observer.disconnect() };
}
