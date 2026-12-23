import { cn } from "../../lib/cn";

export interface ButtonLook {
  variant?: "primary" | "secondary" | "quiet";
  /** Danger colours the label only; brand red keeps a single meaning. */
  tone?: "default" | "danger";
  /** The main action of a screen: 48 px high, and full width unless its container is wide. */
  size?: "default" | "main";
}

export function buttonStyles({ variant = "secondary", tone, size }: ButtonLook = {}) {
  return cn(
    "inline-flex min-h-11 cursor-pointer select-none items-center justify-center gap-2 rounded-md px-4 text-center text-base font-semibold no-underline",
    "transition-colors duration-120 ease-ui disabled:cursor-default disabled:opacity-50 aria-disabled:opacity-50",
    variant === "primary" && "bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-active",
    variant === "secondary" &&
      "border border-control bg-surface text-text hover:bg-sunken active:bg-sunken",
    variant === "quiet" && "text-text hover:bg-text/8 active:bg-text/12",
    tone === "danger" && "text-danger",
    size === "main" && "min-h-12 w-full px-6 @min-[45rem]:w-auto",
  );
}
