import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { Button } from "react-aria-components";

import { cn } from "../../lib/cn";
import { Icon } from "./Icon";

export interface StatusLineProps {
  text: string;
  tone?: "default" | "success" | "warning" | "error";
  action?: { label: string; onAction: () => void };
  className?: string;
}

const icons = {
  default: null,
  success: <Icon icon={CircleCheck} className="text-success" />,
  warning: <Icon icon={TriangleAlert} className="text-warning" />,
  error: <Icon icon={CircleAlert} className="text-danger" />,
};

/** One line in the action area. Replaces toasts. */
export function StatusLine({ text, tone = "default", action, className }: StatusLineProps) {
  return (
    <div className={cn("flex min-h-11 min-w-0 items-center gap-2 text-sm", className)}>
      {icons[tone]}
      <p
        role={tone === "error" ? "alert" : "status"}
        className={cn("min-w-0", tone === "error" ? "text-danger" : "text-text")}
      >
        {text}
      </p>
      {action && (
        <Button
          onPress={action.onAction}
          className="min-h-11 shrink-0 cursor-pointer rounded-md px-2 text-sm font-semibold text-text underline underline-offset-4 hover:bg-text/8"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}
