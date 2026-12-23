/** Follows the visual viewport, so a sheet stays above the on-screen keyboard. */
export const overlayStyles =
  "fixed top-0 left-0 z-50 flex h-(--visual-viewport-height) w-screen items-end justify-center bg-black/40 transition-opacity duration-180 ease-ui data-entering:opacity-0 data-exiting:opacity-0";

export const sheetStyles =
  "flex flex-col rounded-t-lg bg-surface text-text shadow-overlay transition-transform duration-180 ease-ui motion-safe:data-entering:translate-y-8 motion-safe:data-exiting:translate-y-8";

export const popoverStyles =
  "max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-1 text-text shadow-overlay transition-opacity duration-180 ease-ui data-entering:opacity-0 data-exiting:opacity-0";

export const itemStyles =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-base text-text no-underline data-focused:bg-sunken data-hovered:bg-sunken data-disabled:cursor-default data-disabled:opacity-50";
