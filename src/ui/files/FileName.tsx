import { cn } from "../../lib/cn";
import { splitName } from "./fileRules";

/** One line, shortened in the middle. The full name stays available to assistive technology. */
export function FileName({ name, className }: { name: string; className?: string }) {
  const [head, tail] = splitName(name);
  return (
    <span className={cn("flex min-w-0", className)} title={name} translate="no">
      <span className="truncate whitespace-pre">{head}</span>
      <span className="shrink-0 whitespace-pre">{tail}</span>
    </span>
  );
}
